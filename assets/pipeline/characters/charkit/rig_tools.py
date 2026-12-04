"""Polish a fantasy NPC GLB: stronger secondary motion (A), cape/skirt dynamics (B), smoother joint skin (C).

Headless:  Blender -b --factory-startup -P polish_npc.py -- <in.glb> <out.glb>
Live:      exec(open(path).read(), {"__name__": "polish_lib"}) then call the functions yourself.
Never writes to the input file.
"""
import bpy, sys, math, json
from mathutils import Vector, Quaternion, Matrix
from bpy_extras import anim_utils

FPS = 24.0
GROUND_SPEED = {"walk": 1.116, "slowWalk": 0.62, "run": 2.904, "sprint": 4.63}
FWD = Vector((0, -1, 0)); UP = Vector((0, 0, 1)); X = Vector((1, 0, 0)); Yw = Vector((0, 1, 0)); TAU = 2 * math.pi


# ---------------------------------------------------------------- helpers
def channelbag(arm, clip):
    st = arm.animation_data.nla_tracks[clip].strips[0]
    return st, st.action, anim_utils.action_get_channelbag_for_slot(st.action, st.action_slot)


def sample_times(act):
    f0, f1 = act.frame_range
    T = f1 - f0
    N = max(2, int(math.ceil(T * 2)))
    return f0, f1, [f0 + T * k / N for k in range(N + 1)]


def read_quats(cb, bone, times):
    cs = [cb.fcurves.find(f'pose.bones["{bone}"].rotation_quaternion', index=i) for i in range(4)]
    return [Quaternion([c.evaluate(t) if c else (1.0 if i == 0 else 0.0) for i, c in enumerate(cs)]).normalized() for t in times]


def write_quats(cb, bone, times, quats):
    prev = None
    fixed = []
    for qq in quats:
        qq = qq.normalized()
        if prev is not None and prev.dot(qq) < 0:
            qq = -qq
        prev = qq
        fixed.append(qq)
    dp = f'pose.bones["{bone}"].rotation_quaternion'
    for i in range(4):
        c = cb.fcurves.find(dp, index=i) or cb.fcurves.new(dp, index=i, group_name=bone)
        c.keyframe_points.clear()
        c.keyframe_points.add(len(times))
        for k, t in enumerate(times):
            kp = c.keyframe_points[k]
            kp.co = (t, fixed[k][i])
            kp.interpolation = 'LINEAR'
        c.update()


def set_clip(arm, clip):
    ad = arm.animation_data
    st = ad.nla_tracks[clip].strips[0]
    for t in ad.nla_tracks:
        t.mute = True
    ad.action = st.action
    ad.action_slot = st.action_slot


