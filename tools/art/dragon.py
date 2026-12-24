"""The golden carp of the island in the clouds, and the dragon it becomes for a night: head, jaw, whiskers, a piece of its body
that is strung along its spine, legs, tail and the pearl it chases. Everything looks along +Z; the body has the measures of
packages/sim/src/dragon.ts, so a bean sits on what is seen."""
import math
import random

import bmesh
import kit
from mathutils import Vector

TAU = math.tau
DRAGON = {}
# Half the thickness of the body where it is thickest, and the length of one piece.
R, PIECE = .44, .56
for k, v in {
    # name: colour, roughness, metalness, glow, takes paint
    'd_gold': ('f0a02a', .36, .3, .07, 0), 'd_gold2': ('ffc94e', .32, .3, .1, 0), 'd_gold3': ('c8701c', .42, .3, .04, 0), 'd_belly': ('fbe0a6', .55, 0, .05, 0), 'd_belly2': ('e6b46a', .55, 0, .03, 0),
    'd_fire': ('e2432a', .6, 0, .22, 0), 'd_fire2': ('ff8a2b', .55, 0, .45, 0), 'd_fire3': ('ffd05a', .5, 0, .7, 0), 'd_horn': ('f3e3c0', .4, 0, .06, 0), 'd_horn2': ('c79a5e', .5, 0, .02, 0), 'd_claw': ('fff4dc', .35, 0, .05, 0),
    'd_iris': ('ffce3a', .15, 0, .55, 0), 'd_mouth': ('9d2b2e', .6, 0, .06, 0), 'd_tongue': ('ff7d74', .5, 0, .12, 0), 'd_pearl': ('9fe4ff', .08, 0, .62, 0), 'd_pearl2': ('fff3c4', .2, 0, 1, 0), 'd_carp': ('ff9a1f', .3, .25, .12, 0), 'd_fin': ('ffc36b', .5, 0, .3, 0),
}.items():
    kit.SURF.setdefault(k, v)


def model(name):
    def put(fn):
        DRAGON[name] = fn
        return fn
    return put


def lock(s, pts, wide, thick, surf, across=None, tip=None, fat=.35, steps=5):
    """A flame, a horn or a claw: a blade through points, widest at `fat` of its way, with a ridge on both sides. `across`: the way its width lies."""
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    line = []
    for i in range(1, len(p) - 2):
        for k in range(steps):
            t = k / steps
            a, b, c, d = p[i - 1:i + 3]
            line.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    line.append(p[-2])
    n = len(line) - 1
    rows = []
    for i, q in enumerate(line[:-1]):
        u = i / n
        along = (line[i + 1] - line[max(0, i - 1)]).normalized()
        w = Vector(across) if across else along.cross(Vector((0, 1, 0))) if abs(along.y) < .95 else Vector((1, 0, 0))
        w = (w - along * w.dot(along)).normalized()
        h = along.cross(w)
        k = (.55 + .45 * math.sin(min(1, u / fat) * math.pi / 2)) if u < fat else math.cos((u - fat) / (1 - fat) * math.pi / 2) ** .8
        rows.append((q + w * wide * k, q + h * thick * k, q - w * wide * k, q - h * thick * k))
    # The outer part may have another colour.
    cut = max(1, round(n * .56)) if tip else n
    for lo, hi, paint in ((0, cut, surf), (cut, n, tip)):
        if lo >= hi:
            continue
        tmp = bmesh.new()
        part = [[tmp.verts.new(v) for v in r] for r in rows[lo:hi + 1]]
        for a, b in zip(part, part[1:]):
            for j in range(4):
                tmp.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
        if hi == n:
            end = tmp.verts.new(line[-1])
            for j in range(4):
                tmp.faces.new((part[-1][j], part[-1][(j + 1) % 4], end))
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        # An open tube knows no inside.
        f = max(tmp.faces, key=lambda f: f.calc_area())
        c = f.calc_center_median()
        near = min(line, key=lambda q: (q - c).length)
        if f.normal.dot(c - near) < 0:
            bmesh.ops.reverse_faces(tmp, faces=tmp.faces)
        s._add(tmp, paint, (0, 0, 0), (0, 0, 0), 0)


