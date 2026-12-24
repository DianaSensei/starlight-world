"""Things people left standing about: the revolving lantern of the market, the camp in the snow, the forge's anvil and ore cart,
the gear of the fishing village."""
import math
import random

import kit
from isles import tongs
from landmarks import on
from mathutils import Vector
from nature import gem, rubble
from shore import bloom as lotusflower
from shore import coil, creel, pad

PI, TAU = math.pi, math.tau
THINGS = {}
for k, v in {'x_coal': ('26242a', .8, 0, 0, 0), 'x_lava': ('ff6a22', .5, 0, 1, 0), 'x_ash': ('b9b3ad', .95, 0, 0, 0), 'x_char': ('3a302b', .9, 0, 0, 0), 'x_bark': ('6e4a30', .9, 0, 0, 0), 'x_bark2': ('573823', .9, 0, 0, 0), 'x_rings': ('e2bd86', .75, 0, 0, 0), 'x_rings2': ('c4935a', .75, 0, 0, 0), 'x_pool': ('1c6076', .05, 0, 0, 0),
             'x_icedeep': ('86c8ee', .1, 0, .12, 0), 'x_obsid': ('2b2436', .14, .1, 0, 0), 'x_obsid2': ('453a58', .18, .1, 0, 0), 'x_shade': ('4a1f12', .9, 0, .08, 0),
             'x_ember': ('f0400a', .7, 0, .42, 0), 'x_bronze': ('8c6a3a', .42, .8, 0, 0), 'x_patina': ('4e8673', .85, .15, 0, 0)}.items():
    kit.SURF.setdefault(k, v)


def model(fn):
    THINGS[fn.__name__] = fn
    return fn


