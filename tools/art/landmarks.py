"""Places people walk towards: the great lantern in its pavilion, the stone ring round the old banyan, the huts on the beach,
and the cranes of the garden in the clouds."""
import math
import random

from isles import block, chime, hip
from mathutils import Vector

PI, TAU = math.pi, math.tau
LANDMARKS = {}


def model(fn):
    LANDMARKS[fn.__name__.replace('__', '.')] = fn
    return fn


def on(a, r, y):
    return Vector((math.cos(a) * r, y, math.sin(a) * r))


def sheet(s, polys, look):
    """Thin cloth: pieces seen from both sides, a hair apart, so that neither takes the other's light. look: where its front faces."""
    n = Vector(look).normalized()
    s._cards(polys, lambda _: n)
    s._cards([([p - n * .006 for p in pts[::-1]], c) for pts, c in polys], lambda _: -n)


def lotus(s, r, y, h, n, surf, out=.16, turn=0.0):
    """A ring of carved petals that open outwards."""
    polys = []
    for i in range(n):
        a, w = (i + turn) / n * TAU, PI / n * .96
        foot, belly, tip = r, r + out, r + out * 1.25
        p = [on(a - w * .55, foot, y), on(a - w, belly, y + h * .5), on(a, tip, y + h), on(a + w, belly, y + h * .5), on(a + w * .55, foot, y)]
        mid = on(a, belly + out * .35, y + h * .42)
        polys += [[mid, q, o] for q, o in zip(p, p[1:])] + [[mid, p[4], p[0]]]
    s.faces(polys, surf)


def wyrm(s, x, z, r, y0, y1, turns, start, surf='gold'):
    """A gilded dragon that winds up a pillar and looks out from its top."""
    n = 46
    at = lambda u: Vector((x + math.cos(start + u * turns * TAU) * (r + .06), y0 + (y1 - y0) * u, z + math.sin(start + u * turns * TAU) * (r + .06)))  # noqa: E731
    pts = [at(i / n) for i in range(n + 1)]
    thick = lambda u: .02 + .075 * math.sin(min(1, u * 1.15 + .08) * PI * .62)  # noqa: E731
    for i in range(0, n, 2):
        s.limb([tuple(p) for p in pts[i:i + 3]], thick(i / n), thick((i + 2) / n), surf, 7, 1, 0)
    # A crest along the back.
    fins = []
    for i in range(3, n - 1):
        p, q = pts[i], pts[i + 1]
        out = Vector((p.x - x, 0, p.z - z)).normalized()
        k = thick(i / n)
        a, b, t = p + out * k * .8, q + out * k * .8, p.lerp(q, .8) + out * (k + .065) + Vector((0, .02, 0))
        fins += [([a, b, t], 'chilli'), ([b.copy(), a.copy(), t.copy()], 'chilli')]
    s._cards(fins, lambda v: Vector((v.x - x, .4, v.z - z)))
    e = pts[-1]
    out = Vector((e.x - x, 0, e.z - z)).normalized()
    side = Vector((-out.z, 0, out.x))
    h = e + out * .1 + Vector((0, .07, 0))
    s.ball(tuple(h), .1, surf, (1, .9, 1), 10)
    s.limb([tuple(h), tuple(h + out * .13 - Vector((0, .02, 0))), tuple(h + out * .22 - Vector((0, .015, 0)))], .075, .045, surf, 8, 2, 0)
    for d in (-1, 1):
        q = h + side * d * .055
        s.ball(tuple(q + out * .05 + Vector((0, .055, 0))), .024, 'garlic', seg=7)
        s.ball(tuple(q + out * .068 + Vector((0, .06, 0))), .013, 'eye', seg=6)
        s.limb([tuple(q + Vector((0, .06, 0))), tuple(q - out * .06 + side * d * .03 + Vector((0, .15, 0))), tuple(q - out * .05 + side * d * .05 + Vector((0, .22, 0)))], .018, .006, 'garlic', 5, 2, 0)
        s.limb([tuple(h + out * .2 + side * d * .035), tuple(h + out * .3 + side * d * .12 + Vector((0, .02, 0))), tuple(h + out * .3 + side * d * .2 + Vector((0, .1, 0)))], .009, .003, 'chilli', 4, 3, 0)


