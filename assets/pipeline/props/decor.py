"""Set dressing built in Blender: stool, pumpkin, standing lantern, torch, crate, stacked crates, a stack of small
barrels, a keg, a stack of planks, a log stack and a table with a cloth. Flat colours, no textures, 40 to 1200 triangles each.

Run inside Blender (bpy), move each `decor_*` object to the origin, and export it as GLB (Y up) to
packages/runtime/src/nature/<name>.glb. Z is up here, the origin is the middle of the bottom of each piece.
`barrel.py` makes the single barrel (`prop_barrel.glb`) that the stack and the keg reuse.
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector

SEG_DEF = 12


def lin(c):
    return tuple((x / 255.0) ** 2.2 for x in c)


def mat(name, rgb, rough=0.85, metal=0.0, emit=None, strength=3.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(rgb), 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*lin(emit), 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


WOOD_A = mat('wood_a', (168, 108, 58))
WOOD_B = mat('wood_b', (146, 92, 48))
WOOD_D = mat('wood_dark', (110, 70, 38))
WOOD_L = mat('wood_light', (200, 148, 86))
IRON = mat('iron', (70, 74, 82), 0.5, 0.6)
STONE = mat('stone', (128, 126, 120), 0.95)
ORANGE = mat('pumpkin', (226, 120, 34), 0.7)
GREEN = mat('stem', (84, 130, 54), 0.8)
CLOTH = mat('cloth_cream', (226, 214, 184), 0.9)
RED = mat('cloth_red', (170, 52, 44), 0.9)
GLASS = mat('lantern_glass', (255, 190, 90), 0.4, 0.0, (255, 170, 60), 4.0)
FLAME = mat('flame', (255, 170, 50), 0.5, 0.0, (255, 150, 30), 5.0)
GOLD = mat('gold', (214, 170, 60), 0.4, 0.7)


class B:
    """A mesh under construction: boxes, tapered rods and lathes, each face with its material."""

    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.mats = []

    def mi(self, m):
        if m not in self.mats:
            self.mats.append(m)
        return self.mats.index(m)

    def face(self, verts, m):
        try:
            f = self.bm.faces.new(verts)
            f.material_index = self.mi(m)
            return f
        except ValueError:
            return None

    def xf(self, pts, M):
        return [self.bm.verts.new(M @ Vector(p)) for p in pts]

    def box(self, c, s, m, rz=0.0, ry=0.0):
        M = Matrix.Translation(c) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y')
        x, y, z = s[0] / 2, s[1] / 2, s[2] / 2
        v = self.xf([(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)], M)
        for q in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.face([v[i] for i in q], m)

    def rod(self, p0, p1, r0, r1, m, seg=SEG_DEF, caps=True):
        p0, p1 = Vector(p0), Vector(p1)
        d = (p1 - p0).normalized()
        u = d.cross(Vector((0, 0, 1)))
        if u.length < 1e-4:
            u = d.cross(Vector((1, 0, 0)))
        u.normalize()
        w = d.cross(u)
        rings = []
        for p, r in ((p0, r0), (p1, r1)):
            rings.append([self.bm.verts.new(p + (u * math.cos(2 * math.pi * i / seg) + w * math.sin(2 * math.pi * i / seg)) * r) for i in range(seg)])
        for i in range(seg):
            j = (i + 1) % seg
            self.face((rings[0][i], rings[0][j], rings[1][j], rings[1][i]), m)
        if caps:
            self.face(list(reversed(rings[0])), m)
            self.face(rings[1], m)

    def lathe(self, prof, m, seg=16, M=None, mod=None):
        M = M or Matrix.Identity(4)
        rings = []
        for z, r in prof:
            rr = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                rad = r * (mod(a, z) if mod else 1.0)
                rr.append(self.bm.verts.new(M @ Vector((rad * math.cos(a), rad * math.sin(a), z))))
            rings.append(rr)
        for k in range(len(rings) - 1):
            for i in range(seg):
                j = (i + 1) % seg
                self.face((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]), m if not isinstance(m, (list, tuple)) else m[i % len(m)])
        mm = m if not isinstance(m, (list, tuple)) else m[0]
        if prof[0][1] > 1e-4:
            self.face(list(reversed(rings[0])), mm)
        if prof[-1][1] > 1e-4:
            self.face(rings[-1], mm)

    def build(self):
        old = bpy.data.objects.get(self.name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me)
        self.bm.free()
        for m in self.mats:
            me.materials.append(m)
        for p in me.polygons:
            p.use_smooth = False
        ob = bpy.data.objects.new(self.name, me)
        bpy.context.collection.objects.link(ob)
        return ob


def barrel_into(b, c=(0, 0, 0), s=1.0, lying=False, bands=None):
    prof = [(0.02, 0.33), (0.12, 0.375), (0.5, 0.42), (0.88, 0.375), (0.98, 0.33)]
    M = Matrix.Translation(c) @ Matrix.Scale(s, 4)
    if lying:
        M = Matrix.Translation(c) @ Matrix.Translation((0, 0, 0.42 * s)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Translation((0, 0, -0.5 * s)) @ Matrix.Scale(s, 4)
    b.lathe(prof, [WOOD_A, WOOD_B], seg=16, M=M)

    def rad(z):
        return next((r0 + (r1 - r0) * (z - z0) / (z1 - z0) for (z0, r0), (z1, r1) in zip(prof, prof[1:]) if z0 <= z <= z1), prof[-1][1])

    for zc in (0.13, 0.30, 0.70, 0.87):
        z0, z1 = zc - 0.03, zc + 0.03
        b.lathe([(z0, rad(z0) + 0.014), (z1, rad(z1) + 0.014)], bands or IRON, seg=16, M=M)


def crate_into(b, c=(0, 0, 0), s=0.8, rz=0.0):
    x, y, z0 = c

    def M(dx, dy, dz):
        return (x + dx * math.cos(rz) - dy * math.sin(rz), y + dx * math.sin(rz) + dy * math.cos(rz), z0 + dz)

    b.box(M(0, 0, s / 2), (s * 0.96, s * 0.96, s * 0.96), WOOD_A, rz)
    p = s * 0.10
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(M(sx * (s / 2 - p / 2), sy * (s / 2 - p / 2), s / 2), (p, p, s), WOOD_D, rz)
    for dz in (p / 2, s - p / 2):
        for sx in (-1, 1):
            b.box(M(sx * (s / 2 - p / 2), 0, dz), (p, s, p), WOOD_D, rz)
        for sy in (-1, 1):
            b.box(M(0, sy * (s / 2 - p / 2), dz), (s, p, p), WOOD_D, rz)
    b.box(M(0, 0, s / 2), (s * 0.02, s * 0.98, s * 0.16), WOOD_B, rz + math.pi / 4)


def make_all():
    objs = {}
    b = B('decor_stool')
    b.rod((0, 0, 0.40), (0, 0, 0.46), 0.22, 0.22, WOOD_A, 10)
    for k in range(3):
        a = math.radians(90 + 120 * k)
        b.rod((0.17 * math.cos(a), 0.17 * math.sin(a), 0.41), (0.24 * math.cos(a), 0.24 * math.sin(a), 0.0), 0.035, 0.03, WOOD_D, 6)
    objs['stool'] = b.build()

    b = B('decor_pumpkin')
    b.lathe([(0.0, 0.0001), (0.03, 0.22), (0.12, 0.34), (0.24, 0.37), (0.36, 0.34), (0.45, 0.22), (0.48, 0.08), (0.47, 0.02)], ORANGE, seg=20, mod=lambda a, z: 1 + 0.10 * math.cos(10 * a))
    b.rod((0, 0, 0.46), (0.02, 0, 0.58), 0.045, 0.035, GREEN, 6)
    objs['pumpkin'] = b.build()

    b = B('decor_lantern_standing')
    b.box((0, 0, 0.04), (0.26, 0.26, 0.08), STONE)
    b.rod((0, 0, 0.08), (0, 0, 1.15), 0.04, 0.03, WOOD_A, 8)
    b.rod((0, 0, 1.1), (0.2, 0, 1.1), 0.025, 0.025, WOOD_D, 6)
    b.rod((0.2, 0, 1.1), (0.2, 0, 1.0), 0.008, 0.008, IRON, 4)
    b.box((0.2, 0, 0.86), (0.14, 0.14, 0.22), GLASS)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((0.2 + sx * 0.07, sy * 0.07, 0.86), (0.025, 0.025, 0.24), IRON)
    b.box((0.2, 0, 0.985), (0.18, 0.18, 0.03), IRON)
    b.rod((0.2, 0, 1.0), (0.2, 0, 1.07), 0.10, 0.015, IRON, 4)
    b.box((0.2, 0, 0.74), (0.16, 0.16, 0.03), IRON)
    objs['lantern_standing'] = b.build()

    b = B('decor_torch')
    b.rod((0, 0, 0.0), (0, 0, 0.95), 0.04, 0.03, WOOD_A, 8)
    b.rod((0, 0, 0.9), (0, 0, 1.02), 0.05, 0.075, WOOD_D, 8)
    b.rod((0, 0, 1.02), (0, 0, 1.28), 0.07, 0.015, FLAME, 8)
    b.rod((0, 0, 1.02), (0, 0, 1.16), 0.04, 0.01, mat('flame_core', (255, 235, 150), 0.5, 0.0, (255, 225, 120), 6.0), 6)
    objs['torch'] = b.build()

    b = B('decor_crate')
    crate_into(b)
    objs['crate'] = b.build()
    b = B('decor_crates_stacked')
    crate_into(b, (-0.42, 0, 0), 0.8)
    crate_into(b, (0.42, 0, 0), 0.8)
    crate_into(b, (0.0, 0.02, 0.8), 0.8, 0.28)
    objs['crates_stacked'] = b.build()

    b = B('decor_barrel_small_stack')
    barrel_into(b, (-0.30, 0, 0), 0.55)
    barrel_into(b, (0.30, 0, 0), 0.55)
    barrel_into(b, (0, 0, 0.55), 0.55)
    objs['barrel_small_stack'] = b.build()
    b = B('decor_keg')
    barrel_into(b, (0, 0, 0), 0.6, True, GOLD)
    b.box((0.34, 0, 0.05), (0.06, 0.5, 0.1), WOOD_D)
    b.box((-0.34, 0, 0.05), (0.06, 0.5, 0.1), WOOD_D)
    objs['keg'] = b.build()

    b = B('decor_planks_stack')
    for k in range(8):
        b.box((0, (k % 2) * 0.012, 0.09 + k * 0.05), (1.0, 0.34, 0.045), WOOD_L if k % 3 else WOOD_B, rz=(k % 3 - 1) * 0.02)
    for dx in (-0.35, 0.35):
        b.box((dx, 0, 0.035), (0.08, 0.4, 0.07), WOOD_D)
    objs['planks_stack'] = b.build()

    b = B('decor_log_stack')
    r = 0.13
    for row, n in enumerate((3, 2, 1)):
        for i in range(n):
            x = (i - (n - 1) / 2) * 2 * r * 1.05
            z = r + row * 2 * r * 0.9
            b.rod((x, -0.45, z), (x, 0.45, z), r, r * 0.97, WOOD_D, 10, caps=False)
            b.rod((x, -0.45, z), (x, -0.451, z), r * 0.9, r * 0.9, WOOD_L, 10)
            b.rod((x, 0.45, z), (x, 0.451, z), r * 0.9, r * 0.9, WOOD_L, 10)
    objs['log_stack'] = b.build()

    b = B('decor_table')
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * 0.42, sy * 0.26, 0.35), (0.07, 0.07, 0.7), WOOD_D)
    b.box((0, 0, 0.72), (1.0, 0.66, 0.05), WOOD_A)
    b.box((0, 0, 0.755), (1.04, 0.70, 0.02), CLOTH)
    b.box((0, 0.36, 0.64), (1.04, 0.02, 0.15), RED)
    b.box((0, -0.36, 0.64), (1.04, 0.02, 0.15), RED)
    objs['table'] = b.build()
    return objs


make_all()