def log(s, a, b, r, rnd, ends=True, knots=1, surf='x_bark'):
    """A round log from a to b: furrowed bark, and rings where it was sawn."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    side = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized()
    up = side.cross(d)
    n, m = 14, 5
    at = lambda i, k: a + (b - a) * (k / m) + (side * math.cos(i / n * TAU) + up * math.sin(i / n * TAU)) * r * (1 + (.045 if i % 2 else -.035) + .025 * math.sin(i * 5 + k * 1.7))  # noqa: E731
    dark, light = [], []
    for i in range(n):
        for k in range(m):
            q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)]
            if (q[1] - q[0]).cross(q[2] - q[0]).dot(sum(q, Vector()) / 4 - a - (b - a) * ((k + .5) / m)) < 0:
                q = q[::-1]
            (dark if (i + (k * i) % 3) % 3 == 0 else light).append(q)
    s.faces(light, surf)
    s.faces(dark, 'x_bark2')
    for end, way in ((a, -d), (b, d)):
        if not ends:
            break
        for k, (q, c) in enumerate(((.97, 'x_bark2'), (.86, 'x_rings'), (.62, 'x_rings2'), (.54, 'x_rings'), (.3, 'x_rings2'), (.22, 'x_rings'))):
            ring = [end + way * (.002 + k * .002) + (side * math.cos(i / n * TAU) + up * math.sin(i / n * TAU)) * r * q for i in range(n)]
            if (ring[1] - ring[0]).cross(ring[2] - ring[0]).dot(way) < 0:
                ring = ring[::-1]
            s.faces([ring], c)
    for _ in range(knots):
        t, c = rnd.uniform(.2, .8), rnd.uniform(0, TAU)
        out = side * math.cos(c) + up * math.sin(c)
        p = a + (b - a) * t + out * r * .92
        s.rod(tuple(p), tuple(p + out * r * .28 + d * r * .1), r * .22, surf, 7)


# ----------------------------------------------------------------- the revolving lantern
class Cut:
    """Figures cut out of dark paper, stuck on a drum: u runs round it to the right as seen from outside, v goes up, both in metres."""

    def __init__(self, s, r, a, v, k=1.0, flip=False):
        self.s, self.r, self.a, self.v, self.k, self.flip = s, r, a, v, k * (-1 if flip else 1), flip
        self.up = abs(k)

    def poly(self, pts, surf='x_shade', lift=0.0):
        q = []
        for u, v in pts:
            b = self.a - u * self.k / self.r
            q.append(Vector((math.cos(b) * (self.r + lift), self.v + v * self.up, math.sin(b) * (self.r + lift))))
        n = Vector((0, 0, 0))
        for i in range(len(q)):
            n += q[i].cross(q[(i + 1) % len(q)])
        mid = sum(q, Vector()) / len(q)
        if n.dot(Vector((mid.x, 0, mid.z))) < 0:
            q = q[::-1]
        self.s._cards([(q, surf)], lambda p: Vector((p.x, 0, p.z)))

    def oval(self, u, v, a, b, turn=0.0, n=14, surf='x_shade', lift=0.0):
        c, d = math.cos(turn), math.sin(turn)
        self.poly([(u + math.cos(t) * a * c - math.sin(t) * b * d, v + math.cos(t) * a * d + math.sin(t) * b * c) for t in (i / n * TAU for i in range(n))], surf, lift)

    def line(self, *pts):
        """A stroke through (u, v, width)."""
        for (a, b, w), (c, d, x) in zip(pts, pts[1:]):
            l = math.hypot(c - a, d - b) or 1
            nx, ny = -(d - b) / l, (c - a) / l
            self.poly([(a + nx * w / 2, b + ny * w / 2), (c + nx * x / 2, d + ny * x / 2), (c - nx * x / 2, d - ny * x / 2), (a - nx * w / 2, b - ny * w / 2)])
        for u, v, w in pts[1:-1]:
            self.oval(u, v, w / 2, w / 2, 0, 8)

    def bean(self, u, v, k=1.0, hat=True, lean=0.0):
        """One of us, .28 m tall, its feet at v."""
        self.oval(u, v + .15 * k, .075 * k, .105 * k, lean)
        for d in (-1, 1):
            self.line((u + d * .03 * k, v + .07 * k, .026 * k), (u + d * .045 * k, v + .01 * k, .024 * k), (u + d * .045 * k + .025 * k, v + .004 * k, .016 * k))
        if hat:
            t = v + .245 * k
            self.poly([(u - .115 * k, t - .012 * k), (u, t + .062 * k), (u + .115 * k, t - .012 * k), (u, t + .004 * k)])


def rider(c):
    """A bean on horseback with a flag at its back."""
    c.poly([(-.19, .2), (-.1, .235), (.05, .22), (.13, .25), (.17, .35), (.2, .375), (.215, .41), (.225, .372), (.285, .315), (.275, .285), (.225, .3), (.2, .24), (.165, .16), (.09, .13), (-.08, .135), (-.17, .125)])
    for a, b, d, e, f, g in ((.13, .15, .2, .11, .17, .03), (.1, .14, .115, .07, .065, .02), (-.14, .15, -.2, .09, -.165, .015), (-.1, .14, -.075, .08, -.11, .02)):
        c.line((a, b, .05), (d, e, .026), (f, g, .02), (f + .022, g - .008, .02))
    c.line((-.185, .19, .03), (-.235, .165, .045), (-.25, .09, .012))
    c.line((.135, .27, .05), (.185, .35, .03))
    c.bean(-.02, .2, .85)
    c.line((.02, .33, .02), (.1, .315, .016), (.18, .3, .008))
    c.line((-.075, .28, .012), (-.12, .56, .009))
    c.poly([(-.118, .555), (-.16, .535), (-.215, .555), (-.26, .53), (-.245, .47), (-.2, .485), (-.15, .455), (-.107, .47)])


def buffalo(c):
    """A buffalo on its way home, and the child on its back plays the flute."""
    c.poly([(-.21, .235), (-.12, .265), (.02, .25), (.12, .275), (.17, .265), (.23, .235), (.275, .165), (.265, .13), (.225, .135), (.19, .17), (.155, .14), (.06, .115), (-.1, .12), (-.19, .13), (-.225, .18)])
    c.poly([(.19, .25), (.13, .3), (.09, .36), (.1, .405), (.115, .37), (.15, .32), (.205, .285)])
    c.poly([(.21, .245), (.25, .285), (.255, .35), (.23, .395), (.275, .355), (.282, .29), (.24, .23)])
    for x, f in ((.13, .02), (.075, -.015), (-.11, .015), (-.165, -.02)):
        c.line((x, .15, .05), (x + f, .08, .03), (x + f * .6, .012, .03))
    c.line((-.215, .21, .014), (-.255, .13, .01), (-.24, .07, .028))
    c.bean(-.03, .225, .82)
    c.line((-.01, .365, .018), (.045, .37, .016))
    c.line((.02, .385, .012), (.15, .35, .012))


def yoke(c):
    """A woman of the market with two baskets on a pole."""
    c.bean(0, .02, 1.12)
    c.line((-.23, .215, .012), (-.1, .245, .02), (.1, .245, .02), (.23, .215, .012))
    for d in (-1, 1):
        for e in (-1, 1):
            c.line((d * .225, .218, .006), (d * .225 + e * .055, .1, .006))
        c.poly([(d * .225 - .07, .1), (d * .225 + .07, .1), (d * .225 + .045, .045), (d * .225 - .045, .045)])
        for i in range(3):
            c.oval(d * .225 + (i - 1) * .036, .108, .024, .022, 0, 8)


def lion(c):
    """Two dancers under one lion."""
    c.poly([(-.26, .16), (-.2, .235), (-.1, .26), (0, .25), (.08, .27), (.09, .15), (.0, .13), (-.1, .15), (-.2, .13)])
    c.oval(.15, .22, .1, .088)
    c.poly([(.12, .3), (.135, .37), (.16, .31), (.185, .375), (.2, .3)])
    c.poly([(.19, .17), (.28, .19), (.27, .155), (.2, .125), (.13, .13)])
    for i in range(5):
        c.line((.09 + i * .02, .15, .014), (.075 + i * .022, .1, .006))
    for x, f in ((.1, .03), (.045, -.02), (-.16, .03), (-.21, -.02)):
        c.line((x, .15, .042), (x + f, .075, .03), (x + f * .4, .012, .026), (x + f * .4 + .025, .006, .018))
    c.line((-.255, .165, .03), (-.3, .23, .014), (-.285, .275, .034))


def star(c):
    """A child runs with a star on a stick."""
    c.bean(0, .02, .95, False)
    c.poly([(-.03, .25), (-.045, .285), (-.005, .265)])
    c.poly([(.03, .25), (.045, .285), (.005, .265)])
    c.line((.055, .16, .02), (.115, .19, .014))
    c.line((.1, .12, .01), (.15, .34, .008))
    pts = []
    for i in range(10):
        a, r = PI / 2 + i / 10 * TAU, .078 if i % 2 == 0 else .034
        pts.append((.158 + math.cos(a) * r, .385 + math.sin(a) * r))
    for i in range(0, 10, 2):
        c.poly([pts[i], pts[(i + 1) % 10], (.158, .385), pts[i - 1]])
    for x, y, d, e in ((.1, .13, .16, .03),):
        c.line((x, y, .006), (d, e, .003))


def carp(c, k=1.0):
    c.poly([(.17 * k, .01), (.12 * k, .055 * k), (.03 * k, .072 * k), (-.07 * k, .045 * k), (-.13 * k, .016), (-.13 * k, -.012), (-.06 * k, -.045 * k), (.04 * k, -.056 * k), (.13 * k, -.03 * k)])
    c.poly([(-.12 * k, .0), (-.17 * k, .055 * k), (-.24 * k, .085 * k), (-.205 * k, .02 * k), (-.235 * k, -.05 * k), (-.165 * k, -.03 * k)])
    c.poly([(.05 * k, .06 * k), (.02 * k, .115 * k), (-.05 * k, .105 * k), (-.06 * k, .045 * k)])
    c.poly([(.05 * k, -.045 * k), (.01 * k, -.095 * k), (-.03 * k, -.085 * k), (.0, -.045 * k)])
    for d in (-1, 1):
        c.line((.165 * k, .0, .008), (.2 * k, d * .012 - .02, .004))


def junk(c):
    """A boat under sail with somebody at the oar."""
    c.poly([(-.26, .075), (-.2, .045), (-.02, .035), (.16, .045), (.27, .105), (.2, .0), (.1, -.02), (-.12, -.02), (-.2, .005)])
    c.line((.02, .03, .014), (.03, .4, .009))
    c.poly([(.045, .385), (.1, .33), (.165, .22), (.19, .1), (.045, .085)])
    c.poly([(.015, .36), (-.06, .25), (-.085, .12), (.015, .1)])
    c.bean(-.16, .035, .62)
    c.line((-.17, .13, .01), (-.29, -.03, .008))


def bloom(c, k=1.0):
    """A lotus."""
    for a, l, w in ((0, .1, .036), (.5, .095, .034), (-.5, .095, .034), (1.0, .085, .03), (-1.0, .085, .03)):
        d, e = math.sin(a), math.cos(a)
        c.poly([(0, 0), (d * l * .5 - e * w, e * l * .5 + d * w), (d * l, e * l), (d * l * .5 + e * w, e * l * .5 - d * w)] if k > 0 else [(0, 0)])
    c.line((0, .01, .012), (.012, -.07, .01), (-.004, -.13, .01))
    c.poly([(-.004, -.075), (.05, -.05), (.1, -.062), (.06, -.092)])


@model
def t_shadows(s):
    """What runs round the lantern: riders, a buffalo and its child, the lion, the market, and above them the river with its fish."""
    r = .634
    walk = (rider, yoke, buffalo, star, lion, rider, yoke, buffalo)
    n = 6
    for i in range(n):
        walk[i](Cut(s, r, -i / n * TAU, .47, 1.0))
    for i, f in enumerate((lion, star, rider, yoke, buffalo, star)):
        f(Cut(s, r, -i / n * TAU - .5, 1.05, 1.0))
    for i, f in enumerate((junk, carp, bloom, junk, carp, bloom, carp)):
        f(Cut(s, r, -i / 7 * TAU, 1.9 if f is junk else 2.03, .95))


@model
def t_zoetrope(s):
    """Đèn kéo quân: a paper drum with a mill of paper sails on top, turned by the warmth of its candles, in a carved six-sided frame."""
    for r, y, h, c in ((.94, 0, .1, 'stone2'), (.88, .1, .1, 'stone'), (.8, .2, .06, 'lacquer')):
        s.cyl((0, y + h / 2, 0), r, h, c, 'y', 6, .018)
    # The drum: paper on eight hoops, seams between the sheets.
    s.lathe((0, 0, 0), [(.6, .4), (.612, .7), (.62, 1.1), (.622, 1.36), (.62, 1.62), (.612, 2.0), (.6, 2.3)], 'paper', 48)
    for y, r in ((.99, .626), (1.7, .625)):
        s.torus((0, y, 0), r, .009, 'brass', 'y', 48, 5)
        for i in range(36):
            p = on(i / 36 * TAU, r + .004, y)
            s.ball(tuple(p), .014, 'gold' if i % 3 else 'silkred', (.5, 1, 1), 5, (0, -i / 36 * TAU, 0))
    for y, k in ((.385, .032), (2.315, .032)):
        s.torus((0, y, 0), .645, k, 'lacquer', 'y', 48, 7)
        s.torus((0, y + (.036 if y < 1 else -.036), 0), .642, .01, 'gold', 'y', 48, 5)
    for i in range(6):
        a, b = i / 6 * TAU, (i + .5) / 6 * TAU
        p = on(a, .765, 0)
        # Posts turned on the lathe, gold rings, a lotus foot.
        s.lathe((p.x, 0, p.z), [(.062, .26), (.066, .32), (.04, .38), (.034, .46), (.036, 1.3), (.034, 2.24), (.05, 2.3), (.05, 2.36), (0, 2.38)], 'lacquer', 12)
        for y, r in ((.4, .045), (.47, .04), (1.36, .042), (2.2, .042), (2.28, .05)):
            s.torus((p.x, y, p.z), r, .008, 'gold', 'y', 12, 5)
        rot = (0, -b, 0)
        mid = lambda r, y: tuple(on(b, r, y))  # noqa: E731, B023
        w = .765
        for y, h in ((.335, .05), (.52, .028), (2.12, .028), (2.33, .07)):
            s.box(mid(w * .866, y), (.04, h, w - .07), 'lacquer', .008, rot)
        # Fretwork between the rails: a row of keys above, a balustrade below.
        side = Vector((-math.sin(b), 0, math.cos(b)))
        c = on(b, w * .866, 0)
        for k in range(7):
            q = c + side * (k - 3) * .092
            s.box((q.x, .43, q.z), (.018, .16, .018), 'gold', .003, rot)
            if k < 6:
                e = c + side * (k - 2.5) * .092
                s.torus((e.x, .43, e.z), .03, .007, 'lacquer', 'x', 10, 4, 1, rot)
        for k in range(5):
            q = c + side * (k - 2) * .126
            for dy, dz, h, l in ((2.262, 0, .012, .1), (2.17, 0, .012, .1), (2.216, -.045, .09, .012), (2.216, .045, .09, .012), (2.216, 0, .012, .05)):
                e = q + side * dz
                s.box((e.x, dy, e.z), (.014, h, l), 'gold', .002, rot)
    # Under the eaves the mill: slanted sails of red paper round an axle.
    s.torus((0, 2.52, 0), .5, .012, 'cane', 'y', 36, 5)
    s.cyl((0, 2.5, 0), .05, .1, 'brass', 'y', 12, .01)
    for i in range(14):
        a = i / 14 * TAU
        d, t = on(a, 1, 0), on(a + PI / 2, 1, 0)
        q = [d * .06 + t * -.02, d * .5 + t * -.075, d * .5 + t * .075, d * .06 + t * .02]
        q = [Vector((p.x, 2.52 + h, p.z)) for p, h in zip(q, (-.012, -.035, .035, .012))]
        s._cards([(q[::-1], 'silkred' if i % 2 else 'silkgold')], lambda _: Vector((0, 1, 0)))
        s._cards([([p - Vector((0, .005, 0)) for p in q], 'silkred' if i % 2 else 'silkgold')], lambda _: Vector((0, -1, 0)))
    roof(s)


def roof(s):
    """Six fields of tiles that hang like cloth between ridges, dragon noses at the corners, bells and tassels beneath them."""
    def at(i, t, u, o=0.0):
        """Field i, t from the eaves (0) to the top (1), u from ridge to ridge (-1..1)."""
        r = 1.12 * (1 - t) + .1 * t
        a0, a1 = i / 6 * TAU, (i + 1) / 6 * TAU
        p = on(a0, r, 0).lerp(on(a1, r, 0), (u + 1) / 2)
        y = 2.56 + .62 * t ** 1.5 + .16 * abs(u) ** 3 * (1 - t) ** 2
        n = on((a0 + a1) / 2, .5, 0) + Vector((0, 1, 0))
        return Vector((p.x, y, p.z)) + n.normalized() * o
    for i in range(6):
        under, rows = [], 6
        for k in range(rows):
            t0, t1 = k / rows * .96, (k + 1) / rows * .96
            polys = []
            n = 8
            for j in range(n):
                u0, u1 = j / n * 2 - 1, (j + 1) / n * 2 - 1
                m = (u0 + u1) / 2
                a, b, c, d = at(i, t0, u0, .03), at(i, t0, u1, .03), at(i, t1, u1, .006), at(i, t1, u0, .006)
                e, f = at(i, t0, m, .055), at(i, t1, m, .024)
                polys += [[a, d, f, e], [e, f, c, b], [at(i, t0, u0, .006), a, e, at(i, t0, m, .006)], [at(i, t0, m, .006), e, b, at(i, t0, u1, .006)]]
                under.append([at(i, t0, u0), at(i, t0, u1), at(i, t1, u1), at(i, t1, u0)])
            s.faces(polys, 'tile2')
        s.faces(under, 'lacquer')
        s.limb([tuple(at(i, t, -1, .03)) for t in (0, .25, .5, .75, .96)], .034, .026, 'lacquer', 7, 3, 0)
        p, out = at(i, 0, -1, .03), on(i / 6 * TAU, 1, 0)
        s.limb([tuple(p), tuple(p + out * .09 + Vector((0, .03, 0))), tuple(p + out * .15 + Vector((0, .11, 0))), tuple(p + out * .12 + Vector((0, .17, 0)))], .032, .008, 'gold', 7, 3, 0)
        s.ball(tuple(p + out * .02), .044, 'gold', seg=8)
        q = p + out * .06 - Vector((0, .04, 0))
        s.rod(tuple(q), tuple(q - Vector((0, .07, 0))), .004, 'gold', 4)
        s.ball(tuple(q - Vector((0, .115, 0))), .05, 'redglow', (1, 1.1, 1), 12)
        for y in (.068, .162):
            s.cyl(tuple(q - Vector((0, y, 0))), .024, .012, 'gold', 'y', 8, .003)
        for k in range(6):
            o = on(k / 6 * TAU, .009, 0)
            s.rod(tuple(q + o - Vector((0, .165, 0))), tuple(q + o * 1.8 - Vector((0, .27, 0))), .004, 'silkgold', 3)
        # A valance of cloth points along the eaves.
        for k in range(7):
            u0, u1 = k / 7 * 2 - 1, (k + 1) / 7 * 2 - 1
            a, b = at(i, .02, u0, -.012), at(i, .02, u1, -.012)
            c = (a + b) / 2 - Vector((0, .085, 0))
            n = on((i + .5) / 6 * TAU, 1, 0)
            surf = 'silkred' if k % 2 else 'silkgold'
            s._cards([([a, b, c] if (b - a).cross(c - a).dot(n) > 0 else [a, c, b], surf)], lambda _, n=n: n)
            s._cards([([p - n * .005 for p in ([a, c, b] if (b - a).cross(c - a).dot(n) > 0 else [a, b, c])], surf)], lambda _, n=n: -n)
    s.lathe((0, 0, 0), [(.16, 3.1), (.17, 3.16), (.09, 3.2), (.075, 3.24), (.125, 3.31), (.13, 3.37), (.06, 3.44), (.04, 3.47), (.06, 3.51), (.045, 3.57), (.012, 3.66), (0, 3.7)], 'gold', 20)


# ----------------------------------------------------------------- the camp in the snow
@model
def t_campfire(s):
    """A ring of stones, logs burnt through in the middle, a kettle on three poles, sweet potatoes on sticks. Flames are drawn by the game."""
    rnd = random.Random(6)
    for i in range(12):
        a = i / 12 * TAU + rnd.uniform(-.06, .06)
        k = rnd.uniform(.105, .15)
        p = on(a, .6 + rnd.uniform(-.03, .03), k * .45)
        s.crag(tuple(p), (k * 1.15, k * .85, k), ('stone', 'stone2', 'stone')[i % 3], i * 3 + 1, 9, 2)
        # Soot on the side that looks at the fire.
        q = on(a, .5, k * .5)
        s.ball(tuple(q), k * .5, 'x_char', (.35, .8, .9), 7, (0, -a, 0))
    s.lathe((0, 0, 0), [(.54, .0), (.44, .045), (.2, .07), (0, .075)], 'x_ash', 22)
    rubble(s, 20, .1, .42, 'x_char', rnd, (.02, .045), .055)
    for i in range(5):
        a = i / 5 * TAU + .3
        foot, tip = on(a, .47, .1), on(a + PI, .07, .3)
        mid = foot.lerp(tip, .5)
        log(s, foot, mid, .058, rnd, True, 1)
        # The burnt half: black, cracked, glowing in its cracks.
        s.limb([tuple(mid), tuple(mid.lerp(tip, .5) + Vector((0, .01, 0))), tuple(tip)], .058, .036, 'x_char', 8, 2, .12)
        d = (tip - mid).normalized()
        for k in range(4):
            q = mid + d * (.03 + k * .045)
            s.torus(tuple(q), .052 - k * .004, .006, 'x_lava', 'y', 9, 3, .55, (math.asin(max(-1, min(1, d.z))), k * 2.0, -math.asin(max(-1, min(1, d.x)))))
    for i in range(15):
        p = on(i * 2.4, .27 * math.sqrt((i + .5) / 15), .1)
        s.rock(tuple(p), rnd.uniform(.03, .058), 'x_lava' if i % 4 else 'x_char', i, .8, 1)
    # Three poles, tied together on top.
    for i in range(3):
        a = i / 3 * TAU + .8
        s.limb([tuple(on(a, .84, -.02)), tuple(on(a + .03, .42, .78)), tuple(on(a, -.075, 1.68))], .033, .024, 'bamboo2', 9, 3, .03)
        for t in (.25, .5, .75):
            s.torus(tuple(on(a, .84 - .9 * t, -.02 + 1.7 * t)), .03, .008, 'cane', 'y', 9, 4)
    for k in range(5):
        s.torus((0, 1.47 + k * .018, 0), .062 - abs(k - 2) * .004, .011, 'rope', 'y', 14, 4, 1, (.1 * math.sin(k), 0, .1 * math.cos(k)))
    for d in (-1, 1):
        s.rod((d * .05, 1.46, .04), (d * .085, 1.33, .06), .007, 'rope', 4)
    # Chain, hook and a kettle black from many fires.
    for k in range(9):
        s.torus((0, 1.44 - k * .036, 0), .021, .006, 'iron2', 'z' if k % 2 else 'x', 8, 4)
    s.lathe((0, .72, 0), [(0, 0), (.13, .008), (.185, .06), (.2, .12), (.185, .2), (.13, .255), (.112, .262)], 'x_char', 22)
    s.lathe((0, .72, 0), [(.187, .19), (.178, .214), (.132, .259)], 'iron2', 22)
    s.lathe((0, .977, 0), [(.12, 0), (.118, .012), (.06, .034), (0, .04)], 'iron2', 20)
    s.lathe((0, 1.012, 0), [(.01, 0), (.012, .015), (.026, .028), (.02, .046), (0, .052)], 'brass', 12)
    s.torus((0, .95, 0), .158, .011, 'iron2', 'z', 20, 5, .5)
    s.limb([(.17, .83, 0), (.25, .87, 0), (.275, .95, 0), (.32, .985, 0)], .034, .016, 'x_char', 8, 3, 0)
    # Sweet potatoes on sticks, stuck into the ground beside the fire.
    for a, k in ((1.9, 1), (2.35, .85), (5.0, .95)):
        foot, top = on(a, .8, 0), on(a, .3, .52 * k + .1)
        s.rod(tuple(foot), tuple(top), .009, 'cane', 5)
        d = (top - foot).normalized()
        p = top - d * .05
        s.limb([tuple(p - d * .1), tuple(p), tuple(p + d * .08)], .022, .02, 'purple' if k > .9 else 'cane', 8, 3, .5)
        s.ball(tuple(p), .046, 'purple' if k > .9 else 'mango', (1, 1.35, 1), 9)
    # Two logs to sit on, each with a blanket.
    for no, a in enumerate((.2, 2.5)):
        c, side = on(a, 1.35, 0), on(a + PI / 2, 1, 0)
        log(s, c - side * .58 + Vector((0, .18, 0)), c + side * .58 + Vector((0, .18, 0)), .18, rnd, True, 3)
        for d in (-1, 1):
            q = c + side * d * .4
            s.crag((q.x, .03, q.z), (.12, .06, .15), 'stone2', no * 5 + d, 7, 1)
        out = on(a, 1, 0)
        cards = []
        for i in range(10):
            t0, t1 = -1.9 + i * .38, -1.9 + (i + 1) * .38
            for j in range(6):
                w0, w1 = -.3 + j * .1, -.2 + j * .1
                f = lambda t, w: c + side * w + Vector((0, .18, 0)) + (out * math.sin(max(-1.6, min(1.6, t))) + Vector((0, 1, 0)) * math.cos(max(-1.6, min(1.6, t)))) * .196 - Vector((0, max(0, abs(t) - 1.6) * .2, 0))  # noqa: E731, B023
                q = [f(t0, w0), f(t0, w1), f(t1, w1), f(t1, w0)]
                n = (q[1] - q[0]).cross(q[2] - q[0])
                look = sum(q, Vector()) / 4 - c - Vector((0, .1, 0))
                cards.append((q if n.dot(look) > 0 else q[::-1], ('check0', 'check1', 'check1', 'check2')[(i % 2) * 2 + j % 2]))
        s._cards(cards, lambda p, c=c, side=side: (p - c - side * (p - c).dot(side) - Vector((0, .12, 0))))
    # A stack of split wood within reach.
    c = on(3.75, 1.2, 0)
    with s.place((c.x, 0, c.z), (0, .5, 0)):
        for row, n in ((0, 4), (1, 3), (2, 2)):
            for i in range(n):
                x, y = (i - (n - 1) / 2) * .13, .065 + row * .112
                s.prism([(x - .062, y - .055), (x + .062, y - .055), (x + .03, y + .055), (x - .025, y + .058)], -.2 + .02 * ((i + row) % 3), .2 + .015 * ((i * 2 + row) % 3), ('x_rings', 'x_rings2', 'x_bark')[(i + row) % 3], .006)


@model
def t_snowbean(s):
    """Somebody rolled a bean out of snow, gave it a face and lent it a scarf and a bucket. A small friend sits beside it."""
    rnd = random.Random(4)
    s.lathe((0, 0, 0), [(.7, -.05), (.62, .05), (.46, .12), (.3, .15), (0, .16)], 'snow', 26, .05)
    for i in range(12):
        p = on(i * 2.4 + .4, rnd.uniform(.5, .68), .02)
        s.rock(tuple(p), rnd.uniform(.05, .1), 'snow', i, .7, 1, .12)
    # Rolled snow is lumpy: a big body with pats of snow pressed on.
    t = lambda a, b, r=1.0: Vector((math.cos(a) * math.cos(b) * .52 * r, .78 + math.sin(b) * .676 * r, math.sin(a) * math.cos(b) * .52 * r))  # noqa: E731
    s.rock((0, .78, 0), .52, 'snow', 3, 1.3, 4, .008)
    for i in range(26):
        a, b = i * 2.4, rnd.uniform(-.9, .7)
        if math.cos(a - PI / 2) > .55 and b > -.4:
            continue
        p = t(a, b, .97)
        s.ball(tuple(p), rnd.uniform(.12, .19), 'snow', (.2, .9, 1), 12, (0, -a, 0))
    look = lambda x, y, o=.0: Vector((x, y, .52 * math.sqrt(max(0, 1 - (x / .52) ** 2 - ((y - .78) / .676) ** 2)) + o))  # noqa: E731
    for d in (-1, 1):
        p = look(d * .17, 1.0, .012)
        s.rock(tuple(p), .06, 'x_coal', d + 3, 1.2, 2, .1)
        s.ball(tuple(p + Vector((-.012, .024, .05))), .014, 'white', seg=6)
        s.limb([tuple(look(d * x, y, .014)) for x, y in ((.118, 1.128), (.17, 1.146), (.226, 1.116))], .012, .009, 'x_bark2', 6, 3, 0)
        s.ball(tuple(look(d * .27, .87, -.004)), .055, 'pink', (1, .6, .25), 10, (0, d * .5, 0))
    # A crooked carrot with the marks of the knife.
    s.limb([(0, .89, .46), (.012, .872, .62), (.034, .85, .75), (.075, .838, .85)], .056, .008, 'foam', 10, 4, .05)
    for x, y, z, r in ((.006, .88, .55, .051), (.014, .87, .63, .042), (.026, .858, .7, .032)):
        s.torus((x, y, z), r, .005, 'foam2', 'z', 12, 3, .6, (0, 0, z * 20))
    for i in range(7):
        x = (i - 3) * .046
        s.rock(tuple(look(x, .715 + x * x * 3.6, .006)), .019, 'x_coal', i, 1, 1)
    for y in (.42, .3):
        s.rock(tuple(look(0, y, .01)), .036, 'x_coal', int(y * 10), 1, 1)
    # Scarf: knitted in broad bands, two turns, its ends hanging with a fringe.
    for y, r, tilt, thick in ((.615, .5, .05, .062), (.535, .485, -.05, .066)):
        n = 16
        with s.place((0, y, 0), (tilt, 0, 0)):
            for i in range(n):
                s.torus((0, 0, 0), r, thick, 'cloth' if i % 2 else 'cream', 'y', 20 * n // 4, 10, 1.04 / n, (0, i / n * TAU, 0))
    for x, l, lean in ((.2, .3, .1), (.3, .23, .3)):
        with s.place((x, .55, .46), (-.1, .35, lean)):
            for k in range(6):
                s.box((0, -.03 - k * l / 6, .03 + .012 * math.sin(k)), (.13, l / 6 + .004, .04), 'cloth' if k % 2 else 'cream', .012)
            for k in range(5):
                s.rod(((k - 2) * .026, -.03 - l, .03), ((k - 2) * .032, -.1 - l, .035), .008, 'cream', 4)
    # Arms of twigs with mittens.
    for d in (-1, 1):
        s.limb([(d * .44, .74, 0), (d * .64, .86, .02), (d * .84, .98, .07)], .026, .016, 'x_bark', 7, 3, .12)
        s.limb([(d * .7, .895, .03), (d * .74, 1.0, 0), (d * .78, 1.06, -.02)], .012, .006, 'x_bark', 5, 2, 0)
        s.ball((d * .9, 1.02, .085), .075, 'silkred', (1, 1.15, .7), 12, (0, 0, -d * .6))
        s.ball((d * .85, 1.06, .13), .034, 'silkred', (.8, 1.3, .8), 8, (0, 0, d * .4))
        s.torus((d * .85, .985, .072), .048, .017, 'cream', 'x', 12, 5, 1, (0, 0, d * .55))
    # A dented bucket for a hat, with a sprig of pine and snow on it.
    with s.place((0, 1.4, 0), (.08, 0, .14)):
        s.lathe((0, 0, 0), [(.2, -.02), (.236, .0), (.23, .03), (.205, .14), (.19, .27), (.186, .3), (.176, .3), (.176, .285), (0, .28)], 'steel', 24, .012)
        for y, r in ((.05, .228), (.24, .196)):
            s.torus((0, y, 0), r, .008, 'iron2', 'y', 24, 4)
        for d in (-1, 1):
            s.cyl((d * .222, .07, 0), .018, .02, 'iron2', 'x', 8, .004)
        s.torus((0, .06, 0), .24, .008, 'iron2', 'y', 22, 4, .5, (.5, PI, 0))
        s.lathe((0, .29, 0), [(.165, 0), (.15, .035), (.08, .06), (0, .065)], 'snow', 16, .06)
        for k in range(9):
            a = -.5 + k * .12
            s.blade((.16, .1, .16), (.16 + math.sin(a) * .12, .1 + math.cos(a) * .13, .19), .012, .002, 'pine')
        for k in range(3):
            s.ball((.165 + .018 * (k - 1), .105 + .012 * (k % 2), .185), .016, 'red', seg=7)
    # The small friend.
    with s.place((.62, .02, .38), (0, .5, 0), .42):
        s.rock((0, .42, 0), .4, 'snow', 5, 1.15, 3, .01)
        for d in (-1, 1):
            s.ball((d * .13, .55, .355), .045, 'x_coal', seg=8)
        s.limb([(0, .46, .37), (0, .46, .56)], .04, .008, 'foam', 7, 2, 0)
        s.lathe((0, .82, 0), [(.3, -.08), (.27, .03), (.16, .15), (0, .19)], 'silkgreen', 16)
        s.torus((0, .75, 0), .3, .055, 'cream', 'y', 18, 6)
        s.ball((0, 1.04, 0), .09, 'cream', seg=9)


@model
def t_sledge(s):
    """A sledge loaded with firewood: bent runners shod with iron, an axe under the ropes, fresh snow on top."""
    rnd = random.Random(8)
    for z in (-.34, .34):
        line = [(-.95, .06, z), (-.4, .05, z), (.2, .05, z), (.72, .06, z), (.93, .13, z), (1.03, .28, z), (.98, .44, z), (.86, .47, z)]
        s.limb(line, .036, .03, 'wood', 8, 4, 0)
        s.limb([(x, y - .034, z) for x, y, _ in line[:5]], .014, .014, 'iron2', 6, 3, 0)
        s.rod((-.8, .265, z), (.88, .3, z), .024, 'wood2', 7)
        for x in (-.7, -.1, .5):
            s.box((x, .16, z), (.06, .2, .045), 'wood2', .01, (0, 0, .08 * (1 if x > 0 else -1)))
            for y in (.09, .24):
                for k in (-1, 1):
                    s.torus((x, y + k * .012, z), .043, .008, 'rope', 'y', 9, 4)
    for x in (-.7, -.1, .5):
        s.box((x, .278, 0), (.07, .045, .74), 'wood2', .01)
    for i in range(5):
        z = -.34 + i * .17
        s.box((-.08, .315, z), (1.56 + .05 * math.sin(i * 2.3), .026, .15), ('wood', 'cane', 'wood')[i % 3], .006, (0, .008 * math.sin(i * 3), 0))
        for x in (-.7, -.1, .5):
            s.ball((x, .33, z), .011, 'nail', (1, .5, 1), 5)
    s.rod((.93, .43, -.36), (.93, .43, .36), .022, 'wood2', 8)
    for row, n in ((0, 4), (1, 3), (2, 2)):
        for i in range(n):
            z, y = (i - (n - 1) / 2) * .19 + rnd.uniform(-.008, .008), .42 + row * .165
            o = rnd.uniform(-.05, .05)
            log(s, (-.62 + o, y, z), (.44 + o, y + rnd.uniform(-.01, .01), z), .09 * rnd.uniform(.94, 1.05), rnd, True, 1, 'x_bark' if (i + row) % 3 else 'wood2')
    for x in (-.42, .26):
        way = [(x, .32, -.42), (x, .43, -.42), (x + .01, .62, -.32), (x, .84, -.18), (x + .01, .87, 0), (x, .84, .18), (x - .01, .62, .32), (x, .43, .42), (x, .32, .42)]
        s.limb(way, .014, .014, 'rope', 6, 3, 0)
        s.ball((x + .01, .885, .02), .03, 'rope', seg=8)
        s.rod((x + .01, .89, .02), (x + .07, .9, .1), .009, 'rope', 4)
    # Snow that fell on the load, thick on top and in the notches.
    for x, y, z, a, b, c in ((-.35, .865, .06, .26, .05, .16), (-.02, .875, -.02, .3, .065, .18), (.2, .86, .04, .22, .045, .15), (-.1, .7, .3, .34, .035, .06), (.05, .7, -.3, .3, .035, .055), (-.72, .33, .1, .08, .025, .2)):
        s.ball((x, y, z), 1, 'snow', (a, b, c), 14)
    # The axe.
    s.limb([(-.5, .52, .44), (-.1, .55, .45), (.22, .56, .44)], .018, .015, 'cane', 7, 2, 0)
    s.prism([(.16, .5), (.2, .5), (.21, .56), (.2, .62), (.16, .62)], .42, .465, 'iron2', .006)
    s.prism([(.165, .505), (.125, .44), (.24, .44), (.2, .505)], .43, .455, 'steel', .003)
    # Lamp on the bow, and the rope to pull it by.
    s.limb([(1.0, .4, -.34), (1.2, .22, -.24), (1.36, .1, -.05), (1.38, .09, .08), (1.2, .2, .25), (1.0, .4, .34)], .014, .014, 'rope', 6, 4, 0)
    s.rod((.93, .43, 0), (.93, .37, 0), .006, 'iron2', 4)
    s.cyl((.93, .355, 0), .04, .016, 'brass', 'y', 10, .004)
    s.cyl((.93, .31, 0), .034, .075, 'glow', 'y', 10, .006)
    s.cyl((.93, .265, 0), .042, .016, 'brass', 'y', 10, .004)


@model
def t_icecrystal(s):
    """Ice that grew out of the ground in the coldest night: tall prisms, needles between them, rime at their foot."""
    rnd = random.Random(5)
    for turn, lean, r, l, surf in ((0, .05, .23, 1.95, 'ice'), (1.2, .36, .16, 1.4, 'x_icedeep'), (2.4, .45, .14, 1.05, 'ice'), (3.7, .33, .18, 1.55, 'x_icedeep'), (5.0, .5, .125, .95, 'ice'), (5.8, .72, .09, .66, 'x_icedeep')):
        d = Vector((math.sin(turn) * math.sin(lean), math.cos(lean), math.cos(turn) * math.sin(lean)))
        gem(s, tuple(d * -.06), d, r, l, surf, rnd, 6, .26, 'ice' if surf != 'ice' else 'snow')
    for i in range(16):
        a, lean = i * 2.4, rnd.uniform(.5, 1.1)
        d = Vector((math.sin(a) * math.sin(lean), math.cos(lean), math.cos(a) * math.sin(lean)))
        gem(s, tuple(on(PI / 2 - a, rnd.uniform(.12, .34), -.02)), d, rnd.uniform(.025, .055), rnd.uniform(.2, .46), ('ice', 'x_icedeep')[i % 2], rnd, 5, .35)
    for i in range(9):
        p = on(i / 9 * TAU + rnd.uniform(-.2, .2), rnd.uniform(.36, .52), .0)
        s.ball(tuple(p), 1, 'snow', (rnd.uniform(.14, .24), rnd.uniform(.06, .1), rnd.uniform(.13, .2)), 10)
    rubble(s, 12, .34, .62, 'ice', rnd, (.025, .06), .01)


@model
def t_brazier(s):
    """A bronze cauldron on three clawed legs, like those before a temple, full of coals; the flames are drawn by the game."""
    rnd = random.Random(2)
    s.lathe((0, 0, 0), [(.5, -.02), (.5, .06), (.47, .09), (.42, .09), (.42, .16), (.395, .19), (0, .19)], 'basalt', 8)
    for i in range(8):
        a = (i + .5) / 8 * TAU
        s.box(tuple(on(a, .395, .125)), (.022, .04, .2), 'stone2', .006, (0, -a, 0))
    for i in range(3):
        a = i / 3 * TAU + PI / 2
        s.limb([tuple(on(a, r, y)) for r, y in ((.24, .66), (.36, .58), (.36, .46), (.29, .34), (.3, .25))], .085, .045, 'x_bronze', 12, 5, 0)
        s.torus(tuple(on(a, .295, .33)), .058, .014, 'brass', 'y', 14, 6)
        s.ball(tuple(on(a, .325, .225)), .06, 'x_bronze', (1.1, .7, 1.1), 12)
        for d in (-1, 0, 1):
            q = on(a + d * .16, .385, .21)
            s.ball(tuple(q), .03, 'x_bronze', (1, .85, 1), 8)
            s.ball(tuple(on(a + d * .16, .412, .2)), .012, 'garlic', (1.4, .8, .8), 6, (0, -a, 0))
        # A lion's brow where the leg grows out of the bowl.
        for d in (-1, 1):
            s.ball(tuple(on(a + d * .09, .468, .665)), .021, 'brass', seg=8)
            s.limb([tuple(on(a + d * .04, .468, .705)), tuple(on(a + d * .12, .49, .722)), tuple(on(a + d * .2, .478, .69))], .014, .006, 'x_bronze', 6, 3, 0)
    s.lathe((0, 0, 0), [(0, .47), (.16, .48), (.32, .54), (.43, .65), (.468, .76), (.462, .85), (.435, .91), (.432, .94), (.49, .965), (.515, .985), (.515, 1.02), (.5, 1.035), (.468, 1.03), (.44, .98), (.41, .93), (0, .9)], 'x_bronze', 40)
    # Bands: verdigris in the deep one, with bosses and curling clouds on it.
    s.lathe((0, 0, 0), [(.4695, .715), (.4735, .76), (.4705, .83)], 'x_patina', 40)
    for y, r in ((.705, .464), (.84, .47), (.925, .44)):
        s.torus((0, y, 0), r, .011, 'brass', 'y', 40, 6)
    for i in range(12):
        a = i / 12 * TAU
        p = on(a, .476, .772)
        if i % 2:
            s.ball(tuple(p), .025, 'brass', (1, 1, 1), 10)
            s.torus(tuple(p), .034, .005, 'brass', 'x', 14, 4, 1, (0, -a, 0))
        else:
            for d in (-1, 1):
                q = on(a + d * .06, .476, .772)
                s.torus(tuple(q), .024, .007, 'brass', 'x', 12, 4, .8, (0, -a, 0))
                s.torus(tuple(on(a + d * .06, .478, .772)), .01, .006, 'brass', 'x', 8, 4, 1, (0, -a, 0))
            s.limb([tuple(on(a - .1, .474, .738)), tuple(on(a, .478, .748)), tuple(on(a + .1, .474, .738))], .007, .007, 'brass', 5, 3, 0)
    # Two upright ears on the rim, and a ring on each side to carry it by.
    for d in (-1, 1):
        s.limb([(d * .49, .99, -.13), (d * .5, 1.12, -.135), (d * .52, 1.225, -.11), (d * .525, 1.25, 0), (d * .52, 1.225, .11), (d * .5, 1.12, .135), (d * .49, .99, .13)], .026, .026, 'x_bronze', 9, 4, 0)
        s.limb([(d * .505, 1.14, -.139), (d * .525, 1.25, -.09), (d * .53, 1.28, 0), (d * .525, 1.25, .09), (d * .505, 1.14, .139)], .008, .008, 'brass', 5, 4, 0)
        s.ball((0, .872, d * .468), .03, 'brass', (1.2, 1, .8), 10)
        s.torus((0, .8, d * .497), .068, .011, 'brass', 'z', 20, 6)
    # Ash, coals, and what is left of the last logs.
    s.lathe((0, .905, 0), [(.42, 0), (.3, .03), (0, .05)], 'x_ash', 18, .04)
    for a, l in ((.4, .3), (2.5, .27), (4.4, .29)):
        o = on(a, l, .965)
        s.limb([tuple(o), tuple(on(a, .05, 1.06))], .055, .045, 'x_char', 8, 2, .15)
        s.ball(tuple(on(a, .07, 1.055)), .05, 'x_ember', (1, .9, 1), 8)
    for i in range(30):
        a, r = i * 2.4, .4 * math.sqrt((i + .5) / 30)
        s.rock(tuple(on(a, r, .945 + .05 * (1 - r * 2) + rnd.uniform(-.01, .015))), rnd.uniform(.042, .075), ('x_ember', 'x_coal', 'x_ember', 'x_char')[i % 4], i, .8, 1)
    for i in range(7):
        s.rock(tuple(on(i * 2.4 + 1, rnd.uniform(.43, .6), .075 if i % 2 else .015)), rnd.uniform(.018, .034), 'x_char' if i % 3 else 'x_coal', i, .8, 1)


@model
def t_obsidian(s):
    """Black glass that the mountain spat out, still hot where it breaks through the ground."""
    rnd = random.Random(3)
    for turn, lean, r, l, surf in ((.2, .08, .19, 1.55, 'x_obsid'), (1.5, .42, .145, 1.2, 'x_obsid2'), (2.9, .5, .125, .95, 'x_obsid'), (4.1, .38, .155, 1.28, 'x_obsid2'), (5.3, .55, .115, .82, 'x_obsid'), (.9, .8, .088, .62, 'x_obsid2')):
        d = Vector((math.sin(turn) * math.sin(lean), math.cos(lean), math.cos(turn) * math.sin(lean)))
        gem(s, tuple(d * -.06), d, r, l, surf, rnd, 5, .34)
    for i in range(12):
        a, lean = i * 2.4 + 1, rnd.uniform(.5, 1.2)
        d = Vector((math.sin(a) * math.sin(lean), math.cos(lean), math.cos(a) * math.sin(lean)))
        gem(s, tuple(on(PI / 2 - a, rnd.uniform(.14, .34), -.02)), d, rnd.uniform(.022, .05), rnd.uniform(.16, .36), ('x_obsid', 'x_obsid2')[i % 2], rnd, 4, .4)
    for i in range(10):
        a = i / 10 * TAU + rnd.uniform(-.2, .2)
        k = rnd.uniform(.1, .18)
        p = on(a, rnd.uniform(.34, .52), .0)
        s.crag(tuple(p), (k * 1.2, k * .7, k), 'basalt', i + 20, 9, 2)
    for i in range(9):
        a = i / 9 * TAU + rnd.uniform(-.2, .2)
        r = rnd.uniform(.16, .4)
        b = a + rnd.uniform(-.25, .25)
        s.limb([tuple(on(a, r * .4, .04)), tuple(on((a + b) / 2 + .1, r, .025)), tuple(on(b, r * 1.6, .008))], .02, .006, 'x_lava', 5, 2, .3)


# ----------------------------------------------------------------- the forge
@model
def t_anvil(s):
    """An anvil with horn, heel and holes, spiked to an oak stump; a bar in work, hammer, tongs, a tub to quench in."""
    rnd = random.Random(2)
    log(s, (0, 0, 0), (0, .5, 0), .285, rnd, True, 0)
    for y in (.09, .4):
        s.torus((0, y, 0), .286, .017, 'iron2', 'y', 26, 5)
        s.box((.298, y, 0), (.03, .05, .07), 'iron2', .006)
    # Side view, drawn along z: foot, waist, body with its heel.
    s.prism([(-.24, .5), (.24, .5), (.22, .56), (.13, .6), (.1, .66), (.14, .71), (.3, .735), (.3, .82), (-.34, .82), (-.34, .77), (-.2, .735), (-.1, .7), (-.1, .64), (-.13, .6), (-.22, .56)], -.115, .115, 'iron2', .014)
    s.box((-.02, .829, 0), (.64, .02, .225), 'steel', .005)
    s.limb([(.29, .775, 0), (.4, .782, 0), (.52, .8, 0), (.6, .822, 0)], .066, .008, 'iron2', 12, 4, 0)
    s.box((-.27, .841, .05), (.032, .006, .032), 'dark', 0)
    s.cyl((-.2, .841, -.05), .013, .006, 'dark', 'y', 8, 0)
    for x in (-.2, .2):
        for z in (-.16, .16):
            s.limb([(x, .5, z), (x, .55, z * .93), (x * .8, .565, z * .7)], .014, .012, 'nail', 6, 2, 0)
    # The bar glows at one end and is grey at the other.
    with s.place((-.05, .853, .02), (0, .25, 0)):
        s.box((-.22, 0, 0), (.3, .026, .042), 'iron2', .004)
        s.box((.05, 0, 0), (.26, .026, .044), 'x_lava', .004)
        s.box((.2, .0, 0), (.06, .02, .05), 'glow', .004)
    s.limb([(.05, .87, -.34), (.12, .872, -.12), (.17, .874, .02)], .018, .014, 'cane', 8, 2, 0)
    with s.place((.185, .885, .07), (0, .3, 0)):
        s.box((0, 0, 0), (.07, .07, .16), 'iron2', .012)
        s.box((0, 0, .085), (.078, .078, .02), 'steel', .008)
    with s.place((.3, .3, .17), (0, .9, 0)):
        tongs(s, .46)
    for i in range(14):
        a = i * 2.4
        p = on(a, rnd.uniform(.34, .5), .008)
        s.box(tuple(p), (.03, .006, .018), ('dark', 'iron2', 'x_ash')[i % 3], 0, (0, a, 0))
    # A coopered tub, half full of dark water.
    n = 14
    c = Vector((-.56, 0, .2))
    for i in range(n):
        a0, a1 = i / n * TAU, (i + .92) / n * TAU
        p = [c + on(a0, .15, 0), c + on(a1, .15, 0), c + on(a1, .19, .3), c + on(a0, .19, .3)]
        q = [c + on(a0, .13, .01), c + on(a1, .13, .01), c + on(a1, .168, .3), c + on(a0, .168, .3)]
        s.faces([p[::-1], q, [p[3], p[2], q[2], q[3]][::-1]], ('wood', 'wood2', 'cane')[i % 3])
    s.lathe(tuple(c), [(.145, .005), (.162, .23), (0, .23)], 'dark', 18)
    s.cyl((c.x, .236, c.z), .166, .008, 'x_pool', 'y', 18, 0)
    for y, r in ((.06, .162), (.24, .186)):
        s.torus((c.x, y, c.z), r, .009, 'iron2', 'y', 22, 5)
    s.rod((c.x + .05, .12, c.z), (c.x + .12, .46, c.z - .1), .012, 'iron2', 6)


def spoked(s, x, y, z, r, d):
    """An iron wheel with a flange, on the side d of the cart."""
    s.torus((x, y, z), r, .024, 'iron2', 'z', 22, 6)
    s.cyl((x, y, z - d * .034), r + .032, .016, 'iron', 'z', 24, .004)
    s.cyl((x, y, z + d * .012), .036, .075, 'iron2', 'z', 12, .008)
    s.cyl((x, y, z + d * .052), .018, .014, 'brass', 'z', 8, .004)
    for k in range(6):
        a = k / 6 * TAU + .3
        s.rod((x + math.cos(a) * .03, y + math.sin(a) * .03, z + d * .012), (x + math.cos(a) * r, y + math.sin(a) * r, z + d * .012), .014, 'iron2', 5)


@model
def t_minecart(s):
    """A riveted tub of ore on a short piece of track, a pick stuck in the load, a lamp on its front."""
    rnd = random.Random(8)
    for i in range(6):
        x = -1.25 + i * .5
        s.box((x + rnd.uniform(-.02, .02), .035, 0), (.17, .08, 1.02), ('wood2', 'x_bark')[i % 2], .012, (0, .03 * math.sin(i * 2.1), 0))
        for z in (-.32, .32):
            for d in (-1, 1):
                s.box((x + .03 * d, .085, z + d * .045), (.026, .03, .03), 'nail', .004)
    for z in (-.32, .32):
        # A rail: foot, web and head.
        for y, h, w, c in ((.084, .014, .09, 'iron2'), (.107, .04, .022, 'iron2'), (.133, .022, .046, 'steel')):
            s.box((0, y, z), (2.92, h, w), c, .003)
        for x in (-.32, .32):
            spoked(s, x, .262, z * 1.02, .108, 1 if z > 0 else -1)
    rubble(s, 34, .3, .5, 'basalt', rnd, (.03, .06), .015)
    for i in range(26):
        s.rock((rnd.uniform(-1.4, 1.4), .02, rnd.choice((-1, 1)) * rnd.uniform(.05, .6)), rnd.uniform(.03, .055), ('basalt', 'stone2')[i % 2], i, .7, 1)
    for x in (-.32, .32):
        s.rod((x, .262, -.33), (x, .262, .33), .02, 'iron', 8)
    for z in (-.2, .2):
        s.box((0, .335, z), (1.2, .06, .07), 'wood2', .01)
    for x in (-.6, .6):
        s.box((x, .335, 0), (.07, .11, .5), 'wood2', .014)
        s.cyl((x + (.05 if x > 0 else -.05), .335, 0), .05, .05, 'iron2', 'x', 10, .01)
    # The tub: four plates that lean out, seams with rivets, a rim.
    lo, hi, y0, y1 = (.42, .22), (.57, .43), .37, .87
    corner = lambda sx, sz, t: Vector((sx * (lo[0] + (hi[0] - lo[0]) * t), y0 + (y1 - y0) * t, sz * (lo[1] + (hi[1] - lo[1]) * t)))  # noqa: E731
    outs = []
    for a, b in (((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1)), ((-1, 1), (1, 1))):
        p = [corner(*a, 0), corner(*b, 0), corner(*b, 1), corner(*a, 1)]
        n = (p[1] - p[0]).cross(p[3] - p[0]).normalized()
        n = n if n.dot(sum(p, Vector()) / 4 - Vector((0, .6, 0))) > 0 else -n
        q = p if (p[1] - p[0]).cross(p[2] - p[0]).dot(n) > 0 else p[::-1]
        s.faces([q], 'iron2')
        s.faces([[c - n * .02 for c in q[::-1]]], 'dark')
        outs.append((p, n))
        for v in (.06, .5, .93):
            l, r = p[0].lerp(p[3], v) + n * .006, p[1].lerp(p[2], v) + n * .006
            s.rod(tuple(l), tuple(r), .012 if v != .5 else .008, 'iron', 5)
        for u in (.04, .5, .96):
            l, r = p[0].lerp(p[1], u) + n * .004, p[3].lerp(p[2], u) + n * .004
            m = 7
            for k in range(m):
                e = l.lerp(r, (k + .5) / m) + n * .004
                s.ball(tuple(e), .014, 'nail', seg=6)
    s.faces([[corner(1, 1, .02), corner(1, -1, .02), corner(-1, -1, .02), corner(-1, 1, .02)][::-1]], 'iron2')
    rim = [corner(sx, sz, 1) for sx, sz in ((1, 1), (1, -1), (-1, -1), (-1, 1))]
    for i in range(4):
        s.rod(tuple(rim[i]), tuple(rim[(i + 1) % 4]), .024, 'iron', 8)
        s.ball(tuple(rim[i]), .032, 'iron', seg=8)
    # Rust in the lower corners and a band of the workshop's paint.
    p, n = outs[3]
    s.faces([[p[0].lerp(p[3], v).lerp(p[1].lerp(p[2], v), u) + n * .003 for u, v in ((.2, .62), (.8, .62), (.8, .84), (.2, .84))][::1 if (p[1] - p[0]).cross(p[2] - p[0]).dot(n) > 0 else -1]], 'yellow')
    # The load.
    for i in range(24):
        a, r = i * 2.4, math.sqrt((i + .5) / 24)
        k = rnd.uniform(.08, .135)
        s.crag((math.cos(a) * r * .43, .8 + .17 * (1 - r), math.sin(a) * r * .29), (k * 1.1, k * .85, k), ('x_coal', 'basalt', 'ironore', 'x_coal', 'x_obsid2')[i % 5], i, 9, 1)
    for i in range(6):
        a = i * 1.9
        s.rock((math.cos(a) * .2, .93, math.sin(a) * .13), .042, 'x_lava', i, .8, 1)
    s.limb([(-.1, .94, .05), (-.24, 1.16, .12), (-.37, 1.36, .19)], .019, .017, 'cane', 8, 2, 0)
    s.limb([(-.3, 1.36, .02), (-.375, 1.385, .19), (-.36, 1.32, .37)], .016, .008, 'iron2', 7, 3, 0)
    s.limb([(-.3, 1.36, .02), (-.27, 1.31, -.05)], .014, .005, 'iron2', 6, 1, 0)
    # A miner's lamp on its hook.
    s.limb([(.57, .87, 0), (.68, .9, 0), (.7, .85, 0)], .01, .008, 'iron2', 5, 3, 0)
    s.cyl((.7, .82, 0), .036, .018, 'brass', 'y', 10, .004)
    s.cyl((.7, .77, 0), .029, .08, 'glow', 'y', 10, .005)
    s.cyl((.7, .72, 0), .038, .02, 'brass', 'y', 10, .004)


# ----------------------------------------------------------------- the fishing village
def split(s, l, back, belly, rnd):
    """A fish cut open and spread to dry, hung by its tail: two halves like a leaf, bones down the middle. In the XY plane, seen from +Z."""
    half = [(0, 0), (.05, -.14), (.15, -.3), (.2, -.5), (.17, -.68), (.1, -.84), (0, -.95)]
    for z, way, c in ((.008, 1, belly), (-.008, -1, back)):
        for d in (-1, 1):
            pts = [Vector((d * x * l, y * l, z + .03 * l * math.sin(-y * 3) * (x > 0))) for x, y in half]
            q = pts if (pts[1] - pts[0]).cross(pts[3] - pts[0]).z * way > 0 else pts[::-1]
            s._cards([(q, c)], lambda p, d=d, way=way: Vector((-d * .35 * way, .1, way)))
            # Fins along the edge.
            for y0, y1 in ((-.3, -.46), (-.6, -.7)):
                f = [Vector((d * .17 * l, y0 * l, z)), Vector((d * .26 * l, (y0 + y1) / 2 * l - .05 * l, z)), Vector((d * .19 * l, y1 * l, z))]
                q = f if (f[1] - f[0]).cross(f[2] - f[0]).z * way > 0 else f[::-1]
                s._cards([(q, back)], lambda _, way=way: Vector((0, 0, way)))
    s.rod((0, -.04 * l, .014), (0, -.8 * l, .02), .008 * l / .4, 'garlic', 4)
    for k in range(7):
        y = -(.18 + k * .085) * l
        for d in (-1, 1):
            s.rod((0, y, .016), (d * l * .13, y - .05 * l, .024), .0035, 'garlic', 3)
    for d in (-1, 1):
        f = [(0, 0, 0), (d * .13 * l, .1 * l, 0), (d * .05 * l, .07 * l, 0), (0, .02 * l, 0)]
        s.faces([f if d > 0 else f[::-1]], back)
        s.faces([[(x, y, -.004) for x, y, _ in (f[::-1] if d > 0 else f)]], back)
        s.ball((d * .05 * l, -.86 * l, .012), .022 * l, 'eye', seg=6)


def squid(s, l):
    """A squid dried flat: a mantle with two fins and a bundle of arms."""
    for z, way in ((.005, 1), (-.005, -1)):
        body = [(-.1, 0), (-.13, -.3), (-.1, -.52), (.1, -.52), (.13, -.3), (.1, 0), (0, .05)]
        pts = [Vector((x * l, y * l, z)) for x, y in body]
        s._cards([(pts if way > 0 else pts[::-1], 'fishred')], lambda p, way=way: Vector((p.x * 2, 0, way)))
        for d in (-1, 1):
            f = [Vector((d * .1 * l, .0, z)), Vector((d * .27 * l, -.13 * l, z)), Vector((d * .12 * l, -.27 * l, z))]
            q = f if (f[1] - f[0]).cross(f[2] - f[0]).z * way > 0 else f[::-1]
            s._cards([(q, 'pink')], lambda _, way=way: Vector((0, 0, way)))
    for k in range(7):
        x = (k - 3) * .03 * l
        s.limb([(x, -.5 * l, 0), (x * 1.5, -.7 * l, .02 * math.sin(k)), (x * 1.3 + .02 * math.sin(k * 2), -.9 * l, .01)], .011, .004, 'fishred', 4, 2, 0)


def ties(s, x, y, z, r, axis='x', n=4, thick=.011):
    for k in range(n):
        o = (k - (n - 1) / 2) * thick * 1.8
        s.torus((x + o * (axis == 'x'), y + o * (axis == 'y'), z + o * (axis == 'z')), r, thick, 'rope', axis, 12, 4, 1, (.12 * math.sin(k * 2), .12 * math.cos(k * 3), 0))


@model
def t_rack(s):
    """Fish and squid that dry in the wind on a frame of bamboo, a tray of anchovies below, the day's catch in a basket."""
    rnd = random.Random(5)
    for x in (-1.15, 1.15):
        for z in (-.42, .42):
            s.limb([(x, -.02, z), (x * .99, .9, z * .42), (x * .985, 1.78, -z * .14)], .04, .032, 'bamboo', 9, 3, .02)
            for t in (.3, .62, .86):
                p = Vector((x, 0, z)).lerp(Vector((x * .985, 1.78, -z * .14)), t)
                s.torus(tuple(p), .038, .008, 'bamboo2', 'y', 10, 4)
        ties(s, x, 1.6, 0, .07, 'x', 5)
        s.rod((x, .42, -.36), (x, .42, .36), .022, 'bamboo2', 7)
    for y, z in ((1.62, 0), (1.05, .19), (1.05, -.19)):
        s.limb([(-1.36, y, z), (0, y - .03, z), (1.36, y + .01, z)], .027, .023, 'bamboo2', 8, 4, .02)
        for x in (-1.15, 1.15):
            if z:
                ties(s, x, y, z, .05, 'x', 3)
    kinds = (('fish', 'garlic'), ('fishred', 'skin'), ('mango', 'skin'), ('fish', 'garlic'), None, ('silkblue', 'garlic'), ('fishred', 'skin'), ('fish', 'garlic'), None)
    for i, c in enumerate(kinds):
        x = -.98 + i * .245
        y = 1.592 - .02 * math.cos(x)
        s.torus((x, y + .02, 0), .034, .005, 'rope', 'x', 9, 3)
        s.rod((x, y - .012, 0), (x, y - .06, 0), .005, 'rope', 3)
        with s.place((x, y - .06, 0), (rnd.uniform(-.1, .1), rnd.uniform(-.35, .35), rnd.uniform(-.05, .05))):
            squid(s, .42) if c is None else split(s, rnd.uniform(.4, .47), *c, rnd)
    for i in range(8):
        x, z = -.92 + i * .262, (.19, -.19)[i % 2]
        s.rod((x, 1.03, z), (x, .97, z), .005, 'rope', 3)
        with s.place((x, .97, z), (0, rnd.uniform(-.5, .5), 0)):
            split(s, rnd.uniform(.3, .35), *(kinds[(i * 2 + 1) % 9] or ('fish', 'garlic')), rnd)
    # A round tray on the lower bars, silver with anchovies.
    s.lathe((-.35, .44, 0), [(0, 0), (.36, .0), (.4, .05), (.385, .055), (.35, .014), (0, .014)], 'cane', 26, .01)
    s.torus((-.35, .49, 0), .392, .013, 'bamboo2', 'y', 26, 5)
    for i in range(46):
        a, r = i * 2.4, .33 * math.sqrt((i + .5) / 46)
        s.ball((-.35 + math.cos(a) * r, .462 + .008 * (i % 3), math.sin(a) * r), .042, 'fish', (1, .26, .3), 5, (0, rnd.uniform(0, 6), 0))
    s.rod((-.8, .43, .1), (.1, .43, .1), .016, 'bamboo2', 6)
    s.rod((-.8, .43, -.1), (.1, .43, -.1), .016, 'bamboo2', 6)
    for x in (-.8, .1):
        s.rod((x, .43, -.14), (x, .02, -.2), .016, 'bamboo2', 6)
        s.rod((x, .43, .14), (x, .02, .2), .016, 'bamboo2', 6)
    creel(s, .55, 0, .72, .24, .26, True, 3)


