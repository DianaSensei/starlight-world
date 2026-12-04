"""Character kit builder: turns a JSON spec into a rigged, animated GLB.

  Blender -b --factory-startup -P charkit/build.py -- specs/<Name>.json [--out out/]

A spec starts from a base body that already carries the standard skeleton and the full clip library
(output of pipeline/retarget_mixamo.py), then applies an ordered list of ops (recolor, accessories,
extra bone chains with simulated motion, body cuts, extra clips...). See README.md for every op.
"""
import bpy, bmesh, sys, os, math, json, random
from mathutils import Vector, Matrix, Quaternion, noise

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(HERE)
CFG = json.load(open(os.path.join(KIT, "kit.json")))
rig = {"__name__": "rig_tools"}
exec(open(os.path.join(HERE, "rig_tools.py")).read(), rig)
exec(open(os.path.join(HERE, "mesh_tools.py")).read())   # material, recolor, crystal, cone, attach, new_mesh_obj, bone_head/tail ...

argv = sys.argv[sys.argv.index("--") + 1:]
SPEC_PATH = argv[0]
OUTDIR = argv[argv.index("--out") + 1] if "--out" in argv else os.path.join(KIT, "out")
spec = json.load(open(SPEC_PATH))
NAME = spec["name"]
random.seed(spec.get("seed", 1))


class Ctx:
    arm = None
    body = None
    parts = []
    bone_of = {}
    chains = {}       # simulated chains added by ops: name -> (bones, params)
    new_clips = {}    # clip -> duration (s), for end-time clamping
    static = False


C = Ctx()


def V(v):
    return Vector(v)


def P(name, kind="head"):
    """Point on the rig: 'Bone' head, 'Bone.tail', 'Bone@0.4' (lerp head->tail)."""
    if "@" in name:
        b, t = name.split("@")
        return bone_head(C.arm, b).lerp(bone_tail(C.arm, b), float(t))
    if name.endswith(".tail"):
        return bone_tail(C.arm, name[:-5])
    return bone_head(C.arm, name)


def add_part(o, weight):
    C.parts.append(o); C.bone_of[o.name] = weight


def mat_from(d, default_name):
    d = dict(d)
    name = d.pop("name", default_name)
    rgb = tuple(d.pop("rgb", (0.5, 0.5, 0.5)))
    emit = d.pop("emit", None)
    return material(name, rgb, rough=d.get("rough", 0.5), metal=d.get("metal", 0.0), emit=tuple(emit) if emit else None,
                    emit_strength=d.get("emit_strength", 0.0), alpha=d.get("alpha", 1.0), transmission=d.get("transmission", 0.0))


def flush_parts():
    if C.parts:
        attach(C.body, C.parts, C.bone_of)
        C.parts, C.bone_of = [], {}


# ------------------------------------------------------------------ ops
def op_base(o):
    path = os.path.join(KIT, CFG["bodies_dir"], o["body"] + ".glb")
    C.arm, C.body = rig["load"](path)
    C.arm.name = NAME; C.body.name = NAME + "_body"
    C.src = path
    C.report = os.path.join(KIT, CFG["bodies_dir"], "reports", o["body"] + ".json")


def op_recolor(o):
    m = {}
    for k, v in o["parts"].items():
        if isinstance(v, dict):
            m[k] = {kk: (tuple(vv) + (1,) if kk.endswith("Color") and len(vv) == 3 else (tuple(vv) if isinstance(vv, list) else vv)) for kk, vv in v.items()}
        else:
            m[k] = tuple(v)
    recolor(C.body, m, prefix=o.get("prefix", NAME))


def op_ghost(o):
    """Translucent glowing variant of every material (alpha blend)."""
    tint = V(o.get("tint", (0.70, 0.88, 1.0)))
    for slot in C.body.material_slots:
        m = slot.material
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        c = b.inputs["Base Color"].default_value
        mix = o.get("mix", 0.65)
        b.inputs["Base Color"].default_value = (c[0] * (1 - mix) + tint[0] * mix, c[1] * (1 - mix) + tint[1] * mix, c[2] * (1 - mix) + tint[2] * mix, 1)
        b.inputs["Alpha"].default_value = o.get("alpha", 0.45)
        b.inputs["Emission Color"].default_value = (*o.get("emit", (0.55, 0.80, 1.0)), 1)
        b.inputs["Emission Strength"].default_value = o.get("emit_strength", 0.6)
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass


