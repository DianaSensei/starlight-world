"""Give a static AI animal model the skeleton, skin and clips of the game's own animal.

blender -b --factory-startup --python rig_animal.py -- rigged_old.glb new_model.glb out.glb [triangles] [turn_degrees]

Joints are only moved (and leg lengths scaled), never turned, so every clip still plays as authored.
Weights come from the old mesh, first warped onto the new skeleton.
"""
import sys

import bmesh
import bpy
import mathutils
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
OLD, NEW, OUT = args[:3]
TRIS = int(args[3]) if len(args) > 3 else 8000
TURN = float(args[4]) if len(args) > 4 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=OLD)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
old = next(o for o in bpy.data.objects if o.type == 'MESH')
arm.data.pose_position = 'REST'
have = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=NEW)
parts = [o for o in bpy.data.objects if o not in have and o.type == 'MESH']
bpy.context.view_layer.update()
for o in parts:
    mw = o.matrix_world.copy()
    o.parent = None
    o.data.transform(mw)
    o.matrix_world = mathutils.Matrix.Identity(4)
for o in [o for o in bpy.data.objects if o not in have and o.type != 'MESH']:
    bpy.data.objects.remove(o)
with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts):
    if len(parts) > 1:
        bpy.ops.object.join()
new = parts[0]


def points(o):
    n = len(o.data.vertices)
    a = np.empty(n * 3, np.float64)
    o.data.vertices.foreach_get('co', a)
    a = a.reshape(n, 3)
    m = np.array(o.matrix_world)
    return a @ m[:3, :3].T + m[:3, 3]