@model
def t_greatlamp(s):
    """The pavilion of the great lantern: a lotus of stone, four lacquered pillars, two of them with dragons, and a tiled roof."""
    s.lathe((0, 0, 0), [(2.0, 0), (2.0, .16), (1.96, .2), (0, .2)], 'stone2', 32)
    m = 20
    for i in range(m):
        a, b = (i + .03) / m * TAU, (i + .97) / m * TAU
        lo, hi = .18, .5 + .008 * math.sin(i * 2.7)
        r = 1.82 + .012 * math.sin(i * 1.9)
        block(s, [on(a, r, lo), on(b, r, lo), on(b, 1.4, lo), on(a, 1.4, lo), on(a, r, hi), on(b, r, hi), on(b, 1.4, hi), on(a, 1.4, hi)], 'stone' if i % 3 else 'stone2', .018)
    s.lathe((0, .2, 0), [(1.5, 0), (1.5, .32), (1.3, .34), (1.16, .4), (1.12, .72), (1.3, .8), (1.3, .92), (0, .92)], 'stone', 32)
    lotus(s, 1.12, .52, .5, 16, 'stone', .2)
    lotus(s, 1.16, .5, .32, 16, 'stone2', .27, .5)
    # A bowl of oil with a ring of bronze on it, right under the paper.
    s.lathe((0, 1.1, 0), [(.42, 0), (.5, .05), (.62, .2), (.7, .24), (.66, .27), (.56, .2), (0, .16)], 'brass', 26)
    for y in (1.5, 6.85):
        s.lathe((0, y, 0), [(.7, -.11), (.8, -.09), (.84, 0), (.8, .09), (.7, .11)], 'brass', 28)
    c = 2.6 * math.cos(PI / 4)
    for i, (x, z) in enumerate(((c, c), (-c, c), (-c, -c), (c, -c))):
        s.lathe((x, 0, z), [(.36, 0), (.36, .12), (.3, .18), (.3, .26), (.22, .36), (.24, .42), (.19, .48), (0, .48)], 'stone', 16)
        s.cyl((x, 4.1, z), .16, 7.5, 'red', 'y', 14, .02)
        for y, h in ((.62, .16), (2.2, .1), (5.6, .1), (7.2, .22)):
            s.lathe((x, y, z), [(.165, -h / 2), (.185, -h * .42), (.185, h * .42), (.165, h / 2)], 'brass', 14)
            s.torus((x, y, z), .186, .012, 'gold', 'y', 14, 4)
        if i % 2 == 0:
            wyrm(s, x, z, .16, .95, 5.1, 2.6, math.atan2(z, x) + .9 - 2.6 * TAU)
        # Clouds carved under the beams.
        for dx, dz in ((-math.copysign(1, x), 0), (0, -math.copysign(1, z))):
            for k, (l, y) in enumerate(((.18, 7.36), (.34, 7.46), (.5, 7.56))):
                s.box((x + dx * l * .5, y, z + dz * l * .5), (.1 + abs(dx) * l, .09, .1 + abs(dz) * l), ('gold', 'lacquer2', 'red')[k], .015)
    for side in range(4):
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            s.box((0, 7.72, c), (c * 2 + .7, .22, .2), 'red', .02)
            s.box((0, 7.44, c), (c * 2 - .3, .1, .09), 'lacquer2', .012)
            # Fretwork between the two beams.
            for i in range(9):
                x = (i - 4) * .36
                s.box((x, 7.55, c), (.04, .14, .05), 'gold', 0)
            for i in range(5):
                s.lathe((-1.44 + i * .72, 7.72, c + .1), [(.075, 0), (.06, .02), (0, .03)], 'gold', 10, 0, (PI / 2, 0, 0))
            # A valance of silk with a weight at each point.
            cards = []
            for i in range(7):
                x0, x1 = -1.26 + i * .36, -1.26 + (i + 1) * .36
                y = 7.38
                pts = [Vector((x0, y, c)), Vector((x0, y - .2, c)), Vector(((x0 + x1) / 2, y - .36, c)), Vector((x1, y - .2, c)), Vector((x1, y, c))]
                hue = ('silkred', 'silkgold')[i % 2]
                cards.append((pts, hue))
                s.ball(((x0 + x1) / 2, y - .38, c), .026, 'brass', seg=6)
            sheet(s, cards, (0, .1, 1))
            # What carries the roof.
            for x in (-1.2, -.4, .4, 1.2):
                s.prism([(x - .16, 8.02), (x + .16, 8.02), (x + .08, 7.84), (x - .08, 7.84)], c - .1, c + .16, 'gold' if abs(x) < 1 else 'lacquer2', .01)
            for x in (-c, c):
                s.rod((x, 7.6, c), (0, 7.86, 0), .05, 'red', 7) if x > 0 else None
    s.text((0, 7.72, c + .115), 'ĐÈN LỚN', .15, 'letters', wide=1.2)
    s.lathe((0, 7.62, 0), [(.0, 0), (.3, .05), (.34, .14), (.2, .22), (0, .24)], 'gold', 16)
    # Four chains and a hook hold the paper.
    s.rod((0, 6.9, 0), (0, 7.66, 0), .05, 'brass', 8)
    for i in range(4):
        a = i * PI / 2 + PI / 4
        for k in range(7):
            p = on(a, .78 - .1 * k, 6.93 + .105 * k)
            s.torus(tuple(p), .042, .012, 'brass', ('x', 'z')[k % 2], 8, 4)
    hip(s, 2.75, .55, 8.1, 9.25, .34, 'tile2', .3)
    s.box((0, 9.27, 0), (1.22, .14, 1.22), 'lacquer2', .03)
    s.lathe((0, 9.3, 0), [(.6, 0), (.62, .1), (.4, .18), (.3, .3), (.36, .42), (.22, .56), (.27, .7), (.1, .86), (.05, 1.15), (0, 1.3)], 'gold', 20)
    for x in (-1, 1):
        for z in (-1, 1):
            chime(s, x * 2.72, 8.16, z * 2.72)


