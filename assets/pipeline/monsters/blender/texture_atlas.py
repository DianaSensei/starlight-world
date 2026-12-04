"""
Hand-painted texture atlas for a skinned character GLB (headless bpy 5.3, no GPU needed).

    python blender/texture_atlas.py <in.glb> <out.glb> [--size 2048] [--render dir]

Unwraps the body mesh into one UV atlas, adds painted detail per material type (cloth weave, leather grain,
brushed metal, skin warmth, height gradient), bakes base colour, roughness, metallic and ambient occlusion,
merges them into one material and exports the mesh WITHOUT animations (clips are added afterwards by
`npm run new:character`). Skeleton, skin weights and node names are unchanged.
"""
import math
import os
import re
import sys

import bpy
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, dst = args[0], args[1]
SIZE = int(args[args.index('--size') + 1]) if '--size' in args else 2048
RENDER = args[args.index('--render') + 1] if '--render' in args else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
body = max(meshes, key=lambda o: len(o.data.polygons))
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')

if arm.animation_data:
    arm.animation_data_clear()

scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 24
scene.cycles.use_denoising = False


def classify(name):
    n = name.lower()
    if re.search(r'skin|hand|face|ear|nose', n): return 'skin'
    if re.search(r'eye', n): return 'eye'
    if re.search(r'boot|belt|strap|leather|quiver|pouch|bag|buckle', n): return 'leather'
    if re.search(r'armor|helmet|sleeve|pauld|shield|sword|metal|plate|crown|steel', n): return 'metal'
    if re.search(r'hair|brow|beard|plume|feather', n): return 'hair'
    return 'cloth'


def paint_nodes(mat, kind):
    """Adds painted variation to the material's base colour (in object space, so it does not need UVs)."""
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    base = bsdf.inputs['Base Color']
    link = base.links[0] if base.links else None
    src_color = link.from_socket if link else None
    base_rgb = tuple(base.default_value)
    coord = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    nt.links.new(coord.outputs['Object'], mapping.inputs['Vector'])
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Detail'].default_value = 6
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(mapping.outputs['Vector'], noise.inputs['Vector'])
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    amount, scale, lo, hi = {
        'cloth': (0.8, 150, 0.6, 1.0),
        'leather': (0.9, 70, 0.45, 1.0),
        'metal': (0.7, 220, 0.62, 1.0),
        'skin': (0.5, 25, 0.82, 1.0),
        'hair': (0.6, 90, 0.6, 1.0),
        'eye': (0.0, 10, 1.0, 1.0),
    }[kind]
    noise.inputs['Scale'].default_value = scale
    if kind == 'metal':
        mapping.inputs['Scale'].default_value = (1, 1, 14)  # brushed streaks
    ramp.color_ramp.elements[0].color = (lo, lo, lo, 1)
    ramp.color_ramp.elements[1].color = (hi, hi, hi, 1)
    mix.inputs['Factor'].default_value = amount
    if src_color is not None:
        nt.links.new(src_color, mix.inputs['A'])
    else:
        mix.inputs['A'].default_value = base_rgb
    nt.links.new(ramp.outputs['Color'], mix.inputs['B'])
    nt.links.new(mix.outputs['Result'], base)
    # Height gradient: slightly darker towards the feet like painted ambient shading.
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(coord.outputs['Object'], sep.inputs['Vector'])
    grad = nt.nodes.new('ShaderNodeMapRange')
    grad.inputs['From Min'].default_value = 0.0
    grad.inputs['From Max'].default_value = 1.1
    grad.inputs['To Min'].default_value = 0.82
    grad.inputs['To Max'].default_value = 1.0
    nt.links.new(sep.outputs['Z'], grad.inputs['Value'])
    mix2 = nt.nodes.new('ShaderNodeMix')
    mix2.data_type = 'RGBA'
    mix2.blend_type = 'MULTIPLY'
    mix2.inputs['Factor'].default_value = 1.0
    nt.links.new(mix.outputs['Result'], mix2.inputs['A'])
    nt.links.new(grad.outputs['Result'], mix2.inputs['B'])
    nt.links.new(mix2.outputs['Result'], base)


def setup_render():
    cam_data = bpy.data.cameras.new('cam')
    cam = bpy.data.objects.new('cam', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    target = bpy.data.objects.new('target', None)
    target.location = (0, 0, 0.55)
    scene.collection.objects.link(target)
    track = cam.constraints.new('TRACK_TO')
    track.target = target
    track.track_axis = 'TRACK_NEGATIVE_Z'
    track.up_axis = 'UP_Y'
    cam.location = (1.9, -2.7, 0.8)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.6, 0.66, 0.75, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    scene.world = world
    scene.render.resolution_x = scene.render.resolution_y = 700


def render(label, close=False):
    os.makedirs(RENDER, exist_ok=True)
    cam = scene.camera
    cam.location = (0.9, -1.25, 0.95) if close else (1.9, -2.7, 0.8)
    scene.camera.constraints[0].target.location = (0, 0, 0.85 if close else 0.55)
    scene.cycles.samples = 32
    scene.render.filepath = os.path.join(RENDER, f'{os.path.splitext(os.path.basename(dst))[0]}_{label}.png')
    bpy.ops.render.render(write_still=True)


if RENDER:
    setup_render()
    render('before')
    render('before_close', close=True)

kinds = {}
for slot in body.material_slots:
    kinds[slot.material.name] = classify(slot.material.name)
    paint_nodes(slot.material, kinds[slot.material.name])

# UV atlas.
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(89), island_margin=0.008, area_weight=0.9, correct_aspect=True, scale_to_bounds=False)
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(rotate=True, margin=0.006)
bpy.ops.object.mode_set(mode='OBJECT')


