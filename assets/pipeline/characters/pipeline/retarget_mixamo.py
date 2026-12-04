"""Replace clips of a fantasy NPC GLB with Mixamo mocap, retargeted by bone name.

Blender -b --factory-startup -P retarget_mixamo.py -- <in.glb> <out.glb> <mocap_dir> <report.json>
Mocap files are named  <clip>__<anything>.fbx  (e.g. walk__Male_Standard_Walk.fbx).
Cape/skirt dynamics (B) and joint skin smoothing (C) from polish_npc.py are applied afterwards.
Input files are only read.
"""
import bpy, sys, os, math, json, glob
from mathutils import Vector, Quaternion, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
SRC_GLB, DST_GLB, MOCAP_DIR, REPORT = args[:4]
HERE = os.path.dirname(os.path.abspath(__file__))
POLISH = os.path.join(HERE, "..", "charkit", "rig_tools.py")
lib = {"__name__": "polish_lib"}
exec(open(POLISH).read(), lib)

FPS_T = 24.0
LOOPING = {"idle", "walk", "slowWalk", "run", "sprint", "combatIdle", "sitIdle", "block", "bow", "npcCarryWalk", "npcCarryIdle"}
LOCOMOTION = {"walk", "slowWalk", "run", "sprint"}
PREFIX = "mixamorig:"
ARM_SPACE_DEG = 6.0   # push upper arms out a little: chibi torsos are wider than the mocap actor


def rot(m):
    return m.to_3x3().normalized().to_quaternion()


# ---------------- target
arm, body = lib["load"](SRC_GLB)
TB = arm.data.bones
TP = arm.pose.bones
tgt_rest_world = {b.name: rot(arm.matrix_world @ b.matrix_local) for b in TB}
tgt_hips_h = (arm.matrix_world @ TB["Hips"].head_local).z
sc = bpy.context.scene


def load_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    src = next(o for o in new if o.type == 'ARMATURE')
    for o in new:
        if o is not src:
            bpy.data.objects.remove(o)
    return src


def retarget(src, clip):
    act = src.animation_data.action
    f0, f1 = [int(round(v)) for v in act.frame_range]
    SB = src.data.bones
    SP = src.pose.bones
    names = [b.name for b in TB if (PREFIX + b.name) in SB]
    # rest data
    src_rest_world = {n: rot(src.matrix_world @ SB[PREFIX + n].matrix_local) for n in names}
    def dir_world(obj, bone):
        v = (obj.matrix_world.to_3x3() @ (bone.tail_local - bone.head_local))
        return v.normalized()
    A = {}
    for n in names:
        ds = dir_world(src, SB[PREFIX + n]); dt = dir_world(arm, TB[n])
        A[n] = ds.rotation_difference(dt)   # rotates source rest direction onto target rest direction
    src_rest_hp = src.matrix_world @ SB[PREFIX + "Hips"].head_local
    src_hips_h = src_rest_hp.z
    scale = tgt_hips_h / src_hips_h
    # sample source
    frames = list(range(f0, f1 + 1))
    samples = []
    for f in frames:
        sc.frame_set(f)
        W = {n: rot(src.matrix_world @ SP[PREFIX + n].matrix) for n in names}
        hp = src.matrix_world @ SP[PREFIX + "Hips"].head
        samples.append((W, hp.copy()))
    # loop / root motion
    first, last = samples[0], samples[-1]
    pose_err = max(math.degrees(first[0][n].rotation_difference(last[0][n]).angle) for n in names if n in ("Hips", "LeftUpLeg", "RightUpLeg", "LeftArm", "Spine2"))
    is_loop = clip in LOOPING
    drop_last = is_loop and pose_err < 8.0     # Mixamo cycles repeat the first pose at the end
    disp = (last[1] - first[1])
    n_int = len(frames) - 1
    dur_src = n_int / 30.0
    speed = Vector((disp.x, disp.y, 0)).length * scale / dur_src if clip in LOCOMOTION else 0.0
    # target hips rest position
    hips_rest = (arm.matrix_world @ TB["Hips"].head_local)
    out_times = []
    world_rot = {n: [] for n in names}
    hips_pos = []
    for i, (W, hp) in enumerate(samples):
        if drop_last and i == len(samples) - 1:
            break
        u = i / n_int
        rel = hp - first[1]
        if is_loop:
            rel = rel - disp * u          # in place: remove the travel, keep the bounce and sway
        p = (first[1] - src_rest_hp + rel) * scale
        if is_loop:
            p.x = rel.x * scale; p.y = rel.y * scale   # no constant horizontal offset for cycles
        hips_pos.append(hips_rest + p)
        for n in names:
            # world delta from source rest, applied to the target bone aligned to the source rest direction
            R = W[n] @ src_rest_world[n].inverted() @ A[n].inverted() @ tgt_rest_world[n]
            world_rot[n].append(R)
        out_times.append(i * FPS_T / 30.0)
    # convert to local basis, parents first
    order = [b.name for b in TB]   # bones are stored parents-first
    st = arm.animation_data.nla_tracks[clip].strips[0]
    actT = st.action
    from bpy_extras import anim_utils
    cb = anim_utils.action_get_channelbag_for_slot(actT, st.action_slot)
    for fc in list(cb.fcurves):
        cb.fcurves.remove(fc)
    pose_world = []   # per sample dict of new world matrices
    for k in range(len(out_times)):
        Wm = {}
        for bn in order:
            b = TB[bn]
            parent_m = Wm[b.parent.name] if b.parent else arm.matrix_world.copy()
            restrel = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local
            if bn in world_rot:
                q = world_rot[bn][k]
                if ARM_SPACE_DEG and bn in ("LeftArm", "RightArm"):
                    side = 1 if bn.startswith("Left") else -1
                    q = Quaternion((0, 1, 0), math.radians(ARM_SPACE_DEG) * side) @ q   # abduct away from torso
                head = (parent_m @ restrel).translation
                if bn == "Hips":
                    head = hips_pos[k]
                Wm[bn] = Matrix.Translation(head) @ q.to_matrix().to_4x4()
            else:
                Wm[bn] = parent_m @ restrel      # unmapped bones stay at rest relative to parent
        pose_world.append(Wm)
    def write(bn, path, idx_count, values):
        for i in range(idx_count):
            c = cb.fcurves.new(path, index=i, group_name=bn)
            c.keyframe_points.add(len(out_times))
            for k, t in enumerate(out_times):
                kp = c.keyframe_points[k]; kp.co = (t, values[k][i]); kp.interpolation = 'LINEAR'
            c.update()
    for bn in order:
        b = TB[bn]
        if bn not in world_rot and bn != "Root":
            continue
        qs, locs = [], []
        prev = None
        for k in range(len(out_times)):
            Wm = pose_world[k]
            parent_m = Wm[b.parent.name] if b.parent else arm.matrix_world.copy()
            restrel = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local
            basis = (parent_m @ restrel).inverted() @ Wm[bn]
            q = basis.to_quaternion().normalized()
            if prev is not None and prev.dot(q) < 0:
                q = -q
            prev = q
            qs.append(q); locs.append(basis.translation.copy())
        write(bn, f'pose.bones["{bn}"].rotation_quaternion', 4, qs)
        if bn == "Hips":
            write(bn, f'pose.bones["{bn}"].location', 3, locs)
    # loop: last key = first key at the full duration so it closes cleanly
    dur_frames = (n_int if drop_last else n_int) * FPS_T / 30.0
    if drop_last:
        for fc in cb.fcurves:
            v0 = fc.keyframe_points[0].co[1]
            fc.keyframe_points.add(1)
            fc.keyframe_points[-1].co = (dur_frames, v0)
            fc.keyframe_points[-1].interpolation = 'LINEAR'
            fc.update()
    # keep the strip/action range in sync
    actT.frame_range  # touch
    return {"frames_src": len(frames), "duration_s": round(dur_frames / FPS_T, 4), "loop_closed": drop_last,
            "loop_pose_err_deg": round(pose_err, 1), "ground_speed": round(speed, 3), "hip_scale": round(scale, 3),
            "mapped_bones": len(names)}