@model
def t_net(s):
    """A net hung over a rail to be mended: floats above, lead below, a hole in it and the needle still in the thread."""
    rnd = random.Random(11)
    for x in (-1.3, 0, 1.3):
        s.limb([(x, -.03, 0), (x + .012, .8, .01), (x, 1.72, 0)], .055, .042, 'wood2', 10, 3, .05)
        s.torus((x, 1.2, 0), .05, .01, 'x_bark2', 'y', 10, 4)
        ties(s, x, 1.6, 0, .056, 'y', 4)
        s.cyl((x, 1.735, 0), .05, .03, 'silkred', 'y', 12, .008)
        for k in range(3):
            a = k * 2.1 + x
            s.crag((x + math.cos(a) * .1, .02, math.sin(a) * .1), (.07, .05, .06), 'stone2', k + 3, 7, 1)
    def at(u, v):
        """u along, v down; the net sags between the posts and swings a little."""
        sag = abs(math.sin(u * TAU)) * .2
        return Vector((-1.3 + 2.6 * u + .03 * v * math.sin(u * 14), 1.6 - sag - v * (1.16 - sag * .5 + .05 * math.sin(u * 11)), (.09 * math.sin(u * 9 + v * 3) + .05 * math.sin(u * 23)) * v + .012))
    nu, nv = 30, 11
    hole = lambda i, j: (i - 21) ** 2 / 3.2 + (j - 6) ** 2 / 2.2 < 1  # noqa: E731
    for i in range(nu):
        for j in range(nv):
            if hole(i, j):
                continue
            a, b, c, d = at(i / nu, j / nv), at((i + 1) / nu, j / nv), at((i + 1) / nu, (j + 1) / nv), at(i / nu, (j + 1) / nv)
            surf = 'silkgreen' if j < 3 else 'celadon'
            if (i + j) % 2:
                s.rod(tuple(a), tuple(c), .0062, surf, 3)
            else:
                s.rod(tuple(b), tuple(d), .0062, surf, 3)
        for v, r, surf in ((0, .015, 'rope'), (1, .011, 'rope')):
            s.rod(tuple(at(i / nu, v)), tuple(at((i + 1) / nu, v)), r, surf, 5)
        if i % 2:
            s.ball(tuple(at((i + .5) / nu, 1)), .02, 'iron2', (1.7, 1, 1), 6)
    for i in range(10):
        p, q = at((i + .3) / 10, 0), at((i + .7) / 10, 0)
        m = (p + q) / 2
        lean = math.atan2(q.y - p.y, q.x - p.x)
        s.ball(tuple(m), .07, ('foam', 'white', 'silkblue')[i % 3], (1.35, .95, .95), 12, (0, 0, lean))
        s.torus(tuple(m), .068, .006, 'dark', 'x', 12, 4, 1, (0, 0, lean))
    # The needle with green twine, and the twine on its board.
    p = at(20.5 / nu, 7.4 / nv)
    s.rod(tuple(p), tuple(p + Vector((.05, -.2, .1))), .004, 'silkgreen', 3)
    with s.place(tuple(p + Vector((.05, -.24, .1))), (0, 0, .4)):
        s.prism([(-.016, -.07), (.016, -.07), (.016, .04), (0, .085), (-.016, .04)], -.004, .004, 'cane', .002)
    s.cyl((.48, .03, .32), .1, .06, 'silkgreen', 'y', 14, .02)
    s.cyl((.48, .03, .32), .03, .09, 'cane', 'y', 8, .004)
    coil(s, -.75, .02, .3, .16, 4, .018)
    # A stool where the mender sits.
    s.cyl((.62, .24, .62), .15, .05, 'wood', 'y', 16, .014)
    for k in range(3):
        d = on(k / 3 * TAU + .4, 1, 0)
        s.rod((.62 + d.x * .09, .22, .62 + d.z * .09), (.62 + d.x * .15, 0, .62 + d.z * .15), .017, 'wood2', 6)