@model
def d_banyan0(s):
    """Two courses of dressed stone round the soil of the old tree, some faces carved, and a bench of boards on top."""
    s.by = ('t_banyan',)
    for row in range(2):
        m = 22
        lo, hi = .012 + row * .215, .205 + row * .215
        for i in range(m):
            a, b = (i + .5 * row + .02) / m * TAU, (i + .5 * row + .98) / m * TAU
            r = 2.52 + .014 * math.sin(i * 2.9 + row)
            block(s, [on(a, r, lo), on(b, r, lo), on(b, 2.3, lo), on(a, 2.3, lo), on(a, r, hi), on(b, r, hi), on(b, 2.3, hi), on(a, 2.3, hi)], ('stone', 'stone', 'stone2')[(i * 5 + row) % 3], .016)
            if row and i % 4 == 1:
                # A flower cut into the stone and painted long ago.
                mid = (a + b) / 2
                with s.place(tuple(on(mid, r - .004, (lo + hi) / 2)), (0, PI / 2 - mid, 0)):
                    for k in range(6):
                        t = k / 6 * TAU
                        s.ball((math.cos(t) * .05, math.sin(t) * .05, 0), .03, 'silkgold' if i % 8 == 1 else 'clay2', (1, 1, .4), 6)
                    s.ball((0, 0, .004), .026, 'chilli', (1, 1, .5), 6)
    m = 44
    for i in range(m):
        a, b = (i + .05) / m * TAU, (i + .95) / m * TAU
        y0, y1, r = .478, .528 + .004 * math.sin(i * 3.7), 2.57 + .012 * math.sin(i * 2.3)
        block(s, [on(a, r, y0), on(b, r, y0), on(b, 2.03, y0), on(a, 2.03, y0), on(a, r, y1), on(b, r, y1), on(b, 2.03, y1), on(a, 2.03, y1)], ('wood', 'wood', 'wood2', 'cane')[(i * 7) % 11 % 4], .01)
    # Somebody has left a bowl of incense and some oranges between the roots.
    s.lathe((1.62, .36, .62), [(.07, 0), (.1, .03), (.11, .12), (.125, .13), (.1, .13), (0, .11)], 'glazeblue', 14)
    for i in range(5):
        a = i * 1.26
        s.rod((1.62 + math.cos(a) * .03, .46, .62 + math.sin(a) * .03), (1.62 + math.cos(a) * .06, .74 + .02 * (i % 3), .62 + math.sin(a) * .06), .005, 'chilli', 4)
        s.ball((1.62 + math.cos(a) * .06, .745 + .02 * (i % 3), .62 + math.sin(a) * .06), .009, 'redglow', seg=5)
    for x, y, z in ((1.5, .44, .92), (1.6, .44, .98), (1.52, .44, 1.04), (1.54, .53, .98)):
        s.ball((x, y, z), .055, 'orange', seg=9)


