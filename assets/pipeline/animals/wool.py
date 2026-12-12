"""Turn a sheep's photo-like fleece into a puffy, hand-painted one.

blender -b --factory-startup --python wool.py -- in.glb out.glb

The body mesh is left as it is and its fleece is painted in flat cream. Over it sit a few hundred small
domed tufts, each carrying a drawn curl: they give the fluffy outline and look the same from every side.
"""
import sys

import bmesh
import bpy
import mathutils
import numpy as np

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
obj = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.update()
world = obj.matrix_world.copy()
obj.parent = None
obj.data.transform(world)
obj.matrix_world.identity()
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
if obj.data.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
bm = bmesh.new()
bm.from_mesh(obj.data)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bm.to_mesh(obj.data)
bm.free()
for f in obj.data.polygons:
    f.use_smooth = True

rng = np.random.default_rng(7)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


P0 = np.array([v.co for v in obj.data.vertices])
centre = P0[:, :2].mean(0)
_, vec = np.linalg.eigh(np.cov((P0[:, :2] - centre).T))
axis = vec[:, 1]
s0 = (P0[:, :2] - centre) @ axis
zlo, tall = P0[:, 2].min(), np.ptp(P0[:, 2])
# the head is the taller end of the long axis
if P0[s0 > np.quantile(s0, 0.93), 2].max() < P0[s0 < np.quantile(s0, 0.07), 2].max():
    axis, s0 = -axis, -s0
slo, slen = s0.min(), np.ptp(s0)


def fleece_of(p):
    """1 where wool grows: above the legs, not on the face."""
    hn = (p[:, 2] - zlo) / tall
    ss = ((p[:, :2] - centre) @ axis - slo) / slen
    face = smooth(0.79, 0.85, ss) * smooth(0.55, 0.62, hn)
    return smooth(0.39, 0.47, hn) * (1 - face)


LIGHT = np.array([1.0, 0.995, 0.95])
BASE = np.array([0.98, 0.95, 0.86])
SHADE = np.array([0.82, 0.75, 0.63])
INK = np.array([0.50, 0.40, 0.30])

# Where the tufts go: points spread evenly over the wool (dart throwing on the surface).
mesh = obj.data
mesh.calc_loop_triangles()
tri = np.array([t.vertices for t in mesh.loop_triangles])
A, B, C_ = P0[tri[:, 0]], P0[tri[:, 1]], P0[tri[:, 2]]
cross = np.cross(B - A, C_ - A)
area = np.linalg.norm(cross, axis=1) / 2
vn = np.array([v.normal for v in mesh.vertices])
pick = rng.choice(len(tri), 30000, p=area / area.sum())
r1, r2 = np.sqrt(rng.random(len(pick))), rng.random(len(pick))
bary = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
pts = np.einsum('ij,ijk->ik', bary, P0[tri[pick]])
nrm = np.einsum('ij,ijk->ik', bary, vn[tri[pick]])
nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
keep = fleece_of(pts) > 0.55
pts, nrm = pts[keep], nrm[keep]
# A tuft faces away from the trunk's centre line, not along the skin's own creases (those flip tufts edge-on).
along = (pts[:, :2] - centre) @ axis
mid = zlo + 0.66 * tall
core = np.zeros_like(pts)
core[:, :2] = centre + np.outer(np.clip(along, slo + 0.3 * slen, slo + 0.68 * slen), axis)
core[:, 2] = mid
radial = pts - core
radial /= np.linalg.norm(radial, axis=1, keepdims=True) + 1e-9
flip = np.sum(nrm * radial, 1) < 0
nrm[flip] = -nrm[flip]
nrm = 0.3 * nrm + 0.7 * radial
nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-9
spacing = tall * 0.08
tufts = []
placed = np.empty((0, 3))
for p, n in zip(pts, nrm):
    if len(placed) and np.min(np.sum((placed - p) ** 2, 1)) < spacing ** 2:
        continue
    placed = np.vstack([placed, p])
    tufts.append((p, n))

# The body under the tufts: flat painted cream, with face and legs in fewer, warmer tones.
mat = mesh.materials[0]
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
tex = bsdf.inputs['Base Color'].links[0].from_node
while tex.type != 'TEX_IMAGE':
    tex = tex.inputs[0 if tex.type != 'MIX' else 6].links[0].from_node
img = tex.image
w, h = img.size
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 1
geo = nt.nodes.new('ShaderNodeNewGeometry')
em = nt.nodes.new('ShaderNodeEmission')
pos = bpy.data.images.new('pos', w, h, float_buffer=True, alpha=True)
pos.generated_color = (0, 0, 0, 0)
target = nt.nodes.new('ShaderNodeTexImage')
target.image = pos
nt.nodes.active = target
surface = out.inputs['Surface'].links[0].from_socket
nt.links.new(geo.outputs['Position'], em.inputs['Color'])
nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
bpy.ops.object.bake(type='EMIT', margin=6)
nt.links.new(surface, out.inputs['Surface'])
P = np.array(pos.pixels[:], np.float32).reshape(h, w, 4)
for n_ in (target, geo, em):
    nt.nodes.remove(n_)