def scallop(s, x, z, r, turn, light, dark, lean=.25):
    """Half a shell lying on the sand: ribs like a fan, bands of growth."""
    with s.place((x, .02, z), (-lean, turn, 0), r):
        n, m = 22, 5
        at = lambda i, k: Vector((math.sin(-1.25 + 2.5 * i / n) * (.08 + .92 * k / m), .36 * math.sin(math.pi * (.08 + .92 * k / m) * .8) * math.cos((i / n - .5) * 2.1) + (.05 if i % 2 else 0) * (k / m), math.cos(-1.25 + 2.5 * i / n) * (.08 + .92 * k / m) * 1.02 + (.045 if i % 2 else 0) * (k == m)))  # noqa: E731
        for k in range(m):
            s.faces([[at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)] for i in range(n)], light if k % 2 else dark)
        s.faces([[at(i, m), at(i, 0) * 1.0 - Vector((0, .04, 0)), at(i + 1, 0) - Vector((0, .04, 0)), at(i + 1, m)] for i in range(n)], light)
        s.prism([(-.3, 0), (.3, 0), (.18, .12), (-.18, .12)], -.08, .1, dark, .02)


@model
def t_shells(s):
    """What the tide left on a patch of wet sand: a conch, scallops, a starfish, a sand dollar, sea glass, and a hermit crab moving house."""
    rnd = random.Random(7)
    # The conch: whorls that shrink along a cone, knobs on its shoulder, a pink mouth.
    with s.place((-.26, .13, .02), (.2, .6, .35)):
        way = []
        n = 40
        for i in range(n + 1):
            t = i / n
            a, k = t * TAU * 3.6, (1 - t) ** 1.25
            way.append((Vector((math.cos(a) * .085 * k, .02 + .3 * t ** .8 - .06, math.sin(a) * .085 * k)), .085 * k + .006, a, k))
        for (p, r, a, k), (q, r1, _, _) in zip(way, way[1:]):
            s.limb([tuple(p), tuple(q)], r, r1, 'skin' if int(a / .45) % 4 else 'foam', 10, 1, 0)
        for i in range(0, 22, 2):
            p, r, a, k = way[i]
            s.ball(tuple(p + Vector((math.cos(a) * r * .8, r * .55, math.sin(a) * r * .8))), .022 * k + .004, 'cream', (1, 1.3, 1), 6)
        s.ball((.13, -.1, .02), .085, 'pink', (.75, 1.35, .5), 12, (0, .3, -.35))
        s.ball((.147, -.1, .045), .055, 'x_shade', (.6, 1.3, .4), 10, (0, .3, -.35))
    scallop(s, .2, .2, .16, .5, 'pink', 'silkpink')
    scallop(s, .03, -.3, .12, 2.6, 'cream', 'cane', .1)
    scallop(s, .56, .16, .09, -.9, 'skin', 'foam', .3)
    # A starfish with a row of knobs down each arm.
    c = Vector((.4, .03, -.18))
    for i in range(5):
        a = i / 5 * TAU + .3
        d = on(a, 1, 0)
        bend = on(a + .5, .03, 0)
        s.limb([tuple(c), tuple(c + d * .1 + Vector((0, .004, 0))), tuple(c + d * .19 + bend - Vector((0, .015, 0)))], .05, .012, 'red', 8, 3, .03)
        for k in range(5):
            q = c + d * (.025 + k * .034) + bend * (k / 5) ** 2 + Vector((0, .047 - k * .008, 0))
            s.ball(tuple(q), .011 - k * .0012, 'foam', seg=6)
    s.ball(tuple(c + Vector((0, .012, 0))), .055, 'red', (1, .75, 1), 10)
    # Sand dollar.
    s.ball((-.08, .012, .36), .085, 'garlic', (1, .26, 1), 16)
    for i in range(5):
        p = on(i / 5 * TAU, .036, .034)
        s.ball((p.x - .08, .0325, p.z + .36), .022, 'cane', (1, .14, .4), 7, (0, -i / 5 * TAU, 0))
    for i in range(12):
        a = i * 2.4
        r = rnd.uniform(.15, .62)
        s.rock((math.cos(a) * r, .008, math.sin(a) * r * .8), rnd.uniform(.014, .028), ('celadon', 'glass', 'stone', 'garlic', 'silkgreen')[i % 5], i, .6, 1)
    # The hermit crab under a spiral that is a size too large.
    with s.place((-.5, .02, -.32), (0, 2.2, 0)):
        for i in range(9):
            k = .8 ** i
            s.ball((math.cos(i * .9) * .035 * k, .07 + i * .022 * k + .01 * i, -.03 + math.sin(i * .9) * .035 * k), .062 * k, ('silkgold', 'cream')[i % 2], (1, .85, 1), 10)
        for d in (-1, 1):
            for k in range(3):
                s.limb([(d * .025, .035, .03), (d * (.075 + k * .012), .06, .05 - k * .03), (d * (.1 + k * .012), .0, .06 - k * .04)], .008, .004, 'red', 5, 2, 0)
            s.ball((d * .05, .03, .1), .022, 'red', (1, .7, 1.4), 8)
            s.rod((d * .012, .04, .055), (d * .016, .075, .075), .004, 'red', 4)
            s.ball((d * .016, .08, .077), .009, 'eye', seg=6)
        s.ball((0, .035, .045), .03, 'red', (1, .8, 1), 8)
    for i in range(5):
        a = 2.6 + i * .25
        s.limb([tuple(on(a, .3 + i * .05, .008)), tuple(on(a + .12, .42 + i * .05, .014)), tuple(on(a + .1, .55 + i * .04, .006))], .01, .004, 'leafdeep', 4, 2, 0)


