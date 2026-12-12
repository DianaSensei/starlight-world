"""Make a photo-like animal texture read as hand painted: flat tones, ink around the markings, brush strokes.

blender -b --factory-startup --python paint.py -- in.glb out.glb [dark_colour as r,g,b]

`dark_colour` repaints the dark markings in one colour (a one-picture model drifts to black on its unseen side).
"""
import os
import sys

import bpy
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = args[:2]
GAIN = float(os.environ.get('GAIN', '1'))
DARK = np.array([float(v) for v in args[2].split(',')]) if len(args) > 2 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
obj = next(o for o in bpy.data.objects if o.type == 'MESH')
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
if obj.data.has_custom_normals:
    bpy.ops.mesh.customdata_custom_splitnormals_clear()

mat = obj.data.materials[0]
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
tex = bsdf.inputs['Base Color'].links[0].from_node
while tex.type != 'TEX_IMAGE':
    tex = tex.inputs[0 if tex.type != 'MIX' else 6].links[0].from_node
img = tex.image
w, h = img.size

# Where each texel sits on the body, for strokes that run along the animal and match across seams.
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
bpy.ops.object.bake(type='EMIT', margin=4)
nt.links.new(surface, out.inputs['Surface'])
P = np.array(pos.pixels[:], np.float32).reshape(h, w, 4)
for n in (target, geo, em):
    nt.nodes.remove(n)

C = np.array(img.pixels[:], np.float32).reshape(h, w, 4)
used = P[..., 3] > 0.5
rgb = C[..., :3].copy()
LUM = np.array([0.3, 0.59, 0.11], np.float32)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def median(a, r):
    stack = np.stack([np.roll(a, (dy, dx), (0, 1)) for dy in range(-r, r + 1) for dx in range(-r, r + 1)])
    return np.median(stack, 0)


# Flat paint: the median eats photo grain and fine shading but keeps the edges of the markings.
step = max(1, w // 1024)
for channel in range(3):
    for _ in range(2):
        rgb[..., channel] = median(rgb[..., channel], 2 * step)

lum = rgb @ LUM
if DARK is not None:
    dark = smooth(0.36, 0.22, lum)
    shade = np.clip(0.8 + lum * 1.2, 0.8, 1.15)
    rgb += (DARK[None, None].astype(np.float32) * shade[..., None] - rgb) * dark[..., None]
    lum = rgb @ LUM

# A few tones only, a touch warmer and richer.
levels = 6.0
tone = (np.floor(lum * levels) + smooth(0.3, 0.7, lum * levels % 1)) / levels
rgb *= (np.clip(tone + 0.04, 0, 1) / (lum + 1e-4))[..., None]
grey = (rgb @ LUM)[..., None]
rgb = grey + (rgb - grey) * 1.18
rgb *= np.array([1.05, 1.0, 0.93], np.float32)
rgb = np.clip(rgb, 0, 1) ** (1 / GAIN)  # GAIN > 1 lifts a model that came out duller than its picture

# Ink where one marking meets another.
flat = rgb @ LUM
gy = np.abs(np.roll(flat, 3 * step, 0) - np.roll(flat, -3 * step, 0))
gx = np.abs(np.roll(flat, 3 * step, 1) - np.roll(flat, -3 * step, 1))
inside = used.copy()
for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    inside &= np.roll(used, (4 * step * dy, 4 * step * dx), (0, 1))
edge = smooth(0.10, 0.24, np.hypot(gx, gy)) * inside
INK = np.array([0.23, 0.16, 0.12], np.float32)
rgb += (INK - rgb) * (edge * 0.9)[..., None]

# Brush strokes: long thin dabs of light and shade laid along the body.
at = P[..., :3][used].astype(np.float64)
span = np.ptp(at, 0)
long_axis = 0 if span[0] > span[1] else 1
size = np.array([0.022, 0.022, 0.016]) * span[2]
size[long_axis] = 0.17 * span[2]


def noise(q):
    base = np.floor(q).astype(np.int64)
    f = q - base
    f = f * f * (3 - 2 * f)
    total = np.zeros(len(q))
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                c = base + (dx, dy, dz)
                k = (c[:, 0] * 73856093) ^ (c[:, 1] * 19349663) ^ (c[:, 2] * 83492791)
                v = (((k * 2654435761) >> 7) & 0xFFFF) / 65535.0
                total += v * (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
    return total


n = noise(at / size)
# pushed to two sides so it reads as dabs, not fog
dab = smooth(0.62, 0.72, n) - smooth(0.38, 0.28, n)
painted = rgb[used]
painted *= (1 + 0.06 * dab)[:, None].astype(np.float32)
rgb[used] = painted

C[..., :3] = np.where(used[..., None], np.clip(rgb, 0, 1), C[..., :3])
img.pixels = C.ravel()
img.pack()
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB')
print('painted', int(used.sum()), 'inked', int((edge > 0.5).sum()))