def op_crystals(o):
    """Crystal clusters. mode=cluster (around a point) or ring (around a bone, e.g. a crown)."""
    mt = mat_from(o.get("material", {}), NAME + "_crystal")
    n = o.get("count", 5); L = o.get("length", (0.14, 0.24)); R = o.get("radius", (0.025, 0.04))
    if o.get("mode", "cluster") == "ring":
        c = P(o["at"]) + V(o.get("offset", (0, 0, 0)))
        for i in range(n):
            a = 2 * math.pi * i / n
            base = c + Vector((math.cos(a), math.sin(a), 0)) * o.get("ring_radius", 0.15)
            d = Vector((math.cos(a) * o.get("splay", 0.35), math.sin(a) * o.get("splay", 0.35), 1))
            add_part(crystal(f"{o.get('id','cr')}_{i}", mt, L[0] + (L[1] - L[0]) * (i % 2), R[0], base=base, direction=d, twist=a), o.get("bone", o["at"].split("@")[0].replace(".tail", "")))
        return
    base0 = P(o["at"]) + V(o.get("offset", (0, 0, 0)))
    d0 = V(o.get("direction", (0, 0, 1)))
    jit = o.get("jitter", 0.03)
    for i in range(n):
        d = d0 + Vector((random.uniform(-0.5, 0.5), random.uniform(-0.4, 0.4), random.uniform(-0.2, 0.2))) * o.get("spread", 1.0)
        base = base0 + Vector((random.uniform(-jit, jit), random.uniform(-jit, jit), random.uniform(-jit * 0.3, jit * 0.3)))
        add_part(crystal(f"{o.get('id','cr')}_{i}", mt, random.uniform(*L), random.uniform(*R), base=base, direction=d, twist=random.random()),
                 o.get("bone", o["at"].split("@")[0].replace(".tail", "")))


def op_horns(o):
    mt = mat_from(o.get("material", {}), NAME + "_horn")
    top = P(o.get("at", "Head@1.25"))
    for s in (1, -1):
        off = V(o.get("offset", (0.13, 0, -0.03))); off.x *= s
        d = V(o.get("direction", (0.55, 0.45, 0.75))); d.x *= s
        add_part(cone(f"horn{s}", mt, o.get("length", 0.34), o.get("radius", 0.055), top + off, d, curve=o.get("curve", -1.1), segments=7), "Head")


def op_spikes(o):
    mt = mat_from(o.get("material", {}), NAME + "_spike")
    for i, b in enumerate(o["bones"]):
        p = P(b) + V(o.get("offset", (0, 0.12, 0)))
        add_part(cone(f"spike{i}", mt, o.get("length", 0.07) * (1 - 0.1 * i), o.get("radius", 0.025), p, V(o.get("direction", (0, 1, 0.5))), sides=6, segments=2), b)


def chain_bones(names, pts, parent):
    bpy.context.view_layer.objects.active = C.arm
    for ob in bpy.context.scene.objects:
        ob.select_set(ob is C.arm)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = C.arm.data.edit_bones; inv = C.arm.matrix_world.inverted()
    par = eb[parent]
    for n, a, b in zip(names, pts[:-1], pts[1:]):
        e = eb.new(n); e.head = inv @ a; e.tail = inv @ b; e.parent = par; e.use_connect = par.name != parent
        par = e
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in C.arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'


def tube(name, pts, r0, r1, mat, sides=8, belly=None, flare=0.0):
    bm = bmesh.new(); rings = []
    NR = max(8, len(pts) * 8)
    def sample(t):
        s = t * (len(pts) - 1); k = min(int(s), len(pts) - 2); f = s - k
        p0 = pts[max(k - 1, 0)]; p1 = pts[k]; p2 = pts[k + 1]; p3 = pts[min(k + 2, len(pts) - 1)]
        return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f ** 3)
    for i in range(NR + 1):
        t = i / NR
        p = sample(t); d = (sample(min(1, t + 1e-3)) - sample(max(0, t - 1e-3))).normalized()
        side = d.cross(Vector((0, 0, 1))); side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0))
        up = side.cross(d).normalized()
        r = r0 * (1 - t) ** 0.6 + r1
        if flare and t < 0.06:
            r += (0.06 - t) * flare
        ring = []
        for j in range(sides):
            a = 2 * math.pi * j / sides
            fl = 0.75 if belly is not None and math.sin(a) < 0 and t > 0.25 else 1.0
            ring.append(bm.verts.new(p + side * math.cos(a) * r + up * math.sin(a) * r * fl))
        rings.append((ring, t))
    for i in range(NR):
        for j in range(sides):
            jj = (j + 1) % sides
            f = bm.faces.new((rings[i][0][j], rings[i][0][jj], rings[i + 1][0][jj], rings[i + 1][0][j]))
            if belly is not None:
                a = 2 * math.pi * (j + 0.5) / sides
                f.material_index = 1 if math.sin(a) < -0.3 and rings[i][1] > 0.25 else 0
    tip = bm.verts.new(sample(1.0) + (pts[-1] - pts[-2]).normalized() * 0.06)
    for j in range(sides):
        bm.faces.new((rings[-1][0][j], rings[-1][0][(j + 1) % sides], tip))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    me.materials.append(mat)
    if belly is not None:
        me.materials.append(belly)
    return ob