@model
def t_parasol(s):
    """A place in the shade: a striped mat with a rolled towel, a deck chair, a coconut to drink, sandals, a sand castle."""
    s.limb([(0, -.02, 0), (.004, 1.2, 0), (0, 2.34, 0)], .034, .028, 'cane', 10, 3, .01)
    s.cyl((0, 1.2, 0), .042, .1, 'brass', 'y', 12, .006)
    s.cyl((0, 1.52, 0), .048, .07, 'wood2', 'y', 12, .01)
    s.lathe((0, 0, 0), [(.32, -.03), (.25, .045), (.13, .11), (.05, .14), (0, .14)], 'sand', 20, .03)
    # The mat, sedge with bands of colour and a fringe.
    cards = []
    n, m = 22, 8
    lift = lambda u, v: .016 + .008 * math.sin(u * 21) * math.sin(v * 9) + (.05 * max(0, u - .93) / .07 if v > .7 else 0)  # noqa: E731
    at = lambda u, v: Vector((.5 + .92 * v, lift(u, v), -.84 + 1.72 * u))  # noqa: E731
    for i in range(n):
        for j in range(m):
            c = 'cloth' if i % 6 in (1, 2) else 'cream' if (i + j) % 2 else 'straw'
            cards.append(([at(i / n, j / m), at((i + 1) / n, j / m), at((i + 1) / n, (j + 1) / m), at(i / n, (j + 1) / m)], c))
    s._cards(cards, lambda _: Vector((0, 1, 0)))
    for j in range(24):
        for u, d in ((0, -1), (1, 1)):
            p = at(u, (j + .5) / 24)
            s.rod(tuple(p), (p.x + .01 * math.sin(j), .006, p.z + d * .06), .005, 'cream', 3)
    s.lathe((.55, .11, -.7), [(0, 0), (.1, 0), (.1, .8), (0, .8)], 'cloth', 14, .04, (0, 0, -PI / 2))
    for x in (.7, 1.2):
        s.torus((x, .11, -.7), .102, .009, 'white', 'x', 16, 4)
    # Deck chair with a striped seat.
    with s.place((-.86, 0, .28), (0, .5, 0)):
        for d in (-1, 1):
            s.rod((d * .27, .03, .42), (d * .27, .86, -.44), .02, 'wood', 7)
            s.rod((d * .24, .03, -.36), (d * .24, .46, .4), .02, 'wood2', 7)
            s.rod((d * .24, .3, .1), (d * .255, .03, -.42), .014, 'wood2', 6)
        for y, z in ((.86, -.44), (.46, .4), (.05, .4), (.05, -.38)):
            s.rod((-.28, y, z), (.28, y, z), .018, 'wood', 7)
        cloth = []
        k = 10
        seat = lambda t: Vector((0, .86 - .4 * t - .27 * math.sin(t * PI) ** 1.0, -.44 + .84 * t))  # noqa: E731
        for i in range(k):
            for j in range(6):
                x0, x1 = -.23 + j * .46 / 6, -.23 + (j + 1) * .46 / 6
                a, b = seat(i / k), seat((i + 1) / k)
                q = [Vector((x0, a.y, a.z)), Vector((x0, b.y, b.z)), Vector((x1, b.y, b.z)), Vector((x1, a.y, a.z))]
                c = 'cloth' if j % 2 else 'white'
                cloth.append((q, c))
                cloth.append(([p - Vector((0, .006, 0)) for p in q[::-1]], c))
        s._cards(cloth, lambda p: Vector((0, .8, .5)))
    # A young coconut, its top cut off, with a straw and a paper umbrella.
    s.lathe((.3, 0, .62), [(0, .01), (.08, .01), (.135, .07), (.14, .13), (.115, .2), (.085, .225), (.075, .222), (.07, .2), (0, .198)], 'leaf', 16)
    s.lathe((.3, .003, .62), [(.118, .2), (.087, .229), (.074, .226)], 'garlic', 16)
    s.cyl((.3, .202, .62), .068, .006, 'glaze', 'y', 14, 0)
    s.limb([(.31, .19, .62), (.345, .36, .6), (.4, .4, .58)], .009, .009, 'silkred', 6, 2, 0)
    s.rod((.27, .2, .63), (.22, .37, .66), .004, 'cane', 4)
    s.lathe((.22, .355, .66), [(.075, -.022), (.04, .004), (0, .02)], 'silkpink', 10, .06, (0, 0, .28))
    # Sandals, kicked off.
    for x, z, a in ((1.52, .42, .5), (1.62, .62, 1.0)):
        with s.place((x, .012, z), (0, a, 0)):
            s.ball((0, .008, .05), .055, 'silkblue', (.8, .2, 1.2), 10)
            s.ball((0, .008, -.05), .045, 'silkblue', (.8, .2, 1.2), 10)
            for d in (-1, 1):
                s.limb([(0, .02, .085), (d * .022, .045, .04), (d * .038, .018, -.005)], .006, .006, 'white', 5, 2, 0)
    # The castle: four towers with crowns, a gate, a flag, and the bucket it came from.
    with s.place((.35, 0, 1.2), (0, .3, 0)):
        s.lathe((0, 0, 0), [(.36, -.02), (.3, .05), (.2, .09), (0, .1)], 'sand', 18, .04)
        s.box((0, .15, 0), (.26, .17, .26), 'sand', .016)
        for i in range(5):
            s.box((-.1 + i * .05, .245, .12), (.028, .035, .026), 'sand', .004)
        for x in (-1, 1):
            for z in (-1, 1):
                s.cyl((x * .145, .17, z * .145), .062, .25, 'sand', 'y', 12, .01, .05)
                for k in range(5):
                    p = on(k / 5 * TAU, .04, .31)
                    s.box((x * .145 + p.x, p.y, z * .145 + p.z), (.022, .032, .022), 'sand', .004)
        s.box((0, .11, .134), (.07, .09, .01), 'x_bark2', .02)
        s.rod((0, .23, 0), (0, .46, 0), .006, 'cane', 4)
        s._cards([([Vector((0, .455, z)), Vector((.1, .42, z)), Vector((0, .385, z))][::d], 'silkred') for z, d in ((.001, -1), (-.001, 1))], lambda _: Vector((0, .2, 1)))
        for i in range(4):
            s.ball(tuple(on(i * 1.6 + .3, .27, .075)), .024, ('pink', 'cream')[i % 2], (1, .5, 1), 7)
    with s.place((.86, .07, 1.26), (0, .4, 1.35)):
        s.lathe((0, 0, 0), [(0, 0), (.06, 0), (.085, .14), (.078, .14), (.055, .01), (0, .01)], 'silkred', 16)
        s.torus((0, .14, 0), .083, .007, 'white', 'y', 16, 4)