@model
def t_banyan(s):
    """The old tree in the middle of the night market, with a bench all the way round."""
    s.lathe((0, 0, 0), [(2.46, 0), (2.46, .4), (2.0, .4), (1.98, .3), (0, .3)], 'stone2', 40)
    s.lathe((0, .44, 0), [(2.06, 0), (2.06, .035), (2.5, .035), (2.5, 0)], 'wood2', 40)
    rnd = random.Random(5)
    s.lathe((0, 0, 0), [(1.97, .345), (1.2, .4), (0, .44)], 'moss', 40)
    # Many roots grown into one trunk, each going on as a limb of its own.
    s.cyl((0, 1.6, 0), .46, 2.6, 'wood2', 'y', 16, 0, .36)
    limbs = []
    for i in range(11):
        a = i / 11 * math.tau
        foot = 1.05 + .5 * (i % 3) / 2
        r = .17 + .05 * (i % 2)
        s.limb([on(a - .16, foot + .22, .16), on(a, foot * .74, .47), on(a + .25, .52, 1.05), on(a + .6, .4, 1.9), on(a + .9, .4, 2.6)], r * .7, r * 1.15, 'wood2', 10)
        if i % 3 == 2:
            continue
        b = a + 1.0 + rnd.uniform(-.1, .1)
        far = 2.9 + .5 * (i % 2)
        way = [on(a + .85, .38, 2.5), on(b, .75, 3.15), on(b + .12, 1.6, 3.85 + .2 * (i % 2)), on(b + .02, far, 4.6)]
        s.limb(way, .2, .07, 'wood2', 9)
        s.limb([way[2], on(b + .4, 2.2, 4.25), on(b + .55, far - .1, 4.75)], .1, .05, 'wood2', 7)
        limbs.append(b)
    s.limb([(0, 2.6, 0), (.1, 3.6, .05), (-.1, 5.2, .1)], .34, .16, 'wood2', 9)
    # Air roots: some only hang, some have reached the soil.
    for i in range(20):
        b = limbs[i % len(limbs)] + rnd.uniform(-.05, .3)
        r = rnd.uniform(1.25, 2.6)
        top = 3.5 + (r - 1.2) * .55
        if i % 5 == 0:
            r = rnd.uniform(1.25, 1.6)
            s.limb([on(b, r, 3.75), on(b + .04, r - .04, 2.3), on(b - .03, r + .03, 1.1), on(b, r, .32)], .035, .06, 'wood2', 7, 4)
            continue
        low = rnd.uniform(2.2, 3.1)
        s.limb([on(b, r, top), on(b + .02, r + .02, (top + low) / 2), on(b - .01, r, low)], .022, .007, 'wood2', 5, 3)
    # Flat pads of leaves in rings; people stand below, so the undersides are leaves too.
    pads = [(0, 6.1, 0, 1.9, .7)]
    pads += [(*on(i / 8 * math.tau, 2.55, 5.05 + (i % 2) * .4), 1.32 + (i % 3) * .12, .62) for i in range(8)]
    pads += [(*on(i / 6 * math.tau + .5, 1.5, 6.55 + (i % 2) * .3), 1.15, .74) for i in range(6)]
    pads += [(*on(i / 11 * math.tau + .3, 3.65, 4.72 + (i % 3) * .24), .82 + (i % 2) * .12, .66) for i in range(11)]
    for i, (x, y, z, r, flat) in enumerate(pads):
        rest = [q for q in pads if q[:3] != (x, y, z)]
        deep = lambda p: any(math.hypot(p.x - a, (p.y - b) / f, p.z - c) < q * .74 for a, b, c, q, f in rest)  # noqa: E731, B023
        s.leafy((x, y, z), r, 'leafdeep' if i % 3 else 'leaf', 'leaf2' if i % 2 else 'leaf', i * 1.7, flat, int(270 * r * r), .36, True, hid=deep)


def straw(s, y, tiers, seed=1):
    """A roof of straw in many courses: each a ring of thin bundles, uneven at their ends, with a ragged fringe at the eaves."""
    rnd = random.Random(seed)
    cards = []
    soft = lambda q: Vector((q.x, 1.6, q.z))  # noqa: E731
    for i, ((r0, y0), (r1, y1)) in enumerate(zip(tiers, tiers[1:])):
        s.lathe((0, y, 0), [(r0 * .95, y0 - .09), (r0 * .96, y0), (max(.02, r1 * .9), y1 - .03)] + ([(0, y1 - .03)] if i == len(tiers) - 2 else []), 'thatch', 26)
        m = max(12, round(r0 * TAU / .17))
        for k in range(m):
            a, b = (k + .02 + rnd.uniform(-.1, .1)) / m * TAU, (k + 1.04 + rnd.uniform(-.1, .1)) / m * TAU
            h = (a + b) / 2
            c = ('thatch', 'rope', 'thatch', 'cane')[rnd.randrange(4)]
            top, low = max(.03, r1 * .95), r0 + rnd.uniform(-.02, .09)
            yt, yl = y + y1 + .05, y + y0 + rnd.uniform(-.09, .0)
            ridge, tip = on(h, top, yt + .035), on(h, low + .02, yl - .035)
            for q in ([on(a, top, yt), ridge, tip, on(a, low, yl + .02)], [ridge, on(b, top, yt), on(b, low, yl + .02), tip]):
                cards.append((q, c))
    r, y0 = tiers[0][0], y + tiers[0][1]
    for k in range(96):
        a = (k + rnd.uniform(-.3, .3)) / 96 * TAU
        w, d = rnd.uniform(.025, .05), rnd.uniform(.12, .26)
        q = [on(a - w, r * .97, y0 + .02), on(a + w, r * .97, y0 + .02), on(a + rnd.uniform(-.01, .01), r + .05, y0 - d)]
        c = 'thatch' if k % 3 else 'cane'
        cards += [(q, c), ([v.copy() for v in q[::-1]], c)]
    s._cards(cards, soft)
    # Its underside, and the rafters that carry it.
    s.lathe((0, y - .1, 0), [(.05, tiers[-2][1]), (r * .95, tiers[0][1])][::-1][::-1], 'wood2', 26)
    for k in range(14):
        a = (k + .5) / 14 * TAU
        s.rod(tuple(on(a, r * 1.0, y0 - .1)), tuple(on(a, .3, y + tiers[-2][1] - .14)), .035, 'bamboo2', 6)