def nearest_chain_weight(names, pts, parent=None, blend_parent=0.3):
    def fn(co):
        best, bk, bt = 1e9, 0, 0.0
        for k, (a, b) in enumerate(zip(pts[:-1], pts[1:])):
            ab = b - a; t = max(0, min(1, (co - a).dot(ab) / ab.length_squared)); d = (a + ab * t - co).length
            if d < best:
                best, bk, bt = d, k, t
        if parent and bk == 0 and bt < blend_parent:
            return [(parent, 1 - bt / blend_parent), (names[0], bt / blend_parent)]
        if bt > 0.6 and bk + 1 < len(names):
            w = (bt - 0.6) / 0.8
            return [(names[bk], 1 - w), (names[bk + 1], w)]
        return [(names[bk], 1.0)]
    return fn


def op_tail(o):
    """A tail on a new bone chain from a parent bone, tube mesh, simulated follow-through."""
    start = P(o.get("from", "Hips")) + V(o.get("offset", (0, 0.10, -0.04)))
    d = V(o.get("direction", (0, 1, -0.55))).normalized()
    n = o.get("bones", 6); seg = o.get("segment", 0.12)
    pts = [start + d * seg * k for k in range(n + 1)]
    names = [f"{o.get('prefix','Tail')}{i}" for i in range(1, n + 1)]
    chain_bones(names, pts, o.get("from", "Hips"))
    mt = mat_from(o.get("material", {}), NAME + "_tail")
    ob = tube(o.get("prefix", "tail").lower(), pts, o.get("radius", 0.075), 0.006, mt)
    add_part(ob, nearest_chain_weight(names, pts))
    C.chains[o.get("prefix", "Tail")] = (names, o.get("sim", dict(k=60.0, c=4.0, drag=0.4, max_deg=50, flut=(2.0, 1.5), lat=0.8)))


def op_snake_body(o):
    """Replace the legs with a long snake tail resting on the ground (naga)."""
    LEG = {"LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"}
    gi = {g.index: g.name for g in C.body.vertex_groups}
    bm = bmesh.new(); bm.from_mesh(C.body.data)
    dl = bm.verts.layers.deform.active
    kill = [v for v in bm.verts if sum(w for g, w in v[dl].items() if gi.get(g) in LEG) / (sum(v[dl].values()) or 1) > 0.5]
    bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(C.body.data); bm.free()
    hips = P("Hips"); ground = o.get("ground", 0.07)
    pts = [hips + Vector((0, 0, -0.05)), Vector((0, 0.05, hips.z * 0.55)), Vector((0, 0.18, ground + 0.12)), Vector((0, 0.38, ground))]
    for i in range(1, o.get("ground_segments", 6) + 1):
        pts.append(pts[-1] + Vector((o.get("sway", 0.16) * math.sin(i * 0.9), 0.17, 0)))
    names = [f"Tail{i}" for i in range(1, len(pts))]
    chain_bones(names, pts, "Hips")
    top = mat_from(o.get("material", {"rgb": (0.12, 0.30, 0.20), "rough": 0.35}), NAME + "_scales")
    belly = mat_from(o.get("belly", {"rgb": (0.70, 0.62, 0.38), "rough": 0.6}), NAME + "_belly")
    ob = tube("snaketail", pts, o.get("radius", 0.14), 0.012, top, sides=10, belly=belly, flare=1.2)
    add_part(ob, nearest_chain_weight(names, pts, parent="Hips"))
    C.chains["snake"] = (names[3:], o.get("sim", dict(k=80.0, c=6.0, drag=0.2, max_deg=35, flut=(1.5, 1.0), lat=1.0)))
    if o.get("slither_clip", True):
        C.pending_slither = (names, o.get("slither_frames", 32))