# ----------------------------------------------------------------- the market
def sack(s, at, r, yaw, rnd, word=None, surf='sack'):
    """A full sack lying on its side, sewn shut at one end: corners like ears, creases round the seam."""
    with s.place(at, (0, yaw, 0)):
        n, m = 18, 12
        def p(i, k):
            t = k / m * 2 - 1
            a = i / n * TAU
            # Round in the middle, flat at the seams.
            f = (1 - abs(t) ** 3.4) ** .55
            w, h = r * (.28 * (1 - f) + f) * 1.02, r * (.05 + .72 * f)
            crease = 1 + .05 * math.sin(a * 5 + k) * abs(t) ** 2 + .02 * math.sin(a * 3 + k * 2)
            y = math.sin(a) * h * crease
            return Vector((t * r * 1.34, max(y, -r * .62), math.cos(a) * w * (1.25 if f < .4 else 1) * crease))
        s.faces([[p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)][::-1] for i in range(n) for k in range(m)], surf)
        for d in (-1, 1):
            x = d * r * 1.33
            for j in range(9):
                z = (j - 4) * r * .088
                s.rod((x - d * .012, .02 * r, z - .008), (x + d * .012, -.02 * r, z + .008), .005, 'silkred' if d > 0 else 'rope', 4)
            for e in (-1, 1):
                s.ball((x * 1.01, 0, e * r * .38), r * .12, surf, (1.2, .6, .9), 7)
        if word:
            s.text((0, r * .79, 0), word, r * .34, 'inkred', (-PI / 2, 0, 0), r * .95)
            for d in (-1, 1):
                s.box((0, r * .765, d * r * .27), (r * .95, .012, .012), 'inkred', 0)


