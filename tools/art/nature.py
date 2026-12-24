"""What can be gathered: stone, ores, ice, sand, rice, beans, tea, chillies and rubber (n_*). Every one stands dozens of times
on the islands and is looked at from an arm's length, so it has a light twin for afar."""
import math
import random

import bmesh
import kit
import models
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from wares import flower, leaf

PI, TAU = math.pi, math.tau
NATURE = {}
# Bark of the rubber tree: grey like smoke, but warm.
kit.SURF.update({'soil': ('5b4030', .98, 0, 0, 0), 'bark': ('a08d79', .72, 0, 0, 0), 'rust': ('7a4230', .9, .1, 0, 0), 'malachite': ('2d7f66', .42, .05, 0, 0), 'chalkstone': ('efdcb2', .95, 0, 0, 0), 'chalkstone2': ('c9ae82', .95, 0, 0, 0), 'icefrost': ('eaf7ff', .5, 0, .08, 0), 'chillidark': ('9c1f1d', .3, 0, 0, 0)})


def model(fn):
    NATURE[fn.__name__] = fn
    return fn


def gem(s, p, d, r, l, surf, rnd, n=6, tip=.3, cap=None):
    """A crystal that grows from p along d: uneven sides, a point that sits a little off the middle."""
    p, d = Vector(p), Vector(d).normalized()
    a = d.cross(Vector((.31, .2, .93))).normalized()
    b = d.cross(a)
    turn = rnd.uniform(0, TAU)
    ring = []
    for i in range(n):
        t = turn + (i + rnd.uniform(-.16, .16)) / n * TAU
        ring.append((a * math.cos(t) + b * math.sin(t)) * r * rnd.uniform(.82, 1.1))
    top = p + d * l + (a * rnd.uniform(-.3, .3) + b * rnd.uniform(-.3, .3)) * r
    low = [p + q for q in ring]
    high = [p + q * .9 + d * l * (1 - tip) * rnd.uniform(.9, 1.06) for q in ring]
    s.faces([[low[i], low[(i + 1) % n], high[(i + 1) % n], high[i]] for i in range(n)], surf)
    s.faces([[high[i], high[(i + 1) % n], top] for i in range(n)], cap or surf)


def vein(s, p, d, wide, surf, rnd, since=0, wild=.16):
    """Colours a band that runs through the rock made since face `since`: a wedge, so that it swells here and pinches out there."""
    p, d = Vector(p), Vector(d).normalized()
    bm = s.bm
    bm.faces.ensure_lookup_table()
    old = set(bm.faces[:since])
    cuts = []
    for e in (-.5, .5):
        n = (d + Vector((rnd.gauss(0, wild), rnd.gauss(0, wild), rnd.gauss(0, wild)))).normalized() * (1 if e > 0 else -1)
        q = p + d * wide * e * rnd.uniform(.7, 1.3)
        cuts.append((q, n))
        faces = [f for f in bm.faces if f not in old]
        geom = {v for f in faces for v in f.verts} | {k for f in faces for k in f.edges}
        bmesh.ops.bisect_plane(bm, geom=list(geom) + faces, dist=1e-5, plane_co=q, plane_no=n)
    for f in bm.faces:
        if f not in old:
            c = f.calc_center_median()
            if all((c - q).dot(n) < 0 for q, n in cuts):
                f[s.layer] = s.keys.index(surf)


def round_about(p, d, turns):
    """Directions that lie in the plane across d, for angles in `turns`; 0 is as high as it gets."""
    d = Vector(d).normalized()
    u = (Vector((0, 1, 0)) - d * d.y).normalized()
    v = d.cross(u)
    return [u * math.cos(a) + v * math.sin(a) for a in turns]


def ground_of(s):
    """Where a ray from outside meets the model: (point, normal) for a middle and a direction outwards."""
    tree = BVHTree.FromBMesh(s.bm)

    def hit(c, d):
        c, d = Vector(c), Vector(d).normalized()
        q, n, _, _ = tree.ray_cast(c + d * 3, -d)
        return (q, n) if q else (c, d)
    return hit