def op_waist_cut(o):
    """Cut the body at a height (e.g. half-submerged giant). Keeps vertices above `at`+offset."""
    z = P(o.get("at", "Hips")).z + o.get("offset", 0.04)
    bm = bmesh.new(); bm.from_mesh(C.body.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (C.body.matrix_world @ v.co).z < z - 0.02], context='VERTS')
    bm.to_mesh(C.body.data); bm.free()
    C.cut_z = z


def op_ribbons(o):
    """Hanging ribbons (seaweed hair, cloth strips) on their own simulated bone chains."""
    mats = [mat_from(m, f"{NAME}_ribbon{i}") for i, m in enumerate(o.get("materials", [{"rgb": (0.08, 0.32, 0.12)}]))]
    hh, ht = P("Head"), P("Head.tail")
    center = hh + (ht - hh) * o.get("height", 0.55)
    R = o.get("radius", 0.15)
    strands = []
    for s in range(o.get("count", 14)):
        a = math.radians(o.get("arc", (-110, 110))[0] + (o.get("arc", (-110, 110))[1] - o.get("arc", (-110, 110))[0]) * s / max(1, o.get("count", 14) - 1) + random.uniform(-6, 6)) + math.pi / 2
        root = center + Vector((math.cos(a) * R, math.sin(a) * R, random.uniform(0, 0.06)))
        length = random.uniform(*o.get("length", (0.75, 1.05)))
        outward = Vector((math.cos(a), math.sin(a), 0)) * 0.25
        pts = [root] + [root + outward * min(1, (k / 4) * 2) * 0.4 + Vector((0, 0.05 * k / 4, -length * k / 4)) for k in range(1, 5)]
        names = [f"Rib{s:02d}_{k}" for k in range(1, 5)]
        chain_bones(names, pts, o.get("parent", "Head"))
        bm = bmesh.new(); rows = []
        for i in range(17):
            t = i / 16; k = min(int(t * 4), 3); f = t * 4 - k
            p = pts[k].lerp(pts[k + 1], f); d = (pts[k + 1] - pts[k]).normalized()
            side = d.cross(Vector((0, 0, 1))); side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0))
            w = o.get("width", 0.045) * (1 - 0.6 * t) * (1 + 0.25 * math.sin(t * 18 + s))
            wav = side * 0.03 * math.sin(t * 12 + s)
            rows.append((bm.verts.new(p + wav - side * w), bm.verts.new(p + wav + side * w)))
        for i in range(16):
            bm.faces.new((rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]))
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.006)
        ob = new_mesh_obj(f"rib{s}", bm, mats[s % len(mats)])
        add_part(ob, (lambda co, names=names, pts=pts: [(names[min(int(max(0.0, min(0.999, (pts[0].z - co.z) / max(1e-4, pts[0].z - pts[-1].z))) * 4), 3)], 1.0)]))
        C.chains[f"rib{s}"] = (names, dict(k=35.0 + 3 * s % 10, c=3.0, drag=0.3, max_deg=40, flut=tuple(o.get("flutter", (4.0, 0.0))), lat=1.0))


def op_foam_ring(o):
    mt = mat_from(o.get("material", {"rgb": (0.85, 0.95, 0.98), "rough": 0.4, "alpha": 0.8}), NAME + "_foam")
    z = getattr(C, "cut_z", P("Hips").z); hips = P("Hips")
    bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=False, segments=24, radius=o.get("radius", 0.32))
    inner = bm.verts[:]; outer = [bm.verts.new(v.co * 1.9) for v in inner]
    for i in range(24):
        bm.faces.new((inner[i], inner[(i + 1) % 24], outer[(i + 1) % 24], outer[i]))
    for v in bm.verts:
        v.co.z = z; v.co.x += hips.x; v.co.y += hips.y
    add_part(new_mesh_obj("foam", bm, mt), "Root")