@model
def t_sacks(s):
    """Rice in sacks, one of them open with a scoop in it, and two baskets of fruit from the hills."""
    rnd = random.Random(3)
    sack(s, (-.34, .185, -.04), .3, .05, rnd)
    sack(s, (.24, .175, -.24), .285, .35, rnd)
    sack(s, (-.1, .5, -.12), .28, -.18, rnd, 'GẠO')
    # The open sack stands in front, its rim rolled down.
    c = Vector((-.62, 0, .42))
    s.lathe(tuple(c), [(0, .0), (.15, .0), (.185, .06), (.19, .18), (.17, .27), (.165, .3)], 'sack', 18, .035)
    s.torus((c.x, .3, c.z), .168, .026, 'sack', 'y', 18, 6)
    s.lathe((c.x, .285, c.z), [(.155, 0), (.1, .035), (0, .055)], 'garlic', 18)
    for i in range(26):
        p = on(i * 2.4, .13 * math.sqrt((i + .5) / 26), 0)
        s.ball((c.x + p.x, .33 - (p.length / .13) ** 2 * .03, c.z + p.z), .011, 'white', (1.8, .8, .8), 4, (0, i * 1.7, 0))
    with s.place((c.x + .05, .36, c.z + .03), (.3, .6, -.5)):
        s.lathe((0, 0, 0), [(.04, -.06), (.045, .06), (.038, .06), (.03, -.05), (0, -.05)], 'cane', 12)
        s.rod((0, -.05, 0), (0, -.17, 0), .011, 'cane', 6)
    for x, z, r, no in ((.52, .32, .25, 0), (-.12, .5, .25, 1)):
        basket(s, x, z, r, .22)
        k = 15
        for i in range(k):
            a, q = i * 2.4, r * .78 * math.sqrt((i + .4) / k)
            p = (x + math.cos(a) * q, .24 + (.075 if i < 6 else 0) + (.05 if i < 2 else 0), z + math.sin(a) * q)
            if no:
                s.ball(p, .062, 'chilli' if i % 4 else 'red', (1, .94, 1), 10)
                s.rod((p[0], p[1] + .05, p[2]), (p[0] + .012, p[1] + .082, p[2]), .004, 'x_bark', 3)
            else:
                s.ball(p, .064, 'orange', (1, .92, 1), 10)
                s.ball((p[0], p[1] + .057, p[2]), .012, 'leafdeep', (1, .5, 1), 5)
            if i % 3 == 0:
                d = Vector((math.cos(i * 1.3), .35, math.sin(i * 1.3)))
                e = Vector(p) + Vector((0, .055, 0))
                g = d.cross(Vector((0, 1, 0))).normalized() * .022
                q = [e, e + d * .045 + g, e + d * .1, e + d * .045 - g]
                s._cards([(q, 'leaf'), ([v - Vector((0, .003, 0)) for v in q[::-1]], 'leafdeep')], lambda _: Vector((0, 1, 0)))


