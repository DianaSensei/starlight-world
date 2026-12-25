"""Small modelling kit for Phố Đậu. Shapes are written in game axes (Y up, Z front, metres) and carry their surface in
vertex data: colour x ambient occlusion in COLOR_0, (roughness, metalness) in UV0, (glow, paint mask) in UV1."""
import math
import os
import random
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

# name: (sRGB hex, roughness, metalness, glow, takes paint)
# Leaves are told apart by roughness .82, cloth that waves by .875; wood by .72, moved by .02 to say which way its grain runs.
SURF = {
    'wood': ('b9814f', .72, 0, 0, 0), 'wood2': ('94623a', .72, 0, 0, 0), 'woodpaint': ('e8c79a', .72, 0, 0, 1),
    'bamboo': ('d9bd62', .5, 0, 0, 0), 'bamboo2': ('a98d3e', .55, 0, 0, 0), 'green': ('6fae4e', .8, 0, 0, 0),
    'iron': ('9aa5b4', .42, .5, 0, 0), 'iron2': ('66707f', .5, .5, 0, 0), 'dark': ('2f3340', .6, .2, 0, 0),
    'copper': ('d98a55', .35, .9, 0, 0), 'brass': ('e2b04a', .32, .9, 0, 0),
    'stone': ('a7a6a2', .95, 0, 0, 0), 'stone2': ('85868a', .95, 0, 0, 0), 'gold': ('ffc658', .32, .65, .08, 0), 'clay': ('ff9f8c', .42, 0, .16, 0), 'clay2': ('ee7a68', .45, 0, .1, 0), 'culm': ('86a845', .5, 0, 0, 0), 'culm2': ('b9c470', .5, 0, 0, 0), 'moss': ('6d9447', .95, 0, 0, 0), 'basalt': ('57505a', .95, 0, 0, 0), 'brick': ('c9654b', .95, 0, 0, 0), 'mortar': ('d9cdbd', .95, 0, 0, 0),
    # Rock faces, see `crag` in gfx/material.ts: roughness .985 tells them apart, .975 those under snow; the last number is how much grows or lies on them.
    'rock': ('b9b9b9', .985, 0, 0, .3), 'rockmoss': ('b9b9b9', .985, 0, 0, .9), 'rockbare': ('c6c2bb', .985, 0, 0, 0), 'rockdark': ('7c6f6f', .985, 0, 0, 0), 'rocklime': ('fbf3df', .985, 0, 0, .06), 'rockrust': ('8e5a47', .985, 0, 0, 0), 'rockgreen': ('62a78e', .985, 0, 0, 0), 'rocksnow': ('b9b9b9', .975, 0, 0, .9),
    'rubber': ('34343d', .83, 0, 0, 0), 'white': ('f4efe6', .6, 0, 0, 0), 'cream': ('f6e3bf', .85, 0, 0, 0),
    'paint': ('ffffff', .55, 0, 0, 1), 'paper': ('ffffff', .85, 0, .55, 1), 'paperdim': ('ffffff', .85, 0, .12, 1),
    'spark': ('ffffff', .5, 0, 1, 1), 'glow': ('ffd27a', .5, 0, 1, 0), 'red': ('e0483f', .55, 0, 0, 0), 'redglow': ('ff6a4a', .5, 0, .8, 0), 'cyan': ('6fe3ef', .4, 0, .7, 0),
    'blue': ('3f74d8', .55, 0, 0, 0), 'yellow': ('ffc233', .55, 0, 0, 0), 'foam': ('ff9a4d', .8, 0, 0, 0), 'pink': ('ff8fb8', .6, 0, 0, 0),
    'pcb': ('2c8c6a', .5, .1, 0, 0), 'chip': ('22252d', .4, .1, 0, 0), 'glass': ('bfe9f2', .08, 0, 0, 0), 'solar': ('1f3f86', .2, .3, 0, 0),
    'ice': ('bfe6f7', .12, 0, .06, 0), 'snow': ('f3f8ff', .8, 0, 0, 0), 'leaf': ('5fa04a', .82, 0, 0, 0), 'leaf2': ('86bf57', .82, 0, 0, 0), 'pine': ('3f7a5a', .82, 0, 0, 0), 'pinelight': ('5d9a68', .82, 0, 0, 0), 'leafdeep': ('4a8a45', .82, 0, 0, 0), 'bloom': ('fff6f4', .82, 0, 0, .66), 'bloom2': ('f3dfe4', .82, 0, 0, .8), 'petal': ('fff4f2', .8, 0, 0, .74), 'bloomcore': ('f6d3d6', .9, 0, 0, .74), 'pollen': ('ffcf5a', .82, 0, 0, 0), 'leafshade': ('2f6338', .82, 0, 0, 0),
    # Lacquer, glaze, silk and what lies on the counters of the market.
    'lacquer': ('7a2420', .34, 0, 0, 0), 'lacquer2': ('24413f', .34, 0, 0, 0), 'letters': ('ffd98a', .45, 0, .4, 0), 'ink': ('3a2a26', .8, 0, 0, 0), 'inkred': ('c0392f', .8, 0, 0, 0), 'chalk': ('f2f0e6', .8, 0, .12, 0),
    'glaze': ('eef2ee', .16, 0, 0, 0), 'glazeblue': ('2c58a8', .2, 0, 0, 0), 'celadon': ('8cbf9f', .18, 0, 0, 0), 'glazebrown': ('7b4527', .24, 0, 0, 0),
    'silkred': ('cf3a3c', .89, 0, 0, 0), 'silkblue': ('2f62b5', .89, 0, 0, 0), 'silkgreen': ('3c9a72', .89, 0, 0, 0), 'silkgold': ('eeb23c', .89, 0, 0, 0), 'silkpink': ('f08bb0', .89, 0, 0, 0), 'silkviolet': ('7d56b8', .89, 0, 0, 0), 'sack': ('cdb083', .9, 0, 0, 0),
    'orange': ('ff8c26', .5, 0, 0, 0), 'mango': ('f5b335', .45, 0, 0, 0), 'banana': ('f7d548', .5, 0, 0, 0), 'pitaya': ('e23b78', .45, 0, 0, 0), 'chilli': ('d62d20', .3, 0, 0, 0), 'garlic': ('f1e6dc', .6, 0, 0, 0), 'fish': ('a9bccb', .22, .25, 0, 0), 'fishred': ('e0644e', .28, .1, 0, 0), 'broth': ('b9772f', .12, 0, 0, 0), 'turmeric': ('eba21c', .95, 0, 0, 0), 'pepper': ('4a4038', .95, 0, 0, 0), 'paprika': ('c2371f', .95, 0, 0, 0), 'cane': ('c79a55', .78, 0, 0, 0), 'purple': ('8a4a86', .5, 0, 0, 0),
    'limewash': ('fbeed8', .8, 0, 0, .36), 'curtain': ('e9896a', .83, 0, .3, 0), 'slate': ('2d3a38', .8, 0, 0, 0), 'water': ('24505a', .06, 0, 0, 0), 'drop': ('719bab', .1, 0, 1, 0),
    'ironore': ('b0563a', .8, .25, 0, 0), 'copperore': ('3fae86', .7, .15, 0, 0), 'sulfur': ('f0d63c', .75, 0, 0, 0), 'lime': ('e6e0d0', .95, 0, 0, 0), 'sand': ('e8cf98', .95, 0, 0, 0),
    'black': ('16171d', .5, 0, 0, 0), 'eye': ('1b1a22', .25, 0, 0, 0), 'thatch': ('c9a15a', .95, 0, 0, 0), 'rope': ('dfc083', .95, 0, 0, 0), 'tile': ('8c3d3a', .7, 0, 0, 0), 'tile2': ('3f5f7a', .7, 0, 0, 0),
    # Timber, bars, poles and bricks that take their whole colour from each copy: a mask of .96 tells the shader that no wood shows through.
    'plank': ('ffffff', .72, 0, 0, .96), 'plank2': ('ccc4c2', .72, 0, 0, .96), 'plankgap': ('55504d', .72, 0, 0, .96), 'bar': ('ffffff', .42, .5, 0, .96), 'bar2': ('b4b8bf', .5, .5, 0, .96),
    'pole': ('ffffff', .5, 0, 0, .96), 'pole2': ('c0b49a', .55, 0, 0, .96), 'clinker': ('ffffff', .95, 0, 0, .96), 'pane': ('d6f1f6', .06, 0, .1, 0), 'icepane': ('bfe6f7', .1, 0, .4, 0), 'iceedge': ('eef9ff', .3, 0, .6, 0), 'icecloud': ('f1fbff', .5, 0, .1, 0), 'foam2': ('e07f36', .8, 0, 0, 0), 'webbing': ('f1ece2', .85, 0, 0, 0), 'glint': ('ffffff', .2, 0, .34, 0), 'nail': ('4b4a4d', .45, .6, 0, 0), 'bracket': ('4d5463', .45, .6, 0, 0), 'cord': ('ead9b0', .85, 0, 0, 0), 'hole': ('3a2c1a', .95, 0, 0, 0),
    # What beans are made of and wear. `print` and `crease` are the paper of the body, lighter and darker than its paint.
    'print': ('ffffff', .85, 0, .55, .52), 'crease': ('b9aeb4', .85, 0, .4, .97), 'glove': ('fbf6ec', .78, 0, .1, 0), 'gloveseam': ('c9bfae', .8, 0, 0, 0), 'leather': ('8a5533', .52, 0, 0, 0), 'leather2': ('5f3822', .56, 0, 0, 0), 'toecap': ('d9a05c', .5, 0, 0, 0), 'sole': ('3a3436', .8, 0, 0, 0), 'welt': ('f2e4c6', .8, 0, 0, 0), 'knit': ('f2f2f2', .9, 0, 0, 1), 'iris': ('6d4636', .3, 0, .1, 0), 'blush': ('ff9a9f', .6, 0, .22, 0), 'lips': ('8f2f37', .4, 0, .1, 0), 'tongue': ('ff7f86', .45, 0, .2, 0),
    'check0': ('fffaf0', .9, 0, 0, .1), 'check1': ('ffffff', .9, 0, 0, .55), 'check2': ('ffffff', .9, 0, 0, 1), 'weave': ('d3ad62', .62, 0, 0, 0), 'weave2': ('a67c3c', .7, 0, 0, 0), 'inkblue': ('3f74d8', .7, 0, 0, 0),
    # Clothes of the townspeople. Hair and hides take their whole colour from each copy.
    'hem': ('c4bcb8', .9, 0, 0, 1), 'hide': ('ffffff', .56, 0, 0, .96), 'hide2': ('a5968f', .6, 0, 0, .96), 'hair': ('ffffff', .76, 0, 0, .96), 'hair2': ('d3ccc8', .76, 0, 0, .96), 'wool': ('ffffff', .92, 0, 0, 1), 'wool2': ('a79ea8', .92, 0, 0, 1), 'woolwhite': ('f7f2e8', .92, 0, 0, 0), 'mother': ('f3ece0', .3, 0, .05, 0), 'flame': ('ffbf5c', .5, 0, .8, 0),
    'linen': ('fbf8f1', .9, 0, 0, 0), 'straw': ('c7a566', .95, 0, 0, 0), 'straw2': ('9c7c45', .95, 0, 0, 0), 'goggle': ('3f8f96', .1, 0, .05, 0), 'woolred': ('d8413c', .92, 0, 0, 0), 'woolred2': ('a52a30', .92, 0, 0, 0), 'silkink': ('27304c', .89, 0, 0, 0), 'thatch2': ('ae8748', .95, 0, 0, 0),
    'melon': ('4e9a45', .4, 0, 0, 0), 'melon2': ('2d6b36', .4, 0, 0, 0), 'egg': ('fbeedd', .5, 0, 0, 0), 'cloth': ('ffffff', .9, 0, 0, 1), 'flag': ('ffffff', .875, 0, 0, 1), 'flagtrim': ('d9d0c2', .875, 0, 0, 1), 'flagcream': ('f8ecd2', .875, 0, 0, 0), 'flagred': ('d8433a', .875, 0, 0, 0), 'flagink': ('2b2530', .875, 0, 0, 0), 'sailcloth': ('ffffff', .9, 0, .03, 1), 'sailseam': ('c9bba6', .9, 0, .02, 1), 'canopy': ('ffffff', .82, 0, 0, 1), 'canopy2': ('d8d8d8', .82, 0, 0, 1), 'skin': ('ffe9c9', .6, 0, .3, 0), 'plaster': ('f3e4c8', .95, 0, 0, 0), 'steel': ('c9d2dc', .25, .9, 0, 0),
}