def op_cloak(o):
    mt = mat_from(o.get("material", {}), NAME + "_cloak")
    top_z = P(o.get("top", "LeftArm")).z + 0.02; bot_z = o.get("bottom", 0.10)
    bm = bmesh.new(); rows = []
    NZ, NA = 10, 12
    for iz in range(NZ + 1):
        tz = iz / NZ; z = top_z + (bot_z - top_z) * tz; r = o.get("r_top", 0.15) + (o.get("r_bottom", 0.32) - o.get("r_top", 0.15)) * tz
        row = []
        for ia in range(NA + 1):
            a = math.radians(15 + 150 * ia / NA); wav = 0.012 * math.sin(ia * 1.7) * tz
            row.append(bm.verts.new((math.cos(a) * (r + wav), 0.02 + math.sin(a) * (r + wav), z)))
        rows.append(row)
    for iz in range(NZ):
        for ia in range(NA):
            bm.faces.new((rows[iz][ia], rows[iz][ia + 1], rows[iz + 1][ia + 1], rows[iz + 1][ia]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.012)
    hips_z = P("Hips").z
    has_skirt = "SkirtBack2" in C.arm.data.bones
    def w(co):
        if co.z > hips_z + 0.05:
            return [("Spine2", 1.0)]
        k = min(1.0, (hips_z + 0.05 - co.z) / 0.5)
        return [("Spine", 1 - k), ("SkirtBack1", k * 0.5), ("SkirtBack2", k * 0.5)] if has_skirt else [("Hips", 1.0)]
    add_part(new_mesh_obj("cloak", bm, mt), w)
    if o.get("hem_crystals"):
        cm = mat_from(o["hem_crystals"].get("material", {}), NAME + "_crystal")
        for i in range(o["hem_crystals"].get("count", 10)):
            a = math.radians(20 + 140 * i / 9); r = o.get("r_bottom", 0.32)
            add_part(crystal(f"cloakHem_{i}", cm, 0.07 + 0.05 * (i % 3 == 0), 0.02, base=Vector((math.cos(a) * r, 0.02 + math.sin(a) * r, bot_z + 0.02)),
                             direction=Vector((0, 0, -1)), twist=i), "SkirtBack2" if has_skirt else "Hips")


def torus_mesh(name, R, r, center, normal, mat, sm=14, sn=6, stretch=1.0):
    bm = bmesh.new(); rot = Vector((0, 0, 1)).rotation_difference(normal.normalized()).to_matrix(); rows = []
    for i in range(sm):
        a = 2 * math.pi * i / sm; row = []
        for j in range(sn):
            b = 2 * math.pi * j / sn
            d = Vector((math.cos(a) * (R * stretch + r * math.cos(b)), math.sin(a) * (R + r * math.cos(b)), r * math.sin(b)))
            row.append(bm.verts.new(center + rot @ d))
        rows.append(row)
    for i in range(sm):
        for j in range(sn):
            bm.faces.new((rows[i][j], rows[(i + 1) % sm][j], rows[(i + 1) % sm][(j + 1) % sn], rows[i][(j + 1) % sn]))
    return new_mesh_obj(name, bm, mat)


def op_rings(o):
    """Bands/rings around a bone (tattoo, collar, circlet, shackle, holy symbol)."""
    mt = mat_from(o.get("material", {}), f"{NAME}_{o.get('id','ring')}")
    for i in range(o.get("count", 1)):
        if "along" in o:
            b = o["along"]; a, t_ = P(b), P(b + ".tail")
            c = a.lerp(t_, o.get("t", 0.5) + o.get("step", 0.0) * i); axis = t_ - a
        else:
            c = P(o["at"]) + V(o.get("offset", (0, 0, 0))); axis = V(o.get("axis", (0, 0, 1)))
        add_part(torus_mesh(f"{o.get('id','ring')}{i}", o.get("R", 0.04), o.get("r", 0.005), c, axis, mt, o.get("segments", 16), 4), o.get("bone", o.get("along", "")) or o["at"].split("@")[0].replace(".tail", ""))


def op_blobs(o):
    mt = mat_from(o.get("material", {}), f"{NAME}_{o.get('id','blob')}")
    for i, (off, size) in enumerate(zip(o["offsets"], o["sizes"])):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=o.get("subdiv", 1), radius=1.0)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts); bmesh.ops.translate(bm, vec=P(o["at"]) + V(off), verts=bm.verts)
        add_part(new_mesh_obj(f"{o.get('id','blob')}{i}", bm, mt), o.get("bone", o["at"].split("@")[0].replace(".tail", "")))