def scales(s, spots, size, surfs, rnd):
    """Overlapping scales: a shield with a ridge on each spot (place, outward, backward)."""
    for i, (c, n, b) in enumerate(spots):
        c, n, b = Vector(c), Vector(n).normalized(), Vector(b)
        b = (b - n * b.dot(n)).normalized()
        a = n.cross(b)
        z = size * rnd.uniform(.94, 1.06)
        rim = [(-.62, -.55, 0), (-.7, .1, .05), (-.4, .72, .1), (0, 1, .12), (.4, .72, .1), (.7, .1, .05), (.62, -.55, 0)]
        t = bmesh.new()
        v = [t.verts.new(c + a * x * z + b * y * z + n * h * z) for x, y, h in rim]
        low = [t.verts.new(c + a * x * z + b * y * z - n * .12 * z) for x, y, h in rim]
        mid = t.verts.new(c + b * .15 * z + n * .24 * z)
        for j in range(len(rim) - 1):
            t.faces.new((v[j], v[j + 1], mid))
            t.faces.new((v[j], low[j], low[j + 1], v[j + 1]))
        t.faces.new((v[-1], v[0], mid))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        f = t.faces[:][0]
        if f.normal.dot(n) < 0:
            bmesh.ops.reverse_faces(t, faces=t.faces)
        s._add(t, surfs[i % len(surfs)], (0, 0, 0), (0, 0, 0), 0)


