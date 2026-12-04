"""Still lineup render of several GLBs side by side (idle clip frame 10 when animated).
Blender -b --factory-startup -P lineup_still.py -- <out.png> <spacing> <cam_dist_factor> <glb> [<glb> ...]"""
import bpy, sys, math, os
from mathutils import Vector
args = sys.argv[sys.argv.index("--") + 1:]
OUT, SPACING, CAMF = args[0], float(args[1]), float(args[2])
files = args[3:]
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene
x = 0.0
allpts = []
for f in files:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    junk = [o for o in new if o.name.startswith("Icosphere") and o.parent is None]
    new = [o for o in new if o not in junk]
    for o in junk:
        bpy.data.objects.remove(o)
    arm = next((o for o in new if o.type == 'ARMATURE'), None)
    roots = [o for o in new if o.parent is None]
    if arm and arm.animation_data and "idle" in arm.animation_data.nla_tracks:
        ad = arm.animation_data
        for t in ad.nla_tracks:
            t.mute = True
        st = ad.nla_tracks["idle"].strips[0]; ad.action = st.action; ad.action_slot = st.action_slot
    if arm:
        arm.hide_render = True
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == 'MESH']
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    w = max(p.x for p in pts) - min(p.x for p in pts)
    cx = (max(p.x for p in pts) + min(p.x for p in pts)) / 2
    for r in roots:
        r.location.x += x + w / 2 - cx
    x += w + SPACING
sc.frame_set(10)
bpy.context.view_layer.update()
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
ctr = (lo + hi) / 2; size = (hi - lo)
import bmesh
me = bpy.data.meshes.new("G"); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=max(size.x, size.y) * 3); bm.to_mesh(me); bm.free()
g = bpy.data.objects.new("Ground", me); sc.collection.objects.link(g); g.location = (ctr.x, ctr.y, 0)
m = bpy.data.materials.new("Grey"); m.use_nodes = True
next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.32, 0.33, 0.34, 1)
me.materials.append(m)
wd = bpy.data.worlds.new("W"); wd.use_nodes = True; sc.world = wd
next(n for n in wd.node_tree.nodes if n.type == "BACKGROUND").inputs[0].default_value = (0.42, 0.43, 0.45, 1)
ld = bpy.data.lights.new("Sun", "SUN"); ld.energy = 3.0
s = bpy.data.objects.new("Sun", ld); sc.collection.objects.link(s); s.rotation_euler = (math.radians(50), 0, math.radians(30))
cd = bpy.data.cameras.new("Cam"); cd.lens = 50
cam = bpy.data.objects.new("Cam", cd); sc.collection.objects.link(cam)
dist = max(size.x * 0.95, size.z * 1.9) * CAMF
cam.location = ctr + Vector((0, -dist, size.z * 0.25))
cam.rotation_euler = (ctr - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.camera = cam
r = sc.render; r.engine = 'BLENDER_EEVEE'; r.resolution_x, r.resolution_y = 1920, 800
r.image_settings.file_format = 'PNG'; r.filepath = OUT
bpy.ops.render.render(write_still=True)
print("STILL_DONE", OUT)
