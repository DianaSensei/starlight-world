"""Zeph (talking seedling in a pot): hand-keyed clips on the ZephRig armature. Run inside Blender."""
import bpy, math
from mathutils import Vector, Quaternion

arm = bpy.data.objects["Zeph"]
B = arm.data.bones
P = arm.pose.bones
for pb in P:
    pb.rotation_mode = 'QUATERNION'
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def q(n, w, deg):
    a = (B[n].matrix_local.to_3x3().inverted() @ Vector(w)).normalized()
    return Quaternion(a, math.radians(deg))


S = lambda t: math.sin(2 * math.pi * t)
if not arm.animation_data:
    arm.animation_data_create()
ad = arm.animation_data
ad.action = None
for t in list(ad.nla_tracks):
    acts = [s.action for s in t.strips]
    ad.nla_tracks.remove(t)
    for a in acts:
        if a and a.users == 0:
            bpy.data.actions.remove(a)


def make(name, frames, fn):
    act = bpy.data.actions.new("Zeph_" + name)
    ad.action = act
    for f in range(frames + 1):
        u = f / frames
        for pb in P:
            pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
        fn(u, f)
        for pb in P:
            pb.keyframe_insert("rotation_quaternion", frame=f)
            pb.keyframe_insert("location", frame=f)
            pb.keyframe_insert("scale", frame=f)
    slot = ad.action_slot
    tr = ad.nla_tracks.new(); tr.name = name
    st = tr.strips.new(name, 0, act); st.action_slot = slot
    ad.action = None


def blink(f, at, dur=5):
    if at <= f < at + dur:
        k = 1 - abs((f - at) - (dur - 1) / 2) / ((dur - 1) / 2)
        for e in ("EyeL", "EyeR"):
            P[e].scale = (1, 1, 1 - 0.9 * k)


def leaves(l, r):  # positive = leaf tips up
    P["LeafL"].rotation_quaternion = q("LeafL", Y, -l)
    P["LeafR"].rotation_quaternion = q("LeafR", Y, l if False else r)


def idle(u, f):
    P["Stem1"].rotation_quaternion = q("Stem1", Y, 4 * S(u))
    P["Stem2"].rotation_quaternion = q("Stem2", Y, 3 * S(u - 0.1))
    P["Head"].rotation_quaternion = q("Head", Y, -4 * S(u - 0.2)) @ q("Head", X, 2 * S(2 * u))
    leaves(6 * S(u + 0.25), 6 * S(u + 0.35))
    blink(f, 30)


def talk(u, f):
    o = abs(S(2 * u))
    P["Mouth"].scale = (1 - 0.2 * o, 1, 1 + 1.6 * o)
    P["Head"].rotation_quaternion = q("Head", X, 3 * S(2 * u)) @ q("Head", Y, 2 * S(u))
    P["Stem2"].rotation_quaternion = q("Stem2", X, 2 * S(2 * u + 0.1))
    leaves(5 * S(2 * u), 5 * S(2 * u))


def happy(u, f):
    b = abs(S(u))
    P["Head"].location = (0, 0.03 * b, 0)
    sq = 1 + 0.08 * (1 - b); P["Head"].scale = (sq, 2 - sq, sq)
    leaves(20 + 20 * S(2 * u), 20 + 20 * S(2 * u))
    P["Mouth"].scale = (1.4, 1, 1.5)
    P["Head"].rotation_quaternion = q("Head", Y, 6 * S(u))


def sad(u, f):
    P["Stem1"].rotation_quaternion = q("Stem1", X, 8 + 1.5 * S(u))
    P["Stem2"].rotation_quaternion = q("Stem2", X, 8 + 1.5 * S(u - 0.1))
    P["Head"].rotation_quaternion = q("Head", X, 12)
    leaves(-35 + 3 * S(u), -35 + 3 * S(u))
    P["Mouth"].scale = (1.2, 1, 0.4)
    for e in ("EyeL", "EyeR"):
        P[e].scale = (1, 1, 0.6)


def surprised(u, f):
    k = math.sin(math.pi * min(1, u * 1.6)) if u < 0.625 else 0
    k2 = max(0, 1 - abs(u - 0.3) / 0.3)
    P["Head"].location = (0, 0.05 * k, 0)
    P["Head"].scale = (1 - 0.06 * k, 1 + 0.12 * k, 1 - 0.06 * k)
    P["Stem1"].rotation_quaternion = q("Stem1", X, -8 * k)
    leaves(30 * k2, 30 * k2)
    for e in ("EyeL", "EyeR"):
        P[e].scale = (1 + 0.35 * k2, 1, 1 + 0.35 * k2)
    P["Mouth"].scale = (0.8, 1, 1 + 2.0 * k2)


def sleep(u, f):
    br = S(u)
    P["Stem1"].rotation_quaternion = q("Stem1", X, 5 + 1 * br)
    P["Head"].rotation_quaternion = q("Head", X, 10 + 2 * br) @ q("Head", Y, 8)
    P["Head"].scale = (1 + 0.02 * br, 1 - 0.02 * br, 1 + 0.02 * br)
    leaves(-15 + 4 * br, -15 + 4 * br)
    for e in ("EyeL", "EyeR"):
        P[e].scale = (1.1, 1, 0.1)
    P["Mouth"].scale = (0.7, 1, 0.7 + 0.3 * (br + 1) / 2)


make("idle", 48, idle)
make("talk", 24, talk)
make("happy", 24, happy)
make("sad", 48, sad)
make("surprised", 30, surprised)
make("sleep", 72, sleep)
print("ZEPH_CLIPS", [t.name for t in ad.nla_tracks])