# ---------------------------------------------------------------- A: secondary motion
def apply_secondary(arm, strength=1.0):
    B = arm.data.bones
    have = set(B.keys())

    def bdir(n): b = B[n]; return (b.tail_local - b.head_local).normalized()
    def to_local(n, a): return (B[n].matrix_local.to_3x3().inverted() @ a).normalized()
    def side(n): return 1 if n.startswith("Left") else -1
    def curl_axis(n): return to_local(n, bdir(n).cross(Vector((-0.766 * side(n), 0, -0.643))).normalized())
    def flex_axis(n): return to_local(n, bdir(n).cross(FWD).normalized())
    def lift_axis(n): return to_local(n, bdir(n).cross(UP).normalized())
    xaxis = lambda n: to_local(n, X)
    yaxis = lambda n: to_local(n, Yw)
    def q(a, deg): return Quaternion(a, math.radians(deg * strength))
    def fwd_swing(ctx, a):
        d = B[a].matrix_local.to_3x3() @ (ctx[a] @ Vector((0, 1, 0)))
        return math.degrees(math.asin(max(-1, min(1, -d.y))))
    def hips_twist(ctx): h = ctx["Hips"]; return math.degrees(2 * math.atan2(h.y, h.w))

    CL = {}
    def add(clip, n, fn):
        if n in have:
            CL.setdefault(clip, []).append((n, fn))
    def sinf(clip, n, ax, amp, ph=0, base=0, cyc=1):
        add(clip, n, lambda u, c, n=n, ax=ax, amp=amp, ph=ph, base=base, cyc=cyc: q(ax(n), base + amp * math.sin(TAU * cyc * u + ph)))

    # idle: breathing, shoulder lift, arm/hand/finger sway, head nod + tilt
    for n, a, ph in [("Spine", 2.0, 0), ("Spine1", 2.0, 0), ("Spine2", 2.2, 0.3)]:
        sinf("idle", n, xaxis, a, ph)
    sinf("idle", "Spine1", yaxis, 1.5, 1.2)
    sinf("idle", "Neck", xaxis, 3.0, 0.6)
    sinf("idle", "Head", yaxis, 2.5, 2.0)
    sinf("idle", "LeftShoulder", lift_axis, 2.0, 0.3); sinf("idle", "RightShoulder", lift_axis, 2.0, 0.3)
    sinf("idle", "LeftArm", flex_axis, 5.0, 0.0); sinf("idle", "RightArm", flex_axis, 5.0, 1.1)
    sinf("idle", "LeftForeArm", flex_axis, 6, 0.5, 6); sinf("idle", "RightForeArm", flex_axis, 6, 1.6, 6)
    sinf("idle", "LeftHand", curl_axis, 5, 0.9); sinf("idle", "RightHand", curl_axis, 3, 2.0)
    for i, f in enumerate(["Index", "Middle", "Ring", "Pinky"]):
        for j in (1, 2, 3):
            sinf("idle", f"LeftHand{f}{j}", curl_axis, 7, 1.0 + 0.5 * i)
            sinf("idle", f"RightHand{f}{j}", curl_axis, 3, 2.0 + 0.4 * i)

    # locomotion: elbow pump, wrist follow, clavicle swing, chest counter-rotation, head stays forward
    loco = [  # clip, elbow base, elbow gain, wrist gain, clavicle gain, spine1 counter, spine2 counter, lean, finger gain
        ("slowWalk", 6, 0.6, 0.3, 0.2, 0.7, 0.3, 2, 0.15),
        ("walk", 10, 0.8, 0.35, 0.25, 0.9, 0.4, 3, 0.2),
        ("run", 0, 0.4, 0.3, 0.3, 1.0, 0.4, 0, 0.0),
        ("sprint", 0, 0.35, 0.3, 0.3, 1.1, 0.4, 0, 0.0),
    ]
    for clip, base, gain, wrist, clav, c1, c2, lean, fing in loco:
        for s in ["Left", "Right"]:
            add(clip, f"{s}ForeArm", lambda u, c, s=s, base=base, gain=gain: q(flex_axis(f"{s}ForeArm"), base + gain * max(0, fwd_swing(c, f"{s}Arm"))))
            add(clip, f"{s}Hand", lambda u, c, s=s, wrist=wrist: q(curl_axis(f"{s}Hand"), wrist * fwd_swing(c, f"{s}Arm")))
            add(clip, f"{s}Shoulder", lambda u, c, s=s, clav=clav: q(flex_axis(f"{s}Shoulder"), clav * fwd_swing(c, f"{s}Arm")))
            if fing and s == "Left":
                for f in ["Index", "Middle", "Ring", "Pinky"]:
                    for j in (1, 2, 3):
                        add(clip, f"LeftHand{f}{j}", lambda u, c, n=f"LeftHand{f}{j}", fing=fing: q(curl_axis(n), fing * fwd_swing(c, "LeftArm")))
        add(clip, "Spine1", lambda u, c, c1=c1: Quaternion((0, 1, 0), math.radians(-c1 * strength * hips_twist(c))))
        add(clip, "Spine2", lambda u, c, c2=c2: Quaternion((0, 1, 0), math.radians(-c2 * strength * hips_twist(c))))
        add(clip, "Neck", lambda u, c, c1=c1, c2=c2: Quaternion((0, 1, 0), math.radians((c1 + c2 - 1.0) * strength * hips_twist(c))))
        if lean:
            add(clip, "Spine", lambda u, c, lean=lean: q(xaxis("Spine"), lean))

    out = {}
    for clip, lst in CL.items():
        if clip not in arm.animation_data.nla_tracks:
            continue
        st, act, cb = channelbag(arm, clip)
        f0, f1, times = sample_times(act)
        T = f1 - f0
        bones = {n for n, _ in lst} | {"Hips", "LeftArm", "RightArm"}
        orig = {n: read_quats(cb, n, times) for n in bones}
        per = {}
        for n, fn in lst:
            per.setdefault(n, []).append(fn)
        for n, fns in per.items():
            res = []
            for k, t in enumerate(times):
                ctx = {m: orig[m][k] for m in orig}
                qq = orig[n][k].copy()
                for fn in fns:
                    qq = qq @ fn((t - f0) / T, ctx)
                res.append(qq)
            write_quats(cb, n, times, res)
        out[clip] = len(per)
    return out


