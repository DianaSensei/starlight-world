"""Turns a raw generated tree (~1M triangles) into a light game tree (~4k): leaf cards baked from the raw
leaves plus a remeshed, decimated trunk.

    Blender -b --factory-startup --python lite_tree.py -- <in.glb> <out.glb>
"""
import sys
import bpy
import bmesh
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
src_path, out_path = args[:2]
preview = args[2] if len(args) > 2 else None  # a picture of the raw model beside the light one
name = src_path.rsplit('/', 1)[-1].split('.')[0]
rng = np.random.default_rng(3)
D = bpy.data
for o in list(D.objects):
    D.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=src_path)
src = [o for o in D.objects if o.type == 'MESH'][0]
me = src.data
me.calc_loop_triangles()
N = len(me.loop_triangles)


def read(coll, attr, n, dtype=np.float32):
    a = np.empty(n, dtype)
    coll.foreach_get(attr, a)
    return a


tv = read(me.loop_triangles, 'vertices', N * 3, np.int32).reshape(N, 3)
tl = read(me.loop_triangles, 'loops', N * 3, np.int32).reshape(N, 3)
co = read(me.vertices, 'co', len(me.vertices) * 3).reshape(-1, 3)
uv = read(me.uv_layers.active.data, 'uv', len(me.loops) * 2).reshape(-1, 2)
base = next(n for n in me.materials[0].node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color']
img = base.links[0].from_node.image
W, H = img.size
px = read(img.pixels, 'x', 0) if False else np.empty(W * H * 4, np.float32)
img.pixels.foreach_get(px)
px = px.reshape(H, W, 4)[:, :, :3]


def samp(u):
    return px[(np.mod(u[:, 1], 1) * (H - 1)).astype(int), (np.mod(u[:, 0], 1) * (W - 1)).astype(int)]


P = co[tv]
U = uv[tl]
cen = P.mean(1)
col = samp(U.mean(1))
r, g, b = col[:, 0], col[:, 1], col[:, 2]
zmin = co[:, 2].min()
height = co[:, 2].max() - zmin
area = np.linalg.norm(np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]), axis=1) * 0.5

floor = {'willow': 0.1, 'pine': 0.12, 'fir': 0.08}.get(name, 0.22)
above = cen[:, 2] > zmin + floor * height
# Leaves are green and saturated: pale bark (birch) is not, and must stay part of the trunk.
leaf = (g >= r * 0.96) & (g - b > 0.035) & ((g - b) > 0.24 * g) & above
if name == 'fruit_tree':
    leaf |= (r > g * 1.5) & (r > 0.2) & (cen[:, 2] > zmin + 0.4 * height)
if name == 'dead_tree':
    leaf[:] = False


