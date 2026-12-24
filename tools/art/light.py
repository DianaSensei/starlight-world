"""Paper and silk lanterns in the manner of Hoi An (t_lantern*), and the loose boulders of the four lands (p_rock*)."""
import math
import random

from mathutils import Vector
from nature import ground_of, rubble, vein  # noqa: F401

PI, TAU = math.pi, math.tau
LIGHT = {}


def model(fn):
    LIGHT[fn.__name__] = fn
    return fn


def lantern(s, prof, gores=0, hoops=0, sprays=3):
    """Silk over bamboo: `prof` gives radius and height for 0..1 from the bottom up. gores: upright ribs with silk that sags between
    them; hoops: rings instead. A spray of plum blossom is painted on it `sprays` times: dark against the light inside."""
    rows, seg = (hoops * 3, 24) if hoops else (13, gores * 3)
    fold = lambda a, u: 1 - .055 * (1 - abs(math.sin(u * hoops * PI)) ** .7) if hoops else 1 - .06 * (1 - abs(math.sin(a * gores / 2)) ** .7)  # noqa: E731

    def at(a, u, lift=0.0):
        r, y = prof(max(0, min(1, u)))
        r = r * fold(a, u) + lift
        return Vector((math.sin(a) * r, y, math.cos(a) * r))
    c = [[at(j / seg * TAU, i / rows) for j in range(seg)] for i in range(rows + 1)]
    s.faces([[p[j], p[(j + 1) % seg], q[(j + 1) % seg], q[j]] for p, q in zip(c, c[1:]) for j in range(seg)], 'paper')
    out = lambda p: Vector((p.x, p.y * .3, p.z))  # noqa: E731
    cards = []
    # Ribs in the folds.
    for g in range(gores):
        a = g / gores * TAU
        for i in range(9):
            u, v = i / 9, (i + 1) / 9
            w = .02
            cards.append(([at(a - w, u, .003), at(a + w, u, .003), at(a + w, v, .003), at(a - w, v, .003)], 'bamboo2'))
    # Brocade along both ends.
    for u0, u1, surf in ((.0, .07, 'silkgold'), (.07, .1, 'chilli'), (.93, 1, 'silkgold'), (.9, .93, 'chilli')):
        for j in range(seg):
            a, b = j / seg * TAU, (j + 1) / seg * TAU
            cards.append(([at(a, u0, .004), at(b, u0, .004), at(b, u1, .004), at(a, u1, .004)], surf))
    wide = prof(.5)[0]
    tall = prof(1)[1] - prof(0)[1]
    # Painted: angle and height in metres from the middle of the picture.
    spot = lambda m, x, y, k=.005: at(m + x * 1.35 / wide, .5 + y * 1.35 / tall, k)  # noqa: E731
    for n in range(sprays):
        m = n / sprays * TAU + (PI / gores if gores else 0)
        way = [(-.12, -.13), (-.06, -.05), (-.01, .0), (.05, .06), (.12, .1)]
        for (x0, y0), (x1, y1), w in zip(way, way[1:], (.009, .008, .006, .004)):
            cards.append(([spot(m, x0, y0 - w), spot(m, x1, y1 - w), spot(m, x1, y1 + w), spot(m, x0, y0 + w)], 'wood2'))
        cards.append(([spot(m, -.05, -.045), spot(m, -.03, -.05), spot(m, .06, -.08), spot(m, .058, -.07)], 'wood2'))
        for x, y, r in ((-.02, .035, .036), (.07, .085, .032), (.06, -.07, .028), (-.085, -.06, .026)):
            for k in range(5):
                q = k / 5 * TAU + x * 30
                P = lambda a, d: spot(m, x + math.cos(a) * d * r, y + math.sin(a) * d * r, .008)  # noqa: E731, B023
                cards.append(([P(q, .15), P(q - .52, .75), P(q, 1.1), P(q + .52, .75)], 'silkpink' if n % 2 else 'cream'))
            cards.append(([spot(m, x + math.cos(k * 1.571) * r * .24, y + math.sin(k * 1.571) * r * .24, .011) for k in range(4)], 'chilli'))
    s._cards(cards, out)
    (r0, y0), (r1, y1) = prof(0), prof(1)
    for r, y, d in ((r0, y0, -1), (r1, y1, 1)):
        s.lathe((0, y, 0), [(0, d * .022), (r + .004, d * .022), (r + .02, d * .008), (r + .018, d * -.012), (r, d * -.02)][::-d], 'wood2', 14)
    s.torus((0, y1 + .05, 0), .026, .006, 'brass', 'z', 10, 4)
    # A knot, a bead and a long tassel.
    s.rod((0, y0 - .02, 0), (0, y0 - .2, 0), .006, 'red', 4)
    s.box((0, y0 - .08, 0), (.05, .05, .016), 'red', .004, (0, 0, PI / 4))
    s.ball((0, y0 - .14, 0), .024, 'celadon', seg=8)
    s.lathe((0, y0 - .44, 0), [(0, 0), (.036, .004), (.03, .13), (.017, .215), (.02, .23), (0, .25)], 'red', 9, .22)
    s.torus((0, y0 - .225, 0), .019, .006, 'silkgold', 'y', 8, 4)


