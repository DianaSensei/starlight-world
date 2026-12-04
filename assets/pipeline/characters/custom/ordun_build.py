"""Ordun: a house-tall boulder carved into a seated figure, bound by chains to ground stakes.
The figure is the Adventurer body posed seated (mocap sitIdle frame) baked into stone and merged into a
rough boulder. Rig: Root, Boulder, Head, EyeL/EyeR (glowing, scale 0 = closed), Chain0..3.
Clips (hand-keyed): idle, awaken, struggle, roar, breakFree.
Blender -b --factory-startup -P ordun_build.py -- <src mocap Adventurer.glb> <out.glb>"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, Quaternion, noise
args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = args[:2]
HERE = os.path.dirname(os.path.abspath(__file__))
lib = {"__name__": "polish_lib"}
exec(open(os.path.join(HERE, "..", "charkit", "rig_tools.py")).read(), lib)
exec(open(os.path.join(HERE, "..", "charkit", "mesh_tools.py")).read())
random.seed(31)
SCALE = 4.6

# ---- seated figure baked from the mocap sitIdle pose
arm0, fig = lib["load"](SRC)
ad = arm0.animation_data
st = ad.nla_tracks["sitIdle"].strips[0]
for t in ad.nla_tracks:
    t.mute = True
ad.action = st.action; ad.action_slot = st.action_slot
bpy.context.scene.frame_set(int(st.action.frame_range[0]) + 10)
head_pos = (arm0.matrix_world @ arm0.pose.bones["Head"].head).copy()
head_tail = (arm0.matrix_world @ arm0.pose.bones["Head"].tail).copy()
limb = {n: (arm0.matrix_world @ arm0.pose.bones[n].head).copy() * SCALE for n in ("LeftHand", "RightHand", "LeftFoot", "RightFoot", "Hips")}
bpy.context.view_layer.objects.active = fig
for o in bpy.context.scene.objects:
    o.select_set(o is fig)
bpy.ops.object.modifier_apply(modifier=next(m for m in fig.modifiers if m.type == 'ARMATURE').name)
mw = fig.matrix_world.copy(); fig.parent = None; fig.matrix_world = mw
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
fig.vertex_groups.clear()
bpy.data.objects.remove(arm0)
fig.data.transform(Matrix.Scale(SCALE, 4))
head_pos *= SCALE; head_tail *= SCALE
stone = material("Ordun_stone", (0.45, 0.43, 0.40), rough=0.95)
stone_dark = material("Ordun_stoneDark", (0.30, 0.29, 0.27), rough=1.0)
fig.data.materials.clear(); fig.data.materials.append(stone)
for p in fig.data.polygons:
    p.material_index = 0; p.use_smooth = False
fig.name = "figure"
# lift so the seat (hips) rests on the boulder base
zmin = min(v.co.z for v in fig.data.vertices)
fig.data.transform(Matrix.Translation((0, 0, -zmin)))
head_pos.z -= zmin; head_tail.z -= zmin
for k in limb:
    limb[k].z -= zmin

# ---- boulder: displaced icosphere behind/under the figure (the figure is carved out of its front)
bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
for v in bm.verts:
    n = noise.noise(v.co * 1.7) * 0.18 + noise.noise(v.co * 4.0) * 0.06
    v.co *= 1 + n
    v.co.x *= 2.9; v.co.y *= 1.8; v.co.z *= 3.2
    v.co += Vector((0, limb["Hips"].y + 2.1, 2.6))
    if v.co.z < 0:
        v.co.z *= 0.2
boulder = new_mesh_obj("boulder", bm, stone_dark)
# seat slab under the figure
bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
seat_h = limb["Hips"].z
bmesh.ops.scale(bm, vec=(3.4, 2.6, seat_h), verts=bm.verts); bmesh.ops.translate(bm, vec=(0, limb["Hips"].y + 0.9, seat_h / 2), verts=bm.verts)
for v in bm.verts:
    v.co += Vector((noise.noise(v.co * 2) * 0.12, 0, noise.noise(v.co * 3) * 0.08))
slab = new_mesh_obj("slab", bm, stone_dark)
eye = material("Ordun_eye", (1.0, 0.6, 0.2), rough=0.3, emit=(1.0, 0.55, 0.15), emit_strength=10.0)
fwd = Vector((0, -1, 0))
hc = head_pos + (head_tail - head_pos) * 0.45
eyes = []
for s in (1, -1):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.09 * SCALE / 3.4 * 1.6)
    bmesh.ops.scale(bm, vec=(1, 0.4, 0.7), verts=bm.verts)
    bmesh.ops.translate(bm, vec=hc + fwd * 0.42 * SCALE / 3.4 * 1.0 + Vector((s * 0.16 * SCALE / 3.4 * 1.6, 0, 0)), verts=bm.verts)
    eyes.append(new_mesh_obj(f"eye{s}", bm, eye))
# chains: from shackle points on the figure's forearms/ankles to stakes in the ground
iron = material("Ordun_iron", (0.20, 0.20, 0.22), rough=0.35, metal=1.0)
def link(name, c, n, R=0.16, r=0.045):
    bm = bmesh.new()
    rot = Vector((0, 0, 1)).rotation_difference(n.normalized()).to_matrix()
    rows = []
    for i in range(10):
        a = 2 * math.pi * i / 10
        cc = Vector((math.cos(a) * R * 1.4, math.sin(a) * R, 0))
        row = []
        for j in range(5):
            b = 2 * math.pi * j / 5
            d = Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))) * r
            row.append(bm.verts.new(c + rot @ (cc + d)))
        rows.append(row)
    for i in range(10):
        for j in range(5):
            bm.faces.new((rows[i][j], rows[(i + 1) % 10][j], rows[(i + 1) % 10][(j + 1) % 5], rows[i][(j + 1) % 5]))
    return new_mesh_obj(name, bm, iron)
anchors = [limb["LeftHand"], limb["RightHand"], limb["LeftFoot"] + Vector((0, 0, 0.3)), limb["RightFoot"] + Vector((0, 0, 0.3))]
stakes = [Vector((5.0, -2.0, 0)), Vector((-5.0, -2.0, 0)), Vector((3.2, -4.6, 0)), Vector((-3.2, -4.6, 0))]
chain_parts = []
for ci, (a, s) in enumerate(zip(anchors, stakes)):
    L = (s - a).length; n = int(L / 0.34)
    objs = []
    for i in range(n):
        t = i / (n - 1)
        p = a.lerp(s, t); p.z -= math.sin(math.pi * t) * 0.6
        d = (s - a).normalized()
        nn = d.cross(Vector((0, 0, 1))).normalized() if i % 2 else Vector((0, 0, 1)).cross(d.cross(Vector((0, 0, 1)))).normalized()
        objs.append(link(f"chain{ci}_{i}", p, nn))
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.18, radius2=0.08, depth=1.2)
    bmesh.ops.translate(bm, vec=s + Vector((0, 0, 0.3)), verts=bm.verts)
    objs.append(new_mesh_obj(f"stake{ci}", bm, iron))
    chain_parts.append(objs)

# ---- rig
ad_ = bpy.data.armatures.new("OrdunRig"); arm = bpy.data.objects.new("Ordun", ad_); bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
for o in bpy.context.scene.objects:
    o.select_set(o is arm)
bpy.ops.object.mode_set(mode='EDIT')
eb = ad_.edit_bones
def EB(n, h, t, p=None):
    b = eb.new(n); b.head = h; b.tail = t
    if p:
        b.parent = eb[p]
EB("Root", (0, 0, 0), (0, 0, 1))
EB("Boulder", (0, 0.5, 0.5), (0, 0.5, 3.0), "Root")
EB("Head", head_pos, head_tail, "Boulder")
for s, nm in ((1, "EyeL"), (-1, "EyeR")):
    c = hc + fwd * 0.42 + Vector((s * 0.25, 0, 0))
    EB(nm, c, c + fwd * 0.3, "Head")
for ci, (a, s) in enumerate(zip(anchors, stakes)):
    EB(f"Chain{ci}", s, a, "Root")
bpy.ops.object.mode_set(mode='OBJECT')
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'
# weights: figure -> Boulder except head region -> Head; boulder/slab -> Boulder; eyes; chain links blend stake->anchor
groups = {}
def rig(o, fn):
    for b in ad_.bones:
        o.vertex_groups.new(name=b.name)
    for v in o.data.vertices:
        for bn, w in fn(v.co):
            o.vertex_groups[bn].add([v.index], w, 'REPLACE')
neck_z = head_pos.z - 0.15
rig(fig, lambda co: [("Head", 1.0)] if co.z > neck_z else [("Boulder", 1.0)])
rig(boulder, lambda co: [("Boulder", 1.0)])
rig(slab, lambda co: [("Root", 1.0)])
for e, nm in zip(eyes, ("EyeL", "EyeR")):
    rig(e, lambda co, nm=nm: [(nm, 1.0)])
for ci, objs in enumerate(chain_parts):
    a, s = anchors[ci], stakes[ci]
    for o in objs:
        def fn(co, a=a, s=s, ci=ci):
            t = max(0, min(1, (co - s).dot(a - s) / (a - s).length_squared))
            return [(f"Chain{ci}", max(0.0, 1 - t * 0.0)), ] if t < 0.85 else [(f"Chain{ci}", 1 - (t - 0.85) / 0.15), ("Boulder", (t - 0.85) / 0.15)]
        rig(o, fn)
allp = [fig, boulder, slab] + eyes + [o for objs in chain_parts for o in objs]
for o in bpy.context.scene.objects:
    o.select_set(o in allp)
bpy.context.view_layer.objects.active = fig
bpy.ops.object.join()
fig.name = "Ordun_body"; fig.parent = arm
fig.modifiers.new("Armature", "ARMATURE").object = arm

# ---- clips
B = arm.data.bones; P = arm.pose.bones
def q(n, w, deg):
    a = (B[n].matrix_local.to_3x3().inverted() @ Vector(w)).normalized()
    return Quaternion(a, math.radians(deg))
arm.animation_data_create(); A = arm.animation_data
S = lambda t: math.sin(2 * math.pi * t)
def ease(x):
    x = max(0, min(1, x)); return x * x * (3 - 2 * x)
def make(name, frames, fn):
    act = bpy.data.actions.new("Ordun_" + name); A.action = act
    for f in range(frames + 1):
        u = f / frames
        for pb in P:
            pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
        fn(u, f)
        for pb in P:
            pb.keyframe_insert("rotation_quaternion", frame=f); pb.keyframe_insert("location", frame=f); pb.keyframe_insert("scale", frame=f)
    slot = A.action_slot
    tr = A.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 0, act); st.action_slot = slot
    A.action = None
def eyes_open(k):
    for e in ("EyeL", "EyeR"):
        P[e].scale = (max(0.001, k),) * 3
def idle(u, f):          # dormant: eyes shut, faint breathing of the chains
    eyes_open(0.0)
    for ci in range(4):
        P[f"Chain{ci}"].rotation_quaternion = q(f"Chain{ci}", (1, 0, 0), 0.6 * S(u + ci * 0.25))
def awaken(u, f):
    k = ease((u - 0.2) / 0.5)
    eyes_open(k)
    P["Head"].rotation_quaternion = q("Head", (1, 0, 0), -10 * k) @ q("Head", (0, 0, 1), 6 * S(u * 2) * k)
    P["Boulder"].location = (0, 0.04 * k * S(u * 10), 0)
def struggle(u, f):
    eyes_open(1.0)
    k = abs(S(u * 2))
    P["Boulder"].rotation_quaternion = q("Boulder", (0, 1, 0), 2.5 * S(u * 2)) @ q("Boulder", (1, 0, 0), -1.5 * k)
    P["Head"].rotation_quaternion = q("Head", (0, 0, 1), 12 * S(u * 2))
    for ci in range(4):
        P[f"Chain{ci}"].rotation_quaternion = q(f"Chain{ci}", (1, 0, 0), 3 * k * (1 if ci % 2 else -1))
def roar(u, f):
    k = ease(u / 0.3) if u < 0.8 else ease((1 - u) / 0.2)
    eyes_open(1.0 + 0.5 * k)
    P["Head"].rotation_quaternion = q("Head", (1, 0, 0), -22 * k) @ q("Head", (0, 0, 1), 2 * S(u * 14) * k)
    P["Boulder"].location = (0.05 * S(u * 16) * k, 0, 0)
def break_free(u, f):
    eyes_open(1.3)
    k = ease(u / 0.4)
    P["Boulder"].rotation_quaternion = q("Boulder", (1, 0, 0), -4 * k + 3 * S(u * 6) * (1 - k))
    for ci in range(4):
        snap = ease((u - 0.4 - 0.05 * ci) / 0.3)
        P[f"Chain{ci}"].rotation_quaternion = q(f"Chain{ci}", (1, 0, 0), -45 * snap) @ q(f"Chain{ci}", (0, 0, 1), 20 * snap * (1 if ci % 2 else -1))
    P["Head"].rotation_quaternion = q("Head", (1, 0, 0), -15 * k)
make("idle", 96, idle); make("awaken", 72, awaken); make("struggle", 48, struggle); make("roar", 60, roar); make("breakFree", 72, break_free)
bpy.context.scene.frame_start = 0
bpy.context.scene.render.fps = 24
for o in bpy.context.scene.objects:
    o.select_set(o in (arm, fig))
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=True,
                          export_animation_mode='NLA_TRACKS', export_skins=True, export_force_sampling=False)
print("ORDUN_DONE", OUT)