@model
def t_hut(s):
    """A hut on stilts: walls of split bamboo under a thick roof of straw."""
    for x in (-1.7, 1.7):
        for z in (-1.5, 1.5):
            s.limb([(x * 1.03, -.5, z * 1.03), (x, .5, z), (x, 2.75, z)], .11, .075, 'wood2', 9, 3, .08)
            for y in (.44, 2.62):
                for k in range(3):
                    s.torus((x, y + k * .035, z), .108 if y < 1 else .092, .017, 'rope', 'y', 12, 5)
    # Braces between the stilts.
    for z in (-1.5, 1.5):
        s.rod((-1.68, .06, z), (1.68, .42, z), .035, 'bamboo2', 7)
        s.rod((1.68, .06, z + .04), (-1.68, .42, z + .04), .035, 'bamboo2', 7)
    rnd = random.Random(6)
    for i in range(16):
        x = -1.79 + i * .2387
        s.box((x, .56, rnd.uniform(-.03, .05)), (.222, .085, 3.5 + rnd.uniform(-.05, .08)), ('wood', 'wood', 'wood2', 'cane')[rnd.randrange(4)], .012)
        for z in (-1.6, 1.6):
            s.cyl((x, .607, z), .014, .008, 'iron2', 'y', 6, 0)
    for z in (-1.45, 0, 1.45):
        s.rod((-1.85, .47, z), (1.85, .47, z), .05, 'bamboo2', 8)
    # A ladder with two broad steps.
    for x in (-.72, .42):
        s.rod((x, .02, 2.3), (x, .56, 1.72), .035, 'bamboo', 8)
    for y, z in ((.17, 2.16), (.37, 1.95)):
        s.box((-.15, y, z), (1.24, .055, .2), 'wood', .012)
    s.box((0, 1.62, 0), (3.02, 2.04, 2.62), 'bamboo2', 0)
    for i in range(22):
        x = -1.575 + i * .15
        for z in (-1.38, 1.38):
            if z > 0 and -.62 < x < .32:
                continue
            if z > 0 and .68 < x < 1.36:
                s.cyl((x, 1.06, z), .074, .92, 'bamboo', 'y', 8, .012)
                continue
            s.cyl((x, 1.63 + .02 * math.sin(i * 2.3), z), .074, 2.06, ('bamboo', 'bamboo', 'bamboo2')[i % 3], 'y', 8, .012)
    for i in range(18):
        for x in (-1.6, 1.6):
            s.cyl((x, 1.63 + .02 * math.sin(i * 1.7), -1.275 + i * .15), .074, 2.06, ('bamboo', 'bamboo2', 'bamboo')[i % 3], 'y', 8, .012)
    for y in (1.02, 2.3):
        s.rod((-1.7, y, -1.46), (1.7, y, -1.46), .03, 'rope', 6)
        for x in (-1.68, 1.68):
            s.rod((x, y, -1.4), (x, y, 1.4), .03, 'rope', 6)
    # Above the walls a lattice lets the wind through, right up to the straw.
    s.box((0, 2.98, 0), (2.7, .62, 2.3), 'hole', 0)
    for side in range(4):
        w, d = (1.62, 1.4) if side % 2 == 0 else (1.4, 1.62)
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            s.rod((-w - .16, 2.7, d), (w + .16, 2.7, d), .055, 'bamboo', 8)
            n = round(w * 2 / .3)
            for i in range(n):
                x0 = -w + i * w * 2 / n
                s.rod((x0, 2.72, d - .1), (x0 + w * 2 / n, 3.2, d - .14), .018, 'bamboo', 5)
                s.rod((x0 + w * 2 / n, 2.72, d - .12), (x0, 3.2, d - .16), .018, 'cane', 5)
    for i in range(4):
        s.box((-.495 + i * .23, 1.42, 1.4), (.22, 1.62, .07), 'wood' if i % 2 else 'wood2', .012)
    for y in (.95, 1.8):
        s.box((-.15, y, 1.445), (.86, .07, .025), 'wood2', .006)
    for x in (-.66, .36):
        s.box((x, 1.45, 1.44), (.09, 1.75, .14), 'wood2', .015)
    s.box((-.15, 2.33, 1.45), (1.25, .1, .18), 'wood2', .02)
    s.torus((.16, 1.32, 1.47), .04, .01, 'brass', 'z', 12, 5)
    for i in range(3):
        s.box((-.46 + i * .31, 2.03, 1.51), (.3, .5, .018), 'cloth', .006, (.05 * (i - 1), 0, 0))
        s.box((-.46 + i * .31, 1.8, 1.522), (.3, .03, .012), 'cream', 0, (.05 * (i - 1), 0, 0))
    s.rod((-.66, 2.29, 1.51), (.36, 2.29, 1.51), .018, 'bamboo', 6)
    # A lit window under a shutter that is propped open.
    s.box((1.02, 1.85, 1.38), (.62, .56, .05), 'glow', .01)
    for x in (.68, 1.36):
        s.box((x, 1.85, 1.43), (.06, .72, .1), 'wood2', .01)
    for y in (1.54, 2.16):
        s.box((1.02, y, 1.43), (.74, .06, .1), 'wood2', .01)
    for k in (-.15, 0, .15):
        s.cyl((1.02 + k, 1.85, 1.415), .013, .56, 'bamboo', 'y', 6, 0)
    s.box((1.02, 1.5, 1.52), (.8, .04, .22), 'wood', .01)
    for i in range(6):
        s.cyl((.745 + i * .11, 2.02, 1.66), .05, .56, 'bamboo', 'y', 7, .008, None, (-.95, 0, 0))
    for y, z in ((2.12, 1.5), (1.93, 1.77)):
        s.rod((.68, y, z), (1.36, y, z), .012, 'rope', 5)
    s.rod((.78, 1.57, 1.46), (.78, 1.9, 1.82), .014, 'wood2', 6)
    straw(s, 2.62, [(2.72, 0), (2.36, .24), (2.0, .48), (1.62, .73), (1.22, .99), (.8, 1.26), (.38, 1.53), (.1, 1.7)])
    s.lathe((0, 4.24, 0), [(.26, -.06), (.24, .08), (.13, .16), (.17, .3), (0, .36)], 'rope', 14)
    for y in (4.36, 4.4, 4.44):
        s.torus((0, y, 0), .14, .018, 'cane', 'y', 12, 5)