# Weld the seam copies so decimation and weights see one surface.
bm = bmesh.new()
bm.from_mesh(new.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.to_mesh(new.data)
bm.free()

# Turn the new animal so it faces -Y like the old one: long axis from the spread of its points, head = the higher end.
p = points(new)
if TURN is None:
    xy = p[:, :2] - p[:, :2].mean(0)
    w, v = np.linalg.eigh(xy.T @ xy)
    ax = v[:, 1]
    s = xy @ ax
    hi = lambda mask: p[mask, 2].max()
    if hi(s > np.quantile(s, 0.85)) < hi(s < np.quantile(s, 0.15)):
        ax = -ax
    turn = -np.pi / 2 - np.arctan2(ax[1], ax[0])
else:
    turn = np.radians(TURN)
new.data.transform(mathutils.Matrix.Rotation(turn, 4, 'Z'))
p = points(new)
q = points(old)
k = (q[:, 2].max() - q[:, 2].min()) / (p[:, 2].max() - p[:, 2].min())
new.data.transform(mathutils.Matrix.Scale(k, 4))
p = points(new)


def centre(a):
    """Middle of the animal: between the four feet."""
    low = a[a[:, 2] < a[:, 2].min() + 0.12 * np.ptp(a[:, 2])]
    return np.array([(low[:, 0].max() + low[:, 0].min()) / 2, (low[:, 1].max() + low[:, 1].min()) / 2])


c_old, c_new = centre(q), centre(p)
new.data.transform(mathutils.Matrix.Translation((c_old[0] - c_new[0], c_old[1] - c_new[1], q[:, 2].min() - p[:, 2].min())))
p = points(new)
print('turn', round(float(np.degrees(turn)), 1), 'scale', round(float(k), 3))


BIPED = 'UpperArm.L' not in arm.data.bones  # a bird: two legs


def feet(a):
    """Centre of each of the four feet: FL, FR, HL, HR (.L is +X, front is -Y)."""
    low = a[a[:, 2] < a[:, 2].min() + 0.10 * np.ptp(a[:, 2])]
    mid = (low[:, 1].max() + low[:, 1].min()) / 2
    out = {}
    if BIPED:
        return {'H' + n: low[low[:, 0] * side > 0].mean(0) for n, side in (('L', 1), ('R', -1))}
    for name, front, side in (('FL', True, 1), ('FR', True, -1), ('HL', False, 1), ('HR', False, -1)):
        m = ((low[:, 1] < mid) == front) & (low[:, 0] * side > 0)
        out[name] = low[m].mean(0)
    return out


def belly(a):
    """Height of the underside of the trunk, between the front and hind legs."""
    if BIPED:
        # where the thin legs end: the first slice from the ground that is long like a body
        z = a[:, 2] - a[:, 2].min()
        step = z.max() / 60
        for i in range(60):
            part = a[(z >= i * step) & (z < (i + 2) * step), 1]
            if i > 6 and len(part) and np.ptp(part) > 0.45 * np.ptp(a[:, 1]):
                return float(i * step)
        return float(z.max() * 0.3)
    f = feet(a)
    y0 = (f['FL'][1] + f['FR'][1]) / 2
    y1 = (f['HL'][1] + f['HR'][1]) / 2
    m = (a[:, 1] > y0 + 0.3 * (y1 - y0)) & (a[:, 1] < y0 + 0.7 * (y1 - y0))
    return float(np.quantile(a[m, 2], 0.02) - a[:, 2].min())


def head(a):
    if BIPED:
        front = a[a[:, 1] < np.median(a[:, 1])]
        return front[front[:, 2] > front[:, 2].max() - 0.12 * np.ptp(a[:, 2])].mean(0)
    front = a[a[:, 1] < a[:, 1].min() + 0.10 * np.ptp(a[:, 1])]
    return front.mean(0)


def rear(a):
    back = a[a[:, 1] > a[:, 1].max() - 0.05 * np.ptp(a[:, 1])]
    return back.mean(0)


def trunk(a):
    f = feet(a)
    if BIPED:
        body = a[a[:, 2] > a[:, 2].min() + belly(a)]
        mid = (np.quantile(body[:, 1], 0.05) + np.quantile(body[:, 1], 0.95)) / 2
        return np.array([0.0, mid, (np.quantile(body[:, 2], 0.8) + a[:, 2].min() + belly(a)) / 2])
    y0 = (f['FL'][1] + f['FR'][1]) / 2
    y1 = (f['HL'][1] + f['HR'][1]) / 2
    m = (a[:, 1] > y0) & (a[:, 1] < y1)
    return np.array([0.0, (y0 + y1) / 2, (a[m, 2].max() + a[:, 2].min() + belly(a)) / 2])


fo, fn = feet(q), feet(p)
ground = q[:, 2].min()
bo, bn = belly(q), belly(p)
top = q[:, 2].max() - ground  # both animals have the same height by now


def zmap(z):
    """Old height to new: the ground stays, the belly moves to the new belly, the back stays."""
    return ground + float(np.interp(z - ground, [0, bo, top], [0, bn, top]))


dt = trunk(p) - trunk(q)
dh = head(p) - head(q)
dr = rear(p) - rear(q)
print('belly', round(bo, 3), '->', round(bn, 3), 'trunk', dt.round(3), 'head', dh.round(3), 'rear', dr.round(3))
LEG = {'F': ('UpperArm', 'Forearm', 'FrontFoot', 'FrontToe'), 'H': ('Thigh', 'Shin', 'HindFoot', 'HindToe')}
move = {}  # bone -> (delta of its head, length scale)


def rest_head(b):
    return np.array(arm.matrix_world @ b.head_local)


for b in arm.data.bones:
    n = b.name
    h = rest_head(b)
    side = n[-1] if n.endswith(('.L', '.R')) else ''
    stem = n.split('.')[0]
    leg = next((k_ for k_, v_ in LEG.items() if stem in v_), None)
    if leg:
        d = fn[leg + side] - fo[leg + side]
        t = np.array(arm.matrix_world @ b.tail_local)
        d[2] = zmap(h[2]) - h[2]
        scale = (zmap(h[2]) - zmap(t[2])) / (h[2] - t[2]) if abs(h[2] - t[2]) > 0.02 else 1.0
        move[n] = (d, float(np.clip(scale, 0.6, 1.6)))
    elif stem == 'Scapula':
        d = (fn['F' + side] - fo['F' + side]) * 0.5 + dt * 0.5
        move[n] = (d, 1.0)
    elif stem in ('Head', 'Ear', 'Jaw', 'Socket_Mouth'):
        move[n] = (dh, 1.0)
    elif stem == 'Neck2':
        move[n] = (dh * 0.65 + dt * 0.35, 1.0)
    elif stem == 'Neck1':
        move[n] = (dh * 0.35 + dt * 0.65, 1.0)
    elif stem.startswith('Tail'):
        move[n] = (dr, 1.0)
    elif stem == 'Root':
        move[n] = (np.zeros(3), 1.0)
    else:  # hips and spine
        move[n] = (dt, 1.0)

# Warp the old mesh by the same moves, using its own weights.
names = {g.index: g.name for g in old.vertex_groups}
inv = np.array(old.matrix_world.inverted())[:3, :3]
warped = []
for v, co in zip(old.data.vertices, q):
    tot = sum(g.weight for g in v.groups) or 1.0
    d = np.zeros(3)
    s = 1.0
    for g in v.groups:
        d += move.get(names[g.group], (np.zeros(3), 1.0))[0] * (g.weight / tot)
    warped.append(co + d)
for v, co in zip(old.data.vertices, warped):
    v.co = mathutils.Vector(inv @ (co - np.array(old.matrix_world.translation)))

# Move the joints: translate, and scale the leg bones; never turn a bone.
bpy.context.view_layer.objects.active = arm
arm.data.pose_position = 'POSE'
bpy.ops.object.mode_set(mode='EDIT')
to_arm = np.array(arm.matrix_world.inverted())[:3, :3]
eb = arm.data.edit_bones
for e in eb:
    e.use_connect = False
plan = {}
for e in eb:
    d, s = move[e.name]
    h = np.array(e.head) + to_arm @ d
    plan[e.name] = (mathutils.Vector(h), mathutils.Vector(h) + (e.tail - e.head) * s, e.roll)
for e in eb:
    e.head, e.tail, e.roll = plan[e.name]
bpy.ops.object.mode_set(mode='OBJECT')

# Fewer triangles, then weights from the nearest point of the warped old mesh.
tris = sum(len(f.vertices) - 2 for f in new.data.polygons)
if tris > TRIS:
    mod = new.modifiers.new('d', 'DECIMATE')
    mod.ratio = TRIS / tris
    with bpy.context.temp_override(active_object=new, object=new):
        bpy.ops.object.modifier_apply(modifier=mod.name)
for g in old.vertex_groups:
    if g.name not in new.vertex_groups:
        new.vertex_groups.new(name=g.name)
dtm = new.modifiers.new('w', 'DATA_TRANSFER')
dtm.object = old
dtm.use_vert_data = True
dtm.data_types_verts = {'VGROUP_WEIGHTS'}
dtm.vert_mapping = 'POLYINTERP_NEAREST'
dtm.layers_vgroup_select_src = 'ALL'
dtm.layers_vgroup_select_dst = 'NAME'
arm.data.pose_position = 'REST'
with bpy.context.temp_override(active_object=new, object=new):
    bpy.ops.object.modifier_apply(modifier=dtm.name)

# Legs: only what is below the belly and close to a leg follows the leg bones; the trunk never does.
p = points(new)
idx = {g.name: g for g in new.vertex_groups}
LOWER = {stem for chain in LEG.values() for stem in chain[1:]}
chains = {}
for leg, chain in LEG.items():
    if BIPED and leg == 'F':
        continue
    for side, sfx in (('L', '.L'), ('R', '.R')):
        pts = [np.array(arm.matrix_world @ arm.data.bones[c + sfx].head_local) for c in chain]
        foot = fn[leg + side]
        pts.append(np.array([foot[0], pts[-1][1], ground]))
        chains[leg + side] = ([c + sfx for c in chain], pts)


def smooth(a, b, x):
    t = float(np.clip((x - a) / (b - a), 0, 1))
    return t * t * (3 - 2 * t)


def seg(co, a, b):
    ab = b - a
    t = np.clip((co - a) @ ab / max(ab @ ab, 1e-9), 0, 1)
    return float(np.linalg.norm(co - a - ab * t))


reach = 0.11 * top / 0.86
for v, co in zip(new.data.vertices, p):
    h = co[2] - ground
    key = min(chains, key=lambda k_: np.linalg.norm(co[:2] - fn[k_][:2]))
    names_, pts = chains[key]
    away = min(seg(co, pts[i], pts[i + 1]) for i in range(4))
    leg = smooth(bn * 1.25, bn * 0.8, h) * max(smooth(reach * 1.8, reach, away), smooth(bn * 0.8, bn * 0.55, h))
    gs = {new.vertex_groups[g.group].name: g.weight for g in v.groups}
    trunk_w = {}
    for n, w in gs.items():
        stem = n.split('.')[0]
        if stem in LOWER:
            n = 'Hips' if stem in LEG['H'] else 'Spine3'
        elif stem in ('Thigh', 'UpperArm'):
            # the shoulder and hip only lean a little on the leg, and only on their own side
            keep = w * 0.45 * smooth(bn * 1.7, bn * 1.1, h) if n == names_[0] else 0.0
            back = 'Hips' if stem == 'Thigh' else 'Spine3'
            trunk_w[back] = trunk_w.get(back, 0) + w - keep
            w = keep
        if stem.startswith('Wing'):
            # a one-piece model has no free wing: it only lifts a little, or the side tears open
            trunk_w['Spine1'] = trunk_w.get('Spine1', 0) + w * 0.75
            w *= 0.25
        trunk_w[n] = trunk_w.get(n, 0) + w
    tot = sum(trunk_w.values()) or 1.0
    out = {n: w / tot * (1 - leg) for n, w in trunk_w.items()}
    if leg > 0:
        near = sorted(((seg(co, pts[i], pts[i + 1]), names_[i]) for i in range(4)))[:2]
        inv_ = [1 / (d ** 4 + 1e-7) for d, _ in near]
        for (d, n), w in zip(near, inv_):
            out[n] = out.get(n, 0) + leg * w / sum(inv_)
    for n in gs:
        idx[n].remove([v.index])
    for n, w in out.items():
        if w > 1e-4:
            idx[n].add([v.index], float(w), 'REPLACE')

# At most four bones a vertex, weights summing to one.
for v in new.data.vertices:
    gs = sorted(((g.group, g.weight) for g in v.groups), key=lambda x: -x[1])
    for gi, _ in gs[4:]:
        new.vertex_groups[gi].remove([v.index])
    tot = sum(w for _, w in gs[:4])
    if tot <= 1e-6:
        (idx.get('Spine2') or idx['Spine1']).add([v.index], 1.0, 'REPLACE')
        continue
    for gi, w in gs[:4]:
        new.vertex_groups[gi].add([v.index], w / tot, 'REPLACE')

for f in new.data.polygons:
    f.use_smooth = True
for m in new.data.materials:
    b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if m and m.use_nodes else None
    if not b:
        continue
    for slot, val in (('Metallic', 0.0), ('Roughness', 0.9)):
        for link in list(b.inputs[slot].links):
            m.node_tree.links.remove(link)
        b.inputs[slot].default_value = val
    for link in list(b.inputs['Normal'].links):
        m.node_tree.links.remove(link)

name = old.data.name
bpy.data.objects.remove(old)
new.name = new.data.name = name
new.parent = arm
new.matrix_parent_inverse = arm.matrix_world.inverted()
new.modifiers.new('a', 'ARMATURE').object = arm
arm.data.pose_position = 'POSE'
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animation_mode='ACTIONS', export_yup=True, export_def_bones=False)
print('triangles', sum(len(f.vertices) - 2 for f in new.data.polygons), 'clips', len(bpy.data.actions))