def new_image(name, color=(0, 0, 0, 1), srgb=False):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False, float_buffer=False)
    img.generated_color = color
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    return img


def bake(bake_type, image, prep=None, **kw):
    for slot in body.material_slots:
        nt = slot.material.node_tree
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = image
        nt.nodes.active = node
    if prep:
        prep()
    bpy.ops.object.bake(type=bake_type, margin=10, margin_type='EXTEND', use_clear=True, **kw)
    for slot in body.material_slots:
        nt = slot.material.node_tree
        for n in [n for n in nt.nodes if n.type == 'TEX_IMAGE' and n.image == image]:
            nt.nodes.remove(n)


def pixels(img):
    return np.array(img.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)


def basecolor_prep():
    # Metals have no diffuse colour, so the painted base colour is baked through an emission instead.
    for slot in body.material_slots:
        nt = slot.material.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        emit = nt.nodes.new('ShaderNodeEmission')
        link = bsdf.inputs['Base Color'].links[0]
        nt.links.new(link.from_socket, emit.inputs['Color'])
        nt.links.new(emit.outputs['Emission'], out.inputs['Surface'])


def restore_surface():
    for slot in body.material_slots:
        nt = slot.material.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        for n in [n for n in nt.nodes if n.type == 'EMISSION']:
            nt.nodes.remove(n)


albedo = new_image('albedo', srgb=True)
bake('EMIT', albedo, prep=basecolor_prep)
restore_surface()
ao = new_image('ao', (1, 1, 1, 1))
scene.cycles.samples = 48
bake('AO', ao)
scene.cycles.samples = 24
rough = new_image('rough')
bake('ROUGHNESS', rough)


def metallic_prep():
    for slot in body.material_slots:
        nt = slot.material.node_tree
        bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        emit = nt.nodes.new('ShaderNodeEmission')
        m = bsdf.inputs['Metallic'].default_value
        emit.inputs['Color'].default_value = (m, m, m, 1)
        nt.links.new(emit.outputs['Emission'], out.inputs['Surface'])


metal = new_image('metal')
bake('EMIT', metal, prep=metallic_prep)

a = pixels(albedo)
o = pixels(ao)
r = pixels(rough)
m = pixels(metal)
# Painted shading: albedo times ambient occlusion (soft, so colours stay bright).
shade = 0.45 + 0.55 * o[..., :1]
a_final = a.copy()
a_final[..., :3] = np.clip(a[..., :3] * shade, 0, 1)
mr = np.zeros_like(a)
mr[..., 0] = 1.0
mr[..., 1] = r[..., 0]
mr[..., 2] = m[..., 0]
mr[..., 3] = 1.0

base_dir = os.path.dirname(os.path.abspath(dst))
tmp = os.path.join(base_dir, 'tex')
os.makedirs(tmp, exist_ok=True)
name = os.path.splitext(os.path.basename(dst))[0]


def save(arr, label, linear_data=False):
    img = bpy.data.images.new(label, SIZE, SIZE, alpha=False)

    if linear_data:
        img.colorspace_settings.name = 'Non-Color'

    img.pixels = arr.reshape(-1).tolist()
    img.filepath_raw = os.path.join(tmp, f'{label}.png')
    img.file_format = 'PNG'
    img.save()
    return img


# The baked albedo is sRGB-encoded in pixels(); store the bytes untouched, then reload with the right colour space.
save(a_final, f'{name}_albedo', linear_data=True)
save(mr, f'{name}_mr', linear_data=True)
img_albedo = bpy.data.images.load(os.path.join(tmp, f'{name}_albedo.png'))
img_albedo.colorspace_settings.name = 'sRGB'
img_mr = bpy.data.images.load(os.path.join(tmp, f'{name}_mr.png'))
img_mr.colorspace_settings.name = 'Non-Color'
img_albedo.pack()
img_mr.pack()

# One material for the whole body.
atlas = bpy.data.materials.new(f'{name}_atlas')
atlas.use_nodes = True
nt = atlas.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
tex_a = nt.nodes.new('ShaderNodeTexImage')
tex_a.image = img_albedo
tex_m = nt.nodes.new('ShaderNodeTexImage')
tex_m.image = img_mr
sep = nt.nodes.new('ShaderNodeSeparateColor')
nt.links.new(tex_a.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(tex_m.outputs['Color'], sep.inputs['Color'])
nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

body.data.materials.clear()
body.data.materials.append(atlas)

if RENDER:
    render('after')
    render('after_close', close=True)

bpy.ops.object.select_all(action='DESELECT')
for o in [body, arm]:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_animations=False, export_skins=True, export_image_format='JPEG', export_jpeg_quality=92, export_apply=False)
print('wrote', dst, 'kinds', kinds)