def op_cone(o):
    mt = mat_from(o.get("material", {}), f"{NAME}_{o.get('id','cone')}")
    add_part(cone(o.get("id", "cone"), mt, o["length"], o["radius"], P(o["at"]) + V(o.get("offset", (0, 0, 0))), V(o.get("direction", (0, 0, 1))),
                  sides=o.get("sides", 8), curve=o.get("curve", 0.0), segments=o.get("segments", 2)), o.get("bone", o["at"].split("@")[0].replace(".tail", "")))


def op_brazier(o):
    """Stone brazier with flame + coals, part of the character (weighted to Root)."""
    BZ = V(o.get("at", (0.55, 0.40, 0)))
    stone = material(f"{NAME}_brazierStone", (0.25, 0.23, 0.22), rough=0.9)
    fire = material(f"{NAME}_fire", (1.0, 0.45, 0.1), rough=1.0, emit=(1.0, 0.5, 0.12), emit_strength=6.0)
    coal = material(f"{NAME}_coal", (0.05, 0.03, 0.02), rough=1.0, emit=(1.0, 0.25, 0.05), emit_strength=1.5)
    bm = bmesh.new()
    prof = [(0.0, 0.0), (0.22, 0.0), (0.24, 0.06), (0.12, 0.12), (0.10, 0.36), (0.26, 0.44), (0.30, 0.50), (0.26, 0.52), (0.0, 0.48)]
    vs = [bm.verts.new((r, 0, z)) for r, z in prof]; es = [bm.edges.new((vs[i], vs[i + 1])) for i in range(len(vs) - 1)]
    bmesh.ops.spin(bm, geom=vs + es, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.radians(360), steps=12, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.translate(bm, vec=BZ, verts=bm.verts)
    add_part(new_mesh_obj("brazier", bm, stone), "Root")
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.22)
    bmesh.ops.scale(bm, vec=(1, 1, 0.25), verts=bm.verts); bmesh.ops.translate(bm, vec=BZ + Vector((0, 0, 0.50)), verts=bm.verts)
    add_part(new_mesh_obj("coals", bm, coal), "Root")
    for i in range(7):
        a = 2 * math.pi * i / 7; r = 0.0 if i == 0 else 0.11; h = 0.48 if i == 0 else 0.22 + 0.04 * (i % 3)
        add_part(crystal(f"flame{i}", fire, h, 0.08 if i == 0 else 0.05, base=BZ + Vector((math.cos(a) * r, math.sin(a) * r, 0.50)),
                         direction=Vector((math.cos(a) * 0.15 * (i > 0), math.sin(a) * 0.15 * (i > 0), 1)), sides=7), "Root")
    C.brazier = BZ


def op_shackle_chains(o):
    """Shackles on bones with chains sagging to an anchor (default: the brazier rim)."""
    iron = mat_from(o.get("material", {"rgb": (0.18, 0.18, 0.2), "rough": 0.35, "metal": 1.0}), NAME + "_iron")
    anchor = V(o["anchor"]) if "anchor" in o else getattr(C, "brazier", Vector((0, 0.45, 0))) + Vector((-0.12, -0.05, 0.40))
    for si, hand in enumerate(o.get("bones", ["LeftHand", "RightHand"])):
        w = P(hand); fa = P(C.arm.data.bones[hand].parent.name)
        add_part(torus_mesh(f"shackle{si}", 0.045, 0.012, w + (fa - w) * 0.15, (w - fa), iron), C.arm.data.bones[hand].parent.name)
        n = o.get("links", 12)
        for i in range(n):
            t = (i + 0.5) / n
            p = w.lerp(anchor + Vector((0.08 * (1 if si % 2 == 0 else -1), 0, 0)), t); p.z -= math.sin(math.pi * t) * o.get("sag", 0.10)
            nrm = (anchor - w).normalized()
            if i % 2:
                c_ = nrm.cross(Vector((0, 0, 1))); nrm = c_.normalized() if c_.length > 1e-3 else Vector((1, 0, 0))
            add_part(torus_mesh(f"link{si}_{i}", 0.022, 0.006, p, nrm, iron, 10, 4),
                     (lambda co, t=t, hand=hand: [(hand, max(0.0, 1 - t * 1.6)), ("Root", min(1.0, t * 1.6))] if t < 0.62 else [("Root", 1.0)]))


