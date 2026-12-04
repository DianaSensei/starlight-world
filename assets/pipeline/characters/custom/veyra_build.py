"""Veyra: a colossal serpent whose body is a chain of stone pillars coiled around a forest clearing,
head resting on the ground. Rigid pillar segments on a tail->head bone chain, hinged jaw, glowing eyes.
Clips (hand-keyed): idle, headRaise, roar, attackLunge, hit, death.
Blender -b --factory-startup -P veyra_build.py -- <out.glb>"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix, Quaternion
args = sys.argv[sys.argv.index("--") + 1:]
OUT = args[0]
HERE = os.path.dirname(os.path.abspath(__file__))
exec(open(os.path.join(HERE, "..", "charkit", "mesh_tools.py")).read())
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene; sc.render.fps = 24
random.seed(21)

stone = material("Veyra_stone", (0.40, 0.38, 0.34), rough=0.95)
stone2 = material("Veyra_stoneDark", (0.28, 0.27, 0.25), rough=1.0)
moss = material("Veyra_moss", (0.18, 0.30, 0.10), rough=1.0)
eye = material("Veyra_eye", (0.4, 1.0, 0.6), rough=0.3, emit=(0.4, 1.0, 0.55), emit_strength=8.0)
rune = material("Veyra_rune", (0.3, 0.9, 0.5), rough=0.4, emit=(0.3, 0.9, 0.5), emit_strength=2.5)

# ---- path: coil around a clearing (radius ~7 m), arching in and out of the ground, ending with the head on the ground
N = 18
pts = []
for i in range(N + 1):
    t = i / N
    a = math.radians(-40 + 300 * t)
    r = 7.5 - 1.5 * t
    z = 0.4 + 1.6 * max(0, math.sin(t * math.pi * 3)) * (1 - 0.6 * t)
    pts.append(Vector((math.cos(a) * r, math.sin(a) * r, z)))
pts[-1].z = 0.9; pts[-2].z = 1.2   # neck lowering to the ground
head_dir = (pts[-1] - pts[-2]).normalized(); head_dir.z = 0; head_dir.normalize()

# ---- rig
ad = bpy.data.armatures.new("VeyraRig"); arm = bpy.data.objects.new("Veyra", ad); sc.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = ad.edit_bones
root = eb.new("Root"); root.head = (0, 0, 0); root.tail = (0, 0, 1.0)
prev = root
names = []
for i in range(N):
    b = eb.new(f"Seg{i:02d}"); b.head = pts[i]; b.tail = pts[i + 1]; b.parent = prev; b.use_connect = i > 0
    names.append(b.name); prev = b
headb = eb.new("Head"); headb.head = pts[-1]; headb.tail = pts[-1] + head_dir * 2.2 + Vector((0, 0, 0.2)); headb.parent = prev; headb.use_connect = True
jaw = eb.new("Jaw"); jaw.head = pts[-1] + Vector((0, 0, -0.35)); jaw.tail = jaw.head + head_dir * 2.0; jaw.parent = headb
bpy.ops.object.mode_set(mode='OBJECT')
for pb in arm.pose.bones:
    pb.rotation_mode = 'QUATERNION'

# ---- pillar segments (hexagonal prisms with chipped caps, moss on top)
parts, bone_of = [], {}
def prism(name, a, b, r, mat, sides=6, chip=0.12):
    bm = bmesh.new()
    d = (b - a); L = d.length; d.normalize()
    side = d.cross(Vector((0, 0, 1))); side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0))
    up = side.cross(d).normalized()
    tw = random.random()
    rings = []
    for k, p in enumerate((a, b)):
        ring = []
        for i in range(sides):
            ang = 2 * math.pi * i / sides + tw
            rr = r * (1 - chip * random.random())
            ring.append(bm.verts.new(p + side * math.cos(ang) * rr + up * math.sin(ang) * rr))
        rings.append(ring)
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((rings[0][i], rings[0][j], rings[1][j], rings[1][i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[1])
    return new_mesh_obj(name, bm, mat)
for i, n in enumerate(names):
    a, b = pts[i], pts[i + 1]
    d = (b - a)
    r = 0.55 + 0.35 * (i / N)          # thickens toward the neck
    # each body segment = a big pillar plus 2 thinner pillars bundled beside it
    core = prism(f"pillar{i}", a - d * 0.04, b + d * 0.04, r, stone if i % 2 else stone2)
    parts.append(core); bone_of[core.name] = n
    side = d.cross(Vector((0, 0, 1))).normalized()
    for k, s in enumerate((1, -1)):
        o = prism(f"pillar{i}_{k}", a + side * s * r * 0.75 + d * 0.15, b + side * s * r * 0.75 - d * 0.1, r * 0.45, stone2 if i % 2 else stone)
        parts.append(o); bone_of[o.name] = n
    # moss cap
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r * 0.7)
    bmesh.ops.scale(bm, vec=(1.2, 1.2, 0.35), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(a + b) / 2 + Vector((0, 0, r * 0.85)), verts=bm.verts)
    o = new_mesh_obj(f"moss{i}", bm, moss); parts.append(o); bone_of[o.name] = n
    # glowing rune band on every third segment
    if i % 3 == 1:
        o = prism(f"rune{i}", a + d * 0.45, a + d * 0.55, r * 1.04, rune, sides=6, chip=0.0)
        parts.append(o); bone_of[o.name] = n
# head: wedge skull, brow ridges, glowing eyes; jaw
H = pts[-1]; fwd = head_dir; side = fwd.cross(Vector((0, 0, 1))).normalized(); up = Vector((0, 0, 1))
def box(name, center, size, mat, rot=Matrix.Identity(3), taper=1.0):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        if v.co.y > 0:
            v.co.x *= taper; v.co.z *= taper
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    basis = Matrix((side, fwd, up)).transposed()
    for v in bm.verts:
        v.co = center + basis @ v.co
    return new_mesh_obj(name, bm, mat)
skull = box("skull", H + fwd * 1.0 + up * 0.25, (1.7, 2.4, 0.9), stone, taper=0.65); parts.append(skull); bone_of[skull.name] = "Head"
for s in (1, -1):
    brow = box(f"brow{s}", H + fwd * 1.25 + side * s * 0.55 + up * 0.75, (0.5, 0.9, 0.3), stone2); parts.append(brow); bone_of[brow.name] = "Head"
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.16)
    bmesh.ops.translate(bm, vec=H + fwd * 1.55 + side * s * 0.62 + up * 0.55, verts=bm.verts)
    e = new_mesh_obj(f"eye{s}", bm, eye); parts.append(e); bone_of[e.name] = "Head"
    horn = cone(f"crest{s}", stone2, 1.4, 0.22, H + fwd * 0.3 + side * s * 0.5 + up * 0.7, -fwd + up * 0.6 + side * s * 0.3, sides=6, curve=0.3)
    parts.append(horn); bone_of[horn.name] = "Head"
jawm = box("jaw", H + fwd * 1.0 - up * 0.35, (1.4, 2.2, 0.35), stone2, taper=0.7); parts.append(jawm); bone_of[jawm.name] = "Jaw"
for k in range(5):
    for s in (1, -1):
        t = cone(f"fang{k}{s}", material("Veyra_fang", (0.85, 0.82, 0.70), rough=0.6), 0.35, 0.07,
                 H + fwd * (1.6 + 0.2 * k) + side * s * (0.45 - 0.05 * k) - up * 0.05, -up, sides=5, segments=1)
        parts.append(t); bone_of[t.name] = "Head"

# join with rigid weights
body = parts[0]
for p in parts:
    vg = p.vertex_groups.new(name=bone_of[p.name]); vg.add([v.index for v in p.data.vertices], 1.0, 'REPLACE')
    for poly in p.data.polygons:
        poly.use_smooth = False
for o in sc.objects:
    o.select_set(o in parts)
bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = "Veyra_body"; body.parent = arm
body.modifiers.new("Armature", "ARMATURE").object = arm

# ---- clips
B = arm.data.bones; P = arm.pose.bones
def q(n, w, deg):
    a = (B[n].matrix_local.to_3x3().inverted() @ Vector(w)).normalized()
    return Quaternion(a, math.radians(deg))
LAT = Vector((0, 0, 1))
def pitch_axis(n):  # horizontal axis perpendicular to the bone: rotating about it lifts/lowers the bone
    d = (B[n].tail_local - B[n].head_local).normalized()
    ax = d.cross(Vector((0, 0, 1)))
    return ax.normalized() if ax.length > 1e-3 else Vector((1, 0, 0))
def qp(n, deg):  # negative deg = lift (raise toward +Z)
    a = (B[n].matrix_local.to_3x3().inverted() @ pitch_axis(n)).normalized()
    return Quaternion(a, -math.radians(deg))
arm.animation_data_create(); A = arm.animation_data
S = lambda t: math.sin(2 * math.pi * t)
def make(name, frames, fn):
    act = bpy.data.actions.new("Veyra_" + name); A.action = act
    for f in range(frames + 1):
        u = f / frames
        for pb in P:
            pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0); pb.scale = (1, 1, 1)
        fn(u, f)
        for pb in P:
            pb.keyframe_insert("rotation_quaternion", frame=f); pb.keyframe_insert("location", frame=f)
    slot = A.action_slot
    tr = A.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 0, act); st.action_slot = slot
    A.action = None
neck = names[-4:]
def idle(u, f):
    for k, n in enumerate(names):
        P[n].rotation_quaternion = q(n, LAT, 0.6 * S(u - k * 0.06))
    for k, n in enumerate(neck):
        P[n].rotation_quaternion = P[n].rotation_quaternion @ qp(n, 1.2 * S(u))
    P["Head"].rotation_quaternion = qp("Head", -1.5 * S(u))
def ease(x):
    x = max(0, min(1, x)); return x * x * (3 - 2 * x)
def head_raise(u, f):
    k = ease(u / 0.4) if u < 0.75 else ease((1 - u) / 0.25)
    for i, n in enumerate(neck):
        P[n].rotation_quaternion = qp(n, -(6 + 3 * i) * k)
    P["Head"].rotation_quaternion = qp("Head", 25 * k) @ q("Head", LAT, 25 * k * S(u * 1.5))
def roar(u, f):
    k = ease(u / 0.3) if u < 0.8 else ease((1 - u) / 0.2)
    shake = 3 * S(u * 12) * k
    for i, n in enumerate(neck):
        P[n].rotation_quaternion = qp(n, -(7 + 4 * i) * k)
    P["Head"].rotation_quaternion = qp("Head", -20 * k + shake) @ q("Head", LAT, shake)
    P["Jaw"].rotation_quaternion = qp("Jaw", 32 * k)
def lunge(u, f):
    if u < 0.35:      # coil back and rise
        k = ease(u / 0.35); strike = 0
    elif u < 0.5:     # strike
        k = 1 - ease((u - 0.35) / 0.15); strike = ease((u - 0.35) / 0.15)
    else:             # slam and settle
        k = 0; strike = 1 - ease((u - 0.5) / 0.5)
    for i, n in enumerate(neck):
        P[n].rotation_quaternion = qp(n, -(7 + 3 * i) * k + (4 + 1.5 * i) * strike)
    P["Head"].rotation_quaternion = qp("Head", 15 * k - 10 * strike)
    P["Jaw"].rotation_quaternion = qp("Jaw", 35 * k * (u < 0.5) + 10 * strike)
    for kk, n in enumerate(names[:-4]):
        P[n].rotation_quaternion = q(n, LAT, 1.5 * strike * S(kk * 0.1))
def hit(u, f):
    k = math.sin(math.pi * min(1, u * 2)) * (1 - u)
    for i, n in enumerate(neck):
        P[n].rotation_quaternion = q(n, LAT, 6 * k) @ qp(n, -4 * k)
    P["Head"].rotation_quaternion = q("Head", LAT, 12 * k)
    P["Jaw"].rotation_quaternion = qp("Jaw", 15 * k)
def death(u, f):
    for i, n in enumerate(names):
        delay = (N - i) / N * 0.4
        k = ease((u - delay) / 0.5)
        P[n].rotation_quaternion = q(n, LAT, 4 * k * math.sin(i)) @ qp(n, 6 * k * (1 if i % 2 else -1))
    k = ease((u - 0.1) / 0.5)
    P["Head"].rotation_quaternion = qp("Head", 12 * k) @ q("Head", LAT, -20 * k)
    P["Jaw"].rotation_quaternion = qp("Jaw", 25 * k)
make("idle", 96, idle); make("headRaise", 72, head_raise); make("roar", 60, roar)
make("attackLunge", 48, lunge); make("hit", 20, hit); make("death", 90, death)

sc.frame_start = 0
for o in sc.objects:
    o.select_set(o in (arm, body))
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=True,
                          export_animation_mode='NLA_TRACKS', export_skins=True, export_force_sampling=False)
print("VEYRA_DONE", OUT, len(names))