C = np.array(img.pixels[:], np.float32).reshape(h, w, 4)
used = P[..., 3] > 0.5
at = P[..., :3][used].astype(np.float64)
col = C[..., :3][used].astype(np.float64)
mask = fleece_of(at)
lum = col @ np.array([0.3, 0.59, 0.11])
mask *= smooth(0.10, 0.24, lum)
hn = (at[:, 2] - zlo) / tall
under_coat = SHADE[None] + (BASE - SHADE)[None] * smooth(0.4, 0.8, hn)[:, None]
levels = 7.0
step = (np.floor(lum * levels) + smooth(0.35, 0.65, lum * levels % 1)) / levels
toned = col * (step / (lum + 1e-4))[:, None] * np.array([1.06, 1.0, 0.92])
col += (toned - col) * 0.5
col += (under_coat - col) * mask[:, None]
C[..., :3][used] = np.clip(col, 0, 1)
img.pixels = C.ravel()
img.pack()

# Four drawn tufts in one picture: a light crown, a shaded foot with an ink scallop, and a curl.
TILE = 256
sheet = np.zeros((TILE * 2, TILE * 2, 4), np.float32)
sheet[..., 3] = 1
g = (np.arange(TILE) + 0.5) / TILE * 2 - 1
x, y = np.meshgrid(g, g)


def arc(x_, y_, radius, facing, spread, width):
    """A drawn stroke: part of a circle, thickest in its middle and thinning to both ends."""
    r = np.hypot(x_, y_)
    turn = np.abs((np.arctan2(y_, x_) - facing + np.pi) % (2 * np.pi) - np.pi)
    taper = np.clip(1 - (turn / spread) ** 2, 0, 1)
    wide = width * (0.35 + 0.65 * taper)
    return smooth(wide, wide * 0.5, np.abs(r - radius)) * smooth(0.0, 0.2, taper)


for k in range(4):
    r = np.hypot(x, y)
    paint = np.repeat(np.repeat(BASE[None, None], TILE, 0), TILE, 1)
    paint += (LIGHT - paint) * smooth(0.75, 0.1, np.hypot(x + 0.1, y - 0.3))[..., None]
    paint += (SHADE - paint) * (smooth(0.3, 0.95, r) * smooth(0.2, -0.6, y))[..., None]
    side = 1 if k % 2 else -1
    under = arc(x, y, 0.68 + 0.04 * rng.random(), -np.pi / 2 + (rng.random() - 0.5) * 0.7, 1.8, 0.10)
    curl = arc(x - 0.08 * side, y - 0.02, 0.34, np.pi / 2 - side * (0.7 + rng.random()), 2.3, 0.065)
    if k < 2:
        curl = np.maximum(curl, arc(x - 0.17 * side, y - 0.01, 0.15, np.pi / 2 - side * 1.2, 2.0, 0.055))
    paint += (INK - paint) * (under * 0.8)[..., None]
    paint += (INK - paint) * (curl * (0.6 if k < 3 else 0.0))[..., None]
    sheet[(k // 2) * TILE:(k // 2 + 1) * TILE, (k % 2) * TILE:(k % 2 + 1) * TILE, :3] = paint
drawn = bpy.data.images.new('tuft', TILE * 2, TILE * 2, alpha=True)
drawn.pixels = sheet.ravel()
drawn.pack()
tm = bpy.data.materials.new('tuft')
tm.use_nodes = True
tn = tm.node_tree.nodes.new('ShaderNodeTexImage')
tn.image = drawn
tb = next(n for n in tm.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
tm.node_tree.links.new(tn.outputs['Color'], tb.inputs['Base Color'])
tb.inputs['Roughness'].default_value = 0.95
tb.inputs['Metallic'].default_value = 0.0
mesh.materials.append(tm)

# The tufts themselves: a low dome with a wavy rim, sunk a little into the body.
bm = bmesh.new()
bm.from_mesh(mesh)
uv = bm.loops.layers.uv.active
SIDES = 10
for i, (p, n) in enumerate(tufts):
    n = mathutils.Vector(n)
    ref = mathutils.Vector((0, 0, 1))
    if abs(n.z) > 0.85:
        ref = mathutils.Vector((float(axis[0]), float(axis[1]), 0))
    up = (ref - n * ref.dot(n)).normalized()
    right = up.cross(n)
    radius = tall * (0.078 + 0.022 * rng.random())
    height = radius * 0.40
    base = mathutils.Vector(p) - n * radius * 0.10
    twist = rng.random() * 0.6
    rings = []
    for ring, (rr, hh) in enumerate(((1.0, 0.0), (0.68, 0.72))):
        verts = []
        for s in range(SIDES):
            a = 2 * np.pi * (s + 0.5 * ring) / SIDES + twist
            wob = 1.0 + (0.16 if (s % 2) else -0.06) * (1 - ring)
            off = right * float(np.cos(a) * rr * wob) + up * float(np.sin(a) * rr * wob)
            v = bm.verts.new(base + off * radius + n * (hh * height))
            verts.append((v, (float(np.cos(a) * rr), float(np.sin(a) * rr))))
        rings.append(verts)
    crown = (bm.verts.new(base + n * height), (0.0, 0.0))
    faces = []
    low, high = rings
    for s in range(SIDES):
        t = (s + 1) % SIDES
        faces += [(low[s], low[t], high[s]), (low[t], high[t], high[s]), (high[s], high[t], crown)]
    k = i % 4
    for corners in faces:
        face = bm.faces.new([c[0] for c in corners])
        face.material_index = 1
        face.smooth = True
        for loop, (_, (u, v)) in zip(face.loops, corners):
            loop[uv].uv = ((k % 2) * 0.5 + 0.25 + u * 0.235, (k // 2) * 0.5 + 0.25 + v * 0.235)
bm.to_mesh(mesh)
bm.free()

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB')
print('tufts', len(tufts), 'triangles', sum(len(f.vertices) - 2 for f in mesh.polygons))