def op_scale_plates(o):
    mt = mat_from(o.get("material", {"rgb": (0.20, 0.42, 0.30), "rough": 0.3, "metal": 0.2}), NAME + "_plates")
    def disc(name, c, nrm, r):
        bm = bmesh.new(); rot = Vector((0, 0, 1)).rotation_difference(nrm.normalized()).to_matrix().to_4x4()
        bmesh.ops.create_circle(bm, cap_ends=True, segments=6, radius=r)
        bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ rot, verts=bm.verts)
        return new_mesh_obj(name, bm, mt)
    for side, fa in ((1, "LeftForeArm"), (-1, "RightForeArm")):
        a, b = P(fa), P(fa + ".tail")
        for i in range(5):
            add_part(disc(f"plate{side}_{i}", a.lerp(b, 0.2 + 0.14 * i) + Vector((0, 0.03, 0.02)), Vector((side * 0.3, 0.6, 1)), 0.018), fa)
    neck = P("Neck")
    for i in range(6):
        a = math.radians(-60 + 24 * i)
        add_part(disc(f"neckplate{i}", neck + Vector((math.sin(a) * 0.06, math.cos(a) * 0.06, 0.01)), Vector((math.sin(a), math.cos(a), 0.2)), 0.016), "Neck")


def op_keep_clips(o):
    keep = set(o["clips"])
    ad = C.arm.animation_data
    for t in list(ad.nla_tracks):
        if t.name not in keep:
            ad.nla_tracks.remove(t)


def op_drop_clips(o):
    ad = C.arm.animation_data
    for t in list(ad.nla_tracks):
        if t.name in set(o["clips"]):
            ad.nla_tracks.remove(t)


def _copy_clip(src_name, new_name, frames):
    from bpy_extras import anim_utils
    ad = C.arm.animation_data
    src = ad.nla_tracks[src_name].strips[0]
    act = src.action.copy(); act.name = f"{NAME}_{new_name}"
    slot = next(s for s in act.slots if s.identifier == src.action_slot.identifier)
    cb = anim_utils.action_get_channelbag_for_slot(act, slot)
    for fc in cb.fcurves:
        pts = [(kp.co[0], kp.co[1]) for kp in fc.keyframe_points if kp.co[0] <= frames + 1e-4]
        fc.keyframe_points.clear(); fc.keyframe_points.add(len(pts))
        for j, (t, v) in enumerate(pts):
            fc.keyframe_points[j].co = (t, v); fc.keyframe_points[j].interpolation = 'LINEAR'
    tr = ad.nla_tracks.new(); tr.name = new_name
    st = tr.strips.new(new_name, 0, act); st.action_slot = slot
    C.new_clips[new_name] = frames / 24.0
    return act, slot, cb


def op_hips_offset_clip(o):
    """New clip = copy of a source clip with a hips height ramp (e.g. rise / sink)."""
    act, slot, cb = _copy_clip(o.get("source", "idle"), o["name"], o.get("frames", 72))
    loc = cb.fcurves.find('pose.bones["Hips"].location', index=1)
    if loc:
        for kp in loc.keyframe_points:
            t = kp.co[0] / o.get("frames", 72); e = t * t * (3 - 2 * t)
            kp.co[1] += o["from"] + (o["to"] - o["from"]) * e


def make_slither(names, N):
    act, slot, cb = _copy_clip("idle", "slither", N)
    B = C.arm.data.bones
    times = [i * 0.5 for i in range(N * 2 + 1)]
    for k, n in enumerate(names):
        amp = 0 if k < 2 else 18 + 3 * k
        ax = (B[n].matrix_local.to_3x3().inverted() @ Vector((0, 0, 1))).normalized()
        qs = [Quaternion(ax, math.radians(amp * math.sin(2 * math.pi * (t / N) - 0.9 * k))) for t in times]
        dp = f'pose.bones["{n}"].rotation_quaternion'
        for i in range(4):
            fc = cb.fcurves.find(dp, index=i)
            if fc:
                cb.fcurves.remove(fc)
            fc = cb.fcurves.new(dp, index=i, group_name=n); fc.keyframe_points.add(len(times))
            for j, t in enumerate(times):
                fc.keyframe_points[j].co = (t, qs[j][i]); fc.keyframe_points[j].interpolation = 'LINEAR'


def op_scale(o):
    flush_parts()          # accessories are built in unscaled rig space: join them before scaling
    s = o["value"]; C.arm.scale = (s, s, s)