def rubble(s, n, r0, r1, surf, rnd, size=(.04, .1), y=0.0):
    for i in range(n):
        a, r = rnd.uniform(0, TAU), rnd.uniform(r0, r1)
        k = rnd.uniform(*size)
        s.crag((math.cos(a) * r, y + k * .25, math.sin(a) * r), (k, k * .75, k), surf if isinstance(surf, str) else rnd.choice(surf), rnd.randrange(999), 7, 1)


def lumps(s, at, up, n, r, surf, rnd, wide=.16, dark=None):
    """Ore that has grown in round knobs, side by side."""
    at, up = Vector(at), Vector(up).normalized()
    a = up.cross(Vector((.4, .1, .9))).normalized()
    b = up.cross(a)
    for i in range(n):
        t, q = i * 2.4, math.sqrt((i + .2) / n)
        p = at + (a * math.cos(t) + b * math.sin(t)) * wide * q - up * r * .35 * q
        s.ball(tuple(p), r * rnd.uniform(.65, 1.15) * (1 - .35 * q), dark if dark and i % 4 == 3 else surf, (1, .86, 1), 7)


@model
def n_stone(s):
    """A quarry in small: a boulder split along its grain, and blocks already hewn."""
    rnd = random.Random(1)
    s.crag((-.12, .26, -.1), (.62, .56, .54), 'stone', 5, 14, 3, 'moss')
    s.crag((.42, .14, -.3), (.34, .34, .34), 'stone2', 12, 12, 3)
    s.crag((-.55, .1, .22), (.32, .26, .3), 'stone', 19, 11, 3)
    # Holes for the wedges, in a row where the next piece is to come off.
    for i in range(4):
        s.cyl((-.3 + i * .13, .72 - .012 * i, .02 + .02 * i), .018, .05, 'iron2', 'y', 7, .003, .012)
    for x, y, z, w, h, d, a, c in ((.36, .12, .42, .4, .22, .26, .3, 'stone'), (.42, .33, .4, .34, .19, .24, .05, 'stone2'), (-.12, .1, .56, .3, .19, .22, -.35, 'stone')):
        s.box((x, y, z), (w, h, d), c, .022, (0, a, 0))
        for k in range(4):
            q = Vector((-.12 + k * .08, 0, d / 2 + .001))
            q = Vector((q.x * math.cos(a) + q.z * math.sin(a), 0, -q.x * math.sin(a) + q.z * math.cos(a)))
            s.box((x + q.x, y, z + q.z), (.012, h * .7, .006), 'stone2' if c == 'stone' else 'stone', 0, (0, a, .25))
    rubble(s, 9, .62, .95, ('stone', 'stone2'), rnd)


@model
def n_ironore(s):
    """Dark rock with bands of rust running through it, and iron in round knobs like a kidney where they come to light."""
    rnd = random.Random(2)
    for p, k, sd in (((-.1, .24, -.08), (.56, .64, .52), 7), ((.44, .14, -.06), (.36, .44, .4), 8), ((.12, .06, .38), (.46, .28, .3), 9), ((-.58, .06, .24), (.28, .26, .28), 10)):
        n = len(s.bm.faces)
        s.crag(p, k, 'stone2', sd, 13, 3)
        for off, wide, c in ((0, .17, 'rust'), (.17, .05, 'rust'), (-.2, .07, 'rust'), (.27, .03, 'ironore')):
            vein(s, Vector((-.06, .3, .05)) + Vector((.62, .72, .3)) * (off + rnd.uniform(-.02, .02)), (.62, .72, .3), wide, c, rnd, n)
    d, c = (.62, .72, .3), (-.06, .3, .05)
    hit = ground_of(s)
    for i, w in enumerate(round_about(c, d, (-1.5, -.75, -.1, .5, 1.05, 1.6))):
        q, n = hit(c, w)
        lumps(s, q, n, (7, 9, 8, 6, 9, 6)[i], .075, 'ironore', rnd, .13, dark='iron2')
    rubble(s, 9, .62, .92, ('stone2', 'rust', 'ironore'), rnd)