def net(s, a, b, drop, sag, surf='rope'):
    """A fishing net that hangs between two points."""
    a, b = Vector(a), Vector(b)
    n, m = 9, 5
    side = (b - a).cross(Vector((0, 1, 0))).normalized()

    def at(i, k):
        u, v = i / n, k / m
        return a.lerp(b, u) - Vector((0, sag * 4 * u * (1 - u) + drop * v * (1 + .25 * math.sin(i * 1.9)), 0)) + side * (.05 + .06 * math.sin(i * 1.3 + k))
    for i in range(n + 1):
        for k in range(m):
            for j in (-1, 1):
                if 0 <= i + j <= n:
                    s.rod(tuple(at(i, k)), tuple(at(i + j, k + 1)), .006, surf, 3)
    for i in range(n):
        s.rod(tuple(at(i, 0)), tuple(at(i + 1, 0)), .014, 'rope', 5)
        s.ball(tuple(at(i + .5, 0)), .045, ('red', 'cream', 'silkblue')[i % 3], (1, 1.2, 1), 8)


def fish(s, x, y, z, l, surf, rot=(0, 0, 0)):
    """A dried fish that hangs by its tail."""
    with s.place((x, y, z), rot):
        s.ball((0, -l * .55, 0), l * .3, surf, (.62, 1.5, .28), 9)
        s._cards([(p, surf) for q in ([Vector((0, -l * .16, 0)), Vector((-l * .16, l * .06, 0)), Vector((0, 0, 0)), Vector((l * .16, l * .06, 0))],) for p in (q, [v.copy() for v in q[::-1]])], lambda _: Vector((0, .3, 1)))
        s.ball((l * .05, -l * .84, l * .06), l * .03, 'eye', seg=5)


@model
def d_hut0(s):
    s.by = ('t_hut',)
    # The fisherman's: floats and a coil of rope by the door, a net over the rail, a string of fish.
    for y, c in ((1.9, 'red'), (1.66, 'cream'), (1.42, 'red')):
        s.ball((-1.15, y, 1.55), .1, c, (1, 1.15, 1), 12)
        s.torus((-1.15, y, 1.55), .1, .01, 'rope', 'y', 12, 4)
    s.rod((-1.15, 1.3, 1.55), (-1.15, 2.6, 1.5), .012, 'rope', 5)
    for k in range(4):
        s.torus((-1.15 + .01 * k, .65 + .055 * k, 1.58), .17 - .012 * (k % 2), .032, 'rope', 'y', 18, 6)
    net(s, (1.74, 2.4, -1.35), (1.74, 2.4, 1.3), 1.1, .14)
    s.rod((-1.85, 2.42, -1.3), (-1.85, 2.42, 1.3), .012, 'rope', 5)
    for i in range(7):
        fish(s, -1.86, 2.4, -1.1 + i * .36, .3 + .04 * (i % 3), ('garlic', 'clay', 'iron')[i % 3], (0, PI / 2, 0))
    for d, a in ((0, .12), (.12, -.05)):
        with s.place((1.3 + d, .62, 1.66), (-.12, a, -.06)):
            s.rod((0, 0, 0), (0, 1.5, 0), .02, 'wood', 7)
            s.prism([(-.03, 1.4), (.03, 1.4), (.09, 1.6), (.085, 1.95), (0, 2.02), (-.085, 1.95), (-.09, 1.6)], -.012, .012, 'silkblue' if d else 'red', .006)
    s.lathe((.86, .605, 1.63), [(.13, 0), (.17, .1), (.18, .2), (.15, .2), (0, .15)], 'cane', 14)
    for i in range(7):
        a = i * 2.4
        s.ball((.86 + math.cos(a) * .07, .8, 1.63 + math.sin(a) * .07), .045, ('garlic', 'silkpink', 'cream')[i % 3], (1, .6, 1.2), 7)


