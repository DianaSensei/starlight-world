"""
Fuses the primitive parts of a character into continuous organic surfaces (headless bpy 5.3).

    python blender/organic_remesh.py <in.glb> <out.glb> [--render dir]

Per material: separate the parts, voxel-remesh them into one seamless surface, smooth, then join everything
again and copy the skin weights from the original mesh (nearest surface). Materials, skeleton and node names
are kept; clips are added afterwards by `npm run new:character`.
"""
import math
import os
import re
import sys

import bpy

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
src, dst = args[0], args[1]
RENDER = args[args.index('--render') + 1] if '--render' in args else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
for action in list(bpy.data.actions):
    bpy.data.actions.remove(action)

scene = bpy.context.scene
body = max([o for o in scene.objects if o.type == 'MESH'], key=lambda o: len(o.data.polygons))
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
if arm.animation_data:
    arm.animation_data_clear()

scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.use_denoising = False


def setup_render():
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    scene.collection.objects.link(cam)
    scene.camera = cam
    target = bpy.data.objects.new('target', None)
    scene.collection.objects.link(target)
    track = cam.constraints.new('TRACK_TO')
    track.target = target
    track.track_axis = 'TRACK_NEGATIVE_Z'
    track.up_axis = 'UP_Y'
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.6, 0.66, 0.75, 1)
    scene.world = world
    scene.render.resolution_x = scene.render.resolution_y = 700


def render(label, close):
    os.makedirs(RENDER, exist_ok=True)
    cam = scene.camera
    cam.location = (0.9, -1.25, 0.95) if close else (1.9, -2.7, 0.8)
    cam.constraints[0].target.location = (0, 0, 0.85 if close else 0.55)
    scene.cycles.samples = 24
    scene.render.filepath = os.path.join(RENDER, f'{os.path.splitext(os.path.basename(dst))[0]}_{label}.png')
    bpy.ops.render.render(write_still=True)


if RENDER:
    setup_render()
    render('before', True)

# Keep the original for weight transfer.
original = body.copy()
original.data = body.data.copy()
original.name = 'original'
scene.collection.objects.link(original)
original.hide_render = True
original.hide_set(True)

bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.separate(type='MATERIAL')
bpy.ops.object.mode_set(mode='OBJECT')
parts = [o for o in scene.objects if o.type == 'MESH' and o.name != 'original']

# Organic groups fuse with a coarse voxel; armour and cloth keep their edges with a finer one.
VOXEL = {'skin': 0.011, 'hair': 0.011, 'cloth': 0.012, 'metal': 0.008, 'leather': 0.008}
done = []
for part in parts:
    name = part.active_material.name.lower() if part.active_material else ''
    if re.search(r'eye|mouth|buckle|shine', name):
        done.append(part)
        continue
    kind = 'skin' if re.search(r'skin|hand', name) else 'hair' if re.search(r'hair|plume', name) else 'metal' if re.search(r'sleeve|steel|armor', name) else 'leather' if re.search(r'belt|boot', name) else 'cloth'
    bpy.context.view_layer.objects.active = part
    part.select_set(True)
    for m in list(part.modifiers):
        part.modifiers.remove(m)
    rem = part.modifiers.new('remesh', 'REMESH')
    rem.mode = 'VOXEL'
    rem.voxel_size = VOXEL[kind]
    rem.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier='remesh')
    sm = part.modifiers.new('smooth', 'CORRECTIVE_SMOOTH')
    sm.iterations = 10 if kind in ('skin', 'hair') else 5
    sm.factor = 0.9 if kind in ('skin', 'hair') else 0.5
    bpy.ops.object.modifier_apply(modifier='smooth')
    bpy.ops.object.shade_smooth()
    done.append(part)
    part.select_set(False)

bpy.ops.object.select_all(action='DESELECT')
for part in done:
    part.select_set(True)
bpy.context.view_layer.objects.active = done[0]
bpy.ops.object.join()
fused = bpy.context.view_layer.objects.active
fused.name = body.name

# Skin weights from the original mesh.
for vg in list(fused.vertex_groups):
    fused.vertex_groups.remove(vg)
dt = fused.modifiers.new('weights', 'DATA_TRANSFER')
dt.object = original
dt.use_vert_data = True
dt.data_types_verts = {'VGROUP_WEIGHTS'}
dt.vert_mapping = 'POLYINTERP_NEAREST'
dt.layers_vgroup_select_src = 'ALL'
dt.layers_vgroup_select_dst = 'NAME'
bpy.context.view_layer.objects.active = fused
bpy.ops.object.modifier_apply(modifier='weights')
am = fused.modifiers.new('Armature', 'ARMATURE')
am.object = arm
fused.parent = arm
fused.matrix_parent_inverse = arm.matrix_world.inverted()

bpy.data.objects.remove(original, do_unlink=True)

if RENDER:
    render('after', True)
    render('after_far', False)

bpy.ops.object.select_all(action='DESELECT')
for o in (fused, arm):
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_animations=False, export_skins=True, export_apply=False)
print('wrote', dst, 'vertices', len(fused.data.vertices), 'material slots', len(fused.material_slots))