@model
def n_copperore(s):
    """Green malachite in bands and knobs, with bare copper where it is broken."""
    rnd = random.Random(3)
    for p, k, sd in (((.08, .24, -.1), (.56, .62, .52), 17), ((-.44, .14, .04), (.38, .44, .4), 28), ((-.02, .05, .4), (.46, .26, .28), 39), ((.6, .05, .24), (.28, .28, .28), 6)):
        n = len(s.bm.faces)
        s.crag(p, k, 'stone', sd, 13, 3)
        for off, wide, c in ((0, .17, 'malachite'), (.01, .05, 'copperore'), (.18, .06, 'copperore'), (-.2, .07, 'malachite'), (.28, .03, 'malachite')):
            vein(s, Vector((.04, .32, .02)) + Vector((-.5, .8, .35)) * (off + rnd.uniform(-.02, .02)), (-.5, .8, .35), wide, c, rnd, n)
    d, c = (-.5, .8, .35), (.04, .32, .02)
    hit = ground_of(s)
    for i, w in enumerate(round_about(c, d, (-1.45, -.7, 0, .6, 1.15, 1.75))):
        q, n = hit(c, w)
        lumps(s, q, n, (8, 7, 9, 6, 8, 6)[i], .07, 'copperore', rnd, .13, dark='malachite')
        if i % 2:
            for k in range(4):
                a = k * 1.7
                gem(s, q + Vector((math.cos(a), .1, math.sin(a))) * .09, n + Vector((math.cos(a), .3, math.sin(a))) * .6, .026, .1, 'copper', rnd, 4)
    rubble(s, 9, .62, .92, ('stone', 'copperore', 'malachite'), rnd)


@model
def n_sulfur(s):
    """Yellow needles round the mouths of small vents."""
    rnd = random.Random(4)
    for p, k, sd in (((-.1, .18, -.12), (.6, .44, .5), 51), ((.42, .1, .1), (.38, .28, .36), 62), ((-.42, .06, .3), (.36, .22, .32), 73)):
        s.crag(p, k, 'basalt', sd, 14, 3)
    for x, y, z, r in ((-.05, .5, -.05, .13), (.45, .3, .16, .09)):
        s.lathe((x, y, z), [(r * 1.9, -.1), (r * 1.5, .0), (r * 1.05, .1), (r * .8, .1), (r * .62, .0), (0, -.02)], 'sulfur', 11, .12)
        s.cyl((x, y + .02, z), r * .66, .01, 'black', 'y', 11, 0)
        for i in range(9):
            a = i / 9 * TAU + rnd.uniform(-.2, .2)
            gem(s, (x + math.cos(a) * r * 1.35, y, z + math.sin(a) * r * 1.35), (math.cos(a) * .8, 1, math.sin(a) * .8), r * .24, r * rnd.uniform(.8, 1.7), 'sulfur', rnd, 4, .55)
    for at, up in (((-.42, .27, .34), (-.3, 1, .6)), ((.2, .24, .42), (.2, 1, .8)), ((-.58, .3, -.1), (-1, .8, .1))):
        for i in range(7):
            t, q = i * 2.4, math.sqrt((i + .3) / 7)
            d = Vector(up).normalized() + Vector((math.cos(t), 0, math.sin(t))) * q * .8
            gem(s, Vector(at) + Vector((math.cos(t), -.3, math.sin(t))) * .09 * q, d, .034, rnd.uniform(.1, .22), 'sulfur', rnd, 4, .5)
    rubble(s, 9, .55, .9, ('basalt', 'basalt', 'sulfur'), rnd)


