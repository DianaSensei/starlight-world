"""The rest of the set dressing, built in Blender: flags, signs, graveyard pieces, stacks of bars, bricks, stone and cloth,
banners, bottle, candle, coins, shelf, sword and shield, bow and quiver (31 pieces, 40 to 620 triangles each, flat colours).

Run inside Blender (bpy), then export every `own_*` object together as ONE GLB (Y up) and run `gltf-transform meshopt` on it
(not `optimize`: that would merge the nodes, and the game finds each piece by its node name) to
packages/runtime/src/nature/own_decor.glb. `decor.ts` maps the KayKit piece each one replaces (OWN_NODE) and sizes it to
the piece's height. Same flat style as decor.py (stool, crate, barrels...).
"""
import math

import bmesh
import bpy
from mathutils import Matrix, Vector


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
WOOD_D = mat('wood_dark', (110, 70, 38))
WOOD_L = mat('wood_light', (200, 148, 86))
IRON = mat('iron', (70, 74, 82), 0.5, 0.6)
STONE = mat('stone', (128, 126, 120), 0.95)
STONE_D = mat('stone_dark', (92, 92, 92), 0.95)
ORANGE = mat('pumpkin', (226, 120, 34), 0.7)
GREEN = mat('stem', (84, 130, 54), 0.8)
CLOTH = mat('cloth_cream', (226, 214, 184), 0.9)
RED = mat('cloth_red', (170, 52, 44), 0.9)
BLUE = mat('cloth_blue', (56, 92, 160), 0.9)
GRN = mat('cloth_green', (64, 128, 76), 0.9)
YEL = mat('sign_yellow', (230, 184, 48), 0.7)
BONE = mat('bone', (226, 218, 196), 0.9)
DIRT = mat('grave_dirt', (96, 72, 50), 1.0)
GOLD = mat('gold', (214, 170, 60), 0.4, 0.7)
GLOW = mat('jack_glow', (255, 170, 60), 0.5, 0.0, (255, 150, 40), 4.0)
FLAME = mat('flame', (255, 170, 50), 0.5, 0.0, (255, 150, 30), 5.0)
SIGNW = mat('sign_wood', (150, 104, 60), 0.9)
IRONBAR = mat('bar_iron', (118, 126, 140), 0.4, 0.8)
COPPER = mat('bar_copper', (190, 106, 60), 0.4, 0.8)
BRICK = mat('brick_grey', (150, 148, 142), 0.95)
FUEL = mat('fuel_red', (176, 48, 40), 0.6, 0.3)
WAX = mat('wax', (236, 226, 200), 0.8)
GLASSG = mat('bottle_green', (70, 150, 90), 0.2)
LEATHER = mat('leather', (120, 78, 44), 0.9)
STEEL = mat('steel', (176, 184, 196), 0.35, 0.8)
CLOTHS = [mat('cloth_a', (196, 84, 72), 0.95), mat('cloth_b', (86, 118, 168), 0.95), mat('cloth_c', (222, 196, 120), 0.95), mat('cloth_d', (110, 150, 96), 0.95)]
PLUM = mat('feather', (232, 232, 226), 0.9)