# ---------------------------------------------------------------- B: cape / skirt dynamics
CHAINS = {
    "cape": (["Cape1", "Cape2", "Cape3"], dict(k=140.0, c=6.0, drag=0.6, max_deg=55, flut=(1.2, 3.0), lat=0.35)),
    "skirtFront": (["SkirtFront1", "SkirtFront2"], dict(k=220.0, c=9.0, drag=0.8, max_deg=40, leg="front", flut=(1.0, 2.0))),
    "skirtBack": (["SkirtBack1", "SkirtBack2"], dict(k=200.0, c=8.0, drag=1.2, max_deg=45, leg="back", flut=(1.5, 2.5))),
    "skirtLeft": (["SkirtLeft1", "SkirtLeft2"], dict(k=220.0, c=9.0, drag=0.8, max_deg=35, flut=(1.0, 1.5))),
    "skirtRight": (["SkirtRight1", "SkirtRight2"], dict(k=220.0, c=9.0, drag=0.8, max_deg=35, flut=(1.0, 1.5))),
}


def _is_loop(cb, arm, act):
    f0, f1 = act.frame_range
    for n in ("Hips", "LeftUpLeg", "LeftArm", "Spine2"):
        a = read_quats(cb, n, [f0, f1])
        if a[0].rotation_difference(a[1]).angle > math.radians(3):
            return False
    return True