@model
def n_limestone(s):
    """Beds of pale stone, one on the other, that rain has rounded and grooved; a shell sits in one of them."""
    rnd = random.Random(5)
    for x, z, r, n, turn in ((-.05, -.08, .56, 6, 0), (.5, .22, .36, 4, 1.3), (-.52, .3, .32, 3, 2.2)):
        y = -.05
        for k in range(n):
            h = rnd.uniform(.1, .16)
            q = r * (1 - .1 * k) * rnd.uniform(.88, 1.06)
            m = 13
            lines = []
            wob = [rnd.uniform(.86, 1.08) for _ in range(m)]
            for f, o in ((.92, 0), (1.0, h * .3), (.99, h * .72), (.9, h)):
                lines.append([Vector((x + math.cos(turn + i / m * TAU) * q * wob[i] * f + .03 * math.sin(k * 2.1), y + o, z + math.sin(turn + i / m * TAU) * q * wob[i] * f * .9)) for i in range(m)])
            c = 'chalkstone' if k % 2 else 'chalkstone2'
            polys = [[b[i], a[i], a[(i + 1) % m], b[(i + 1) % m]][::-1] for a, b in zip(lines, lines[1:]) for i in range(m)]
            s.faces([p[::-1] for p in polys], c)
            s.faces([lines[-1][::-1]], c)
            y += h - .012
    # A snail from the old sea.
    with s.place((.02, .33, .47), (-.15, .1, 0)):
        s.limb([(math.cos(i * .7) * .105 * .87 ** i, math.sin(i * .7) * .105 * .87 ** i, .004 * i) for i in range(17)], .036, .007, 'cream', 7, 1, .16)
    for a, r, y in ((.8, .4, .62), (3.4, .3, .64)):
        s.ball((math.cos(a) * r - .05, y, math.sin(a) * r - .08), .1, 'moss', (1.4, .22, 1.1), 9)
    rubble(s, 8, .62, .95, ('chalkstone', 'chalkstone2'), rnd)


@model
def n_sand(s):
    """A heap somebody has shovelled together, with the shovel still in it."""
    rnd = random.Random(6)
    m, rings = 30, [(1.02, -.05), (.93, .02), (.78, .13), (.6, .28), (.42, .43), (.26, .53), (.12, .575)]
    at = lambda i, k: (lambda r, y, a: Vector((math.cos(a) * r, y, math.sin(a) * r)))(rings[k][0] * (1 + .05 * math.sin(i * .84) + .035 * math.sin(i * 1.7 + k)), rings[k][1] + (.022 * math.sin(i * 1.26 + k * 2.2) if k > 0 else 0), i / m * TAU)  # noqa: E731
    cards = [([at(i, k + 1), at((i + 1) % m, k + 1), at((i + 1) % m, k), at(i, k)], 'sand') for k in range(len(rings) - 1) for i in range(m)]
    cards.append(([at(i, len(rings) - 1) for i in range(m)][::-1], 'sand'))
    s._cards(cards, lambda q: Vector((q.x, .95 - .25 * math.hypot(q.x, q.z), q.z)))
    for x, z, r in ((.66, .5, .28), (-.72, .42, .22), (-.3, -.8, .24)):
        s.lathe((x, -.03, z), [(r, 0), (r * .7, r * .3), (r * .35, r * .55), (0, r * .62)], 'sand', 14)
    with s.place((.2, .3, .3), (.5, .5, -.32)):
        s.rod((0, .1, 0), (0, .95, 0), .02, 'wood', 8)
        s.box((0, .96, 0), (.17, .035, .035), 'wood2', .01)
        s.prism([(-.095, .12), (.095, .12), (.1, -.08), (.05, -.17), (0, -.19), (-.05, -.17), (-.1, -.08)], -.008, .008, 'iron', .004)
        s.box((0, .13, .012), (.05, .1, .03), 'iron2', .008)
    for i in range(6):
        a, r = i * 2.4 + 1, rnd.uniform(.72, .98)
        with s.place((math.cos(a) * r, .035, math.sin(a) * r), (.3, a * 3, .2)):
            c = ('garlic', 'pink', 'cream')[i % 3]
            for k in range(5):
                b = (k / 4 - .5) * 1.5
                s.ball((math.sin(b) * .034, .006, math.cos(b) * .034), .018, c, (.62, .5, 1.6), 6, (0, b, 0))