@model
def d_hut1(s):
    s.by = ('t_hut',)
    # The coconut seller's: a heap of nuts, a chopping block, shells on strings in the wind.
    for i, (x, y, z) in enumerate(((-1.42, .72, 1.6), (-1.18, .72, 1.63), (-.94, .72, 1.6), (-1.3, .72, 1.8), (-1.06, .72, 1.82), (-1.29, .91, 1.68), (-1.07, .91, 1.7), (-1.18, 1.08, 1.68))):
        s.ball((x, y, z), .12, 'green' if i % 3 else 'wood2', (1, 1.1, 1), 11)
        s.cyl((x, y + .125, z), .035, .02, 'wood2', 'y', 6, 0)
    s.lathe((1.35, .6, 1.68), [(.17, 0), (.16, .24), (.15, .25), (0, .25)], 'wood', 13)
    with s.place((1.35, .92, 1.68), (0, .5, .6)):
        s.box((0, 0, 0), (.26, .1, .012), 'iron', .003)
        s.rod((.13, .02, 0), (.28, .02, 0), .018, 'wood2', 6)
    for i in range(6):
        x = -1.5 + i * .12
        s.rod((x, 2.62, 1.62), (x, 2.62 - .5 - .12 * (i % 3), 1.62), .004, 'rope', 4)
        for k in range(3 + i % 3):
            s.ball((x, 2.5 - k * .13, 1.62), .035, ('garlic', 'silkpink', 'cream')[(i + k) % 3], (1, .8, .5), 7)
    s.box((1.0, 1.24, 1.5), (.62, .3, .03), 'wood', .01)
    s.text((1.0, 1.27, 1.518), 'DỪA TƯƠI', .09, 'inkred', wide=.54)
    s.text((1.0, 1.15, 1.518), '5 xu', .06, 'ink', wide=.4)
    # Washing on a line at the side.
    s.rod((1.86, 2.4, -1.4), (1.86, 2.4, 1.4), .01, 'rope', 5)
    cards = []
    for i, (z, w, h, c) in enumerate(((-1.0, .42, .6, 'silkblue'), (-.4, .34, .5, 'cream'), (.1, .4, .7, 'silkpink'), (.7, .46, .55, 'turmeric'))):
        q = [Vector((1.87, 2.4, z)), Vector((1.87, 2.4, z + w)), Vector((1.9 + .03 * (i % 2), 2.4 - h, z + w * .96)), Vector((1.9, 2.4 - h, z + w * .04))]
        cards.append((q[::-1], c))
        for e in (.05, w - .05):
            s.box((1.87, 2.41, z + e), (.02, .07, .02), 'wood', 0)
    sheet(s, cards, (1, .1, 0))