def apply_dynamics(arm):
    B = arm.data.bones
    P = arm.pose.bones
    chains = [(name, bones, prm) for name, (bones, prm) in CHAINS.items() if all(b in B for b in bones)]
    if not chains:
        return {}
    sc = bpy.context.scene
    report = {}
    clips = [t.name for t in arm.animation_data.nla_tracks]
    for clip in clips:
        st, act, cb = channelbag(arm, clip)
        f0, f1, times = sample_times(act)
        dt = (times[1] - times[0]) / FPS
        loop = _is_loop(cb, arm, act)
        speed = GROUND_SPEED.get(clip, 0.0)
        set_clip(arm, clip)
        # evaluate animated pose matrices (armature space) once per sample
        need = {b for _, bones, _ in chains for b in bones} | {B[bones[0]].parent.name for _, bones, _ in chains} | {"LeftUpLeg", "RightUpLeg", "Hips"}
        poses = []
        for t in times:
            sc.frame_set(int(math.floor(t)), subframe=t - math.floor(t))
            poses.append({n: P[n].matrix.copy() for n in need})
        newq = {}
        for name, bones, prm in chains:
            k, c, drag, maxr = prm["k"], prm["c"], prm["drag"], math.radians(prm["max_deg"])
            lens = [B[b].length for b in bones]
            restrel = [B[b].parent.matrix_local.inverted() @ B[b].matrix_local for b in bones]
            vbody = Vector((0, -speed, 0))  # body moves forward (-Y) through still air
            cycles = 3 if loop else 1
            Tsec = (f1 - f0) / FPS
            fcyc = max(1, round(Tsec * (1.0 + 0.8 * speed)))
            phase0 = (sum(map(ord, name)) % 100) / 100.0 * TAU
            state = None
            seq = []
            for cyc in range(cycles):
                seq = []
                for si, pose in enumerate(poses):
                    if cyc == 0 and si == 0:
                        state = []
                    parent_new = pose[B[bones[0]].parent.name]
                    T = Matrix.Identity(4)
                    mats = []
                    for bi, b in enumerate(bones):
                        M = pose[b]
                        N = T @ M
                        head = N.translation.copy()
                        tgt = N @ Vector((0, lens[bi], 0))
                        if prm.get("leg"):
                            # thighs push the hem: front hem rides forward thigh swing, back hem the backward swing
                            sw = 0.0
                            for leg in ("LeftUpLeg", "RightUpLeg"):
                                d = (pose[leg].to_3x3() @ Vector((0, 1, 0)))
                                ang = math.atan2(-d.y, -d.z)
                                sw = max(sw, ang if prm["leg"] == "front" else -ang)
                            if sw > 0 and bi == 0:
                                axis = X if prm["leg"] == "front" else -X
                                rot = Quaternion(axis, 0.55 * sw)
                                tgt = head + rot @ (tgt - head)
                        fb, fs = prm.get("flut", (0.0, 0.0))
                        famp = math.radians(fb + fs * speed)
                        if famp > 0:
                            u = si / max(1, len(poses) - 1)
                            ang_f = famp * (math.sin(TAU * fcyc * u - 0.9 * bi + phase0) + 0.35 * math.sin(TAU * 2 * fcyc * u + 1.7 * bi))
                            tgt = head + Quaternion(X, ang_f) @ (tgt - head)
                        if len(state) <= bi:
                            state.append([tgt.copy(), Vector((0, 0, 0))])
                        x, v = state[bi]
                        a = k * (tgt - x) - c * v - drag * (v + vbody)
                        v = v + a * dt
                        x = x + v * dt
                        d_t = (tgt - head).normalized(); d_x = (x - head)
                        if d_x.length < 1e-6:
                            d_x = d_t.copy()
                        d_x.normalize()
                        latf = prm.get("lat", 1.0)
                        if latf < 1.0:
                            px = (pose[B[bones[0]].parent.name].to_3x3() @ X).normalized()
                            lat = (d_x - d_t).dot(px)
                            d_x = (d_x - px * lat * (1.0 - latf)).normalized()
                        if name == "cape":
                            # cape must not swing into the back: keep it behind the target in Y
                            if d_x.y < d_t.y:
                                d_x.y = d_t.y; d_x.normalize()
                        ang = d_t.angle(d_x)
                        if ang > maxr:
                            d_x = d_t.slerp(d_x, maxr / ang) if hasattr(d_t, "slerp") else d_x
                            d_x.normalize()
                        x = head + d_x * lens[bi]
                        state[bi] = [x, v]
                        R = d_t.rotation_difference(d_x).to_matrix().to_4x4()
                        Nn = Matrix.Translation(head) @ R @ Matrix.Translation(-head) @ N
                        T = Nn @ M.inverted()
                        mats.append(Nn)
                    seq.append(mats)
            # loop closure: spread end/start mismatch linearly over the cycle
            out_q = {b: [] for b in bones}
            nS = len(poses)
            for si in range(nS):
                parent_m = poses[si][B[bones[0]].parent.name]
                prev_m = parent_m
                for bi, b in enumerate(bones):
                    Nn = seq[si][bi]
                    if loop and nS > 1:
                        # blend this sample's dynamic offset toward the start sample's offset near the end
                        u = si / (nS - 1)
                        q_now = (poses[si][b].inverted() @ Nn).to_quaternion()
                        q0 = (poses[0][b].inverted() @ seq[0][bi]).to_quaternion()
                        qe = (poses[-1][b].inverted() @ seq[-1][bi]).to_quaternion()
                        corr = qe.rotation_difference(q0)
                        q_fix = q_now @ Quaternion().slerp(corr, u)
                        Nn = poses[si][b] @ q_fix.to_matrix().to_4x4()
                        seq[si][bi] = Nn
                    basis = (prev_m @ restrel[bi]).inverted() @ Nn
                    out_q[b].append(basis.to_quaternion())
                    prev_m = Nn
            newq.update(out_q)
        for b, qs in newq.items():
            write_quats(cb, b, times, qs)
        report[clip] = len(newq)
    arm.animation_data.action = None
    return report