@model
def n_ice(s):
    rnd = random.Random(7)
    s.crag((0, .02, 0), (.56, .16, .5), 'snow', 81, 9, 2)
    for x, z, dx, dz, r, l, c in ((0, 0, .04, .02, .2, 1.52, 'ice'), (.26, .1, .34, .1, .15, 1.05, 'x_icedeep'), (-.24, .06, -.32, .06, .16, 1.18, 'ice'), (.06, -.26, .1, -.4, .13, .9, 'x_icedeep'), (-.1, .28, -.12, .42, .12, .78, 'ice'), (.24, -.16, .55, -.3, .09, .66, 'ice'), (-.32, -.14, -.6, -.28, .09, .6, 'x_icedeep'), (.2, .3, .5, .6, .07, .46, 'ice')):
        gem(s, (x, -.05, z), (dx, 1, dz), r, l, c, rnd, tip=.26, cap='icefrost')
    # Frost flowers round the foot, and pieces that have broken off.
    for i in range(16):
        a, r = i / 16 * TAU + rnd.uniform(-.15, .15), rnd.uniform(.38, .56)
        gem(s, (math.cos(a) * r, 0, math.sin(a) * r), (math.cos(a) * .9, .9, math.sin(a) * .9), .022, rnd.uniform(.08, .2), 'icefrost', rnd, 5, .5)
    for i in range(5):
        a, r = i * 2.4 + .5, rnd.uniform(.6, .85)
        gem(s, (math.cos(a) * r, .035, math.sin(a) * r), (math.sin(a * 3), .1, math.cos(a * 3)), .05, rnd.uniform(.12, .24), 'ice', rnd)


def bush(s, at, r, squash, n, l, w, surfs, rnd, lift=.35):
    """A dense little bush: a dark heart, and leaves all over it that lie like tiles and lift at their tips."""
    c = Vector(at)
    s.rock(at, r * .84, 'leafshade', rnd.uniform(0, 9), squash, 2, .05)
    cards = []
    for i in range(n):
        y = 1 - 1.62 * (i + .5) / n
        a, q = i * 2.399963 + rnd.uniform(-.25, .25), math.sqrt(1 - y * y)
        d = Vector((math.cos(a) * q, y, math.sin(a) * q))
        p = c + Vector((d.x, d.y * squash, d.z)) * r * rnd.uniform(.8, .98)
        side = d.cross(Vector((0, 1, 0)))
        side = side.normalized() if side.length > .2 else Vector((math.cos(i), 0, math.sin(i)))
        side = (side - d * side.dot(d)).normalized()
        spin = rnd.uniform(-1.2, 1.2) if y < .75 else rnd.uniform(0, TAU)
        along = (d.cross(side) * -math.cos(spin) + side * math.sin(spin)) * (1 if d.cross(side).y > 0 else -1)
        along = (along + d * rnd.uniform(lift * .5, lift * 1.6)).normalized()
        wide = along.cross(d).normalized()
        up = wide.cross(along).normalized()
        k = rnd.uniform(.8, 1.15)
        m = [p - along * l * .3 * k, p + along * l * .1 * k + up * l * .1, p + along * l * .45 * k + up * l * .1, p + along * l * .8 * k]
        pts = [m[0], m[1] + wide * w * .5 * k, m[2] + wide * w * .42 * k, m[3], m[2] - wide * w * .42 * k, m[1] - wide * w * .5 * k]
        if (pts[1] - pts[0]).cross(pts[5] - pts[0]).dot(up) < 0:
            pts = pts[::-1]
        cards.append((pts, surfs[i * 7 % len(surfs)]))
    s._cards(cards, lambda q: q - c + Vector((0, r * .25, 0)))


