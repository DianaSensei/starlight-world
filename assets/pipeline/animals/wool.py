"""Even out a sheep's fleece and give it curls on every side (a one-picture model is smooth where unseen).

blender -b --factory-startup --python wool.py -- in.glb out.glb
"""
import sys

import bpy
import mathutils
import numpy as np

SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
obj = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.update()
mat = obj.data.materials[0]
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
tex = bsdf.inputs['Base Color'].links[0].from_node
while tex.type != 'TEX_IMAGE':
    tex = tex.inputs[0 if tex.type != 'MIX' else 6].links[0].from_node
img = tex.image
w, h = img.size

# Where each texel sits on the body.
pos = bpy.data.images.new('pos', w, h, float_buffer=True, alpha=True)
pos.generated_color = (0, 0, 0, 0)
target = nt.nodes.new('ShaderNodeTexImage')
target.image = pos
nt.nodes.active = target
geo = nt.nodes.new('ShaderNodeNewGeometry')
em = nt.nodes.new('ShaderNodeEmission')
nt.links.new(geo.outputs['Position'], em.inputs['Color'])
surface = out.inputs['Surface'].links[0].from_socket
nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 1
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.ops.object.bake(type='EMIT', margin=6)
nt.links.new(surface, out.inputs['Surface'])

P = np.array(pos.pixels[:], np.float32).reshape(h, w, 4)
C = np.array(img.pixels[:], np.float32).reshape(h, w, 4)
used = P[..., 3] > 0.5
pts = P[..., :3][used]
col = C[..., :3][used].astype(np.float64)

# The head is the far end along the body's long axis (the taller end); legs are below the belly.
xy = pts[:, :2] - pts[:, :2].mean(0)
_, vec = np.linalg.eigh(np.cov(xy.T))
ax = vec[:, 1]
s = xy @ ax
z = pts[:, 2]
if z[s > np.quantile(s, 0.93)].max() < z[s < np.quantile(s, 0.07)].max():
    s = -s
tall = z.max() - z.min()
hn = (z - z.min()) / tall
ss = (s - s.min()) / (s.max() - s.min())


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


face = smooth(0.80, 0.86, ss) * smooth(0.55, 0.62, hn)
fleece = smooth(0.36, 0.46, hn) * (1 - face)
lum = col @ np.array([0.3, 0.59, 0.11])
fleece *= smooth(0.12, 0.28, lum)

# Curls: cells of about a twentieth of the body height, bright in the middle and dim in the creases.
cell = tall * 0.048
q = pts / cell
base = np.floor(q).astype(np.int64)
best = np.full(len(q), 9.0)
tone = np.zeros(len(q))
for dx in (-1, 0, 1):
    for dy in (-1, 0, 1):
        for dz in (-1, 0, 1):
            c = base + (dx, dy, dz)
            k = (c[:, 0] * 73856093) ^ (c[:, 1] * 19349663) ^ (c[:, 2] * 83492791)
            rnd = np.stack([((k * m) & 0xFFFF) / 65535.0 for m in (2654435761, 40503, 69069, 97)], 1)
            d = np.linalg.norm(q - (c + rnd[:, :3]), axis=1)
            near = d < best
            tone = np.where(near, rnd[:, 3], tone)
            best = np.minimum(best, d)
curl = 1.05 - 0.15 * smooth(0.3, 1.0, best) + 0.04 * (tone - 0.5)

mean = np.average(lum, weights=fleece + 1e-6)
cream = np.array([1.05, 1.0, 0.89])
even = cream[None] * (mean + (lum - mean) * 0.45)[:, None] * 1.32
new = col * 0.3 + even * 0.7
new *= curl[:, None]
col = col + (new - col) * fleece[:, None]
C[..., :3][used] = np.clip(col, 0, 1)
img.pixels = C.ravel()
img.pack()
for n in (target, geo, em):
    nt.nodes.remove(n)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB')
print('fleece texels', int((fleece > 0.5).sum()))