@model
def d_hut2(s):
    s.by = ('t_hut',)
    # The boat builder's: a half-painted oar, pots of paint, a model of a boat over the door, planks under the floor.
    for i in range(6):
        s.box((-1.2 + .02 * i, .06 + .05 * (i // 3), .2 + .32 * (i % 3)), (1.9, .045, .26), ('wood', 'cane')[i % 2], .006, (0, .03 * (i - 2), 0))
    for x, z, c in ((-1.3, 1.62, 'silkblue'), (-1.08, 1.7, 'chilli'), (-1.24, 1.84, 'turmeric')):
        s.lathe((x, .605, z), [(.08, 0), (.085, .15), (.075, .15), (.07, .13), (0, .13)], 'iron', 14)
        s.cyl((x, .74, z), .07, .012, c, 'y', 14, 0)
        s.lathe((x, .7, z), [(.0855, 0), (.0855, .035)], c, 14)
    s.rod((-1.08, .74, 1.7), (-1.0, .96, 1.76), .009, 'wood', 5)
    with s.place((-.15, 2.52, 1.58), (0, PI / 2, 0)):
        s.faces([[Vector(p) for p in q] for q in ([(-.07, .1, -.3), (-.07, .1, .3), (0, 0, .24), (0, 0, -.24)], [(.07, .1, .3), (.07, .1, -.3), (0, 0, -.24), (0, 0, .24)], [(0, .14, .46), (0, 0, .24), (-.07, .1, .3)], [(0, .14, .46), (.07, .1, .3), (0, 0, .24)], [(0, .14, -.46), (-.07, .1, -.3), (0, 0, -.24)], [(0, .14, -.46), (0, 0, -.24), (.07, .1, -.3)], [(-.07, .1, .3), (-.07, .1, -.3), (0, .14, -.46), (.07, .1, -.3), (.07, .1, .3), (0, .14, .46)])], 'silkblue')
        s.rod((0, .1, 0), (0, .5, 0), .008, 'wood', 5)
        q = [Vector((0, .47, 0)), Vector((0, .15, .02)), Vector((.02, .17, .26))]
        sheet(s, [(q[::-1], 'chilli')], (1, .1, 0))
    for z, c in ((-.9, 'red'), (.1, 'silkblue')):
        with s.place((1.8, .7, z), (0, 0, .1)):
            s.rod((0, 0, 0), (0, 1.35, 0), .02, 'wood', 7)
            s.prism([(-.03, 1.25), (.03, 1.25), (.09, 1.45), (.085, 1.8), (0, 1.87), (-.085, 1.8), (-.09, 1.45)], -.012, .012, c, .006)
    s.rod((1.76, 1.75, -1.2), (1.76, 1.75, .5), .02, 'bamboo', 6)
    for i, l in enumerate((.42, .34, .5, .3)):
        s.rod((-1.8, 2.28, -.9 + i * .4), (-1.8, 2.28 - l, -.9 + i * .4), .014, 'wood', 6)
        s.box((-1.8, 2.28 - l, -.9 + i * .4), (.03, .1, .16), 'iron', .005)
    s.rod((-1.78, 2.3, -1.2), (-1.78, 2.3, .6), .018, 'bamboo', 6)


@model
def t_crane(s):
    """A white crane with a red cap, one foot drawn up. Looks towards +z."""
    s.limb([(.05, .02, .02), (.052, .28, .03), (.045, .58, 0)], .013, .019, 'x_beak', 7, 3, 0)
    s.ball((.052, .29, .03), .022, 'x_beak', seg=7)
    s.limb([(-.045, .58, 0), (-.05, .31, .14)], .019, .014, 'x_beak', 7, 1, 0)
    s.ball((-.05, .31, .14), .022, 'x_beak', seg=7)
    s.limb([(-.05, .31, .14), (-.05, .15, -.02)], .013, .011, 'x_beak', 6, 1, 0)
    for a in (-.55, 0, .55):
        s.limb([(.05, .03, .02), (.05 + math.sin(a) * .06, .02, .02 + math.cos(a) * .06), (.05 + math.sin(a) * .12, .008, .02 + math.cos(a) * .12)], .01, .004, 'x_beak', 5, 2, 0)
        s.limb([(-.05, .15, -.02), (-.05 + math.sin(a) * .04, .1, -.03), (-.05 + math.sin(a) * .05, .045, -.0)], .009, .003, 'x_beak', 5, 2, 0)
    s.ball((0, .7, -.02), .2, 'x_feather', (.76, .82, 1.5), 18, (-.2, 0, 0))
    s.ball((0, .77, .18), .12, 'x_feather', (.8, 1, 1), 14)
    # Feathers lie on the back and the wings like tiles; the last ones are black and hang over the tail.
    c = Vector((0, .6, -.05))
    cards = []

    def feather(p, d, l, w, surf):
        p, d = Vector(p), Vector(d).normalized()
        up = (p - c).normalized()
        side = d.cross(up).normalized() * w / 2
        m = p + d * l * .6 + up * l * .06
        q = [p - side * .6, p + side * .6, m + side, p + d * l, m - side]
        nn = (q[1] - q[0]).cross(q[-1] - q[0])
        cards.append((q if nn.dot(up) > 0 else q[::-1], surf))
    for d in (-1, 1):
        for row in range(6):
            n = 6 - row // 3
            for k in range(n):
                z = .16 - row * .082 - .02 * (k % 2)
                h = 1.25 - k * .32
                r = .175 + .012 * row * .4
                p = (d * math.cos(h) * r * .86 + d * .012, .7 + math.sin(h) * r * .9 + z * .16, z)
                feather(p, (d * (.12 - .05 * row), -.16 - .1 * k - .03 * row, -1), .15 + .012 * row, .075, 'x_feather' if row < 5 or k < 2 else 'x_ink')
    for i in range(11):
        a = (i - 5) * .17
        x = math.sin(a) * .13
        s.limb([(x, .74 - .02 * abs(i - 5) * .4, -.26), (x * 1.5, .71, -.42), (x * 2.0, .56 - .012 * abs(i - 5), -.54 + .012 * abs(i - 5))], .026, .006, 'x_ink', 5, 3, 0)
    s._cards(cards, lambda q: q - c + Vector((0, .12, 0)))
    s.limb([(0, .78, .2), (0, .92, .3), (0, 1.03, .325)], .085, .052, 'x_feather', 12, 4, 0)
    s.limb([(0, 1.0, .32), (0, 1.12, .29), (0, 1.25, .245), (0, 1.37, .26), (0, 1.43, .3)], .05, .046, 'x_ink', 12, 4, 0)
    # White runs down the back of the head.
    s.limb([(0, 1.24, .222), (0, 1.36, .222), (0, 1.45, .275)], .034, .046, 'x_feather', 9, 3, 0)
    s.ball((0, 1.455, .32), .06, 'x_feather', (.88, .9, 1.25), 14)
    s.ball((0, 1.497, .315), .042, 'red', (1, .55, 1.25), 12)
    s.ball((0, 1.44, .345), .05, 'x_ink', (.9, .62, 1.0), 10)
    s.limb([(0, 1.452, .38), (0, 1.446, .5), (0, 1.43, .62)], .021, .004, 'x_beak', 7, 2, 0)
    for d in (-1, 1):
        s.ball((d * .05, 1.466, .352), .012, 'eye', seg=8)
        s.ball((d * .058, 1.47, .358), .004, 'white', seg=5)