def swell(u):
    return math.sin(max(.0, min(1, u)) * PI)


@model
def t_lantern(s):
    lantern(s, lambda u: (.09 + .265 * swell(u) ** .62, (u - .5) * .6), gores=12)


@model
def t_lantern2(s):
    lantern(s, lambda u: (.05 + .31 * swell(u ** .62) ** .8 + .06 * u, (u - .5) * .74), gores=10)


@model
def t_lantern3(s):
    lantern(s, lambda u: (.11 + .115 * swell(u) ** .3, (u - .5) * .86), hoops=8, sprays=2)


@model
def t_lantern4(s):
    lantern(s, lambda u: (.08 + .3 * (1 - abs(2 * u - 1)) ** .9, (u - .5) * .66), gores=8)


@model
def p_rock(s):
    """A boulder of the meadows: lichen on it, moss in its lee."""
    rnd = random.Random(3)
    s.crag((0, .16, 0), (.52, .4, .46), 'stone', 3, 12, 3)
    n = len(s.bm.faces)
    s.crag((.5, .08, .2), (.26, .22, .24), 'stone2', 8, 10, 3, 'moss')
    s.crag((-.42, .03, .3), (.2, .16, .18), 'stone', 14, 9, 2)
    vein(s, (.42, .1, .2), (.3, 1, .1), .03, 'stone', rnd, n)
    for a, y, r in ((.6, .1, .13), (1.1, .06, .1), (2.6, .08, .12), (3.1, .04, .09)):
        s.ball((math.cos(a) * .46, y, math.sin(a) * .42), r, 'moss', (1.2, .5, 1.1), 8)
    rubble(s, 5, .56, .8, ('stone', 'stone2'), rnd, (.03, .07))


@model
def p_rockdark(s):
    """Cinder of the forge island: split, and still glowing deep inside the cracks."""
    rnd = random.Random(4)
    for p, k, sd in (((0, .18, 0), (.52, .46, .46), 23), ((.46, .08, .22), (.28, .24, .26), 28), ((-.44, .04, .26), (.22, .18, .2), 34)):
        n = len(s.bm.faces)
        s.crag(p, k, 'basalt', sd, 13, 3)
        vein(s, Vector(p) + Vector((0, .02, 0)), (.7, .5, -.3), .013, 'x_lava', rnd, n, .012)
        vein(s, Vector(p) + Vector((0, -.04, .05)), (-.4, .75, .5), .01, 'x_lava', rnd, n, .012)
    rubble(s, 7, .55, .85, 'basalt', rnd, (.03, .08))


@model
def p_rocksnow(s):
    """A boulder of the frost island under a cap of snow."""
    rnd = random.Random(5)
    s.crag((0, .16, 0), (.52, .42, .46), 'stone2', 3, 12, 3, 'snow')
    s.crag((.5, .06, .2), (.26, .22, .24), 'stone2', 8, 10, 3, 'snow')
    for x, y, z, r in ((-.02, .47, -.02, .3), (.5, .22, .2, .16), (.0, .02, .42, .3), (-.44, .0, .1, .26)):
        s.ball((x, y, z), r, 'snow', (1.2, .3, 1.05), 11)
    # Icicles under the edge.
    hit = ground_of(s)
    for i in range(7):
        a = .3 + i * .42
        q, _ = hit((0, .36, 0), (math.cos(a), 0, math.sin(a)))
        s.lathe((q.x, q.y, q.z), [(0, -.1 - .05 * (i % 3)), (.016, -.02), (.024, .02), (0, .03)], 'ice', 5)
    rubble(s, 4, .6, .8, 'stone2', rnd, (.03, .06))


