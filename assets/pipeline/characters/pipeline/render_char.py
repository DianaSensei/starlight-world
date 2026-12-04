"""Render review clips of one character GLB (all clips, or the ones listed), camera framed to the model.
Blender -b --factory-startup -P render_char.py -- <in.glb> <outdir> [clip ...]"""
import bpy, sys, math, os
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
GLB, OUTDIR = args[0], args[1]
want = args[2:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
for o in list(bpy.data.objects):
    if o.name.startswith("Icosphere") and o.parent is None:
        bpy.data.objects.remove(o)
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
arm.hide_render = True
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
size = max((hi - lo).length, 0.3)
ctr = (lo + hi) / 2

import bmesh
me = bpy.data.meshes.new("G"); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=size * 6); bm.to_mesh(me); bm.free()
g = bpy.data.objects.new("Ground", me); sc.collection.objects.link(g)
m = bpy.data.materials.new("Grey"); m.use_nodes = True
b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); b.inputs["Base Color"].default_value = (0.32, 0.33, 0.34, 1)
me.materials.append(m)
w = bpy.data.worlds.new("W"); w.use_nodes = True; sc.world = w
next(n for n in w.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.42, 0.43, 0.45, 1)
ld = bpy.data.lights.new("Sun", "SUN"); ld.energy = 3.0
s = bpy.data.objects.new("Sun", ld); sc.collection.objects.link(s); s.rotation_euler = (math.radians(50), 0, math.radians(35))
cd = bpy.data.cameras.new("Cam"); cd.lens = 50
cam = bpy.data.objects.new("Cam", cd); sc.collection.objects.link(cam)
d = Vector((0.55, -1.0, 0.35)).normalized()
cam.location = ctr + d * size * 1.9
cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.camera = cam
r = sc.render
r.engine = 'BLENDER_EEVEE'
r.resolution_x, r.resolution_y = 960, 960
r.fps = 24
r.image_settings.media_type = 'VIDEO'; r.image_settings.file_format = 'FFMPEG'
r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = 'HIGH'; r.ffmpeg.audio_codec = 'NONE'
sc.eevee.taa_render_samples = 16
ad = arm.animation_data
clips = [t.name for t in ad.nla_tracks]
for c in (want or clips):
    st = ad.nla_tracks[c].strips[0]
    for t in ad.nla_tracks:
        t.mute = True
    ad.action = st.action; ad.action_slot = st.action_slot
    f0, f1 = st.action.frame_range
    n = max(1, int(round(f1 - f0)))
    loops = 1 if n > 60 else 2
    for fc in st.action.layers[0].strips[0].channelbag(ad.action_slot).fcurves:
        fc.modifiers.new('CYCLES')
    sc.frame_start = int(f0); sc.frame_end = int(f0) + n * loops - 1
    r.filepath = os.path.join(OUTDIR, f"{os.path.splitext(os.path.basename(GLB))[0]}_{c}_")
    bpy.ops.render.render(animation=True)
print("RENDER_DONE", clips)