def blade(s, p, a, h, lean, w, surf, light):
    """One long leaf that rises and bends over."""
    out = Vector((math.cos(a), 0, math.sin(a)))
    side = Vector((-out.z, 0, out.x)) * w
    p = Vector(p)
    q = [p, p + out * lean * .3 + Vector((0, h * .5, 0)), p + out * lean * .66 + Vector((0, h * .9, 0)), p + out * lean * 1.15 + Vector((0, h * .84, 0))]
    cards = []
    for i, (k0, k1) in enumerate(((.45, 1), (1, .75), (.75, 0))):
        pts = [q[i] - side * k0, q[i] + side * k0, q[i + 1] + side * k1, q[i + 1] - side * k1] if k1 else [q[i] - side * k0, q[i] + side * k0, q[i + 1]]
        for f in (pts, [v.copy() for v in pts[::-1]]):
            cards.append((f, light if i == 2 else surf))
    s._cards(cards, lambda v: Vector((v.x * .6, 1, v.z * .6)))


def grain(s, p, r, h, surf):
    """The smallest thing that still looks round: eight faces, lit as if they were a ball."""
    ring = [p + Vector((math.cos(a) * r, 0, math.sin(a) * r)) for a in (.4, .4 + PI / 2, .4 + PI, .4 + 1.5 * PI)]
    cards = []
    for i in range(4):
        a, b = ring[i], ring[(i + 1) % 4]
        cards += [([b.copy(), a.copy(), p + Vector((0, h, 0))], surf), ([a.copy(), b.copy(), p - Vector((0, h, 0))], surf)]
    s._cards(cards, lambda q: q - p + Vector((0, .004, 0)))


@model
def n_rice(s):
    """Ripe rice: clumps of leaves, and ears so full that they hang."""
    rnd = random.Random(8)
    for i in range(11):
        a, r = i * 2.4, .52 * math.sqrt(i / 11)
        x, z = math.cos(a) * r, math.sin(a) * r
        for k in range(7):
            blade(s, (x + rnd.uniform(-.03, .03), 0, z + rnd.uniform(-.03, .03)), k * .9 + rnd.uniform(-.4, .4), rnd.uniform(.5, .82), rnd.uniform(.14, .4), .0105, ('leaf', 'leaf2', 'leaf', 'culm2')[(k + i) % 4], 'culm2' if k % 2 else 'leaf2')
        for k in range(2):
            b = a + k * 2.6 + rnd.uniform(-.4, .4)
            o = Vector((math.cos(b), 0, math.sin(b)))
            h = rnd.uniform(.72, .9)
            foot = Vector((x, 0, z))
            way = [foot, foot + o * .04 + Vector((0, h, 0)), foot + o * .13 + Vector((0, h + .1, 0)), foot + o * .25 + Vector((0, h + .02, 0)), foot + o * .31 + Vector((0, h - .14, 0))]
            s.limb(way, .008, .004, 'culm2', 4, 2, 0)
            for j in range(15):
                u = j / 14
                p = way[2].lerp(way[3], u * 2) if u < .5 else way[3].lerp(way[4], u * 2 - 1)
                t = j * 2.4
                q = p + Vector((math.cos(t) * .022, -.012 - .012 * (j % 2), math.sin(t) * .022))
                grain(s, q, .0145, .029, 'silkgold' if j % 3 else 'banana')


