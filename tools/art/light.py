"""Paper and silk lanterns in the manner of Hoi An (t_lantern*), and what grows on rock faces."""
import math
import random

from mathutils import Vector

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
    s.crag((0, -.03, -.03), (.16, .07, .1), 'rock', 9, 8, 1)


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