def frond(s, a, l, rise, droop, pairs, surf, light, cards):
    """One leaf of a fern: a bent rib with leaflets that get shorter towards its tip."""
    out = Vector((math.cos(a), 0, math.sin(a)))
    side = Vector((-out.z, 0, out.x))
    rib = lambda t: out * l * t + Vector((0, l * (rise * t - droop * t * t), 0))  # noqa: E731
    for i in range(pairs):
        t = .12 + .86 * i / pairs
        k = l * .34 * math.sin(PI * min(1, .22 + .8 * t)) * (1.08 - t * .5)
        w = l * .86 / pairs * .62
        p = rib(t)
        for d in (-1, 1):
            tip = p + side * d * k + out * k * .35 - Vector((0, k * .3, 0))
            q = [p - out * w * .2, p + side * d * k * .5 + out * (k * .1 + w * .75) - Vector((0, k * .06, 0)), tip, p + side * d * k * .5 - out * w * .3 - Vector((0, k * .08, 0))]
            q = q if d < 0 else q[::-1]
            c = light if i > pairs * .6 else surf
            cards += [(q, c), ([v.copy() for v in q[::-1]], c)]


def fern(s, n=9):
    cards = []
    for i in range(n):
        a = PI / 2 + (i - 4) * .52 + .12 * math.sin(i * 5)
        frond(s, a, .5 - .035 * abs(i - 4) + .04 * math.sin(i * 3), .95 - .1 * (i % 3), .95, 8, 'leafdeep' if i % 2 else 'leaf', 'leaf2', cards)
    s._cards(cards, lambda q: Vector((q.x * .5, .8, q.z * .5)))


@model
def p_fern(s):
    """Ferns out of a crack in the rock. +Z looks down the slope."""
    fern(s)
    s.crag((0, -.03, -.03), (.16, .07, .1), 'stone2', 9, 8, 1)


def vines(s, n=7, seed=8):
    rnd = random.Random(seed)
    cards = []
    for i in range(n):
        x = (i - 3) * .17 + rnd.uniform(-.05, .05)
        l = rnd.uniform(.7, 1.6)
        way = [Vector((x * .8, .05, -.2)), Vector((x, .1, .04))]
        for k in range(1, 5):
            way.append(Vector((x + .06 * math.sin(k * 1.9 + i), .1 - l * k / 4, .1 + .05 * math.sin(k * 2.3 + i * 2))))
        s.limb([tuple(p) for p in way], .012, .005, 'leafdeep', 4, 1, 0)
        n = int(l * 13)
        for k in range(n):
            u = 1 + (len(way) - 2.001) * k / n
            p = way[int(u)].lerp(way[int(u) + 1], u % 1)
            d = 1 if k % 2 else -1
            w = rnd.uniform(.05, .085) * (1.15 - .5 * k / n)
            e = Vector((d * .8, -.55 + rnd.uniform(-.2, .2), .35)).normalized()
            up = Vector((0, .55, 1)).normalized()
            g = e.cross(up).normalized() * w * .6
            q = [p, p + e * w * .8 + g, p + e * w * 2.1, p + e * w * .8 - g]
            nn = (q[1] - q[0]).cross(q[3] - q[0])
            cards.append((q if nn.dot(up) > 0 else q[::-1], ('leaf', 'leafdeep', 'leaf2')[k % 3]))
    s._cards(cards, lambda _: Vector((0, .6, 1)))


@model
def p_vine(s):
    """Vines that hang down over a ledge. +Z looks down the slope."""
    vines(s)


@model
def p_scree(s):
    """Broken stone that has come to rest on a slope. +Z looks down the slope."""
    rnd = random.Random(12)
    for i in range(9):
        a, r = i * 2.4, .52 * math.sqrt(i / 9)
        k = rnd.uniform(.06, .19) * (1.1 - r * .6)
        s.crag((math.cos(a) * r, k * .2, math.sin(a) * r * .8), (k * 1.2, k * .8, k), ('stone', 'stone2', 'stone')[i % 3], i * 7 + 2, 8, 1 if k < .12 else 2, 'moss' if i % 4 == 2 else None)


