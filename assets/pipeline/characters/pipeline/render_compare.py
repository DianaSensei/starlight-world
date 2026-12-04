"""Render review videos headless.
  compare: Blender -b --factory-startup -P render_compare.py -- compare <Name> <outdir> clip1 clip2 ...
           (original on the left, polished on the right)
  lineup:  Blender -b --factory-startup -P render_compare.py -- lineup <outdir> clip
"""
import bpy, sys, math, os
from mathutils import Vector

SRC = os.environ["SRC_DIR"]  # folder with the merged NPC manifest
NEW = os.environ["NEW_DIR"]
NAMES = ["Adventurer", "Alchemist", "Archer", "Dwarf", "Elf", "Healer", "Innkeeper", "Knight", "Mage", "Merchant", "Rogue", "VillageGuard"]
args = sys.argv[sys.argv.index("--") + 1:]

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene


def imp(path, x):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    arm = None
    for o in new:
        if o.name.startswith("Icosphere") and o.parent is None:
            bpy.data.objects.remove(o)
        elif o.type == 'ARMATURE':
            arm = o
    arm.location.x = x
    arm.hide_render = True
    return arm


def set_clip(arm, clip):
    ad = arm.animation_data
    st = ad.nla_tracks[clip].strips[0]
    for t in ad.nla_tracks:
        t.mute = True
    ad.action = st.action
    ad.action_slot = st.action_slot
    return st.action.frame_range


def stage(cam_loc, target, lens=50):
    import bmesh
    me = bpy.data.meshes.new("G"); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30); bm.to_mesh(me); bm.free()
    g = bpy.data.objects.new("Ground", me); sc.collection.objects.link(g)
    m = bpy.data.materials.new("Grey"); m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (0.32, 0.33, 0.34, 1); bsdf.inputs["Roughness"].default_value = 0.9
    me.materials.append(m)
    w = bpy.data.worlds.new("W"); w.use_nodes = True; sc.world = w
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND"); bg.inputs[0].default_value = (0.42, 0.43, 0.45, 1)
    ld = bpy.data.lights.new("Sun", "SUN"); ld.energy = 3.0
    s = bpy.data.objects.new("Sun", ld); sc.collection.objects.link(s); s.rotation_euler = (math.radians(50), 0, math.radians(35))
    cd = bpy.data.cameras.new("Cam"); cd.lens = lens
    cam = bpy.data.objects.new("Cam", cd); sc.collection.objects.link(cam)
    cam.location = cam_loc
    cam.rotation_euler = (Vector(target) - Vector(cam_loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    r = sc.render
    try:
        r.engine = 'BLENDER_EEVEE'
    except TypeError:
        r.engine = 'BLENDER_EEVEE_NEXT'
    r.resolution_x, r.resolution_y, r.resolution_percentage = 1280, 720, 100
    r.fps = 24
    r.image_settings.media_type = 'VIDEO'
    r.image_settings.file_format = 'FFMPEG'
    r.ffmpeg.format = 'MPEG4'; r.ffmpeg.codec = 'H264'; r.ffmpeg.constant_rate_factor = 'HIGH'; r.ffmpeg.audio_codec = 'NONE'
    sc.eevee.taa_render_samples = 16


def render(arms, clip, path, loops=3):
    have = [a for a in arms if clip in a.animation_data.nla_tracks]
    for a in arms:
        if a not in have:
            set_clip(a, "idle")      # original has no such clip: keep it idling for scale reference
    rng = [set_clip(a, clip) for a in have]
    arms = have + [a for a in arms if a not in have]
    n = max(1, int(round(max(r[1] - r[0] for r in rng))))
    # repeat short loops so the video is long enough to read; NLA-free: wrap frames with a handler
    if n > 40:
        loops = 1
    total = n * loops
    sc.frame_start = 0; sc.frame_end = total - 1

    def wrap(scene, depsgraph=None):
        pass
    for a in arms:
        act = a.animation_data.action
        for fc in act.layers[0].strips[0].channelbag(a.animation_data.action_slot).fcurves:
            if not any(m.type == 'CYCLES' for m in fc.modifiers):
                fc.modifiers.new('CYCLES')
    sc.render.filepath = path
    bpy.ops.render.render(animation=True)
    for a in arms:
        act = a.animation_data.action
        for fc in act.layers[0].strips[0].channelbag(a.animation_data.action_slot).fcurves:
            for m in list(fc.modifiers):
                if m.type == 'CYCLES':
                    fc.modifiers.remove(m)


mode = args[0]
if mode == "compare":
    name, outdir, clips = args[1], args[2], args[3:]
    a0 = imp(f"{SRC}/{name}.glb", -0.55)
    a1 = imp(f"{NEW}/{name}.glb", 0.55)
    stage((2.6, -4.4, 1.3), (0, 0, 0.82))
    for c in clips:
        render([a0, a1], c, os.path.join(outdir, f"{name}_{c}_"), loops=1 if c in ("idle", "swordSlash") else 3)
elif mode == "lineup":
    outdir, clip = args[1], args[2]
    arms = [imp(f"{NEW}/{n}.glb", (i - 5.5) * 1.0) for i, n in enumerate(NAMES)]
    stage((0, -15.5, 2.2), (0, 0, 0.8), lens=42)
    render(arms, clip, os.path.join(outdir, f"lineup_{clip}_"), loops=1 if clip == "idle" else 3)
print("RENDER_DONE")