def basket(s, x, z, r, h):
    """A basket of split bamboo with a handle, light and dark strips by turns."""
    n, m = 20, 5
    at = lambda i, k: Vector((x + math.cos(i / n * TAU) * r * (.74 + .28 * k / m), .015 + h * k / m, z + math.sin(i / n * TAU) * r * (.74 + .28 * k / m)))  # noqa: E731
    look = lambda p: Vector((p.x - x, .12, p.z - z))  # noqa: E731
    for i in range(n):
        for k in range(m):
            q = [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)]
            mid = sum(q, Vector()) / 4
            o = look(mid).normalized() * (.007 if (i + k) % 2 else .0)
            s._cards([([p + o for p in q], ('cane', 'rope', 'cane', 'bamboo2')[(i + k) % 2 + 2 * (k == 2)])], lambda p, e=(1 if (i + k) % 2 else -1), t=on(i / n * TAU, 1, 0): look(p).normalized())
    s.lathe((x, 0, z), [(r * .72, .012), (r * .98, h), (r * .9, h * .8), (0, h * .8)], 'bamboo2', 20)
    s.torus((x, h + .012, z), r * 1.02, .017, 'bamboo2', 'y', 22, 6)
    s.torus((x, .02, z), r * .75, .014, 'bamboo2', 'y', 20, 5)
    s.limb([(x - r, h, z), (x - r * .8, h + .2, z), (x, h + .31, z), (x + r * .8, h + .2, z), (x + r, h, z)], .013, .013, 'cane', 6, 4, 0)


# ----------------------------------------------------------------- the island in the clouds
def bank(s, x, z, r, k, rnd, high=.7):
    """One stone of a bank, sunk into the ground, now and then with a cushion of moss."""
    s.crag((x, r * .12, z), (r * 1.08, r * high, r), ('stone', 'stone2', 'stone')[k % 3], k * 7 + 3, 11, 2, 'moss' if k % 4 == 1 else None)
    if k % 5 == 2:
        for i in range(4):
            p = on(rnd.uniform(0, TAU), r * .4, r * high * .72)
            s.ball((x + p.x, p.y, z + p.z), r * rnd.uniform(.22, .34), ('moss', 'leafdeep')[i % 2], (1, .45, 1), 7)


def rushes(s, a0, a1, r, n, rnd):
    """Rushes with brown heads and long leaves that bend over."""
    for i in range(n):
        a = a0 + (a1 - a0) * i / n + rnd.uniform(-.03, .03)
        p = on(a, r + rnd.uniform(-.1, .1), .02)
        h, lean = rnd.uniform(.5, .95), on(rnd.uniform(0, TAU), rnd.uniform(.04, .14), 0)
        s.limb([tuple(p), tuple(p + lean * .3 + Vector((0, h * .5, 0))), tuple(p + lean + Vector((0, h, 0)))], .011, .006, 'leafdeep', 5, 2, 0)
        if i % 3 == 0:
            q = p + lean + Vector((0, h, 0))
            s.limb([tuple(q - Vector((0, .02, 0))), tuple(q + Vector((lean.x * .1, .15, lean.z * .1)))], .024, .021, 'x_bark', 8, 1, 0)
            s.rod((q.x, q.y + .14, q.z), (q.x, q.y + .23, q.z), .004, 'cane', 4)
        for k in range(2):
            o = on(rnd.uniform(0, TAU), rnd.uniform(.16, .3), 0)
            top = p + o * .5 + Vector((0, h * rnd.uniform(.6, .85), 0))
            s.blade(tuple(p), tuple(top), .026, .018, 'leaf')
            s.blade(tuple(top), tuple(p + o * 1.5 + Vector((0, h * .5, 0))), .018, .002, 'leaf2')


@model
def t_pool(s):
    """A round spring in a rim of mossy stones: lotus on it, rushes behind it, a stepping stone, a cup to drink from."""
    rnd = random.Random(9)
    s.lathe((0, 0, 0), [(2.36, .06), (1.8, .08), (1.2, .08), (.6, .08), (0, .08)], 'x_pool', 40)
    n = 30
    for i in range(n):
        a = i / n * TAU
        if abs(math.sin(a)) < .2 and math.cos(a) > 0:
            continue
        p = on(a, 2.43 + rnd.uniform(-.04, .07), 0)
        bank(s, p.x, p.z, rnd.uniform(.23, .34), i, rnd)
        if i % 3 == 0:
            q = on(a + .1, 2.72, 0)
            s.crag((q.x, .02, q.z), (.12, .08, .1), 'stone2', i + 40, 8, 1)
    for x, z, r, y, t, c in ((-1.1, .9, .4, .09, .6, 'leaf'), (-1.62, .25, .31, .092, 2.2, 'leafdeep'), (-.6, -1.4, .36, .09, 4.1, 'leaf'), (.25, 1.55, .29, .094, 3.0, 'leaf'), (-1.35, -.8, .26, .096, 5.2, 'leafdeep'), (-.55, 1.35, .2, .1, 1.4, 'leaf2'), (-.05, -1.75, .22, .1, .2, 'leafdeep')):
        pad(s, x, z, r, y, t, c)
    for x, z, k, c, tip in ((-1.0, .95, 1.25, 'pink', 'silkpink'), (-.52, -1.36, 1.1, 'white', 'pink'), (-1.75, -.2, .8, 'pink', 'silkpink')):
        s.rod((x, .02, z), (x, .16, z), .012, 'leaf', 6)
        lotusflower(s, x, .13, z, k, c, tip, x * 3)
    for x, z, h, c in ((-1.45, .75, .34, 'silkpink'), (-.25, -1.6, .28, 'pink')):
        s.limb([(x, .02, z), (x + .03, h * .6, z), (x + .02, h, z + .02)], .011, .009, 'leaf', 5, 2, 0)
        s.lathe((x + .02, h - .01, z + .02), [(.012, 0), (.048, .055), (.043, .11), (.013, .18), (0, .19)], c, 10)
    rushes(s, 2.35, 4.0, 2.08, 26, rnd)
    # Pebbles under the water, and one flat stone to kneel on with a bamboo ladle.
    for i in range(22):
        p = on(i * 2.4, 2.1 * math.sqrt((i + .5) / 22), .062)
        s.ball(tuple(p), rnd.uniform(.05, .1), ('stone', 'stone2', 'celadon')[i % 3], (1.2, .25, 1), 7, (0, i, 0))
    s.crag((1.1, .06, 2.5), (.5, .12, .36), 'stone', 77, 12, 3)
    s.lathe((1.05, .18, 2.45), [(.055, 0), (.06, .09), (.052, .09), (.047, .01), (0, .01)], 'bamboo', 12)
    s.rod((1.1, .25, 2.46), (1.52, .22, 2.56), .012, 'bamboo2', 6)


@model
def t_rill(s):
    """Stones along the water on its way from the spring to the edge: 6.8 m along X. Moss, a few flowers, a lip where it falls."""
    rnd = random.Random(12)
    s.box((3.35, .035, 0), (6.9, .05, .92), 'x_pool', 0)
    k = 0
    for d in (-1, 1):
        x = .1
        while x < 6.5:
            r = rnd.uniform(.17, .29)
            bank(s, x + r * .8, d * (.57 + rnd.uniform(-.04, .07)), r, k, rnd)
            if k % 3 == 0:
                s.crag((x + r, .015, d * (.88 + rnd.uniform(0, .12))), (.09, .06, .08), 'stone2', k + 60, 7, 1)
            if k % 4 == 3:
                for i in range(5):
                    o = on(i * 1.3, .1, 0)
                    p = Vector((x + r + o.x, .0, d * .9 + o.z))
                    s.blade(tuple(p), tuple(p + o * .8 + Vector((0, .2 + .05 * (i % 2), 0))), .02, .003, ('leaf', 'leaf2')[i % 2])
                for i in range(3):
                    o = on(i * 2.1 + k, .07, .17 + .03 * i)
                    s.ball((x + r + o.x, o.y, d * .9 + o.z), .026, ('silkviolet', 'white', 'yellow')[(k // 4) % 3], (1, .7, 1), 7)
            x += r * 1.6
            k += 1
    for x, z, r in ((1.7, .1, .15), (3.6, -.16, .17), (5.5, .12, .14), (2.7, -.24, .09), (4.6, .22, .1)):
        s.crag((x, .055, z), (r * 1.2, r * .6, r), 'stone2', int(x * 7), 9, 2, 'moss' if r > .16 else None)
    for i in range(30):
        s.ball((.2 + i * .215, .058, .34 * math.sin(i * 2.4)), rnd.uniform(.035, .07), ('stone', 'stone2', 'celadon')[i % 3], (1.2, .25, 1), 6, (0, i, 0))
    for z in (-.62, .62):
        s.crag((6.72, -.04, z), (.44, .4, .4), 'stone2', int(z * 9) + 20, 12, 3, 'moss')
        s.crag((6.5, -.02, z * 1.45), (.24, .2, .22), 'stone', int(z * 5) + 31, 10, 2)


# ----------------------------------------------------------------- drawn by the game
@model
def fx_flame(s):
    """A flame to be gathered: its bright heart in a cage of brass rings over a lotus cup. The fire around it is drawn by the game."""
    s.lathe((0, -.03, 0), [(0, -.12), (.05, -.1), (.075, -.045), (.07, .02), (.045, .08), (.018, .13), (0, .15)], 'spark', 14)
    for k, axis in enumerate('xz'):
        s.torus((0, -.02, 0), .235 - k * .008, .0095, 'brass', axis, 36, 6)
        s.torus((0, -.02, 0), .2355 - k * .008, .0045, 'gold', axis, 36, 4, 1, (0, .06, 0))
    for y in (-.17, .13):
        s.torus((0, y, 0), math.sqrt(.235 ** 2 - (y + .02) ** 2), .007, 'brass', 'y', 28, 5)
    for i in range(4):
        a = i / 4 * TAU
        s.ball(tuple(on(a, .235, -.02)), .02, 'gold', seg=8)
    s.lathe((0, .21, 0), [(.03, 0), (.036, .014), (.016, .03), (.02, .045), (0, .085)], 'gold', 10)
    s.lathe((0, -.255, 0), [(0, -.06), (.012, -.04), (.03, -.012), (.05, .0), (.07, .03), (.074, .045), (.06, .045), (0, .03)], 'brass', 16)
    for i in range(8):
        a = i / 8 * TAU
        s.blade(tuple(on(a, .055, -.235)), tuple(on(a, .118, -.17)), .034, .004, 'gold' if i % 2 else 'brass')