def rough_of(key, axis):
    r = SURF[key][1]
    return r + (axis - 1) * .02 if r == .72 else r


def lin(h):
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4)
    return out


FONT = '../../node_modules/@fontsource/baloo-2/files/baloo-2-%s-800-normal.woff2'
FONTS = {}


def font(part):
    if part not in FONTS:
        FONTS[part] = bpy.data.fonts.load(os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), FONT % part)))
    return FONTS[part]


class Shape:
    # Models that stand around this one and darken it, though they are not part of it.
    by = ()
    # Below 1, round things get fewer sides: for small copies that nobody sees from close by.
    fine = 1

    def __init__(self, name, speck=0):
        self.name = name
        # How large a dot of the screen is where this model is looked at from, metres: nothing smaller than that is worth a triangle.
        # 0 for a model that is seen from close by. See `light`.
        self.speck = speck
        self.bm = bmesh.new()
        self.layer = self.bm.faces.layers.int.new('surf')
        self.keys = list(SURF)
        self.axis = self.bm.faces.layers.int.new('axis')
        # Normal in game axes that replaces the one of the face; zero means none.
        self.nrm = self.bm.verts.layers.float_vector.new('nrm')
        # Where the origin of what is added next lies, and which way it is turned; None is the middle of the model.
        self.frame = None
        # What is added next is this much lighter or darker: one number, or one for red, green and blue.
        self.tone = 1
        self.tones = self.bm.faces.layers.float_vector.new('tone')
        # Faces of round things, which stay smooth however few sides are left of them.
        self.round = self.bm.faces.layers.int.new('round')
        # What a corner is dyed on top of that, for colours that run into each other.
        self.dyes = self.bm.verts.layers.float_vector.new('dye')

    def _add(self, tmp, surf, at, rot, bevel, seg=None, bent=False):
        if self.speck:
            size = sorted(max(v.co[i] for v in tmp.verts) - min(v.co[i] for v in tmp.verts) for i in range(3))
            # What shines is seen from farther away.
            if size[2] < self.speck * (1.1 if SURF[surf][3] > .3 else 2.2) or size[1] < self.speck * .45:
                tmp.free()
                return self
            seg = 1
        if bevel > self.speck * 2.2:
            seg = seg or (2 if bevel >= .024 else 1)
            bmesh.ops.bevel(tmp, geom=[e for e in tmp.edges if e.calc_face_angle(0) > .6], offset=bevel, segments=seg, affect='EDGES', profile=.7, clamp_overlap=True)
        m = Matrix.Translation(Vector(at)) @ Euler(rot, 'XYZ').to_matrix().to_4x4()
        tmp.transform(self.frame @ m if self.frame else m)
        me = bpy.data.meshes.new('t')
        tmp.to_mesh(me)
        tmp.free()
        n = len(self.bm.faces)
        self.bm.from_mesh(me)
        bpy.data.meshes.remove(me)
        self.bm.faces.ensure_lookup_table()
        k = self.keys.index(surf)
        new = self.bm.faces[n:]
        pts = [v.co for f in new for v in f.verts]
        span = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
        axis = span.index(max(span))
        tone = Vector(self.tone if isinstance(self.tone, tuple) else (self.tone,) * 3) - Vector((1, 1, 1))
        for f in new:
            f[self.layer] = k
            f[self.axis] = axis
            f[self.tones] = tone
            f[self.round] = bent
        return self

    @contextmanager
    def place(self, at, rot=(0, 0, 0), k=1):
        """Everything drawn inside is turned, scaled and moved as one."""
        v0, f0 = len(self.bm.verts), len(self.bm.faces)
        was, self.speck = self.speck, self.speck / k
        yield self
        self.speck = was
        turn = Euler(rot, 'XYZ').to_matrix()
        self.bm.verts.ensure_lookup_table()
        self.bm.faces.ensure_lookup_table()
        o = Vector(at)
        for v in self.bm.verts[v0:]:
            v.co = turn @ (v.co * k) + o
            v[self.nrm] = turn @ v[self.nrm]
        # The grain of the wood turns with it.
        to = [max(range(3), key=lambda i, a=a: abs(turn[i][a])) for a in range(3)]
        for f in self.bm.faces[f0:]:
            f[self.axis] = to[f[self.axis]]

    @contextmanager
    def dyed(self, tint):
        """What is drawn inside gets its colours corner by corner: `tint(place)` says how much red, green and blue, 1 for as much as its surface has."""
        n = len(self.bm.verts)
        yield self
        self.bm.verts.ensure_lookup_table()
        for v in self.bm.verts[n:]:
            v[self.dyes] = Vector(tint(v.co)) - Vector((1, 1, 1))

    def turn(self, at, x, y, z):
        """From here on the axes of what is added point along x, y and z, and its origin lies at `at`."""
        m = Matrix((x, y, z)).transposed().to_4x4()
        m.translation = Vector(at)
        self.frame = m
        return self

    def faces(self, polys, surf):
        """Polygons that stand as they are given: anticlockwise seen from outside. Corners at the same place are one."""
        t = bmesh.new()
        seen = {}
        for pts in polys:
            vs = []
            for p in pts:
                k = tuple(round(c, 5) for c in p)
                if k not in seen:
                    seen[k] = t.verts.new(p)
                if seen[k] not in vs:
                    vs.append(seen[k])
            if len(vs) > 2:
                t.faces.new(vs)
        return self._add(t, surf, (0, 0, 0), (0, 0, 0), 0)

    def slab(self, line, top, drop, slope, surf):
        """A flat piece that looks along +Z: its outline anticlockwise, its face at height `top`, and a rim that falls `drop` over `slope`."""
        line = self.plain(line, True)
        n = len(line)
        c = [Vector(p) for p in line]
        inner = []
        for i in range(n):
            a, b = (c[i] - c[i - 1]).normalized(), (c[(i + 1) % n] - c[i]).normalized()
            side = Vector((-a.y - b.y, a.x + b.x))
            k = side.length_squared
            # Where both sides moved inwards meet.
            inner.append(c[i] + side * (2 * slope / k if k > .4 else slope))
        up = [(*p, top) for p in inner]
        low = [(*p, top - drop) for p in c]
        return self.faces([up] + [[low[i], low[(i + 1) % n], up[(i + 1) % n], up[i]] for i in range(n)], surf)

    def loft(self, rows, surf, ends=(True, True), closed=True):
        """A skin over rows of points, each row like the one before: shoes, cuffs, baskets. `ends`: is the first, is the last row filled?"""
        rows = self.plain(rows)
        rows = list(zip(*self.plain(list(zip(*rows)), closed)))
        t = bmesh.new()
        vs = [[t.verts.new(p) for p in row] for row in rows]
        n = len(vs[0])
        for a, b in zip(vs, vs[1:]):
            for i in range(n if closed else n - 1):
                k = (i + 1) % n
                t.faces.new((a[i], a[k], b[k], b[i]))
        for on, row in zip(ends, (vs[0][::-1], vs[-1])):
            if on and closed:
                t.faces.new(row)
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._add(t, surf, (0, 0, 0), (0, 0, 0), 0)

    def melt(self, draw, surf, tris=600, voxel=.006, smooth=6):
        """Grows several shapes into one skin without seams, as if kneaded out of one lump: gloves, shoes, bundles."""
        t = Shape('melt')
        draw(t)
        me = bpy.data.meshes.new('melt')
        t.bm.to_mesh(me)
        t.bm.free()
        ob = bpy.data.objects.new('melt', me)
        bpy.context.collection.objects.link(ob)
        re = ob.modifiers.new('one', 'REMESH')
        re.mode = 'VOXEL'
        re.voxel_size = voxel
        sm = ob.modifiers.new('soft', 'SMOOTH')
        sm.factor = .5
        sm.iterations = smooth
        full = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        full.calc_loop_triangles()
        de = ob.modifiers.new('light', 'DECIMATE')
        de.ratio = min(1, tris * min(1, self.fine) ** 2 * (.3 if self.speck else 1) / max(1, len(full.loop_triangles)))
        out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        b = bmesh.new()
        b.from_mesh(out)
        bpy.data.objects.remove(ob)
        for m in (me, full, out):
            bpy.data.meshes.remove(m)
        return self._add(b, surf, (0, 0, 0), (0, 0, 0), 0)

    def stud(self, at, r, h, surf, seg=6, turn=0):
        """The head of a nail, a rivet or a bolt that looks along +Z."""
        x, y, z = at
        seg = self.sides(seg, r)
        r *= self.wide(seg)
        ring = [(x + math.cos(turn + i / seg * math.tau) * r, y + math.sin(turn + i / seg * math.tau) * r, z) for i in range(seg)]
        return self.faces([[ring[i], ring[(i + 1) % seg], (x, y, z + h)] for i in range(seg)], surf)

    def box(self, at, size, surf, bevel=.018, rot=(0, 0, 0), taper=None):
        t = bmesh.new()
        bmesh.ops.create_cube(t, size=1)
        if min(size) < self.speck * .5:
            # A sheet: nobody sees its edges.
            i = min(range(3), key=lambda k: size[k])
            t.normal_update()
            bmesh.ops.delete(t, geom=[f for f in t.faces if abs(f.normal[i]) < .5], context='FACES')
        for v in t.verts:
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
            if taper and v.co.y > 0:
                v.co.x *= taper
                v.co.z *= taper
        return self._add(t, surf, at, rot, min(bevel, min(size) * .45))

    def cyl(self, at, r, h, surf, axis='y', seg=18, bevel=.012, r2=None, rot=(0, 0, 0)):
        t = bmesh.new()
        r2 = r if r2 is None else r2
        seg = self.sides(seg, max(r, r2))
        r, r2 = r * self.wide(seg), r2 * self.wide(seg)
        b = min(bevel, r * .4, r2 * .4, h * .4)
        b = b if b > self.speck * 1.5 else 0
        prof = [(0, -h / 2), (r - b, -h / 2), (r, -h / 2 + b), (r2, h / 2 - b), (r2 - b, h / 2), (0, h / 2)]
        if b < 1e-5:
            prof = [prof[0], prof[1], prof[3], prof[5]]
        rows = []
        for rr, y in prof:
            rows.append([t.verts.new((0, y, 0))] if rr < 1e-6 else [t.verts.new((math.cos(i / seg * math.tau) * rr, y, math.sin(i / seg * math.tau) * rr)) for i in range(seg)])
        for a, c in zip(rows, rows[1:]):
            for i in range(seg):
                k = (i + 1) % seg
                t.faces.new((a[0], c[i], c[k]) if len(a) == 1 else (a[i], c[0], a[k]) if len(c) == 1 else (a[i], c[i], c[k], a[k]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        t.transform(Euler({'y': (0, 0, 0), 'z': (math.pi / 2, 0, 0), 'x': (0, 0, -math.pi / 2)}[axis]).to_matrix().to_4x4())
        return self._add(t, surf, at, rot, 0, bent=True)

    def sides(self, n, r=None):
        """How many of its `n` sides something round keeps, `r` its radius."""
        if self.speck and r:
            # How far something with so many sides strays from round, as a share of its radius, when it is drawn as `wide` as this.
            return min(n, next((k for k, off in ((3, .395), (4, .215), (6, .093), (8, .052), (16, .0129)) if off * r < .5 * self.speck), 32))
        return n if self.fine >= 1 else max(min(n, 6), round(n * self.fine))

    def wide(self, n):
        """How much farther out the corners of something round lie, so that with its few sides it looks as wide as it is."""
        return math.pi / n / math.sin(math.pi / n) if self.speck else 1

    def plain(self, line, closed=False, k=.4):
        """The same line with only those of its points that move it by at least the share `k` of a dot. A point may be a whole row of points."""
        least = self.speck * k
        if not least or len(line) < (4 if closed else 3):
            return line
        rows = [[Vector((*p, 0)) if len(p) == 2 else Vector(p) for p in (q if isinstance(q[0], (tuple, list, Vector)) else (q,))] for q in line]

        def off(i, a, b):
            worst = 0
            for p, u, v in zip(rows[i], rows[a], rows[b]):
                d = v - u
                k = min(1, max(0, (p - u).dot(d) / max(1e-12, d.length_squared)))
                worst = max(worst, (u + d * k - p).length)
            return worst

        def keep(a, b):
            if b - a < 2:
                return []
            far, i = max((off(i, a, b % len(rows)), i) for i in range(a + 1, b))
            return keep(a, i) + [i] + keep(i, b) if far > least else []
        n = len(rows)
        if not closed:
            return [line[i] for i in (0, *keep(0, n - 1), n - 1)]
        # A ring is two lines between the points that lie farthest from each other.
        half = max(range(1, n), key=lambda i: (rows[i][0] - rows[0][0]).length)
        kept = [0, *keep(0, half), half, *keep(half, n)]
        return [line[i] for i in kept] if len(kept) > 2 else line

    def ball(self, at, r, surf, scale=(1, 1, 1), seg=18, rot=(0, 0, 0)):
        t = bmesh.new()
        seg = self.sides(seg, r * sorted(scale)[1])
        bmesh.ops.create_uvsphere(t, u_segments=max(4, seg), v_segments=max(3, seg // 2) if self.speck else max(6, seg * 2 // 3), radius=r * self.wide(max(4, seg)))
        t.transform(Matrix.Diagonal((*scale, 1)) @ Euler((-math.pi / 2, 0, 0)).to_matrix().to_4x4())
        return self._add(t, surf, at, rot, 0, bent=True)

    def rock(self, at, r, surf, seed=0, squash=.8, sub=2, rough=.07):
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=min(sub, 1) if r < self.speck * 14 else sub, radius=r)
        for v in t.verts:
            n = math.sin(v.co.x * 7.1 + seed) + math.sin(v.co.y * 6.3 + seed * 2.1) + math.sin(v.co.z * 8.7 + seed * .7)
            v.co *= 1 + n * rough
            v.co.y *= squash
        return self._add(t, surf, at, (0, seed, 0), 0)

    def _cards(self, cards, normal):
        """Adds single faces, a list of (corners, surface), and gives every corner the normal `normal(point)`."""
        verts = self.bm.verts
        for pts, surf in cards:
            vs = [verts.new(p) for p in pts]
            for v in vs:
                v[self.nrm] = normal(v.co).normalized()
            k = self.keys.index(surf)
            for i in range(1, len(vs) - 1):
                f = self.bm.faces.new((vs[0], vs[i], vs[i + 1]))
                f[self.layer] = k
        return self

    def spray(self, at, a, n, l, surf, light, rnd):
        """Long pointed leaves hanging from the end of a twig that grows towards angle `a`."""
        o = Vector(at)
        cards = []
        for i in range(n):
            t = a + (i / max(1, n - 1) - .5) * 2.3 + rnd.uniform(-.2, .2)
            out = Vector((math.cos(t), rnd.uniform(-.35, .25), math.sin(t))).normalized()
            side = out.cross(Vector((0, 1, 0))).normalized()
            k = l * rnd.uniform(.7, 1.15)
            w = k * .085
            mid = o + out * k * .4 + Vector((0, .02 * k, 0))
            tip = o + out * k * .92 - Vector((0, k * rnd.uniform(.2, .5), 0))
            s = light if i % 3 == 0 else surf
            for sign in (1, -1):
                cards.append(([o, mid + side * w * sign, tip, mid - side * w * sign], s))
        c = o - Vector((math.cos(a) * .3, .5, math.sin(a) * .3))
        return self._cards(cards, lambda p: p - c)

    def leafy(self, at, r, surf, light, seed=0, squash=.84, n=130, leaf=.3, under=False, oval=True, hid=None, core=None):
        """A ball of leaves: a dark core with separate leaves standing off it. They are lit as one soft ball.
        under: seen from below as well, so leaves go all the way round and the core is round. oval: real leaves, not plain kites.
        hid: tells which spots nobody can see; no leaf grows there. core: the surface of the core, which then lies deeper."""
        rnd = random.Random(repr((at, r, seed)))
        c = Vector(at)
        self.rock(at, r * (.76 if under else .82 if core else .86), core or ('leafshade' if under else surf), seed, squash, 3 if under else 2, .03 if under else .07)
        size = leaf * r ** .45
        cards = []
        for i in range(n):
            y = 1 - 2 * (i + .5) / n
            if under:
                # The more so the nearer they are to the eyes below.
                y = y - .16 * (1 - y * y)
            # Few leaves underneath, where nobody looks.
            if y < -.72 and not under and not core:
                continue
            a = i * 2.399963 + rnd.uniform(-.2, .2)
            if core:
                # People walk below the crown: the underside gets its share, and its leaves hang.
                y = y - .12 * (1 - y * y)
            q = math.sqrt(1 - y * y)
            d = Vector((math.cos(a) * q, y, math.sin(a) * q))
            p = c + Vector((d.x, d.y * squash, d.z)) * r * (rnd.uniform(.76, .97) if core else rnd.uniform(.84, 1.03))
            if hid and hid(p):
                continue
            # Leaves hang outwards and down, each turned a little its own way.
            side = d.cross(Vector((0, 1, 0)))
            side = side.normalized() if side.length > .05 else Vector((1, 0, 0))
            down = side.cross(d).normalized() * -1
            spin = rnd.uniform(-.9, .9)
            along = (down * math.cos(spin) + side * math.sin(spin) + d * (rnd.uniform(.1, .45) + 2 * max(0, -y) * (1 + y) if under else rnd.uniform(.25, .8) * (1 - .75 * y * y if core else 1))).normalized()
            wide = along.cross(d).normalized()
            up = wide.cross(along).normalized()
            if up.dot(d) < 0:
                up = -up
            l = size * rnd.uniform(.75, 1.2)
            w = l * .34
            tip = p + along * l
            mid = p + along * l * .45 + up * l * .07
            tone = light if rnd.random() < .35 + .4 * max(0, y) else surf
            if oval:
                # A pointed oval, its belly nearer to the stalk.
                low, high = p + along * l * .27 + up * l * .05, p + along * l * .62 + up * l * .06
                cards.append(([p, low - wide * w * .72, high - wide * w * .62, tip, high + wide * w * .62, low + wide * w * .72], tone))
            else:
                cards.append(([p, mid - wide * w, tip, mid + wide * w], tone))
        # Front faces must look away from the middle.
        out = []
        for pts, s in cards:
            nn = (pts[1] - pts[0]).cross(pts[-1] - pts[0])
            out.append((pts if nn.dot(sum(pts, Vector()) / len(pts) - c) > 0 else pts[::-1], s))
        return self._cards(out, lambda q: Vector(((q.x - c.x), (q.y - c.y) / squash + r * .25, (q.z - c.z))))

    def bloom(self, at, r, n, size, seed=0, squash=.84, hid=None, near=True):
        """A ball of five-petalled flowers, each looking its own way outwards, over a darker core of the same colour.
        near: with broad petals and a yellow heart. The others keep the leaves and the dark between the flowers, or the tree is paler from afar."""
        rnd = random.Random(repr((at, r, seed)))
        c = Vector(at)
        self.rock(at, r * (.7 if near else .82), 'bloomcore', seed, squash, 2, .05)
        cards = []
        for i in range(n * 2 // 5 if near else 0):
            # Broad flowers lie flat round the core, so that every gap between the open ones shows petals.
            y = 1 - 2 * (i + .5) / (n * 2 // 5)
            a = i * 2.399963 + rnd.uniform(-.3, .3)
            q = math.sqrt(1 - y * y)
            d = Vector((math.cos(a) * q, y, math.sin(a) * q))
            p = c + Vector((d.x, d.y * squash, d.z)) * r * rnd.uniform(.76, .84)
            if hid and hid(p):
                continue
            up = (d + Vector([rnd.uniform(-.16, .16) for _ in range(3)])).normalized()
            u = up.cross(Vector((.3, 1, .2))).normalized()
            v = up.cross(u)
            l, turn = size * rnd.uniform(1.25, 1.6), rnd.uniform(0, 6)
            star = [(turn + j * math.tau / 10, (1, .62)[j % 2]) for j in range(10)]
            cards.append(([p + (u * math.cos(t) + v * math.sin(t)) * l * k for t, k in star], 'bloom2' if i % 3 else 'bloom'))
        for i in range(n):
            # Between the open flowers sit small ones that show no heart yet, and here and there the first leaves.
            small = near and i % 5 in (1, 3)
            y = 1 - 2 * (i + .5) / n
            a = i * 2.399963 + rnd.uniform(-.25, .25)
            q = math.sqrt(1 - y * y)
            d = Vector((math.cos(a) * q, y, math.sin(a) * q))
            p = c + Vector((d.x, d.y * squash, d.z)) * r * (rnd.uniform(.8, .92) if small else rnd.uniform(.88, 1.06))
            if hid and hid(p):
                continue
            up = (d + Vector([rnd.uniform(-.45, .45) for _ in range(3)])).normalized()
            u = up.cross(Vector((.3, 1, .2))).normalized()
            v = up.cross(u)
            l = size * rnd.uniform(.72, 1.15) * (.74 if small else 1)
            if i % 13 == 6:
                w = v * l * .32
                cards.append(([p, p + u * l * .5 + w + up * l * .2, p + u * l * 1.25 + up * l * .5, p + u * l * .5 - w + up * l * .2], 'leaf2'))
                continue
            tone = 'bloom' if rnd.random() < (.72 if near else .5) else 'bloom2'
            turn = rnd.uniform(0, 6)
            at2 = lambda t, k, h: p + (u * math.cos(t) + v * math.sin(t)) * l * k + up * l * h  # noqa: E731, B023
            for j in range(5):
                t = turn + j * math.tau / 5
                # Petals lie like a shallow cup, broad near the end.
                if near and not small:
                    cards.append(([at2(t, .1, .02), at2(t + .5, .72, .13), at2(t + .16, 1, .2), at2(t - .16, 1, .2), at2(t - .5, .72, .13)], tone))
                else:
                    cards.append(([p, at2(t + .5, .8, .13), at2(t, 1, .2), at2(t - .5, .8, .13)], tone))
            if near and not small:
                cards.append(([at2(turn + j * math.tau / 5 + .6, .2, .07) for j in range(5)], 'pollen'))
        out = []
        for pts, s in cards:
            nn = (pts[1] - pts[0]).cross(pts[-1] - pts[0])
            out.append((pts if nn.dot(sum(pts, Vector()) / len(pts) - c) > 0 else pts[::-1], s))
        return self._cards(out, lambda q: Vector(((q.x - c.x), (q.y - c.y) / squash + r * .3, (q.z - c.z))))

    def tuft(self, n, h, spread, dark, light, seed=0, w=.035):
        """Blades of grass that lean out and bend over, lit from above like the lawn around them."""
        rnd = random.Random(seed)
        cards = []
        for i in range(n):
            a = i * 2.399963 + rnd.uniform(-.3, .3)
            out = Vector((math.cos(a), 0, math.sin(a)))
            side = Vector((-out.z, 0, out.x))
            p = out * rnd.uniform(.01, spread * .4)
            k = h * rnd.uniform(.65, 1.15)
            lean = rnd.uniform(.12, .6) * k
            m = p + out * lean * .35 + Vector((0, k * .62, 0))
            t = p + out * lean + Vector((0, k, 0))
            ww = side * w * rnd.uniform(.7, 1.1)
            for pts in ([p - ww, p + ww, m + ww * .75, m - ww * .75], [m - ww * .75, m + ww * .75, t]):
                s = light if pts[-1] is t or rnd.random() < .3 else dark
                cards.append((pts, s))
                cards.append(([v.copy() for v in pts[::-1]], s))
        return self._cards(cards, lambda q: Vector((q.x * .7, 1, q.z * .7)))

    def bough(self, at, a, l, rise, droop, wide, surf, light, snow=None, n=5, rnd=random, few=1):
        """A branch of needles that grows towards angle `a`: pointed fingers on both sides of a stem that bends down. Snow lies on it.
        `few`: so many fingers are one, for eyes far away; it covers what they would."""
        o = Vector(at)
        out = Vector((math.cos(a), 0, math.sin(a)))
        side = Vector((-out.z, 0, out.x))
        stem = lambda t: o + out * l * t + Vector((0, l * (rise * t - droop * t * t), 0))  # noqa: E731
        leaves, white = [], []
        for sign in (1, -1):
            made = []
            for i in range(n):
                t0, t1 = i / n * .86, (i + 1) / n * .86
                k = math.sin(math.pi * (.2 + .72 * (i + .5) / n)) * rnd.uniform(.82, 1.12)
                tip = stem(min(1.04, t1 + .2)) + side * sign * l * wide * k - Vector((0, l * (.07 + .1 * k), 0))
                made.append((t0, t1, tip, rnd.uniform(.5, .74) if snow else 0))
            for g in (made[i:i + few] for i in range(0, n, few)):
                i, t0, t1 = made.index(g[-1]), g[0][0], g[-1][1]
                tip, deep = sum((f[2] for f in g), Vector()) / len(g), sum(f[3] for f in g) / len(g)
                pts = [stem(t0), stem(t1), tip]
                leaves.append((pts if sign < 0 else pts[::-1], light if i >= n - 2 else surf))
                if snow:
                    up = Vector((0, .035 + l * .012, 0))
                    q = [stem(t0) + up, stem(t1) + up, stem(t1).lerp(tip, deep) + up * .5]
                    white.append((q if sign < 0 else q[::-1], snow))
        end = [stem(.78) + side * l * .05, stem(1.12) - Vector((0, l * .05, 0)), stem(.78) - side * l * .05]
        leaves.append((end[::-1], light))
        c = o - Vector((0, l * .55, 0))
        self._cards(leaves + [([v.copy() for v in pts[::-1]], surf) for pts, _ in leaves], lambda p: (p - c).normalized() + out * .25)
        return self._cards(white, lambda p: (p - c).normalized() * .45 + Vector((0, 1, 0)))

    def plume(self, at, a, l, rise, droop, surf, light, n=13, w=.05, leaf=.42, rnd=random, few=0):
        """A palm leaf: a bent rib with narrow leaflets hanging from both sides, longest in the middle. `few`: so many of them are one, for eyes far away; 0: as the model needs it."""
        few = few or (2 if self.speck else 1)
        o = Vector(at)
        out = Vector((math.cos(a), 0, math.sin(a)))
        side = Vector((-out.z, 0, out.x))
        rib = lambda t: o + out * l * (t - .16 * t * t) + Vector((0, l * (rise * t - droop * t * t), 0))  # noqa: E731
        cards = []
        parts = 5 if few == 1 else 3
        for i in range(parts):
            p, q = rib(i / parts), rib((i + 1) / parts)
            self.rod(p, q, .026 * (1 - .75 * i / parts), light, 5 if few == 1 else 3)
        for sign in (1, -1):
            sizes = [rnd.uniform(.88, 1.1) for _ in range(n)]
            for g in (range(i, min(n, i + few)) for i in range(0, n, few)):
                i = sum(g) / len(g)
                t = .1 + .88 * i / (n - 1)
                k = l * leaf * (.45 + .75 * math.sin(math.pi * min(1, .12 + .86 * t))) * sum(sizes[j] for j in g) / len(g)
                p = rib(t)
                d = (rib(min(1.02, t + .05)) - rib(t - .05)).normalized()
                go = (side * sign * (1 - .45 * t) + d * (.45 + .6 * t)).normalized()
                hang = Vector((0, -1, 0))
                mid = p + go * k * .5 + hang * k * .06
                tip = p + go * k * .92 + hang * k * (.34 + .16 * t)
                # Each leaflet is folded along its middle, which catches the light on one half.
                e = d * w * (1.25 - .5 * t) * len(g)
                fold = Vector((0, w * .35, 0))
                for x, y, s in ((mid - e, mid + fold, surf), (mid + fold, mid + e, light)):
                    pts = [p, x, tip, y]
                    cards.append((pts, s))
                    cards.append(([v.copy() for v in pts[::-1]], surf))
        c = o - Vector((0, l * .5, 0))
        return self._cards(cards, lambda p: (p - c).normalized() + Vector((0, .5, 0)))

    def flag(self, x0, x1, y0, y1, surf, trim, nx=7, ny=16, dy=.09):
        """Hanging cloth in the XY plane, fine enough to wave. The shader moves everything with the roughness of `flag`."""
        cards = []
        # A border runs around it.
        bx, by = (x1 - x0) * .09, dy
        xs = [x0, x0 + bx] + [x0 + bx + (x1 - x0 - 2 * bx) * i / nx for i in range(1, nx)] + [x1 - bx, x1]
        ys = [y0, y0 + by] + [y0 + by + (y1 - y0 - 2 * by) * i / ny for i in range(1, ny)] + [y1 - by, y1]
        for i, (a, b) in enumerate(zip(xs, xs[1:])):
            for j, (c, d) in enumerate(zip(ys, ys[1:])):
                edge = i in (0, len(xs) - 2) or j in (0, len(ys) - 2)
                for z, turn in ((.004, 1), (-.004, -1)):
                    pts = [Vector((a, c, z)), Vector((b, c, z)), Vector((b, d, z)), Vector((a, d, z))][::turn]
                    cards.append((pts, trim if edge else surf))
        return self._cards(cards, lambda p: Vector((0, 0, p.z)))

    def patch(self, at, r, surf, seg=20, sy=1):
        """A round piece sewn on both sides of a flag."""
        x, y, z = at
        cards = []
        for side in (1, -1):
            for i in range(seg):
                a, b = i / seg * math.tau, (i + 1) / seg * math.tau
                cards.append(([Vector((x, y, z * side)), Vector((x + math.cos(a) * r, y + math.sin(a) * r * sy, z * side)), Vector((x + math.cos(b) * r, y + math.sin(b) * r * sy, z * side))][::side], surf))
        return self._cards(cards, lambda p: Vector((0, 0, p.z)))

    def shade(self, prof, n, pole, a='white', b='cloth'):
        """The cloth of a parasol: `n` gores in two colours that hang a little between their ribs, with a rim the other way round.
        prof: (radius, height) from the top down, the last piece is the rim. pole: where the stays meet it."""
        cards = []
        last = len(prof) - 2
        at = lambda r, y, t, d: Vector((math.cos(t) * r, y - d, math.sin(t) * r))  # noqa: E731
        for i in range(n):
            a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
            for k, ((r0, y0), (r1, y1)) in enumerate(zip(prof, prof[1:])):
                c = b if (i % 2 == 1) != (k == last) else a
                for j in range(3):
                    b0, b1 = a0 + (a1 - a0) * j / 3, a0 + (a1 - a0) * (j + 1) / 3
                    d0, d1 = [(.03 * math.sin(math.pi * q / 3) * (k > 0)) for q in (j, j + 1)]
                    quad = [at(r0, y0, b0, d0 * (k > 1)), at(r1, y1, b0, d0), at(r1, y1, b1, d1), at(r0, y0, b1, d1 * (k > 1))]
                    cards.append((quad, c))
                    cards.append(([Vector((v.x * .985, v.y - .012, v.z * .985)) for v in reversed(quad)], c))
            r, y = prof[2]
            self.rod((0, pole, 0), (math.cos(a0) * r, y - .03, math.sin(a0) * r), .008, 'iron', 5)
        self._cards(cards, lambda v: Vector((v.x * .75, .85, v.z * .75)))
        return self.ball((0, prof[0][1] + .05, 0), .05, 'brass', seg=12)

    def crag(self, at, size, surf, seed=0, cuts=15, sub=4, top=None):
        """A boulder split along flat planes, like stone that broke rather than wore down. `top` covers its flat tops."""
        rnd = random.Random(seed)
        t = bmesh.new()
        bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1.25)
        planes = []
        for _ in range(cuts):
            d = Vector((rnd.gauss(0, 1), rnd.gauss(.15, .8), rnd.gauss(0, 1))).normalized()
            planes.append((d, rnd.uniform(.62, .98)))
        for v in t.verts:
            for _ in range(2):
                for d, k in planes:
                    over = v.co.dot(d) - k
                    if over > 0:
                        v.co -= d * over
            v.co += v.co.normalized() * .008 * (math.sin(v.co.x * 9 + seed) + math.sin(v.co.y * 11 + seed * 2) + math.sin(v.co.z * 10))
            v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        bmesh.ops.dissolve_limit(t, angle_limit=.2, verts=t.verts[:], edges=t.edges[:])
        bmesh.ops.triangulate(t, faces=t.faces[:])
        # Splits keep every broken plane flat to the eye.
        bmesh.ops.split_edges(t, edges=[e for e in t.edges if e.calc_face_angle(0) > .24])
        n = len(self.bm.faces)
        self._add(t, surf, at, (0, 0, 0), 0)
        if top:
            self.bm.faces.ensure_lookup_table()
            for f in self.bm.faces[n:]:
                f.normal_update()
                if f.normal.y > .66:
                    f[self.layer] = self.keys.index(top)
        return self

    def torus(self, at, r, thick, surf, axis='y', seg=24, ring=8, arc=1.0, rot=(0, 0, 0)):
        if thick < self.speck * .25:
            return self
        t = bmesh.new()
        rows = []
        seg, ring = self.sides(seg, r + thick), self.sides(ring, thick)
        r, thick = r * self.wide(seg), thick * self.wide(ring)
        n = seg if arc >= 1 else int(seg * arc) + 1
        for i in range(n):
            a = i / seg * math.tau
            row = []
            for j in range(ring):
                b = j / ring * math.tau
                d = r + math.cos(b) * thick
                p = (math.cos(a) * d, math.sin(b) * thick, math.sin(a) * d)
                p = {'y': p, 'z': (p[0], p[2], p[1]), 'x': (p[1], p[0], p[2])}[axis]
                row.append(t.verts.new(p))
            rows.append(row)
        for i in range(n if arc >= 1 else n - 1):
            for j in range(ring):
                t.faces.new((rows[i][j], rows[i][(j + 1) % ring], rows[(i + 1) % n][(j + 1) % ring], rows[(i + 1) % n][j]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._add(t, surf, at, rot, 0, bent=True)

    def lathe(self, at, prof, surf, seg=24, rib=0, rot=(0, 0, 0)):
        """prof: (radius, height) from bottom to top. rib: paper lantern folds."""
        t = bmesh.new()
        wide = max(r for r, _ in prof)
        if wide * rib < self.speck * .5:
            rib = 0
        seg = seg if rib else self.sides(seg, wide)
        # Bands, labels and what fills a glass lie close to their drum, so its outline has to keep still.
        prof = [(r * self.wide(seg), y) for r, y in self.plain(prof, k=.12)]
        rows = []
        for r, y in prof:
            if r < 1e-4:
                rows.append([t.verts.new((0, y, 0))])
            else:
                rows.append([t.verts.new((math.cos(i / seg * math.tau) * r * (1 - (rib if i % 2 else 0)), y, math.sin(i / seg * math.tau) * r * (1 - (rib if i % 2 else 0)))) for i in range(seg)])
        for a, b in zip(rows, rows[1:]):
            for i in range(seg):
                j = (i + 1) % seg
                if len(a) == 1:
                    t.faces.new((a[0], b[i], b[j]))
                elif len(b) == 1:
                    t.faces.new((a[i], b[0], a[j]))
                else:
                    t.faces.new((a[i], b[i], b[j], a[j]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._add(t, surf, at, rot, 0, bent=True)

    def limb(self, pts, r0, r1, surf, seg=9, steps=5, knots=.1):
        """A branch or root: a round, slightly knotted tube through points, thinner towards its end."""
        p = [Vector(q) for q in pts]
        p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
        line = []
        for i in range(1, len(p) - 2):
            for k in range(steps):
                t = k / steps
                a, b, c, d = p[i - 1:i + 3]
                line.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
        line.append(p[-2])
        if max(r0, r1) < self.speck * .25:
            return self
        line = self.plain(line)
        seg = self.sides(seg, max(r0, r1))
        r0, r1 = r0 * self.wide(seg), r1 * self.wide(seg)
        t = bmesh.new()
        rows = []
        side = None
        for i, q in enumerate(line):
            along = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
            side = side or (Vector((1, 0, 0)) if abs(along.x) < .8 else Vector((0, 0, 1)))
            side = (side - along * side.dot(along)).normalized()
            up = along.cross(side)
            u = i / (len(line) - 1)
            r = (r0 + (r1 - r0) * u) * (1 + knots * math.sin(i * 2.7 + r0 * 40))
            rows.append([t.verts.new(q + (side * math.cos(a) + up * math.sin(a)) * r) for a in (j / seg * math.tau for j in range(seg))])
        for a, b in zip(rows, rows[1:]):
            for j in range(seg):
                k = (j + 1) % seg
                t.faces.new((a[j], a[k], b[k], b[j]))
        t.faces.new(rows[-1])
        t.faces.new(rows[0][::-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._add(t, surf, (0, 0, 0), (0, 0, 0), 0, bent=True)

    def rod(self, a, b, r, surf, seg=8):
        a, b = Vector(a), Vector(b)
        d = b - a
        t = bmesh.new()
        seg = self.sides(seg, r)
        r *= self.wide(seg)
        bmesh.ops.create_cone(t, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length)
        t.transform(d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        return self._add(t, surf, (a + b) / 2, (0, 0, 0), 0, bent=True)

    def blade(self, a, b, w0, w1, surf, t=.018):
        """A folded leaf from a to b, w0 wide at its root and w1 at its tip."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 1, 0)))
        side = side.normalized() if side.length > 1e-3 else Vector((1, 0, 0))
        up = side.cross(d)
        tmp = bmesh.new()
        ends = []
        for p, w in ((a, w0), (b, w1)):
            top = [p - side * w / 2 - up * w * .16, p + up * w * .06, p + side * w / 2 - up * w * .16]
            ends.append([tmp.verts.new(v) for v in top] + [tmp.verts.new(v - up * t) for v in reversed(top)])
        for i in range(6):
            k = (i + 1) % 6
            tmp.faces.new((ends[0][i], ends[0][k], ends[1][k], ends[1][i]))
        tmp.faces.new(ends[0])
        tmp.faces.new(list(reversed(ends[1])))
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        return self._add(tmp, surf, (0, 0, 0), (0, 0, 0), 0)

    def frond(self, root, yaw, step, widths, surf, rise=.35, drop=.5):
        """Leaf pieces joined end to end, bending down more with every piece."""
        p = Vector(root)
        for i, (w0, w1) in enumerate(zip(widths, widths[1:])):
            e = rise - drop * i
            q = p + Vector((math.cos(yaw) * math.cos(e), math.sin(e), math.sin(yaw) * math.cos(e))) * step
            self.blade(p, q, w0, w1, surf)
            p = q
        return self

    def text(self, at, body, h, surf, rot=(0, 0, 0), wide=None):
        """Letters `h` tall that lie flat in the XY plane, their middle at `at`, no wider than `wide`. The game's own font."""
        if h < self.speck:
            return self
        c = bpy.data.curves.new('text', 'FONT')
        # The font comes in parts by alphabet; the styles of a text choose among them.
        c.font, c.font_bold, c.font_italic = font('latin'), font('vietnamese'), font('latin-ext')
        c.body = body
        for ch, f in zip(body, c.body_format):
            f.use_bold = ch in 'ăĂđĐĩĨũŨơƠưƯ' or 0x1ea0 <= ord(ch) <= 0x1ef9
        c.resolution_u = 1 if self.speck else 2
        c.size = h / .62
        c.align_x = 'CENTER'
        c.space_line = .8
        o = bpy.data.objects.new('text', c)
        bpy.context.collection.objects.link(o)
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        t = bmesh.new()
        t.from_mesh(me)
        o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
        bpy.data.objects.remove(o)
        bpy.data.curves.remove(c)
        if h < self.speck * 4.2:
            self._lines(t, h)
        bmesh.ops.remove_doubles(t, verts=t.verts[:], dist=h * (.05 if self.speck else .004))
        for layer in list(t.loops.layers.uv.values()):
            t.loops.layers.uv.remove(layer)
        lines = body.count('\n')
        xs = [v.co.x for v in t.verts]
        k = min(1, wide / (max(xs) - min(xs))) if wide else 1
        mid = (max(xs) + min(xs)) / 2
        for v in t.verts:
            v.co = Vector(((v.co.x - mid) * k, (v.co.y - h / 2 + lines * h / .62 * .4) * k, 0))
        return self._add(t, surf, at, rot, 0)

    @staticmethod
    def _lines(t, h):
        """Puts a line in place of each word that is too small to be read."""
        words = []
        for at in sorted({(math.floor(sum(v.co.y for v in f.verts) / len(f.verts) / (h * 1.3) + .3), min(v.co.x for v in f.verts), max(v.co.x for v in f.verts)) for f in t.faces}):
            if words and words[-1][0] == at[0] and at[1] < words[-1][2] + h * .3:
                words[-1][2] = max(words[-1][2], at[2])
            else:
                words.append([*at])
        t.clear()
        for row, a, b in words:
            y = row * h * 1.3 + h * .5
            t.faces.new([t.verts.new(p) for p in ((a, y - h * .2, 0), (b, y - h * .2, 0), (b, y + h * .2, 0), (a, y + h * .2, 0))])

    def prism(self, pts, z0, z1, surf, bevel=.015):
        """Extrudes a polygon in the XY plane along Z."""
        pts = self.plain(pts, True)
        t = bmesh.new()
        lo = [t.verts.new((x, y, z0)) for x, y in pts]
        hi = [t.verts.new((x, y, z1)) for x, y in pts]
        n = len(pts)
        t.faces.new(lo[::-1])
        t.faces.new(hi)
        for i in range(n):
            t.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        return self._add(t, surf, (0, 0, 0), (0, 0, 0), bevel)

    def prism_y(self, pts, y0, y1, surf, bevel=.015):
        """A plate cut along a polygon in the ground plane, given as (x, z)."""
        with self.place((0, y0, 0), (-math.pi / 2, 0, 0)):
            return self.prism([(x, -z) for x, z in pts], 0, y1 - y0, surf, bevel)

    def cage(self, surf, t=.07, half=.25, bevel=.014, cross=None):
        """Twelve beams along the edges of a cell; reads as a frame you can see through."""
        k = half - t / 2
        for a in (-k, k):
            for b in (-k, k):
                self.box((0, a, b), (half * 2, t, t), surf, bevel)
                self.box((a, 0, b), (t, half * 2 - t * 2 + .01, t), surf, bevel)
                self.box((a, b, 0), (t, t, half * 2 - t * 2 + .01), surf, bevel)
        return self

    def build(self, ao=True, shade_of=None):
        """shade_of: a finer model of the same thing that has been baked, whose light and shadow this one takes over."""
        me = bpy.data.meshes.new(self.name)
        self.bm.transform(Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
        for e in self.bm.edges:
            # With few sides, those of a round thing meet at larger angles.
            e.smooth = e.calc_face_angle(0) < (1.08 if self.speck and all(f[self.round] for f in e.link_faces) else .62)
        for f in self.bm.faces:
            f.smooth = True
        surf = [f[self.layer] for f in self.bm.faces]
        axis = [f[self.axis] for f in self.bm.faces]
        tones = [f[self.tones].copy() for f in self.bm.faces]
        self.bm.to_mesh(me)
        self.bm.free()
        ob = bpy.data.objects.new(self.name, me)
        ob.color = (.9, .62, .28, 1)
        bpy.context.collection.objects.link(ob)
        col = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        shade = [1.0] * len(me.loops)
        if ao:
            me.color_attributes.active_color = col
            bpy.ops.object.select_all(action='DESELECT')
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
            others = [o for o in bpy.context.collection.objects if o is not ob and o.name not in self.by and not o.hide_render]
            for o in others:
                o.hide_render = True
            if not me.materials:
                me.materials.append(bpy.data.materials['Kit'])
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
            for o in others:
                o.hide_render = False
            shade = [.42 + .58 * min(1, d.color[0]) for d in col.data]
        u0 = me.uv_layers.new(name='UVMap')
        u1 = me.uv_layers.new(name='Extra')
        # One shade per vertex keeps smooth surfaces welded and small.
        tot = [0.0] * len(me.vertices)
        cnt = [0] * len(me.vertices)
        for l in me.loops:
            tot[l.vertex_index] += shade[l.index]
            cnt[l.vertex_index] += 1
        if shade_of:
            tot, cnt = _shades(me, shade_of)
        ob['shade'] = [t / max(1e-6, c) for t, c in zip(tot, cnt)]
        ob['surf'] = surf
        ob['axis'] = axis
        dyes = [d.vector.copy() for d in me.attributes['dye'].data]
        for p in me.polygons:
            hx, _, metal, glow, paint = SURF[self.keys[surf[p.index]]]
            rough = rough_of(self.keys[surf[p.index]], axis[p.index])
            c = [x * (1 + t) for x, t in zip(lin(hx), tones[p.index])]
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index
                s = tot[vi] / cnt[vi]
                r, g, b = (x * (1 + d) * s for x, d in zip(c, dyes[vi]))
                col.data[li].color = (r, g, b, 1)
                # glTF stores 1 - v, so write the complement.
                u0.data[li].uv = (rough, 1 - metal)
                u1.data[li].uv = (glow, 1 - paint)
        return ob


def afar(ob, share):
    """The same model for eyes far away, with only a `share` of its triangles. `Batches` takes it over by its name."""
    m = ob.modifiers.new('far', 'DECIMATE')
    m.ratio = share
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    ob.modifiers.remove(m)
    far = bpy.data.objects.new(ob.name + '.far', me)
    bpy.context.collection.objects.link(far)
    for k in ('surf', 'axis'):
        far[k] = [d.value for d in me.attributes[k].data]
    return far


def _shades(me, fine):
    """How light each corner of `me` has to be for its faces to look as light as those of the model `fine`: sums, and what to divide them by.
    With few corners, the shadow in a nook would spread over the whole side of a machine."""
    src = fine.data
    src.calc_loop_triangles()
    tris = [tuple(t.vertices) for t in src.loop_triangles]
    tree = BVHTree.FromPolygons([v.co for v in src.vertices], tris)
    lit = list(fine['shade'])
    me.calc_loop_triangles()
    tot, cnt = [0.0] * len(me.vertices), [1e-6] * len(me.vertices)
    for t in me.loop_triangles:
        p = [me.vertices[i].co for i in t.vertices]
        n = 2 if t.area < .0004 else 4 if t.area < .004 else 7
        for i in range(n):
            for j in range(n - i):
                w = [(i + 1 / 3) / n, (j + 1 / 3) / n]
                w.append(1 - w[0] - w[1])
                at = p[0] * w[0] + p[1] * w[1] + p[2] * w[2]
                hits = tree.find_nearest_range(at, .014) or [tree.find_nearest(at)]
                # The nearest piece of the surface that looks the same way.
                spot, _, k, _ = min(hits, key=lambda h: h[3] + (0 if h[1].dot(t.normal) > .5 else 1))
                s = sum(a * lit[v] for a, v in zip(poly_3d_calc([src.vertices[v].co for v in tris[k]], spot), tris[k]))
                for a, v in zip(w, t.vertices):
                    tot[v] += s * a * t.area
                    cnt[v] += a * t.area
    return tot, cnt


def reach_of(ob):
    return max(v.co.length for v in ob.data.vertices)


def light(ob, draw, near=None):
    """The same model for eyes far away, drawn once more by its own function `draw` without anything too small to be seen from there.
    Machines and goods are made of thin layers, which `afar` tears. `near`: how far away the nearest of those eyes is, m."""
    ob.data.calc_loop_triangles()
    reach = reach_of(ob)
    # Where the light model takes over, as `span` in apps/web/src/view/batches.ts has it; seen from there a dot is this large on a screen 1080 dots high.
    near = near or min(44, max(17, reach * 8.5), max(8, 1500 * reach / math.sqrt(len(ob.data.loop_triangles))))
    s = Shape(ob.name + '.far', near * .0009)
    draw(s)
    return s.build(False, ob)


# What stands behind most things, where a hole shows it, and where the light comes from.
_GROUND = (.42, .55, .35)
_SUN = Vector((.45, -.4, .8)).normalized()
# From all round, and from above.
_SIDES = [Vector((math.sin(a) * math.cos(up), -math.cos(a) * math.cos(up), math.sin(up))) for a, up in [*((.2 + k * math.tau / 7, .22) for k in range(7)), (.2, 1.35)]]


def normals(ob):
    """Which way the corners of each triangle look, by Blender's axes. Where a light model has lost the faces round a corner, what is left there would keep their normal and take the light of another side."""
    me = ob.data
    me.calc_loop_triangles()
    own, nor, light = me.attributes['nrm'].data, me.corner_normals, '.far' in ob.name
    out = []
    for t in me.loop_triangles:
        row = []
        for li, v in zip(t.loops, t.vertices):
            o, n = own[v].vector, nor[li].vector
            row.append(Vector((o.x, -o.z, o.y)).normalized() if o.length > .5 else t.normal.copy() if light and n.dot(t.normal) < .55 else n.copy())
        out.append(row)
    return out


class _Look:
    """What eyes see of a model from every side, in `n` by `n` spots of a picture that is `half` as wide on both sides of its middle."""

    def __init__(self, ob, half, n):
        me = ob.data
        me.calc_loop_triangles()
        col = me.color_attributes['Col'].data
        self.half, self.n = half, n
        self.at = [v.co.copy() for v in me.vertices]
        self.tris = [tuple(t.vertices) for t in me.loop_triangles]
        # The sun, and the sky, which gives nothing to what looks down.
        lit = lambda n: .22 + .19 * (1 + n.z) + .5 * max(0, n.dot(_SUN))  # noqa: E731
        self.dyes = [[Vector(col[i].color[:3]) * lit(n) for i, n in zip(t.loops, row)] for t, row in zip(me.loop_triangles, normals(ob))]
        self.flat = [(a + b + c) / 3 for a, b, c in self.dyes]
        self.ray = BVHTree.FromPolygons(self.at, self.tris).ray_cast
        self.views = {}

    def spot(self, k, i, fine, exact=False):
        """How much the model covers of a spot, and the colour there, from `fine` by `fine` rays."""
        ray, away = self.ray, _SIDES[k]
        side = away.cross(Vector((0, 0, 1))).normalized()
        up, to = side.cross(away), -away
        step = 2 * self.half[0] / (self.n * fine)
        start = self.half[1] + away * self.half[0] * 3 + side * ((i % self.n * fine + .5) * step - self.half[0]) + up * ((i // self.n * fine + .5) * step - self.half[0])
        out = [0, 0, 0, 0]
        for j in range(fine * fine):
            p, n, t, _ = ray(start + side * (j % fine * step) + up * (j // fine * step), to)
            # Nobody sees a face from behind: through a hole in the front one looks out at the back.
            while p is not None and n.dot(away) <= 0:
                p, n, t, _ = ray(p + to * 1e-4, to)
            if p is None:
                dye = _GROUND
            else:
                out[0] += 1 / fine ** 2
                c = self.flat[t]
                if exact:
                    a = self.dyes[t]
                    w = poly_3d_calc([self.at[v] for v in self.tris[t]], p)
                    c = a[0] * w[0] + a[1] * w[1] + a[2] * w[2]
                dye = [x ** (1 / 2.2) for x in c]
            for q in range(3):
                out[q + 1] += dye[q] / fine ** 2
        return out

    def view(self, k):
        """The picture from side `k`, taken once it is asked for."""
        if k not in self.views:
            self.views[k] = [self.spot(k, i, 3) for i in range(self.n ** 2)]
        return self.views[k]

    def unlike(self, other, strict=False):
        """How another model looks next to this one: the share of the picture that is different, on how many spots a side one sees that at once, holes counted for four, how many there are,
        and on how many one sees it from the worst side. `strict`: None as soon as somebody would tell the two apart, which is mostly after a side or two."""
        # On sand or snow a hole shows even where it looks like grass.
        differ = lambda a, b: max((abs(a[1] - b[1]) + abs(a[2] - b[2]) + abs(a[3] - b[3])) / 3, .22 * abs(a[0] - b[0]))  # noqa: E731
        sides = len(_SIDES)
        if strict:
            most = 1.3 * sum(a[0] for k in range(sides) for a in self.view(k)) / sides
        all_, off, bad, worst = 0, 0, 0, 0
        for k in range(sides):
            here = 0
            for i, (a, b) in enumerate(zip(self.view(k), other.view(k))):
                if a[0] or b[0]:
                    d = differ(a, b)
                    # A few rays often miss what is thin: where it matters every dot is looked at.
                    if d > .06:
                        d = differ(self.spot(k, i, 6, True), other.spot(k, i, 6, True))
                    all_, off, here = all_ + max(a[0], b[0]), off + d, here + (d > .1) + 3 * (d > .18)
            bad, worst = bad + here, max(worst, here)
            if strict and not alike(0, bad / sides, most, worst):
                return None
        look = off / max(1e-6, all_), bad / sides, all_ / sides, worst
        return look if not strict or alike(*look) else None


def alike(off, bad, all_, worst):
    """Whether nobody tells two models apart that look so to `_Look.unlike`. However little of the picture it is, a hole of some spots catches the eye, and from one side is enough."""
    return off <= .07 and bad <= max(.5, .013 * (all_ - 70)) and worst <= max(3, .05 * all_)


def lean(ob, near, tries, first=False):
    """Of the light models `tries` the leanest that nobody tells from `ob` from `near` metres on. When there is none, the one most like it,
    or with `first` the leanest that is no worse than the first of them. Then whether it is, its triangles, and a line about it."""
    vs = [v.co for v in ob.data.vertices]
    low, high = (Vector([f(v[i] for v in vs) for i in range(3)]) for f in (min, max))
    half = ((high - low).length / 2 * 1.02, (low + high) / 2)
    # A spot is six dots wide on a screen 1080 dots high.
    n = min(40, max(4, round(2 * half[0] / (near * .0054))))
    own = _Look(ob, half, n)
    others = {}
    other = lambda i: others.get(i) or others.setdefault(i, _Look(tries[i], half, n))  # noqa: E731
    count = lambda o: (o.data.calc_loop_triangles(), len(o.data.loop_triangles))[1]  # noqa: E731
    order = sorted(range(len(tries)), key=lambda i: count(tries[i]))
    looks = {}
    fine = next((i for i in order if looks.setdefault(i, own.unlike(other(i), True))), None)
    if fine is None:
        looks = {i: own.unlike(other(i)) for i in range(len(tries))}
        if first:
            fine = next(i for i in order if all(looks[i][q] <= looks[0][q] for q in (0, 1, 3)))
    i = min(looks, key=lambda i: looks[i][1] + looks[i][0] * looks[i][2]) if fine is None else fine
    off, bad, all_, worst = looks[i]
    n = count(tries[i])
    for o in tries:
        if o is not tries[i]:
            bpy.data.objects.remove(o)
    tries[i].name = ob.name + '.far'
    return tries[i], fine is not None, n, f'{n} at {near:.0f} m, {off:.3f}, {bad:.1f} of {all_:.0f}, {worst} from one side'


def material():
    """Preview material that reads the same vertex data as the game shader."""
    m = bpy.data.materials.new('Kit')
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    c = nt.nodes.new('ShaderNodeVertexColor')
    c.layer_name = 'Col'
    u = nt.nodes.new('ShaderNodeUVMap')
    u.uv_map = 'UVMap'
    s = nt.nodes.new('ShaderNodeSeparateXYZ')
    inv = nt.nodes.new('ShaderNodeMath')
    inv.operation = 'SUBTRACT'
    inv.inputs[0].default_value = 1
    x = nt.nodes.new('ShaderNodeUVMap')
    x.uv_map = 'Extra'
    sx = nt.nodes.new('ShaderNodeSeparateXYZ')
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    inv2 = nt.nodes.new('ShaderNodeMath')
    inv2.operation = 'SUBTRACT'
    inv2.inputs[0].default_value = 1
    # What a copy is painted with: here the colour of the object.
    tint = nt.nodes.new('ShaderNodeObjectInfo')
    L = nt.links.new
    L(u.outputs[0], s.inputs[0])
    L(s.outputs['X'], b.inputs['Roughness'])
    L(s.outputs['Y'], inv.inputs[1])
    L(inv.outputs[0], b.inputs['Metallic'])
    L(x.outputs[0], sx.inputs[0])
    L(sx.outputs['Y'], inv2.inputs[1])
    L(inv2.outputs[0], mul.inputs['Factor'])
    a, bb = [i for i in mul.inputs if i.type == 'RGBA'][:2]
    L(c.outputs[0], a)
    L(tint.outputs['Color'], bb)
    out = next(o for o in mul.outputs if o.type == 'RGBA')
    L(out, b.inputs['Base Color'])
    L(out, b.inputs['Emission Color'])
    L(sx.outputs['X'], b.inputs['Emission Strength'])
    return m


# Finest step of a corner's place, metres. Large models step by a 32767th of their size.
GRAIN = .0001


def octa(n):
    """A direction as two numbers from -127 to 127: the ball unfolded onto a square."""
    k = 1 / max(1e-6, sum(abs(c) for c in n))
    x, y, z = (c * k for c in n)
    if y < 0:
        x, z = (1 - abs(z)) * (1 if x >= 0 else -1), (1 - abs(x)) * (1 if z >= 0 else -1)
    return round(x * 127), round(z * 127)


def table(ob):
    """The numbers of one model: a row for every corner, the corners of its triangles, its size and the step of its places."""
    import numpy as np
    keys = list(SURF)
    me = ob.data
    me.calc_loop_triangles()
    surf = list(ob['surf'])
    axis = list(ob['axis'])
    col = me.color_attributes['Col'].data
    # A light model may keep corners that belong to no face any more.
    size = max(abs(c) for l in me.loops for c in me.vertices[l.vertex_index].co)
    step = max(size / 32767, GRAIN)
    seen = {}
    verts = []
    idx = []
    for t, row in zip(me.loop_triangles, normals(ob)):
        _, _, metal, glow, paint = SURF[keys[surf[t.polygon_index]]]
        rough = rough_of(keys[surf[t.polygon_index]], axis[t.polygon_index])
        for li, n in zip(t.loops, row):
            v = me.vertices[me.loops[li].vertex_index].co
            # Blender Z up -> game Y up.
            pos = (round(v.x / step), round(v.z / step), round(-v.y / step))
            nn = (n.x, n.z, -n.y)
            rgb = tuple(round(255 * min(1, max(0, x)) ** (1 / 2.2)) for x in col[li].color[:3])
            key = (*pos, *octa(nn), *(round(255 * x) for x in (rough, metal, glow, paint)), *rgb)
            i = seen.get(key)
            if i is None:
                i = seen[key] = len(verts)
                verts.append(key)
            idx.append(i)
    assert len(verts) < 65536, ob.name
    return np.array(verts, np.int32), np.array(idx, np.int32), round(size, 5), step


def pack(tables, rest={}):  # noqa: B006
    """All models in one small file, read by apps/web/src/gfx/pack.ts.

    Behind a JSON header the numbers lie sorted by what they mean, each as the step from the one before and with low and
    high bytes apart: that way the final gzip finds five times as much to save as in plain vertices.
    rest: where a piece that moves on a part sits while it does not: place, turn, how far it is drawn out; once for every copy."""
    import gzip
    import json
    import struct
    import numpy as np
    head = []
    planes = [[] for _ in range(19)]

    def steps(a):
        return np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), np.int32))

    def halves(first, a):
        # Steps go round a circle of 65536, so that none is too long; small ones either way become small numbers.
        a = ((a + 32768) & 65535) - 32768
        z = (a << 1) ^ (a >> 31)
        for c in range(a.shape[1]):
            planes[first + 2 * c].append(z[:, c] & 255)
            planes[first + 2 * c + 1].append(z[:, c] >> 8 & 255)

    for name, (a, i, size, step) in tables.items():
        halves(0, steps(a[:, :3]))
        turn = steps(a[:, 3:5])
        # Surfaces and colours repeat, so each model has a table of them.
        tab, which = np.unique(a[:, 5:], axis=0, return_inverse=True)
        halves(8, steps(which.reshape(-1, 1).astype(np.int32)))
        fade = steps(tab)
        # Corners are numbered in the order they are met: 0 is a new one, n the one met n places ago.
        back = np.maximum.accumulate(np.concatenate([[-1], i[:-1]])) + 1 - i
        for k, plane in ((6, turn[:, 0]), (7, turn[:, 1]), (10, back & 255), (11, back >> 8), *((12 + c, fade[:, c]) for c in range(7))):
            planes[k].append(plane & 255)
        head.append({'n': name, 's': size, 'q': step, 'v': len(a), 'i': len(i), 'c': len(tab)})
        if name in rest:
            turns = [Euler(r, 'XYZ').to_quaternion() for _, r, *_ in rest[name]]
            head[-1]['r'] = [[round(x, 5) for x in (*p, t.x, t.y, t.z, t.w, *(k or [1]))] for (p, _, *k), t in zip(rest[name], turns)]
    h = json.dumps(head, separators=(',', ':')).encode()
    body = b''.join(np.concatenate(p).astype(np.uint8).tobytes() for p in planes)
    return gzip.compress(struct.pack('<I', len(h)) + h + body, 9, mtime=0), sum(x['v'] for x in head)


def unpack(data):
    """What `pack` was given, read back from its file."""
    import gzip
    import json
    import struct
    import numpy as np
    raw = gzip.decompress(data)
    n = struct.unpack('<I', raw[:4])[0]
    head = json.loads(raw[4:4 + n])
    v, i, c = (sum(h[k] for h in head) for k in 'vic')
    o = 4 + n
    planes = []
    for size in [v] * 10 + [i] * 2 + [c] * 7:
        planes.append(np.frombuffer(raw, np.uint8, size, o).astype(np.int32))
        o += size
    assert o == len(raw)

    def walk(z):
        return ((np.cumsum((z >> 1) ^ -(z & 1), axis=0) + 32768) & 65535) - 32768

    out = {}
    v = i = c = 0
    for h in head:
        at, ends, tint = slice(v, v + h['v']), slice(i, i + h['i']), slice(c, c + h['c'])
        a = np.zeros((h['v'], 12), np.int32)
        for k in range(3):
            a[:, k] = walk(planes[2 * k][at] | planes[2 * k + 1][at] << 8)
        for k in range(2):
            a[:, 3 + k] = ((np.cumsum(planes[6 + k][at]) + 128) & 255) - 128
        tab = np.stack([np.cumsum(planes[12 + k][tint]) & 255 for k in range(7)], 1)
        a[:, 5:] = tab[walk(planes[8][at] | planes[9][at] << 8)]
        back = planes[10][ends] | planes[11][ends] << 8
        out[h['n']] = (a, (np.cumsum(back == 0) - (back == 0) - back).astype(np.int32), h['s'], h['q'])
        v, i, c = at.stop, ends.stop, tint.stop
    return out