@model
def n_beans(s):
    """Beans climb up poles tied together at the top; their pods hang ready."""
    rnd = random.Random(9)
    top = Vector((0, 1.32, 0))
    for i in range(5):
        a = i / 5 * TAU + .3
        foot = Vector((math.cos(a) * .52, -.03, math.sin(a) * .5))
        end = top + (top - foot).normalized() * .14
        s.rod(tuple(foot), tuple(end), .014, 'bamboo2', 7)
        side = Vector((-math.sin(a), 0, math.cos(a)))
        out = Vector((math.cos(a), 0, math.sin(a)))
        # The vine winds round its pole.
        way = []
        for k in range(13):
            u = k / 12 * .93
            t = k * 1.25
            way.append(foot.lerp(top, u) + (out * math.cos(t) + side * math.sin(t)) * .026)
        s.limb(way, .008, .005, 'leafdeep', 4, 1, 0)
        for k in range(11):
            u = .08 + k * .08
            t = k * 2.2 + i
            d = (out * math.cos(t) + side * math.sin(t) + Vector((0, .25, 0))).normalized()
            p = foot.lerp(top, u) + d * .02
            q = p + d * (.08 + .05 * (k % 2))
            s.rod(tuple(p), tuple(q), .004, 'leaf', 4)
            # Three leaves on one stalk.
            for w in (-1.0, 0, 1.0):
                e = (d * math.cos(w) + d.cross(Vector((0, 1, 0))).normalized() * math.sin(w) + Vector((0, -.25, 0))).normalized()
                leaf(s, q, e, .22 - .025 * abs(w), .12, 'leaf2' if (k + i) % 3 == 0 else 'leaf')
            if k % 2:
                g = foot.lerp(top, u - .03) + (out * .7 + side * (.5 if k % 4 == 1 else -.5)) * .075
                l = rnd.uniform(.15, .23)
                s.lathe(tuple(g), [(0, 0), (.007, -.012), (.013, -.05), (.0145, -l * .5), (.012, -l * .8), (.005, -l * .95), (0, -l)], 'culm2' if k % 4 == 1 else 'culm', 6, 0, (rnd.uniform(-.16, .16), 0, rnd.uniform(-.16, .16)))
            elif k in (2, 6):
                flower(s, tuple(q + Vector((0, .04, 0))), Vector((d.x, .5, d.z)).normalized(), 'daisy', .028, rnd)
    s.torus((0, 1.32, 0), .05, .016, 'rope', 'y', 12, 6)
    s.torus((0, 1.35, 0), .045, .015, 'rope', 'y', 12, 6)
    # Earth heaped up round every foot.
    for i in range(5):
        a = i / 5 * TAU + .3
        s.rock((math.cos(a) * .5, -.02, math.sin(a) * .48), .17, 'soil', i * 3.1, .42, 2, .16)


@model
def n_tea(s):
    """Tea plucked level so often that it grows like a table; the young shoots stand up from it."""
    rnd = random.Random(10)
    for i, (x, z, r) in enumerate(((0, 0, .42), (.56, .2, .33), (-.52, .15, .35), (.08, -.54, .34))):
        for k in range(4):
            a = k * 1.7 + i
            s.limb([(x + math.cos(a) * .03, -.03, z + math.sin(a) * .03), (x + math.cos(a) * r * .3, r * .5, z + math.sin(a) * r * .3)], .022, .012, 'wood2', 5, 2, .3)
        bush(s, (x, r * .8, z), r, .74, 150, .13, .075, ('leafdeep', 'leaf', 'leafdeep', 'leaf', 'leaf', 'leaf2'), rnd, .5)
        for k in range(11):
            a, q = k * 2.4 + i, math.sqrt((k + .4) / 11) * .86
            p = Vector((x + math.cos(a) * r * q, r * (.8 + .74 * math.sqrt(1 - q * q)) - .02, z + math.sin(a) * r * q))
            up = Vector((math.cos(a) * q * .5, 1, math.sin(a) * q * .5)).normalized()
            s.rod(tuple(p), tuple(p + up * .06), .004, 'leaf2', 4)
            for w in (0, 2.3):
                leaf(s, p + up * .045, (up + Vector((math.cos(a + w) * .55, 0, math.sin(a + w) * .55))).normalized(), .085, .024, 'culm2' if w else 'leaf2')
        for k in range(2):
            a = k * 2.9 + i * 1.3
            flower(s, (x + math.cos(a) * r * .92, r * .98, z + math.sin(a) * r * .92), Vector((math.cos(a), .5, math.sin(a))).normalized(), 'daisy', .042, rnd)


