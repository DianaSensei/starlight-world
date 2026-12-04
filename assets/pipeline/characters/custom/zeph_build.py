"""Build Zeph (talking seedling in a pot) from scratch: mesh, rig, clips, GLB.
Blender -b --factory-startup -P zeph_build.py -- <out.glb> [<out.blend>]"""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix

args = sys.argv[sys.argv.index("--") + 1:]
OUT = args[0]
HERE = os.path.dirname(os.path.abspath(__file__))
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene
sc.render.fps = 24
col = sc.collection


def mat(name, rgb, rough=0.6):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    return m


M = {k: mat("Zeph_" + k, c) for k, c in {
    "pot": (0.72, 0.33, 0.18), "potRim": (0.80, 0.40, 0.22), "soil": (0.20, 0.12, 0.07),
    "stem": (0.38, 0.62, 0.20), "head": (0.62, 0.82, 0.36), "leaf": (0.30, 0.66, 0.22),
    "eye": (0.03, 0.03, 0.04), "white": (0.95, 0.95, 0.95), "mouth": (0.25, 0.06, 0.07), "cheek": (0.95, 0.55, 0.55)}.items()}


def lathe(name, prof, seg=20):
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0, z)) for r, z in prof]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.radians(360), steps=seg, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return me


def obj(name, me, m, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, me); col.objects.link(o); o.location = loc; me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    return o


def sph(name, r, loc, m, scale=(1, 1, 1), seg=12):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=r)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, m, loc); o.scale = scale; return o


def leaf(name, side):
    bm = bmesh.new()
    pts = [(0, 0), (0.03, 0.03), (0.06, 0.05), (0.10, 0.05), (0.14, 0.03), (0.16, 0.0), (0.14, -0.02), (0.10, -0.03), (0.06, -0.025), (0.03, -0.015)]
    vs = [bm.verts.new((x, y, 0)) for x, y in pts]; f = bm.faces.new(vs)
    ex = bmesh.ops.extrude_face_region(bm, geom=[f])
    for v in [e for e in ex["geom"] if isinstance(e, bmesh.types.BMVert)]:
        v.co.z += 0.008
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = obj(name, me, M["leaf"], (0, 0, 0.53))
    o.rotation_euler = (math.radians(10 * side), math.radians(-38), 0 if side > 0 else math.radians(180))
    return o


obj("pot", lathe("pot", [(0.0, 0.0), (0.11, 0.0), (0.12, 0.01), (0.14, 0.17), (0.135, 0.17)]), M["pot"])
obj("rim", lathe("rim", [(0.135, 0.165), (0.165, 0.165), (0.17, 0.19), (0.165, 0.215), (0.135, 0.215), (0.13, 0.19)]), M["potRim"])
obj("soil", lathe("soil", [(0.0, 0.20), (0.10, 0.198), (0.138, 0.19)]), M["soil"])
obj("stem", lathe("stem", [(0.0, 0.18), (0.022, 0.18), (0.02, 0.27), (0.018, 0.33), (0.0, 0.33)], 10), M["stem"])
hp = []
for i in range(13):
    a = math.pi * i / 12
    hp.append((max(0.11 * math.sin(a) * (1 + 0.12 * math.cos(a)), 0.0), 0.43 - 0.105 * math.cos(a)))
hp[0] = (0, hp[0][1]); hp[-1] = (0, hp[-1][1])
obj("head", lathe("head", hp, 24), M["head"])
leaf("leafL", 1); leaf("leafR", -1)
obj("tip", lathe("tip", [(0, 0.52), (0.012, 0.52), (0.01, 0.56), (0, 0.57)], 8), M["stem"])
sph("eyeL", 0.022, (0.042, -0.098, 0.445), M["eye"], (1, 0.6, 1.25))
sph("eyeR", 0.022, (-0.042, -0.098, 0.445), M["eye"], (1, 0.6, 1.25))
sph("hiL", 0.007, (0.048, -0.112, 0.457), M["white"])
sph("hiR", 0.007, (-0.036, -0.112, 0.457), M["white"])
sph("mouth", 0.02, (0, -0.104, 0.40), M["mouth"], (1.3, 0.5, 0.55))
sph("cheekL", 0.016, (0.07, -0.085, 0.415), M["cheek"], (1.2, 0.4, 0.8))
sph("cheekR", 0.016, (-0.07, -0.085, 0.415), M["cheek"], (1.2, 0.4, 0.8))
bpy.context.view_layer.update()