@model('dragon')
def body(s):
    """One piece. The next one behind it slips under its edge, as scales do."""
    rnd = random.Random(3)
    seg = 20
    prof = [(R * .93, PIECE * .62), (R, PIECE * .1), (R * 1.015, -PIECE * .42), (R * .97, -PIECE * .52)]
    t = bmesh.new()
    rows = [[t.verts.new((math.cos(i / seg * TAU) * r, math.sin(i / seg * TAU) * r * .97, z)) for i in range(seg)] for r, z in prof]
    for a, b in zip(rows, rows[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            t.faces.new((a[i], b[i], b[j], a[j]))
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    if t.faces[:][0].normal.dot(t.faces[:][0].calc_center_median()) < 0:
        bmesh.ops.reverse_faces(t, faces=t.faces)
    s._add(t, 'd_gold3', (0, 0, 0), (0, 0, 0), 0)
    spots = []
    for row, (z, off) in enumerate(((.2, 0), (-.0, .5), (-.2, 0))):
        n = 11
        for i in range(n):
            a = math.radians(-32 + (i + off) * 244 / (n - (0 if off else 1)))
            if a > math.radians(214):
                continue
            o = Vector((math.cos(a), math.sin(a), 0))
            spots.append((o * R * 1.0 + Vector((0, 0, z)), o + Vector((0, 0, .12)), (0, 0, -1)))
    scales(s, spots, .15, ('d_gold', 'd_gold2', 'd_gold'), rnd)
    # Broad plates under the belly.
    for z, surf in ((.14, 'd_belly'), (-.14, 'd_belly2')):
        t = bmesh.new()
        ring = []
        for i in range(9):
            a = math.radians(218 + i * 104 / 8)
            o = Vector((math.cos(a), math.sin(a), 0))
            k = 1.05 + .05 * math.sin(i / 8 * math.pi)
            ring.append([t.verts.new(o * R * k + Vector((0, 0, z + .13))), t.verts.new(o * R * (k + .045) + Vector((0, 0, z - .13))), t.verts.new(o * R * .96 + Vector((0, 0, z - .15)))])
        for a, b in zip(ring, ring[1:]):
            t.faces.new((a[0], b[0], b[1], a[1]))
            t.faces.new((a[1], b[1], b[2], a[2]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        if t.faces[:][0].normal.dot(t.faces[:][0].calc_center_median()) < 0:
            bmesh.ops.reverse_faces(t, faces=t.faces)
        s._add(t, surf, (0, 0, 0), (0, 0, 0), 0)


@model('dragon.crest')
def crest(s):
    """A flame of the comb along its back; left out where somebody sits."""
    lock(s, [(0, R * .9, .2), (0, R + .13, .04), (0, R + .26, -.2), (0, R + .31, -.46)], .16, .04, 'd_fire', (0, .5, 1), 'd_fire2')


@model('dragon.head')
def head(s):
    rnd = random.Random(8)
    s.ball((0, .0, -.02), .45, 'd_gold3', (1, .98, .9), 22)
    s.ball((0, .1, .36), .43, 'd_gold', (1, .88, 1.05), 26)
    # Snout, cheeks and a broad nose.
    s.ball((0, .02, .84), .31, 'd_gold', (1.02, .66, 1.42), 24)
    s.ball((0, .13, .92), .2, 'd_gold2', (.72, .5, 1.6), 18)
    s.ball((0, .1, 1.24), .19, 'd_gold2', (1.35, .72, .8), 20)
    for k in (1, -1):
        s.ball((k * .15, .13, 1.27), .1, 'd_gold2', (1, .95, .95), 14)
        s.ball((k * .165, .14, 1.345), .045, 'd_mouth', (1, .75, .6), 10)
        s.ball((k * .3, -.02, .56), .2, 'd_gold2', (.7, .8, 1.1), 16)
        # Upper lip, curled at its end, with fangs.
        s.limb([(k * .1, -.13, 1.2), (k * .235, -.12, 1.02), (k * .285, -.12, .76), (k * .31, -.06, .56)], .052, .04, 'd_belly', 9, 5, .02)
        lock(s, [(k * .19, -.12, 1.12), (k * .2, -.24, 1.13), (k * .19, -.33, 1.09)], .034, .034, 'd_claw', (1, 0, 0), None, .05, 3)
        for z in (.98, .88, .78):
            lock(s, [(k * .25, -.13, z), (k * .25, -.18, z), (k * .245, -.22, z - .01)], .024, .024, 'd_claw', (1, 0, 0), None, .05, 2)
        # Kind, large eyes under brows of fire.
        s.ball((k * .265, .27, .64), .135, 'white', (.72, 1, .92), 18)
        s.ball((k * .3, .275, .69), .102, 'd_iris', (.62, 1.05, .9), 16)
        s.ball((k * .33, .275, .712), .068, 'eye', (.55, 1.15, .85), 14)
        s.ball((k * .35, .315, .735), .02, 'white', (1, 1, 1), 8)
        s.ball((k * .25, .375, .62), .14, 'd_gold3', (.86, .36, 1.05), 16, (.1, 0, -k * .2))
        lock(s, [(k * .17, .42, .8), (k * .27, .49, .66), (k * .37, .57, .44), (k * .4, .74, .2)], .075, .045, 'd_fire2', (0, .4, 1), 'd_fire3')
        # Antlers of a deer, bowed back and out, with a knob where they grow.
        s.limb([(k * .2, .4, .3), (k * .3, .56, .2), (k * .42, .74, .0), (k * .47, .95, -.24), (k * .41, 1.15, -.46), (k * .31, 1.27, -.56)], .066, .014, 'd_horn', 10, 5, .04)
        s.limb([(k * .34, .62, .13), (k * .41, .74, .2), (k * .43, .88, .25), (k * .4, 1.0, .24)], .042, .01, 'd_horn', 9, 5, .03)
        s.limb([(k * .45, .84, -.1), (k * .56, .95, -.1), (k * .62, 1.08, -.16), (k * .61, 1.2, -.24)], .04, .01, 'd_horn', 9, 5, .03)
        s.limb([(k * .46, 1.02, -.32), (k * .5, 1.14, -.4), (k * .5, 1.24, -.5)], .03, .008, 'd_horn', 8, 4, .03)
        s.torus((k * .205, .415, .3), .072, .024, 'd_horn2', 'y', 12, 6, 1, (-.6, 0, -k * .25))
        # Ears.
        lock(s, [(k * .36, .24, .3), (k * .56, .33, .16), (k * .76, .37, -.02)], .1, .05, 'd_gold2', (0, 1, .3), 'd_fire2', .35)
        # Tufts at the corners of the mouth.
        for a, l in ((-.25, .5), (.05, .58), (.35, .46)):
            lock(s, [(k * .33, -.05, .46), (k * .46, -.08 + a * .25, .3), (k * .56, -.05 + a * .75, .3 - l)], .062, .035, 'd_fire', (0, 1, 0), 'd_fire2')
    # The mane: flames all round the neck, in two rows.
    for row, (n, r, z, l) in enumerate(((13, .4, .16, .8), (11, .36, .02, .95))):
        for i in range(n):
            a = math.radians(-38 + i * 256 / (n - 1))
            o = Vector((math.cos(a), math.sin(a), 0))
            k = l * rnd.uniform(.85, 1.15) * (1.12 if 60 < math.degrees(a) < 120 else 1)
            twist = Vector((-o.y, o.x, 0)) * rnd.uniform(-.16, .16)
            root = o * r + Vector((0, .04, z))
            lock(s, [root, root + o * k * .3 + Vector((0, 0, -k * .28)), root + o * k * .42 + twist * .5 + Vector((0, 0, -k * .66)), root + o * k * .62 + twist + Vector((0, .04, -k))], .1, .05, 'd_fire' if (i + row) % 2 else 'd_fire2', o.cross(Vector((0, 0, 1))), 'd_fire2' if (i + row) % 2 else 'd_fire3')
    def on(c, r, a, z):
        # A place on a ball that is drawn out: `a` round its length from the right side over the top.
        k = math.sqrt(max(.02, 1 - ((z - c[2]) / r[2]) ** 2))
        p = Vector((c[0] + r[0] * k * math.cos(a), c[1] + r[1] * k * math.sin(a), z))
        return p, Vector(((p.x - c[0]) / r[0] ** 2, (p.y - c[1]) / r[1] ** 2, (p.z - c[2]) / r[2] ** 2)), (0, 0, -1)

    skull = ((0, .1, .36), (.43, .378, .452))
    for row, z in enumerate((.62, .5, .38, .26, .14)):
        n = 8 if row % 2 else 7
        scales(s, [on(*skull, math.radians(90 + (i - (n - 1) / 2) * 25), z) for i in range(n)], .098, ('d_gold2', 'd_gold', 'd_gold'), rnd)
    nose = ((0, .13, .92), (.144, .1, .32))
    for row, z in enumerate((1.12, 1.02, .92, .82, .72)):
        n = 2 if row % 2 else 3
        scales(s, [on(*nose, math.radians(90 + (i - (n - 1) / 2) * 52), z) for i in range(n)], .072, ('d_gold2', 'd_fire3'), rnd)
    snout = ((0, .02, .84), (.316, .205, .44))
    for k in (1, -1):
        for row, z in enumerate((1.02, .9, .78)):
            scales(s, [on(*snout, math.radians(90 - k * a), z) for a in ((48, 74) if row % 2 else (36, 62))], .066, ('d_gold2', 'd_gold'), rnd)


@model('dragon.jaw')
def jaw(s):
    """Hinged at the origin, under the cheeks."""
    s.ball((0, -.08, .32), .25, 'd_belly', (.94, .42, 1.6), 20)
    s.ball((0, -.045, .34), .21, 'd_mouth', (.92, .3, 1.55), 16)
    s.limb([(0, .0, .1), (0, .03, .34), (0, .01, .56), (0, .05, .72)], .075, .03, 'd_tongue', 9, 5, 0)
    for k in (1, -1):
        lock(s, [(k * .13, -.05, .64), (k * .14, .05, .65), (k * .13, .13, .63)], .028, .028, 'd_claw', (1, 0, 0), None, .05, 3)
        for z in (.52, .42, .32):
            lock(s, [(k * .19, -.05, z), (k * .19, .01, z), (k * .185, .045, z)], .02, .02, 'd_claw', (1, 0, 0), None, .05, 2)
    # A beard.
    for i, (x, l) in enumerate(((0, .62), (.09, .5), (-.09, .5), (.17, .36), (-.17, .36))):
        lock(s, [(x, -.15, .5), (x * 1.2, -.3, .42), (x * 1.4, -.2 - l * .6, .28), (x * 1.3, -.16 - l, .04)], .062, .035, 'd_fire2' if i % 2 else 'd_fire', (1, 0, 0), 'd_fire3')


@model('dragon.whisker')
def whisker(s):
    """From beside the nose, held at the origin; it trails behind."""
    s.limb([(0, 0, 0), (.2, .1, .1), (.42, .1, -.1), (.52, .02, -.5), (.62, .1, -.95), (.7, .26, -1.4), (.66, .3, -1.8)], .03, .006, 'd_fire3', 7, 5, .02)


@model('dragon.leg')
def leg(s):
    """The right leg from its hip, tucked for flight: knee back, claws ready."""
    s.ball((.06, -.04, 0), .25, 'd_gold', (.8, 1, 1.15), 18)
    s.limb([(.1, -.06, .02), (.28, -.26, -.12), (.36, -.44, -.28)], .16, .1, 'd_gold', 11, 5, .03)
    s.limb([(.36, -.42, -.28), (.38, -.62, -.12), (.38, -.76, .08)], .1, .075, 'd_gold2', 11, 5, .03)
    s.ball((.38, -.79, .13), .11, 'd_gold2', (1.05, .75, 1.2), 14)
    for i, (x, z) in enumerate(((-.13, .22), (-.02, .28), (.1, .25))):
        s.limb([(.38 + x * .5, -.8, .18), (.38 + x, -.79, .18 + z * .6), (.38 + x * 1.25, -.86, .18 + z)], .05, .036, 'd_gold2', 8, 4, .06)
        lock(s, [(.38 + x * 1.25, -.85, .17 + z), (.38 + x * 1.4, -.88, .27 + z), (.38 + x * 1.45, -.99, .33 + z)], .04, .035, 'd_claw', (1, 0, 0), None, .1, 3)
    lock(s, [(.38, -.82, .06), (.38, -.86, -.06), (.38, -.98, -.13)], .036, .032, 'd_claw', (1, 0, 0), None, .1, 3)
    # Flames at the elbow.
    for a, l in ((-.1, .5), (.12, .6), (.32, .46)):
        lock(s, [(.36, -.42, -.3), (.4, -.4 + a * .4, -.3 - l * .4), (.44, -.4 + a, -.3 - l)], .07, .035, 'd_fire', (0, 1, 0), 'd_fire2')


@model('dragon.tail')
def tail(s):
    """A tuft of flames where the spine ends, at the origin."""
    s.ball((0, 0, .02), .15, 'd_gold2', (.9, 1, 1.4), 14)
    for i, a in enumerate((-1.0, -.62, -.28, 0, .28, .62, 1.0)):
        l = 1.25 - .42 * abs(a)
        up, back = math.sin(a), -math.cos(a)
        lock(s, [(0, .02 * i - .06, .02), (0, up * l * .3, back * l * .36), (0, up * l * .72, back * l * .66), (0, up * l * .82, back * l - .1)], .13, .05, 'd_fire' if i % 2 else 'd_fire2', (0, 1, .2), 'd_fire2' if i % 2 else 'd_fire3')


@model('dragon.pearl')
def pearl(s):
    s.ball((0, 0, 0), .27, 'd_pearl', (1, 1, 1), 24)
    s.torus((0, 0, 0), .3, .022, 'd_pearl2', 'y', 26, 7, 1, (.5, 0, .3))
    for i in range(6):
        a = i / 6 * TAU
        o = Vector((math.cos(a), math.sin(a), 0))
        t = Vector((-o.y, o.x, 0))
        lock(s, [o * .24, o * .38 + t * .1 + Vector((0, 0, -.12)), o * .42 + t * .28 + Vector((0, 0, -.34)), o * .3 + t * .42 + Vector((0, 0, -.62))], .085, .03, 'd_fire2', t, 'd_fire3')


@model('carp')
def carp(s):
    """The golden carp out of the water, a metre long; the tail is a piece of its own."""
    rnd = random.Random(4)
    s.ball((0, 0, .02), .2, 'd_carp', (.72, 1, 2.1), 24)
    s.ball((0, -.05, .06), .18, 'd_belly', (.74, .92, 2.0), 20)
    s.ball((0, .005, .27), .15, 'd_gold2', (.93, 1.12, 1.32), 20)
    s.ball((0, .02, .41), .1, 'd_carp', (.8, .8, .8), 14)
    s.ball((0, -.05, .465), .04, 'd_mouth', (1.1, .8, .5), 10)
    for k in (1, -1):
        s.ball((k * .115, .05, .37), .036, 'white', (.6, 1, 1), 12)
        s.ball((k * .128, .052, .376), .022, 'eye', (.6, 1, 1), 10)
        s.limb([(k * .05, -.05, .45), (k * .11, -.1, .46), (k * .16, -.17, .4)], .011, .004, 'd_fire3', 6, 4, 0)
        lock(s, [(k * .11, -.08, .2), (k * .26, -.16, .1), (k * .36, -.2, -.06)], .08, .012, 'd_fin', (0, .3, 1), 'd_fire3')
        lock(s, [(k * .06, -.17, -.1), (k * .12, -.27, -.18), (k * .15, -.32, -.3)], .055, .01, 'd_fin', (0, .3, 1))
        for row in range(7):
            z = .17 - row * .078
            w = math.sqrt(max(.05, 1 - ((z - .02) / .42) ** 2))
            for a in ((-.42, .0, .42, .84, 1.24) if row % 2 else (-.2, .22, .64, 1.06)):
                scales(s, [((k * .147 * w * math.cos(a), .203 * w * math.sin(a), z), (k * math.cos(a), math.sin(a) * .72, .12), (0, 0, -1))], .058 * (.55 + .45 * w), ('d_gold2',) if (row + round(a * 5)) % 3 else ('d_carp',), rnd)
    for i in range(6):
        z = .16 - i * .075
        lock(s, [(0, .17, z), (0, .32 - .012 * i * i, z - .06), (0, .38 - .02 * i * i, z - .15)], .05, .012, 'd_fin', (0, .3, 1), 'd_fire3')


@model('carp.tail')
def carptail(s):
    """Hinged at the origin, half a hand before the end of the body."""
    s.ball((0, 0, -.02), .1, 'd_carp', (.6, 1, 1.5), 14)
    for a, l in ((.75, .46), (.42, .42), (.1, .32), (-.18, .32), (-.46, .42), (-.78, .46)):
        lock(s, [(0, .02 * a, -.08), (0, math.sin(a) * l * .5, -.1 - math.cos(a) * l * .5), (0, math.sin(a) * l, -.1 - math.cos(a) * l)], .07, .014, 'd_fin' if abs(a) < .6 else 'd_fire2', (0, 1, .2), 'd_fire3')