class B:
    """A mesh under construction: boxes, tapered rods, lathes and flat extruded shapes, each face with its material."""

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

    def box(self, c, s, m, rz=0.0, ry=0.0, rx=0.0):
        M = Matrix.Translation(c) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')
        x, y, z = s[0] / 2, s[1] / 2, s[2] / 2
        v = [self.bm.verts.new(M @ Vector(p)) for p in [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]]
        for q in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.face([v[i] for i in q], m)

    def rod(self, p0, p1, r0, r1, m, seg=10, caps=True):
        p0, p1 = Vector(p0), Vector(p1)
        d = (p1 - p0).normalized()
        u = d.cross(Vector((0, 0, 1)))
        if u.length < 1e-4:
            u = d.cross(Vector((1, 0, 0)))
        u.normalize()
        w = d.cross(u)
        rings = [[self.bm.verts.new(p + (u * math.cos(2 * math.pi * i / seg) + w * math.sin(2 * math.pi * i / seg)) * r) for i in range(seg)] for p, r in ((p0, r0), (p1, r1))]
        for i in range(seg):
            j = (i + 1) % seg
            self.face((rings[0][i], rings[0][j], rings[1][j], rings[1][i]), m)
        if caps:
            self.face(list(reversed(rings[0])), m)
            self.face(rings[1], m)

    def lathe(self, prof, m, seg=14, M=None, mod=None):
        M = M or Matrix.Identity(4)
        rings = []
        for z, r in prof:
            row = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                rad = r * (mod(a, z) if mod else 1.0)
                row.append(self.bm.verts.new(M @ Vector((rad * math.cos(a), rad * math.sin(a), z))))
            rings.append(row)
        for k in range(len(rings) - 1):
            for i in range(seg):
                j = (i + 1) % seg
                self.face((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]), m)
        if prof[0][1] > 1e-4:
            self.face(list(reversed(rings[0])), m)
        if prof[-1][1] > 1e-4:
            self.face(rings[-1], m)

    def poly(self, pts, thick, m, M=None):
        """A flat shape (points in the XZ plane) with its thickness along Y."""
        M = M or Matrix.Identity(4)
        n = len(pts)
        a = [self.bm.verts.new(M @ Vector((x, -thick / 2, z))) for x, z in pts]
        b = [self.bm.verts.new(M @ Vector((x, thick / 2, z))) for x, z in pts]
        self.face(a, m)
        self.face(list(reversed(b)), m)
        for i in range(n):
            j = (i + 1) % n
            self.face((a[i], a[j], b[j], b[i]), m)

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


def hsh(a, b):
    x = math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return x - math.floor(x)


def pumpkin(b, m=ORANGE):
    b.lathe([(0.0, 0.0001), (0.03, 0.22), (0.12, 0.34), (0.24, 0.37), (0.36, 0.34), (0.45, 0.22), (0.48, 0.08), (0.47, 0.02)], m, 20, mod=lambda a, z: 1 + 0.1 * math.cos(10 * a))
    b.rod((0, 0, 0.46), (0.02, 0, 0.58), 0.045, 0.035, GREEN, 6)


def arrow(b, z, s):
    b.poly([(s * -0.45, z - 0.13), (s * 0.25, z - 0.13), (s * 0.25, z - 0.24), (s * 0.55, z), (s * 0.25, z + 0.24), (s * 0.25, z + 0.13), (s * -0.45, z + 0.13)], 0.05, YEL, Matrix.Translation((0, 0.045, 0)))


def bars(name, m):
    b = B(name)
    for layer in range(4):
        for i in range(3 if layer % 2 == 0 else 2):
            x = (i - (1 if layer % 2 == 0 else 0.5)) * 0.3
            b.box((x, 0, 0.07 + layer * 0.13), (0.27, 0.8, 0.11), m, (hsh(layer, i) - 0.5) * 0.05)
    return b.build()