@model
def n_chili(s):
    rnd = random.Random(11)
    for i, (x, z) in enumerate(((0, 0), (.44, .25), (-.44, .2), (.05, -.47))):
        s.limb([(x, -.04, z), (x + .01, .2, z), (x, .42, z)], .02, .014, 'wood2', 6, 2, .2)
        for k in range(5):
            a = k * TAU / 5 + i
            s.limb([(x, .24 + .03 * k, z), (x + math.cos(a) * .12, .38 + .02 * k, z + math.sin(a) * .12), (x + math.cos(a) * .2, .5, z + math.sin(a) * .2)], .01, .005, 'leafdeep', 5, 2, 0)
        bush(s, (x, .52, z), .25, .9, 105, .13, .062, ('leaf', 'leaf', 'leafdeep', 'leaf', 'leaf2'), rnd, .6)
        # Fruit in every stage of ripeness, and small white stars that come before it.
        for k in range(9):
            a = k * 2.4 + i * 1.1
            y, q = .37 + (k % 4) * .085, .25 + .025 * (k % 2)
            p = Vector((x + math.cos(a) * q, y, z + math.sin(a) * q))
            c = 'culm' if k == 4 else 'orange' if k == 7 else 'chilli' if k % 3 else 'chillidark'
            s.rod(tuple(p + Vector((0, .035, 0))), tuple(p + Vector((0, .005, 0))), .005, 'leaf', 4)
            s.limb([tuple(p + Vector((0, .01, 0))), tuple(p + Vector((math.cos(a) * .012, -.06, math.sin(a) * .012))), tuple(p + Vector((math.cos(a) * .035, -.125, math.sin(a) * .035)))], .021, .003, c, 6, 2, 0)
            s.cyl(tuple(p + Vector((0, .012, 0))), .018, .012, 'leaf', 'y', 5, 0)
        for k in range(2):
            a = k * 3 + i
            flower(s, (x + math.cos(a) * .17, .72, z + math.sin(a) * .2), Vector((math.cos(a) * .6, 1, math.sin(a) * .6)).normalized(), 'daisy', .026, rnd)


@model
def n_latex(s):
    """A rubber tree: cuts run round half its bark, and milk drips from them into a cup."""
    models.tree(s, 'bark', 'leaf2', 'green', 2.1, 3)
    for i in range(6):
        y = .98 + i * .032
        s.torus((0, y, .012), .19 - i * .001, .008, 'cream' if i < 2 else 'cane', 'y', 18, 5, .5, (.34, PI / 2, 0))
    s.box((0, .87, .2), (.012, .2, .012), 'cream', 0)
    s.prism([(-.022, .79), (.022, .79), (.018, .75), (-.018, .75)], .16, .235, 'iron', .003)
    s.rod((0, .75, .23), (0, .69, .236), .004, 'garlic', 5)
    # A cup on a loop of wire.
    s.torus((0, .69, .1), .162, .006, 'iron2', 'y', 20, 4)
    s.lathe((0, .57, .262), [(.05, 0), (.075, .05), (.085, .12), (.077, .12), (.066, .06), (0, .05)], 'glazebrown', 16)
    s.cyl((0, .675, .262), .074, .008, 'garlic', 'y', 16, 0)
    s.box((.0, 1.36, .17), (.13, .09, .01), 'cream', .003)
    s.text((0, 1.36, .176), 'C7', .06, 'inkred', wide=.1)
    for a, r in ((.5, .3), (2.4, .26), (4.4, .32)):
        s.ball((math.cos(a) * r, .05, math.sin(a) * r), .08, 'moss', (1.3, .5, 1.1), 8)