# ---------------------------------------------------------------- C: smoother joint skin
JOINTS = [("LeftShoulder", "LeftArm", 0.03), ("RightShoulder", "RightArm", 0.03),
          ("LeftArm", "LeftForeArm", 0.035), ("RightArm", "RightForeArm", 0.035),
          ("LeftForeArm", "LeftHand", 0.02), ("RightForeArm", "RightHand", 0.02),
          ("Hips", "LeftUpLeg", 0.04), ("Hips", "RightUpLeg", 0.04),
          ("LeftUpLeg", "LeftLeg", 0.045), ("RightUpLeg", "RightLeg", 0.045),
          ("LeftLeg", "LeftFoot", 0.025), ("RightLeg", "RightFoot", 0.025)]


def smooth_weights(arm, body):
    B = arm.data.bones
    me = body.data
    G = {g.name: g.index for g in body.vertex_groups}
    inv = arm.matrix_world.inverted() @ body.matrix_world
    def ss(x): x = max(0, min(1, x)); return x * x * (3 - 2 * x)
    single_before = sum(1 for v in me.vertices if len([g for g in v.groups if g.weight > 0.01]) == 1)
    for P_, C_, w in JOINTS:
        if P_ not in G or C_ not in G or C_ not in B:
            continue
        J = B[C_].head_local; a = (B[C_].tail_local - J).normalized()
        pi, ci = G[P_], G[C_]; gP = body.vertex_groups[P_]; gC = body.vertex_groups[C_]
        for v in me.vertices:
            ws = {g.group: g.weight for g in v.groups}; tot = sum(ws.values()) or 1
            wp = ws.get(pi, 0); wc = ws.get(ci, 0)
            if wp + wc < 0.5 * tot:
                continue
            d = (inv @ v.co) - J; s = d.dot(a); r = (d - a * s).length
            if abs(s) > w or r > 0.12:
                continue
            t = ss((s + w) / (2 * w)); sm = wp + wc
            gP.add([v.index], sm * (1 - t), 'REPLACE'); gC.add([v.index], sm * t, 'REPLACE')
    for v in me.vertices:
        gs = sorted([(g.weight, g.group) for g in v.groups], reverse=True)
        keep = [(w, g) for w, g in gs if w > 0.005][:4]
        for w, g in gs:
            if (w, g) not in keep:
                body.vertex_groups[g].remove([v.index])
        s = sum(w for w, _ in keep)
        for w, g in keep:
            body.vertex_groups[g].add([v.index], w / s, 'REPLACE')
    single_after = sum(1 for v in me.vertices if len([g for g in v.groups if g.weight > 0.01]) == 1)
    return {"single_bone_before": single_before, "single_bone_after": single_after, "verts": len(me.vertices)}


# ---------------------------------------------------------------- export
def export(arm, body, dst):
    ad = arm.animation_data
    ad.action = None
    bpy.context.scene.frame_start = 0
    for t in ad.nla_tracks:
        t.mute = False
        for s in t.strips:
            f0, f1 = s.action.frame_range
            fe = float(math.ceil(f1 - 1e-4))
            s.frame_start_ui = f0
            s.action_frame_start = f0
            s.action_frame_end = fe
            s.frame_end_ui = f0 + (fe - f0)
    for o in bpy.data.objects:
        o.select_set(o in (arm, body))
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', use_selection=True, export_animations=True,
                              export_animation_mode='NLA_TRACKS', export_skins=True, export_force_sampling=False)


def load(src):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    bpy.ops.import_scene.gltf(filepath=src)
    for o in list(bpy.data.objects):
        if o.name.startswith("Icosphere") and o.parent is None and o.type == 'MESH':
            bpy.data.objects.remove(o)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = next(o for o in bpy.data.objects if o.type == 'MESH' and o.parent == arm)
    return arm, body


if __name__ == "__main__" and "--" in sys.argv:
    src, dst = sys.argv[sys.argv.index("--") + 1:][:2]
    arm, body = load(src)
    rep = {"A": apply_secondary(arm), "B": apply_dynamics(arm), "C": smooth_weights(arm, body)}
    export(arm, body, dst)
    print("POLISH_REPORT " + json.dumps(rep))