report = {"clips": {}}
# weapon class from the manifest loadout: sword (default set), staff, bow -> mocap/classes/<class>/ overrides
char = os.path.splitext(os.path.basename(SRC_GLB))[0]
wclass = "sword"
try:
    man = json.load(open(os.path.join(os.path.dirname(SRC_GLB), "manifest.json")))
    for c in man["characters"]:
        if c["name"] == char:
            for it in c.get("loadout", []):
                if it["slot"] == "mainHand":
                    wclass = it["item"]
except Exception as e:
    print("manifest read failed", e)
report["weapon_class"] = wclass
by_clip = {}
EXTRA_DIRS = [d for d in os.environ.get("EXTRA_MOCAP", "").split(",") if d]
for path in sorted(glob.glob(os.path.join(MOCAP_DIR, "*.fbx"))) + [q for d in EXTRA_DIRS for q in sorted(glob.glob(os.path.join(d, "*.fbx")))]:
    by_clip[os.path.basename(path).split("__")[0]] = path
for path in sorted(glob.glob(os.path.join(MOCAP_DIR, "classes", wclass, "*.fbx"))):
    by_clip[os.path.basename(path).split("__")[0]] = path
report["sources"] = {k: os.path.basename(os.path.dirname(v)) + "/" + os.path.basename(v) for k, v in by_clip.items()}
for clip, path in sorted(by_clip.items()):
    if clip not in arm.animation_data.nla_tracks:
        # new clip (skills etc.): create an empty slotted action on its own NLA track
        act_new = bpy.data.actions.new(clip)
        slot = act_new.slots.new(id_type='OBJECT', name=arm.name)
        layer = act_new.layers.new("Layer")
        kstrip = layer.strips.new(type='KEYFRAME')
        kstrip.channelbag(slot, ensure=True)
        trk = arm.animation_data.nla_tracks.new()
        trk.name = clip
        nst = trk.strips.new(clip, 0, act_new)
        nst.action_slot = slot
        report.setdefault("new_clips", []).append(clip)
    src = load_fbx(path)
    sc.render.fps = 30
    try:
        report["clips"][clip] = retarget(src, clip)
        if clip in LOCOMOTION:
            lib["GROUND_SPEED"][clip] = report["clips"][clip]["ground_speed"]
    finally:
        sc.render.fps = 24; sc.render.fps_base = 1.0
        bpy.data.objects.remove(src)

report["B"] = len(lib["apply_dynamics"](arm))
report["C"] = lib["smooth_weights"](arm, body)
lib["export"](arm, body, DST_GLB)
json.dump(report, open(REPORT, "w"), indent=1)
print("RETARGET_REPORT " + json.dumps(report))