# ---- rig
ad = bpy.data.armatures.new("ZephRig"); arm = bpy.data.objects.new("Zeph", ad); col.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = ad.edit_bones
def EB(n, h, t, p=None, conn=False):
    b = eb.new(n); b.head = h; b.tail = t
    if p:
        b.parent = eb[p]; b.use_connect = conn
EB("Root", (0, 0, 0), (0, 0, 0.12))
EB("Stem1", (0, 0, 0.19), (0, 0, 0.26), "Root")
EB("Stem2", (0, 0, 0.26), (0, 0, 0.33), "Stem1", True)
EB("Head", (0, 0, 0.33), (0, 0, 0.52), "Stem2", True)
EB("LeafL", (0, 0, 0.53), (0.13, 0, 0.62), "Head")
EB("LeafR", (0, 0, 0.53), (-0.13, 0, 0.62), "Head")
EB("Mouth", (0, -0.10, 0.40), (0, -0.14, 0.40), "Head")
EB("EyeL", (0.042, -0.098, 0.445), (0.042, -0.13, 0.445), "Head")
EB("EyeR", (-0.042, -0.098, 0.445), (-0.042, -0.13, 0.445), "Head")
bpy.ops.object.mode_set(mode='OBJECT')

rigid = {"pot": "Root", "rim": "Root", "soil": "Root", "head": "Head", "tip": "Head", "leafL": "LeafL", "leafR": "LeafR",
         "mouth": "Mouth", "eyeL": "EyeL", "eyeR": "EyeR", "hiL": "EyeL", "hiR": "EyeR", "cheekL": "Head", "cheekR": "Head"}
meshes = [o for o in col.objects if o.type == 'MESH']
for o in meshes:
    o.data.transform(o.matrix_world); o.matrix_world = Matrix.Identity(4)
    for bn in [b.name for b in ad.bones]:
        o.vertex_groups.new(name=bn)
    if o.name == "stem":
        for v in o.data.vertices:
            z = v.co.z
            w1 = max(0, min(1, (0.27 - z) / 0.06)); w3 = max(0, min(1, (z - 0.30) / 0.03)); w2 = max(0, 1 - w1 - w3)
            for n, w in (("Stem1", w1), ("Stem2", w2), ("Head", w3)):
                if w > 0:
                    o.vertex_groups[n].add([v.index], w, 'REPLACE')
    else:
        o.vertex_groups[rigid[o.name]].add([v.index for v in o.data.vertices], 1.0, 'REPLACE')
for o in col.objects:
    o.select_set(o in meshes)
body = bpy.data.objects["head"]; bpy.context.view_layer.objects.active = body
bpy.ops.object.join()
body.name = "Zeph_body"; body.data.name = "Zeph_body"
body.parent = arm
body.modifiers.new("Armature", "ARMATURE").object = arm

exec(open(os.path.join(HERE, "zeph_anims.py")).read())

# ---- export
sc.frame_start = 0
arm.animation_data.action = None
for t in arm.animation_data.nla_tracks:
    t.mute = False
for o in col.objects:
    o.select_set(o in (arm, body))
bpy.context.view_layer.objects.active = arm
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_animations=True,
                          export_animation_mode='NLA_TRACKS', export_skins=True, export_force_sampling=False)
if len(args) > 1:
    bpy.ops.wm.save_as_mainfile(filepath=args[1])
print("ZEPH_DONE", OUT)