def material(mat_name, image, alpha):
    m = D.materials.new(mat_name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    bs.inputs['Roughness'].default_value = 1
    bs.inputs['Metallic'].default_value = 0
    bs.inputs['Specular IOR Level'].default_value = 0.1
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = image
    nt.links.new(t.outputs['Color'], bs.inputs['Base Color'])
    if alpha:
        cut = nt.nodes.new('ShaderNodeMath')
        cut.operation = 'GREATER_THAN'
        cut.inputs[1].default_value = 0.4
        nt.links.new(t.outputs['Alpha'], cut.inputs[0])
        nt.links.new(cut.outputs[0], bs.inputs['Alpha'])
    m.use_backface_culling = False
    return m


def basis(n):
    n = n / np.linalg.norm(n)
    a = np.array([0, 0, 1.0]) if abs(n[2]) < 0.9 else np.array([1.0, 0, 0])
    u = np.cross(a, n)
    u /= np.linalg.norm(u)
    return u, np.cross(n, u), n


scene = bpy.context.scene.collection
made = []
lf = np.nonzero(leaf)[0]
if len(lf):
    C = cen[lf]
    K = 300
    sub = C[rng.choice(len(C), min(20000, len(C)), replace=False)]
    ctr = sub[rng.choice(len(sub), K, replace=False)].copy()
    for _ in range(10):
        lab = ((sub[:, None, :] - ctr[None]) ** 2).sum(2).argmin(1)
        for k in range(K):
            s = sub[lab == k]
            if len(s):
                ctr[k] = s.mean(0)
    spread = np.array([np.sqrt(((sub[lab == k] - ctr[k]) ** 2).sum(1).mean()) if (lab == k).any() else 0 for k in range(K)])
    R = float(np.median(spread[spread > 0]) * 1.9)
    crown = C.mean(0)
    T = 512

    def tile(center):
        idx = lf[((C - center) ** 2).sum(1) < (R * 1.05) ** 2]
        u, v, n = basis(center - crown + np.array([0, 0, 0.02]))
        p = area[idx].astype(np.float64)
        p /= p.sum()
        f = idx[rng.choice(len(idx), 900000, p=p)]
        a = rng.random(len(f))
        bb = rng.random(len(f))
        flip = a + bb > 1
        a[flip] = 1 - a[flip]
        bb[flip] = 1 - bb[flip]
        w = np.stack([1 - a - bb, a, bb], 1)
        pts = (P[f] * w[:, :, None]).sum(1) - center
        uvs = (U[f] * w[:, :, None]).sum(1)
        x, y, z = pts @ u, pts @ v, pts @ n
        keep = (x * x + y * y) < (R * (0.82 + 0.18 * np.sin(np.arctan2(y, x) * 7))) ** 2
        x, y, z, uvs = x[keep], y[keep], z[keep], uvs[keep]
        ix = ((x / R * 0.5 + 0.5) * (T - 1)).astype(int)
        iy = ((y / R * 0.5 + 0.5) * (T - 1)).astype(int)
        o = np.argsort(z)
        out = np.zeros((T, T, 4), np.float32)
        dep = np.full((T, T), -1.0, np.float32)
        out[iy[o], ix[o], :3] = samp(uvs[o])
        out[iy[o], ix[o], 3] = 1
        dep[iy[o], ix[o]] = z[o]
        for _ in range(3):  # thicken the leaves: thin gaps vanish at the size a tree is seen in the game
            al = out[:, :, 3] > 0
            new = out.copy()
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                sh = np.roll(out, (dy, dx), (0, 1))
                m = (~al) & (sh[:, :, 3] > 0) & (new[:, :, 3] == 0)
                new[m] = sh[m]
                dep[m] = np.roll(dep, (dy, dx), (0, 1))[m]
            out = new
        if name == 'fruit_tree':  # keep the fruit readable at game size
            red = out[:, :, 0] > out[:, :, 1] * 1.4
            out[:, :, :3][red] = np.clip(out[:, :, :3][red] * np.array([1.45, 1.05, 1.05], np.float32), 0, 1)
        cover = out[:, :, 3].copy()
        near = np.clip((dep / R + 0.6) / 1.2, 0, 1)
        edge = np.zeros((T, T), np.float32)
        for dy, dx in ((3, 0), (-3, 0), (0, 3), (0, -3)):
            edge = np.maximum(edge, np.roll(dep, (dy, dx), (0, 1)) - dep)
        shade = (0.7 + 0.65 * near) * (1 - 0.4 * np.clip(edge / (R * 0.25), 0, 1))
        grey = out[:, :, :3].mean(2, keepdims=True)
        rich = grey + (out[:, :, :3] - grey) * 1.08
        out[:, :, :3] = np.clip(rich * shade[:, :, None] * 0.96, 0, 1)
        # bleed the colour well into the empty area, so smaller mip levels do not get dark fringes
        for i in range(40):
            al = out[:, :, 3] > 0
            new = out.copy()
            step = 1 if i < 8 else 6
            for dy, dx in ((step, 0), (-step, 0), (0, step), (0, -step)):
                sh = np.roll(out, (dy, dx), (0, 1))
                m = (~al) & (sh[:, :, 3] > 0)
                new[m] = sh[m]
            out = new
        out[:, :, 3] = cover
        return out

    counts = np.array([np.count_nonzero(((C - ctr[k]) ** 2).sum(1) < R * R) for k in range(K)])
    order = np.argsort(counts)
    atlas = np.zeros((T * 2, T * 2, 4), np.float32)
    for i, q in enumerate((0.3, 0.45, 0.6, 0.75)):
        atlas[(i // 2) * T:(i // 2 + 1) * T, (i % 2) * T:(i % 2 + 1) * T] = tile(ctr[order[int(K * q)]])
    ai = D.images.new('leaf_atlas', T * 2, T * 2, alpha=True)
    ai.pixels.foreach_set(atlas.ravel())
    ai.pack()

    V, F, UVs, NR = [], [], [], []

    def card(c, n, size, t_i):
        u, v, n = basis(n)
        t = rng.random() * 6.28
        u, v = u * np.cos(t) + v * np.sin(t), v * np.cos(t) - u * np.sin(t)
        start = len(V)
        ox, oy = (t_i % 2) * 0.5, (t_i // 2) * 0.5
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            p = c + (u * sx + v * sy) * size
            V.append(p)
            UVs.append((ox + (sx + 1) * 0.25, oy + (sy + 1) * 0.25))
            d = p - crown
            d = d / np.linalg.norm(d) + np.array([0, 0, 0.5])
            NR.append(d / np.linalg.norm(d))
        F.append([start, start + 1, start + 2, start + 3])

    def curtain(c, side, width, drop, t_i):
        start = len(V)
        ox, oy = (t_i % 2) * 0.5, (t_i // 2) * 0.5
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            p = c + side * sx * width + np.array([0, 0, drop * (sy * 0.5 - 0.45)])
            V.append(p)
            # a narrow strip of the card picture, stretched downwards, reads as hanging twigs
            UVs.append((ox + 0.25 + sx * 0.1, oy + (sy + 1) * 0.25))
            d = p - crown
            d = d / np.linalg.norm(d) + np.array([0, 0, 0.5])
            NR.append(d / np.linalg.norm(d))
        F.append([start, start + 1, start + 2, start + 3])

    for k in range(K):
        if counts[k] < 30:
            continue
        out = ctr[k] - crown
        out /= np.linalg.norm(out)
        if name == 'willow':
            for _ in range(4):
                c = ctr[k] + rng.normal(0, R * 0.5, 3)
                side = np.array([out[1], -out[0], 0.0]) + rng.normal(0, 0.35, 3) * np.array([1, 1, 0])
                side /= np.linalg.norm(side)
                drop = min(R * rng.uniform(2.5, 4.0), c[2] - (zmin + 0.06 * height))
                if drop > R:
                    curtain(c, side, R * 0.42, drop, int(rng.integers(4)))
            card(ctr[k], out + rng.normal(0, 0.35, 3), R * 0.75, int(rng.integers(4)))
            continue
        card(ctr[k], out + rng.normal(0, 0.35, 3), R * 1.05, int(rng.integers(4)))
        card(ctr[k] - out * R * 0.3, np.array([0, 0, 1.0]) + rng.normal(0, 0.5, 3), R, int(rng.integers(4)))
        card(ctr[k] - out * R * 0.3, np.array([out[1], -out[0], 0.1]) + rng.normal(0, 0.4, 3), R * 0.95, int(rng.integers(4)))
        inner = crown + (ctr[k] - crown) * 0.6  # fills the middle, so the sky does not show through the crown
        card(inner, rng.normal(0, 1, 3), R * 1.15, int(rng.integers(4)))
    cm = D.meshes.new('leaves')
    cm.from_pydata([tuple(float(x) for x in v) for v in V], [], F)
    layer = cm.uv_layers.new(name='UVMap')
    for i, loop in enumerate(cm.loops):
        layer.data[i].uv = UVs[loop.vertex_index]
    cm.normals_split_custom_set_from_vertices([tuple(float(x) for x in n) for n in NR])
    cm.materials.append(material('leaf', ai, True))
    leaves = D.objects.new('leaves', cm)
    scene.objects.link(leaves)
    made.append(leaves)

# trunk: the model's own wood, decimated. No voxel remesh: the trunks are thin shells, which it tears apart.
def apply(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    new = D.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    obj.data = new


bm = bmesh.new()
bm.from_mesh(me)
bm.faces.ensure_lookup_table()
poly = read(me.loop_triangles, 'polygon_index', N, np.int32)
drop = set(poly[lf].tolist())
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in drop], context='FACES')
# join the copies of a vertex that the file keeps apart along texture seams, or decimation cannot collapse them
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.verts.index_update()
seen, islands = set(), []
for v in bm.verts:
    if v.index in seen:
        continue
    stack = [v]
    seen.add(v.index)
    island = [v]
    while stack:
        a = stack.pop()
        for e in a.link_edges:
            o2 = e.other_vert(a)
            if o2.index not in seen:
                seen.add(o2.index)
                stack.append(o2)
                island.append(o2)
    islands.append(island)
if len(lf):  # leaf crumbs left behind by the colour test
    bmesh.ops.delete(bm, geom=[v for i in islands if len(i) < 150 for v in i], context='VERTS')
wood = D.meshes.new('wood')
bm.to_mesh(wood)
bm.free()
trunk = D.objects.new('trunk', wood)
scene.objects.link(trunk)
md = trunk.modifiers.new('d', 'DECIMATE')
md.ratio = min(1.0, (12000 if name == 'dead_tree' else 10000) / max(1, len(wood.polygons)))
apply(trunk)
low = trunk.data
low.materials.clear()
low.materials.append(material('bark', img, False))
for p in low.polygons:
    p.use_smooth = True
made.append(trunk)
img.scale(1024, 1024)
img.pack()

if preview:
    import mathutils
    src.location.x = -0.55
    for o in made:
        o.location.x += 0.55
    cam = D.objects.new('cam', D.cameras.new('cam'))
    scene.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 2.1
    look = mathutils.Vector((0, -1, 0.75)).normalized()  # about the game's camera pitch
    cam.location = mathutils.Vector((0, 0, zmin + height / 2)) + look * 4
    cam.rotation_euler = (-look).to_track_quat('-Z', 'Y').to_euler()
    sun = D.objects.new('sun', D.lights.new('sun', 'SUN'))
    sun.data.energy = 3
    sun.rotation_euler = (0.7, 0.5, 0)
    scene.objects.link(sun)
    sc = bpy.context.scene
    sc.camera = cam
    sc.world = D.worlds.new('w')
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.35, 0.45, 0.3, 1)
    bg.inputs['Strength'].default_value = 1.2
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in sc.render.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 1000, 600
    sc.view_settings.view_transform = 'Standard'
    sc.render.filepath = preview
    bpy.ops.render.render(write_still=True)
    for o in made:
        o.location.x -= 0.55
D.objects.remove(src)
for o in D.objects:
    o.select_set(o in made)
bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', use_selection=True, export_yup=True)
print('LITE', name, 'leaf share %.2f' % leaf.mean(), {o.name: len(o.data.polygons) for o in made})