def make_all():
    out = {}
    for key, cloth in (('red', RED), ('green', GRN), ('blue', BLUE)):
        b = B('own_flag_' + key)
        b.box((0, 0, 0.05), (0.3, 0.3, 0.1), STONE)
        b.rod((0, 0, 0.1), (0, 0, 2.0), 0.04, 0.035, WOOD_D, 8)
        b.rod((0, 0, 2.0), (0, 0, 2.05), 0.07, 0.07, GOLD, 8)
        b.poly([(0.0, 1.95), (0.75, 1.9), (0.55, 1.68), (0.75, 1.46), (0.0, 1.5)], 0.03, cloth, Matrix.Translation((0.04, 0, 0)))
        b.rod((0.04, 0, 1.93), (0.78, 0, 1.88), 0.012, 0.012, WOOD_D, 5)
        out['flag_' + key] = b.build()
    b = B('own_sign')
    b.rod((0, 0, 0), (0, 0, 1.2), 0.05, 0.045, WOOD_D, 8)
    b.box((0, 0, 1.0), (0.9, 0.06, 0.5), SIGNW)
    for z in (1.25, 0.75):
        b.box((0, 0, z), (0.96, 0.05, 0.04), WOOD_D)
    b.box((0, 0, 1.0), (0.96, 0.05, 0.04), WOOD_D)
    out['sign'] = b.build()
    b = B('own_sign_arrow')
    b.rod((0, 0, 0), (0, 0, 1.5), 0.05, 0.045, WOOD_D, 8)
    arrow(b, 1.25, 1)
    out['sign_arrow'] = b.build()
    b = B('own_sign_arrows')
    b.rod((0, 0, 0), (0, 0, 1.7), 0.05, 0.045, WOOD_D, 8)
    arrow(b, 1.45, 1)
    arrow(b, 1.05, -1)
    out['sign_arrows'] = b.build()
    b = B('own_gravestone')
    b.box((0, 0, 0.3), (0.55, 0.14, 0.6), STONE)
    b.poly([(-0.275, 0.6), (-0.22, 0.76), (0, 0.82), (0.22, 0.76), (0.275, 0.6)], 0.14, STONE)
    b.box((0, 0.09, 0.4), (0.3, 0.03, 0.04), STONE_D)
    b.box((0, 0.09, 0.5), (0.04, 0.03, 0.2), STONE_D)
    out['gravestone'] = b.build()
    b = B('own_grave')
    b.box((0, 0, 0.07), (0.9, 1.5, 0.14), DIRT)
    b.box((0, 0, 0.2), (0.7, 1.3, 0.12), DIRT)
    b.box((0, -0.7, 0.4), (0.4, 0.08, 0.7), STONE)
    b.box((0, -0.7, 0.78), (0.3, 0.08, 0.1), STONE)
    out['grave'] = b.build()
    b = B('own_gravemarker')
    b.rod((0, 0, 0), (0, 0, 1.0), 0.05, 0.045, WOOD_D, 6)
    b.box((0, 0, 0.72), (0.5, 0.08, 0.09), WOOD_D)
    b.box((0, 0, 0.1), (0.4, 0.4, 0.2), DIRT)
    out['gravemarker'] = b.build()
    b = B('own_coffin')
    outline = [(-0.2, -0.8), (0.2, -0.8), (0.3, -0.2), (0.2, 0.8), (-0.2, 0.8), (-0.3, -0.2)]
    lo = [b.bm.verts.new((x, y, 0.0)) for x, y in outline]
    hi = [b.bm.verts.new((x * 0.92, y * 0.96, 0.32)) for x, y in outline]
    b.face(list(reversed(lo)), WOOD_D)
    b.face(hi, WOOD_A)
    for i in range(len(outline)):
        j = (i + 1) % len(outline)
        b.face((lo[i], lo[j], hi[j], hi[i]), WOOD_D)
    b.box((0, 0.1, 0.34), (0.06, 0.9, 0.02), GOLD)
    b.box((0, 0.35, 0.34), (0.3, 0.06, 0.02), GOLD)
    out['coffin'] = b.build()
    b = B('own_skull')
    b.lathe([(0.35, 0.0001), (0.33, 0.1), (0.26, 0.18), (0.14, 0.2), (0.04, 0.14), (0.0, 0.0001)], BONE, 12)
    b.box((0, 0.14, 0.08), (0.2, 0.1, 0.1), BONE)
    for sx in (-1, 1):
        b.box((sx * 0.09, 0.17, 0.2), (0.07, 0.04, 0.07), STONE_D)
    out['skull'] = b.build()
    b = B('own_bone')
    b.rod((-0.4, 0, 0.05), (0.4, 0, 0.05), 0.045, 0.045, BONE, 8)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.lathe([(-0.05, 0.0001), (0.0, 0.07), (0.05, 0.0001)], BONE, 8, Matrix.Translation((sx * 0.42, sy * 0.045, 0.05)))
    out['bone'] = b.build()
    b = B('own_ribcage')
    b.rod((0, -0.7, 0.05), (0, 0.7, 0.05), 0.05, 0.05, BONE, 6)
    for k in range(6):
        y = -0.5 + k * 0.2
        s = 0.55 - abs(k - 2.5) * 0.06
        for sx in (-1, 1):
            b.rod((0, y, 0.05), (sx * s * 0.55, y, 0.35), 0.035, 0.03, BONE, 5)
            b.rod((sx * s * 0.55, y, 0.35), (sx * s * 0.7, y, 0.05), 0.03, 0.025, BONE, 5)
    out['ribcage'] = b.build()
    b = B('own_fence_broken')
    for i, x in enumerate((-0.8, -0.27, 0.27, 0.8)):
        b.rod((x, 0, 0), (x, 0, 0.7 - (0.25 if i == 2 else 0)), 0.05, 0.04, WOOD_D, 6)
    b.box((-0.53, 0, 0.5), (0.6, 0.05, 0.1), WOOD_A)
    b.box((-0.53, 0, 0.25), (0.6, 0.05, 0.1), WOOD_A)
    b.box((0.6, 0, 0.22), (0.5, 0.05, 0.1), WOOD_A, 0, 0, 0.5)
    out['fence_broken'] = b.build()
    b = B('own_jackolantern')
    pumpkin(b)
    for sx in (-1, 1):
        b.box((sx * 0.12, 0.34, 0.3), (0.1, 0.06, 0.1), GLOW)
    b.box((0, 0.36, 0.14), (0.24, 0.05, 0.07), GLOW)
    out['jackolantern'] = b.build()

    out['iron_bars'] = bars('own_iron_bars', IRONBAR)
    out['copper_bars'] = bars('own_copper_bars', COPPER)
    b = B('own_stone_bricks')
    for layer in range(5):
        for i in range(3):
            b.box(((i - 1) * 0.34 + (layer % 2) * 0.12, 0, 0.09 + layer * 0.17), (0.32, 0.5, 0.15), BRICK if (i + layer) % 2 else STONE, (hsh(layer, i) - 0.5) * 0.06)
    out['stone_bricks'] = b.build()
    b = B('own_stone_chunks')
    for k, (x, y, s) in enumerate(((-0.25, 0.0, 0.5), (0.3, 0.1, 0.4), (0.0, -0.3, 0.32), (0.05, 0.22, 0.28))):
        b.lathe([(-0.5 * s, 0.0001), (-0.35 * s, 0.8 * s), (0.0, 1.0 * s), (0.4 * s, 0.7 * s), (0.6 * s, 0.0001)], STONE if k % 2 else STONE_D, 7, Matrix.Translation((x, y, 0.5 * s)), lambda a, z, k=k: 1 + 0.25 * math.cos(3 * a + k))
    out['stone_chunks'] = b.build()
    b = B('own_textiles')
    for k in range(5):
        b.box((0, 0, 0.06 + k * 0.1), (0.72 - k * 0.03, 0.55, 0.09), CLOTHS[k % 4] if k < 4 else CLOTHS[0], (hsh(k, 3) - 0.5) * 0.15)
    out['textiles'] = b.build()
    b = B('own_nuggets')
    for k, (x, y, s) in enumerate(((-0.12, 0, 0.12), (0.1, 0.06, 0.1), (0.0, -0.12, 0.09), (0.18, -0.08, 0.07))):
        b.lathe([(-0.5 * s, 0.0001), (-0.3 * s, 0.9 * s), (0.1 * s, 1.0 * s), (0.5 * s, 0.0001)], IRONBAR, 6, Matrix.Translation((x, y, 0.5 * s)), lambda a, z, k=k: 1 + 0.2 * math.cos(2 * a + k))
    out['nuggets'] = b.build()
    b = B('own_fuel_barrel')
    b.lathe([(0.0, 0.4), (0.04, 0.42), (0.5, 0.42), (0.54, 0.4)], FUEL, 16)
    b.lathe([(0.12, 0.43), (0.15, 0.43)], IRON, 16)
    b.lathe([(0.25, 0.425), (0.29, 0.425)], IRON, 16)
    b.lathe([(0.54, 0.4), (0.55, 0.2)], IRON, 16)
    b.rod((0.2, 0.1, 0.55), (0.2, 0.1, 0.6), 0.06, 0.06, IRON, 8)
    out['fuel_barrel'] = b.build()

    for key, cl in (('red', RED), ('blue', BLUE)):
        b = B('own_banner_' + key)
        b.rod((-0.5, 0, 1.5), (0.5, 0, 1.5), 0.03, 0.03, WOOD_D, 8)
        b.box((0, 0, 0.05), (0.1, 0.1, 0.1), STONE)
        b.poly([(-0.42, 1.48), (0.42, 1.48), (0.42, 0.55), (0.0, 0.75), (-0.42, 0.55)], 0.03, cl)
        b.box((0, 0.02, 1.2), (0.2, 0.01, 0.2), GOLD)
        out['banner_' + key] = b.build()
    b = B('own_bottle')
    b.lathe([(0, 0.0001), (0, 0.09), (0.2, 0.1), (0.28, 0.07), (0.34, 0.032), (0.46, 0.03), (0.48, 0.04)], GLASSG, 10)
    b.lathe([(0.47, 0.035), (0.52, 0.035)], WOOD_L, 8)
    out['bottle'] = b.build()
    b = B('own_candle')
    b.rod((0, 0, 0), (0, 0, 0.04), 0.1, 0.1, IRON, 10)
    b.rod((0, 0, 0.04), (0, 0, 0.3), 0.045, 0.045, WAX, 10)
    b.rod((0, 0, 0.3), (0, 0, 0.42), 0.035, 0.0, FLAME, 8)
    out['candle'] = b.build()
    b = B('own_coins')
    for k in range(9):
        b.rod((0, 0, k * 0.03), (0, 0, k * 0.03 + 0.025), 0.13, 0.13, GOLD, 12)
    for k in range(5):
        b.rod((0.2, 0.05, k * 0.03), (0.2, 0.05, k * 0.03 + 0.025), 0.12, 0.12, GOLD, 12)
    out['coins'] = b.build()
    b = B('own_shelf')
    for z in (0.5, 0.95):
        b.box((0, 0, z), (0.9, 0.3, 0.04), WOOD_A)
    for x in (-0.44, 0.44):
        b.box((x, 0, 0.5), (0.04, 0.3, 1.0), WOOD_D)
    b.box((0, -0.14, 0.5), (0.9, 0.02, 1.0), WOOD_D)
    for k, x in enumerate((-0.25, 0.0, 0.25)):
        h = 0.68 + 0.05 * (k % 2)
        b.rod((x, 0, 0.52), (x, 0, h), 0.04, 0.04, WAX, 8)
        b.rod((x, 0, h), (x, 0, h + 0.08), 0.03, 0.0, FLAME, 6)
    b.rod((0.1, 0, 0.97), (0.1, 0, 1.12), 0.04, 0.04, WAX, 8)
    b.rod((0.1, 0, 1.12), (0.1, 0, 1.2), 0.03, 0.0, FLAME, 6)
    out['shelf'] = b.build()
    b = B('own_sword_shield')
    face = Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Translation((0, 0.06, 0.5))
    b.lathe([(0.0, 0.4), (0.04, 0.4)], WOOD_D, 16, face)
    b.lathe([(0.0, 0.42), (0.05, 0.42)], RED, 16, face)
    b.lathe([(0.04, 0.08), (0.1, 0.08)], IRON, 10, face)
    b.box((0.0, 0.15, 0.55), (0.1, 0.03, 1.0), STEEL, 0, 0, 0.45)
    b.box((0.28, 0.15, 0.18), (0.4, 0.05, 0.07), WOOD_D, 0, 0, 0.45)
    b.box((-0.2, 0.15, 0.9), (0.1, 0.03, 0.08), GOLD, 0, 0, 0.45)
    out['sword_shield'] = b.build()
    b = B('own_bow')
    pts = [(0.0, -0.55), (0.12, -0.3), (0.17, 0.0), (0.12, 0.3), (0.0, 0.55)]
    for p0, p1 in zip(pts, pts[1:]):
        b.rod((p0[0], 0, p0[1] + 0.6), (p1[0], 0, p1[1] + 0.6), 0.025, 0.025, WOOD_A, 6)
    b.rod((0, 0, 0.05), (0, 0, 1.15), 0.006, 0.006, CLOTH, 4)
    b.box((0.17, 0, 0.6), (0.05, 0.05, 0.14), LEATHER)
    out['bow'] = b.build()
    b = B('own_quiver')
    b.rod((0, 0, 0.0), (0, 0, 0.75), 0.11, 0.13, LEATHER, 12)
    b.rod((0, 0, 0.0), (0, 0, 0.03), 0.12, 0.12, WOOD_D, 12)
    for x, y in ((0.0, 0.0), (0.05, 0.04), (-0.05, 0.03), (0.03, -0.05)):
        b.rod((x, y, 0.7), (x * 1.5, y * 1.5, 1.0), 0.008, 0.008, WOOD_L, 4)
        b.rod((x * 1.5, y * 1.5, 1.0), (x * 1.6, y * 1.6, 1.1), 0.03, 0.0, PLUM, 4)
    out['quiver'] = b.build()
    return out


make_all()
