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


def vines(s, n=7, seed=8, far=False):
    """Strands of ivy that wander down from a ledge, fork, and hold their leaves out every way: from below as from above some of them show their face.
    far: the same strands for eyes far away, as flat bands with every second leaf, larger and plain."""
    rnd = random.Random(seed)
    cards = []

    def leaf(p, w, side):
        """A pointed leaf with two lobes, folded a little along its rib."""
        look = Vector((side * rnd.uniform(-.1, .75), rnd.uniform(-.35, .75), 1)).normalized()
        e = Vector((side * rnd.uniform(.35, 1), rnd.uniform(-1.1, -.25), 0))
        e = (e - look * e.dot(look)).normalized()
        g = look.cross(e) * w
        root, tip = p + look * .012, p + e * w * 2.1 - look * w * .25
        rib = root + e * w * .9 + look * w * .16
        c = ('leaf', 'leafdeep', 'leaf2', 'leaf')[rnd.randrange(4)]
        if far:
            q = [root, root + e * w * .7 + g * .8, tip, root + e * w * .7 - g * .8]
            cards.append((q if (q[1] - q[0]).cross(q[2] - q[0]).dot(look) > 0 else q[::-1], c))
            return
        for d in (-1, 1):
            q = [root, rib, tip, root + e * w * .95 + g * d * .62, root + e * w * .1 + g * d * .78]
            nn = (q[2] - q[1]).cross(q[3] - q[1])
            cards.append((q if nn.dot(look) > 0 else q[::-1], c))

    def strand(way, l, r, w, fork):
        if far:
            half = Vector((r * 1.2, 0, 0))
            line = way[::2] if len(way) > 3 else [way[0], way[-1]]
            cards.extend(([a - half, b - half, b + half, a + half], 'leafdeep') for a, b in zip(line, line[1:]))
        else:
            s.limb([tuple(p) for p in way], r, r * .45, 'leafdeep', 3, 1, 0)
        k = max(3, int(l * 10))
        for i in range(k):
            u = .35 + (len(way) - 1.36) * i / k
            p = way[int(u)].lerp(way[int(u) + 1], u % 1)
            was = rnd.getstate()
            if not far or i % 4 in (0, 3):
                leaf(p, (1.4 if far else 1) * w * rnd.uniform(.8, 1.2) * (1.1 - .55 * i / k), 1 if i % 2 else -1)
            # Both have their strands in the same places.
            rnd.setstate(was)
            rnd.random()
        for _ in range(fork):
            u = rnd.uniform(1.2, len(way) - 1.8)
            p = way[int(u)].lerp(way[int(u) + 1], u % 1)
            d, m = rnd.choice((-1, 1)), rnd.uniform(.28, .55)
            strand([p, p + Vector((d * m * .45, -m * .3, .02)), p + Vector((d * m * .7, -m, .01))], m * 1.1, r * .7, w * .8, 0)
    for i in range(n):
        x = (i - (n - 1) / 2) * .19 + rnd.uniform(-.09, .09)
        l = rnd.choice((.55, .85, 1.15, 1.6)) * rnd.uniform(.85, 1.1)
        top = rnd.uniform(-.22, .06)
        way = [Vector((x * .8, .02 + top * .3, -.18)), Vector((x, .08 + top, .04))]
        bend, a = rnd.uniform(.05, .13), rnd.uniform(0, 6)
        for k in range(1, 5):
            way.append(Vector((x + bend * math.sin(k * 1.5 + a) + .03 * k * math.sin(a), .08 + top - l * k / 4, .09 + .035 * math.sin(k * 2.3 + i * 2))))
        strand(way, l, .011, .062, 1 if l > .9 else 0)
    s._cards(cards, lambda p: Vector((.45 * math.sin(p.x * 47 + p.y * 13), .55 + .35 * math.sin(p.y * 39 + p.x * 11), 1)))


@model
def p_vine(s):
    """Vines that hang down over a ledge. +Z looks down the slope."""
    vines(s)


@model
def p_vine2(s):
    """The same vines from far away."""
    vines(s, far=True)