@model
def p_screedark(s):
    rnd = random.Random(13)
    for i in range(8):
        a, r = i * 2.4, .52 * math.sqrt(i / 8)
        k = rnd.uniform(.07, .2) * (1.1 - r * .6)
        s.crag((math.cos(a) * r, k * .2, math.sin(a) * r * .8), (k * 1.2, k * .8, k), 'basalt', i * 7 + 4, 8, 1 if k < .12 else 2)


def cliff(s, surf, bed, seed, top=None):
    """A broken ledge for steep slopes, about 2 m across: beds of two kinds of stone run through all its blocks. +Z looks down the slope."""
    rnd = random.Random(seed)
    lie = Vector((.16 * math.sin(seed), 1, .2 + .1 * math.cos(seed))).normalized()
    for p, k, no, cuts, sub in (((0, .1, 0), (1.05, .8, .8), 0, 15, 3), ((.85, -.12, .22), (.62, .55, .55), 1, 12, 3), ((-.8, -.2, .1), (.58, .5, .6), 2, 12, 3), ((.25, .62, -.3), (.5, .42, .42), 3, 11, 2)):
        n = len(s.bm.faces)
        s.crag(p, k, surf, seed + no, cuts, sub, top)
        # A block that has slipped carries its beds with it.
        slip = rnd.uniform(-.08, .08)
        for h, wide in ((-.34, .07), (-.05, .12), (.2, .03), (.42, .06)):
            q = lie * (h + slip)
            painted = {f: f[s.layer] for f in s.bm.faces if top and f[s.layer] == s.keys.index(top)}
            vein(s, q, lie, wide, bed, rnd, n, .02)
            for f, c in painted.items():
                if f.is_valid:
                    f[s.layer] = c
    for i in range(8):
        a, r = rnd.uniform(0, TAU), rnd.uniform(.95, 1.35)
        k = rnd.uniform(.07, .17)
        s.crag((math.cos(a) * r, -.42 + .1 * math.sin(a * 3), abs(math.sin(a)) * r * .8 + .1), (k * 1.2, k, k), surf if i % 3 else bed, seed + 20 + i, 8, 1)


def cushions(s, n, seed, surf='moss', flat=.42):
    """Moss or snow that swells over the edges of a rock."""
    rnd = random.Random(seed)
    hit = ground_of(s)
    for _ in range(n):
        a = rnd.uniform(0, TAU)
        q, m = hit((0, .1, 0), (math.cos(a) * .9, rnd.uniform(.5, 1.6), math.sin(a) * .8))
        if m.y > .35:
            s.ball((q.x, q.y - .02, q.z), rnd.uniform(.1, .2), surf, (1.25, flat, 1.1), 8)


@model
def p_cliff(s):
    cliff(s, 'stone', 'stone2', 21, 'moss')
    cushions(s, 9, 3)
    hit = ground_of(s)
    q, _ = hit((.2, 0, .1), (.55, .5, .6))
    with s.place(tuple(q), (.3, .5, 0), .8):
        fern(s, 7)
    q, _ = hit((-.3, .1, 0), (-.25, .75, .6))
    with s.place(tuple(q - Vector((0, .05, .05))), (0, -.2, 0), .75):
        vines(s, 5, 4)


@model
def p_cliff2(s):
    cliff(s, 'stone', 'stone2', 43)
    cushions(s, 4, 6)
    q, _ = ground_of(s)((-.2, 0, .1), (-.5, .6, .6))
    with s.place(tuple(q), (.3, -.4, 0), .7):
        fern(s, 6)


@model
def p_cliffdark(s):
    cliff(s, 'basalt', 'x_obsid2', 65)


@model
def p_cliffsnow(s):
    cliff(s, 'stone', 'stone2', 87, 'snow')
    cushions(s, 9, 5, 'snow', .5)
    hit = ground_of(s)
    for i in range(9):
        a = .35 + i * .3
        q, _ = hit((0, .25 - .05 * (i % 3), 0), (math.cos(a), 0, math.sin(a)))
        s.lathe((q.x, q.y, q.z + .01), [(0, -.16 - .09 * (i % 3)), (.018, -.05), (.03, .02), (0, .04)], 'ice', 5)
