"""Turns a raw generated tree (~1M triangles) into a light game tree (~4k): leaf cards baked from the raw
leaves plus a remeshed, decimated trunk.

    Blender -b --factory-startup --python lite_tree.py -- <in.glb> <out.glb>
"""
import sys
import bpy
import bmesh
import numpy as np
from mathutils.kdtree import KDTree

src_path, out_path = sys.argv[sys.argv.index('--') + 1:]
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
leaf = (g >= r * 0.96) & (g - b > 0.035) & above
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
    K = 170
    sub = C[rng.choice(len(C), min(20000, len(C)), replace=False)]
    ctr = sub[rng.choice(len(sub), K, replace=False)].copy()
    for _ in range(10):
        lab = ((sub[:, None, :] - ctr[None]) ** 2).sum(2).argmin(1)
        for k in range(K):
            s = sub[lab == k]
            if len(s):
                ctr[k] = s.mean(0)
    spread = np.array([np.sqrt(((sub[lab == k] - ctr[k]) ** 2).sum(1).mean()) if (lab == k).any() else 0 for k in range(K)])
    R = float(np.median(spread[spread > 0]) * 1.6)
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
        cover = out[:, :, 3].copy()
        near = np.clip((dep / R + 0.6) / 1.2, 0, 1)
        edge = np.zeros((T, T), np.float32)
        for dy, dx in ((3, 0), (-3, 0), (0, 3), (0, -3)):
            edge = np.maximum(edge, np.roll(dep, (dy, dx), (0, 1)) - dep)
        shade = (0.7 + 0.65 * near) * (1 - 0.4 * np.clip(edge / (R * 0.25), 0, 1))
        grey = out[:, :, :3].mean(2, keepdims=True)
        rich = grey + (out[:, :, :3] - grey) * 1.25  # the baked cards read grey in the game otherwise
        out[:, :, :3] = np.clip(rich * shade[:, :, None] * 1.12, 0, 1)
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

    for k in range(K):
        if counts[k] < 30:
            continue
        out = ctr[k] - crown
        out /= np.linalg.norm(out)
        card(ctr[k], out + rng.normal(0, 0.35, 3), R * 1.05, int(rng.integers(4)))
        card(ctr[k] - out * R * 0.3, np.array([0, 0, 1.0]) + rng.normal(0, 0.5, 3), R, int(rng.integers(4)))
        card(ctr[k] - out * R * 0.3, np.array([out[1], -out[0], 0.1]) + rng.normal(0, 0.4, 3), R * 0.95, int(rng.integers(4)))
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

# trunk: everything that is not a leaf
bm = bmesh.new()
bm.from_mesh(me)
bm.faces.ensure_lookup_table()
poly = read(me.loop_triangles, 'polygon_index', N, np.int32)
drop = set(poly[lf].tolist())
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in drop], context='FACES')
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.003 if name == 'dead_tree' else 0.006)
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
big = max(len(i) for i in islands)
bmesh.ops.delete(bm, geom=[v for i in islands if len(i) < big * 0.03 for v in i], context='VERTS')
wood = D.meshes.new('wood')
bm.to_mesh(wood)
bm.free()
layer = wood.uv_layers.active.data
kd = KDTree(len(wood.polygons))
face_uv = []
for i, p in enumerate(wood.polygons):
    kd.insert(p.center, i)
    u = [layer[j].uv for j in p.loop_indices]
    face_uv.append((sum(x[0] for x in u) / len(u), sum(x[1] for x in u) / len(u)))
kd.balance()
trunk = D.objects.new('trunk', wood)
scene.objects.link(trunk)


def apply(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    new = D.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    obj.data = new


md = trunk.modifiers.new('r', 'REMESH')
md.mode = 'VOXEL'
md.voxel_size = 0.0045 if name == 'dead_tree' else 0.006
apply(trunk)
md = trunk.modifiers.new('d', 'DECIMATE')
target = 5000 if name == 'dead_tree' else 2800
md.ratio = min(1.0, target / (len(trunk.data.polygons) * 2))
apply(trunk)
low = trunk.data
low.materials.clear()
low.materials.append(material('bark', img, False))
layer = low.uv_layers.active or low.uv_layers.new(name='UVMap')
for p in low.polygons:
    p.use_smooth = True
    _, i, _ = kd.find(p.center)
    for j in p.loop_indices:
        layer.data[j].uv = face_uv[i]
made.append(trunk)
img.scale(512, 512)  # bark is one colour per face, a small picture is enough
img.pack()

D.objects.remove(src)
for o in D.objects:
    o.select_set(o in made)
bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB', use_selection=True, export_yup=True)
print('LITE', name, 'leaf share %.2f' % leaf.mean(), {o.name: len(o.data.polygons) for o in made})