def op_ground_offset(o):
    """Shift the model so a height (e.g. a waterline from waist_cut) sits at z=0."""
    flush_parts()
    z = getattr(C, "cut_z", 0.0) if o.get("to") == "cut" else o.get("z", 0.0)
    C.arm.location.z = -z * C.arm.scale[2]


def op_statue(o):
    """Pose the body (aim/tilt list), bake to a static stone mesh on a plinth; no rig in the output."""
    ad = C.arm.animation_data; ad.action = None
    for t in ad.nla_tracks:
        t.mute = True
    for pb in C.arm.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
    for step in o.get("pose", []):
        pb = C.arm.pose.bones[step["bone"]]
        m = pb.matrix.copy()
        if "aim" in step:
            d = V(step["aim"]).normalized()
            cur = (m.to_3x3() @ Vector((0, 1, 0))).normalized()
            r = cur.rotation_difference(d)
            if step.get("twist"):
                r = Quaternion(d, math.radians(step["twist"])) @ r
        else:
            r = Quaternion(V(step["axis"]), math.radians(step["deg"]))
        rot = (r.to_matrix() @ m.to_3x3()).to_4x4(); rot.translation = m.translation
        pb.matrix = rot; bpy.context.view_layer.update()
    flush_parts()
    bpy.context.view_layer.objects.active = C.body
    for ob in bpy.context.scene.objects:
        ob.select_set(ob is C.body)
    bpy.ops.object.modifier_apply(modifier=next(m for m in C.body.modifiers if m.type == 'ARMATURE').name)
    mw = C.body.matrix_world.copy(); C.body.parent = None; C.body.matrix_world = mw
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    C.body.vertex_groups.clear(); bpy.data.objects.remove(C.arm); C.arm = None
    for slot in C.body.material_slots:
        m = slot.material
        part = m.name.split("_", 1)[-1].split(".")[0]; m.name = f"{NAME}_{part}"
        g = 0.42 + 0.08 * random.random() if part not in ("eye", "eyeShine", "mouth") else 0.30
        b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        b.inputs["Base Color"].default_value = (g, g * 0.98, g * 0.94, 1); b.inputs["Roughness"].default_value = 0.95
        b.inputs["Metallic"].default_value = 0.0; b.inputs["Emission Strength"].default_value = 0.0
    for p in C.body.data.polygons:
        p.use_smooth = False
    if o.get("plinth", True):
        st = material(f"{NAME}_plinth", (0.36, 0.35, 0.33), rough=1.0)
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(0.7, 0.7, 0.18), verts=bm.verts); bmesh.ops.translate(bm, vec=(0, 0, -0.09), verts=bm.verts)
        pl = new_mesh_obj("plinth", bm, st)
        for ob in bpy.context.scene.objects:
            ob.select_set(ob in (C.body, pl))
        bpy.context.view_layer.objects.active = C.body; bpy.ops.object.join()
    C.body.name = NAME
    C.static = True


OPS = {k[3:]: v for k, v in list(globals().items()) if k.startswith("op_")}

# ------------------------------------------------------------------ run
for o in spec["ops"]:
    kind = o["op"]
    if kind not in OPS:
        raise SystemExit(f"unknown op '{kind}' in {SPEC_PATH}; known: {sorted(OPS)}")
    OPS[kind](o)
os.makedirs(OUTDIR, exist_ok=True)
out = os.path.join(OUTDIR, NAME + ".glb")
if C.static:
    for ob in bpy.context.scene.objects:
        ob.select_set(ob is C.body)
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True)
else:
    flush_parts()
    if getattr(C, "pending_slither", None):
        make_slither(*C.pending_slither)
    if C.chains:
        rig["CHAINS"].clear(); rig["CHAINS"].update(C.chains)
        rig["apply_dynamics"](C.arm)
    rig["export"](C.arm, C.body, out)
    # clamp clip end times to their true durations
    rep = json.load(open(C.report))
    for k, v in C.new_clips.items():
        rep["clips"][k] = {"duration_s": v}
    tmp = os.path.join(OUTDIR, f".{NAME}_report.json"); json.dump(rep, open(tmp, "w"))
    import subprocess
    subprocess.run([sys.executable if False else "python3", "-I", os.path.join(KIT, "pipeline", "fix_ends2.py"), C.src, out, tmp], check=False)
    os.remove(tmp)
print("BUILT", NAME, out)
