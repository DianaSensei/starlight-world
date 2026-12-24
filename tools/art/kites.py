"""Paper kites of the summer festival. A kite stands in the XY plane: +Y is its nose, +Z the side that looks down at whoever
holds the line. The line is tied at KNOT, in front of the paper."""
import math

from fair import bamboo
from kit import SURF
from mathutils import Vector

KITES = {}
TAU = math.tau
KNOT = (0, .1, .62)
# Paper lets the sky through, so its underside is never black. How much is up to `lit` of the copy.
SURF.update({'y_kcream': ('fdeccb', .85, 0, .5, 0), 'y_kgold': ('f8b83a', .85, 0, .5, 0), 'y_kred': ('e2452f', .85, 0, .5, 0), 'y_kink': ('2b2630', .85, 0, .1, 0), 'y_klamp': ('ffd98a', .6, 0, 1, 0)})


def kite(f):
    KITES[f.__name__] = f
    return f


def sheet(s, at, nu, nv, surf):
    """Paper on both sides: `at(u, v)` gives a point, `surf(u, v)` what is painted there; u and v run from 0 to 1."""
    cards = []
    for i in range(nu):
        for j in range(nv):
            a, b, c, d = i / nu, (i + 1) / nu, j / nv, (j + 1) / nv
            pts = [Vector(at(*p)) for p in ((a, c), (b, c), (b, d), (a, d))]
            if (pts[1] - pts[0]).cross(pts[3] - pts[0]).z + (pts[3] - pts[2]).cross(pts[1] - pts[2]).z < 0:
                pts.reverse()
            k = surf((a + b) / 2, (c + d) / 2)
            cards += [([p + Vector((0, 0, .004)) for p in pts], k), ([p - Vector((0, 0, .004)) for p in pts][::-1], k)]
    for pts, k in cards:
        n = (pts[1] - pts[0]).cross(pts[3] - pts[0]) + (pts[3] - pts[2]).cross(pts[1] - pts[2])
        n.normalize()
        s._cards([(pts, k)], lambda p, n=n: n)


def patch(s, mid, rim, surf, d=.008):
    """A flat piece of paper glued on both sides of what lies at `mid` (x, y, z); `rim`: its outline (x, y) or (x, y, z)."""
    p3 = lambda q: Vector((*q, mid[2])) if len(q) == 2 else Vector(q)  # noqa: E731
    m = Vector(mid)
    for i in range(len(rim)):
        tri = [m, p3(rim[i]), p3(rim[(i + 1) % len(rim)])]
        if (tri[1] - tri[0]).cross(tri[2] - tri[0]).z < 0:
            tri.reverse()
        for side, pts in ((1, tri), (-1, tri[::-1])):
            s._cards([([q + Vector((0, 0, side * d)) for q in pts], surf)], lambda p, k=side: Vector((0, 0, k)))


def disc(x, y, r, n=28, wave=0.0, k=0):
    return [(x + math.cos(i / n * TAU) * r * (1 + wave * math.cos(k * i / n * TAU)), y + math.sin(i / n * TAU) * r * (1 + wave * math.cos(k * i / n * TAU))) for i in range(n)]


def bridle(s, ties):
    for t in ties:
        s.rod(t, KNOT, .005, 'rope', 5)
    s.torus(KNOT, .018, .006, 'rope', 'x', 10, 5)


@kite
def t_kitesao(s):
    """The singing kite of the river villages: a leaf 3 m wide with three bamboo flutes on it."""
    back = lambda x: -.26 * (abs(x) / 1.5) ** 2.2  # noqa: E731
    top = lambda x: .5 * max(0, 1 - (abs(x) / 1.5) ** 2) ** .8 + .16 * (abs(x) / 1.5) ** 3  # noqa: E731
    low = lambda x: -.42 * max(0, 1 - (abs(x) / 1.5) ** 2) ** 1.1 + .15 * (abs(x) / 1.5) ** 3  # noqa: E731

    def at(u, v):
        x = 1.5 * (2 * u - 1)
        y = low(x) + (top(x) - low(x)) * v
        return x, y, back(x) + .03 * math.sin(math.pi * v)

    def painted(u, v):
        x = at(u, v)[0]
        if v > .9 or v < .1:
            return 'y_kred'
        if abs(abs(x) - .62) < .045 or abs(abs(x) - 1.02) < .035:
            return 'y_kgold'
        return 'paper'

    sheet(s, at, 60, 10, painted)
    # The sun of the bronze drums in the middle.
    patch(s, (0, .02, .016), disc(0, .02, .31, 30), 'y_kred', .022)
    patch(s, (0, .02, .016), disc(0, .02, .27, 30), 'y_kcream', .025)
    patch(s, (0, .02, .016), [(math.cos(i / 28 * TAU) * (.25 if i % 2 else .13), .02 + math.sin(i / 28 * TAU) * (.25 if i % 2 else .13)) for i in range(28)], 'y_kred', .028)
    patch(s, (0, .02, .016), disc(0, .02, .1, 20), 'y_kgold', .031)
    line = lambda f, m=18, z=-.012: [(x, f(x), back(x) + z) for x in [1.5 * (2 * i / m - 1) for i in range(m + 1)]]  # noqa: E731
    for f in (top, low):
        s.limb(line(f), .013, .011, 'bamboo', 6, 2, 0)
    s.limb(line(lambda x: .06 + .1 * (abs(x) / 1.5) ** 3), .016, .012, 'bamboo', 6, 2, 0)
    bamboo(s, (0, -.52, -.02), (0, .98, -.02), .016, .3, 7)
    # The flutes: one above the other, the deepest at the bottom, each with a mouth of dark wood at both ends.
    for y, l, r in ((.62, .84, .058), (.77, .6, .046), (.89, .42, .036)):
        s.cyl((0, y, .05), r, l, 'bamboo', 'x', 14, .006)
        for d in (-1, 1):
            s.cyl((d * l / 2, y, .05), r * 1.16, .06, 'wood2', 'x', 14, .008)
            s.box((d * l / 2 + d * .031, y, .05), (.004, r * .7, r * 1.7), 'black', 0)
        for d in (-.06, .06):
            s.torus((d, y, .05), r * 1.02, .007, 'y_kred', 'x', 14, 5)
    bridle(s, ((-.62, .06, -.03), (.62, .06, -.03), (0, -.4, 0), (0, .46, 0)))


@kite
def t_kiteca(s):
    """A carp that swims in the wind: light, and content with very little of it."""
    half = lambda t: .30 * math.sin(math.pi * min(1, .12 + .88 * t ** .8)) ** .75 + .05 * (1 - t)  # noqa: E731

    def at(u, v):
        # From the tail (v = 0) to the mouth.
        w = half(1 - v) * (.25 + .75 * min(1, v / .18))
        x = w * (2 * u - 1)
        return x, -.62 + 1.3 * v - .2 * (2 * u - 1) ** 2 * max(0, v - .6) / .4, .10 * (1 - (2 * u - 1) ** 2) * min(1, v * 3)

    def painted(u, v):
        return 'y_kcream' if v > .8 else 'paper'

    sheet(s, at, 20, 30, painted)
    # Scales: rows of round flakes, each half under the next.
    for j in range(9):
        v = .7 - j * .068
        n = 5 - j % 2
        for i in range(n):
            u = .5 + (i - (n - 1) / 2) * .19
            rim = [at(u + math.cos(a) * .075, v + math.sin(a) * .034) for a in [math.pi + math.pi * k / 8 for k in range(9)]]
            patch(s, at(u, v), [*rim, at(u + .05, v + .004), at(u - .05, v + .004)], 'y_kgold' if j % 2 else 'y_kred', .008)
    for d in (-1, 1):
        # Side fins carry it.
        def fin(u, v, d=d):
            x0, x1 = .24, .98 - .3 * v
            x = x0 + (x1 - x0) * u
            return d * x, .24 - .5 * v + .2 * u * (1 - v) - .10 * u * v, .02 - .12 * u
        sheet(s, fin if d > 0 else (lambda u, v, f=fin: f(1 - u, v)), 14, 8, lambda u, v, d=d: 'y_kred' if (u if d > 0 else 1 - u) > .82 or int(v * 8) % 3 == 0 else 'paper')
        s.limb([(0, .22, .02), (d * .5, .36, -.03), (d * .97, .43, -.11)], .011, .008, 'bamboo', 6, 3, 0)

        def tail(u, v, d=d):
            return d * (.02 + .5 * u * (1 - v * .4)), -.52 - .5 * u ** .8 - .12 * (1 - u) + .34 * v * u ** .7, -.02 * u
        sheet(s, tail if d < 0 else (lambda u, v, f=tail: f(1 - u, v)), 9, 7, lambda u, v: 'y_kred' if int(v * 7) % 2 else 'paper')
        s.ball((d * .15, .47, .075), .062, 'white', (1, 1, .35), 16)
        s.ball((d * .15, .475, .092), .036, 'y_kink', (1, 1, .4), 14)
        # Whiskers.
        s.limb([(d * .06, .64, .05), (d * .17, .74, .06), (d * .23, .68, .05)], .006, .003, 'y_kink', 5, 4, 0)
    s.torus((0, .665, .06), .05, .014, 'y_kred', 'y', 16, 6)
    bamboo(s, (0, -.62, -.015), (0, .67, -.015), .011, .3, 6)
    bridle(s, ((0, .42, .09), (0, -.3, .08), (-.42, .32, -.01), (.42, .32, -.01)))


@kite
def t_kiteden(s):
    """A butterfly with little lamps along the edge of its wings, for the evening."""
    for d in (-1, 1):
        for mid, r, a0, k in (((.46, .30), (.50, .36), .55, 0), ((.34, -.24), (.33, .30), -.7, 1)):
            n = 36
            z = -.014 * k
            c, q = math.cos(a0), math.sin(a0)

            def edge(f, x=0.0, y=0.0):
                out = []
                for i in range(n):
                    a = i / n * TAU
                    w = 1 + .045 * math.cos(6 * a)
                    px, py = math.cos(a) * r[0] * w * f + x, math.sin(a) * r[1] * w * f + y
                    out.append((d * (mid[0] + px * c - py * q), mid[1] + px * q + py * c))
                return out

            m = (d * mid[0], mid[1], z)
            rim = edge(1)
            for f, surf, h in ((1, 'y_kink', .002), (.9, 'paper', .005), (.5, 'y_kgold', .008), (.26, 'y_kred', .011)):
                patch(s, m, edge(f), surf, h)
            # Dots along the edge, as real ones have them.
            for i in range(3, n, 6):
                x, y = edge(.76)[i]
                patch(s, (x, y, z), disc(x, y, .026, 10), 'y_kcream', .008)
            s.limb([(x, y, z - .006) for x, y in [*rim, rim[0]]], .009, .009, 'bamboo', 5, 1, 0)
            for i in range(0, n, 6):
                s.ball((*rim[i], z + .02), .032, 'y_klamp', seg=10)
        s.limb([(0, .4, .02), (d * .1, .62, .03), (d * .2, .7, .02)], .008, .005, 'y_kink', 5, 4, 0)
        s.ball((d * .2, .71, .02), .022, 'y_klamp', seg=8)
    s.ball((0, .02, .015), .07, 'y_kink', (.8, 5.6, .55), 16)
    s.ball((0, .42, .02), .075, 'y_kink', (1, 1, .7), 14)
    bridle(s, ((-.45, .3, 0), (.45, .3, 0), (0, -.34, .03)))


@kite
def t_kitetail(s):
    """A piece of ribbon 1 m long, from the origin along -Y."""
    sheet(s, lambda u, v: (.045 * (2 * u - 1), -1 + v, 0), 1, 3, lambda u, v: 'paper')


@kite
def t_kitebow(s):
    """A bow of paper on the tail."""
    for d in (-1, 1):
        patch(s, (d * .06, 0, 0), [(0, -.012), (d * .13, -.06), (d * .13, .06), (0, .012)], 'paper', .003)
    s.ball((0, 0, 0), .02, 'y_kred', seg=8)


@kite
def t_kitespool(s):
    """A reel for the line, held with both hands: its axle runs along X."""
    s.cyl((0, 0, 0), .055, .2, 'rope', 'x', 18, .01)
    for d in (-1, 1):
        s.cyl((d * .11, 0, 0), .098, .022, 'wood', 'x', 22, .006)
        s.cyl((d * .2, 0, 0), .02, .18, 'wood2', 'x', 10, .005)
        s.ball((d * .29, 0, 0), .026, 'wood2', seg=10)
    for i in range(6):
        s.torus((-.075 + i * .03, 0, 0), .056, .007, 'cream', 'x', 18, 5)


@kite
def t_kiterack(s):
    """Where the kites of the festival wait, leaning against a beam: 4.6 m along X, open towards +Z."""
    for d in (-1, 1):
        for z, t in ((.42, -1), (-.42, 1)):
            bamboo(s, (d * 2.2, 0, z), (d * 2.2, 1.62, t * .06), .034, .4, 9)
            s.lathe((d * 2.2, 0, z), [(.09, 0), (.08, .04), (.04, .07), (0, .07)], 'stone2', 10)
        s.torus((d * 2.2, 1.52, 0), .07, .016, 'red', 'x', 12, 5)
        bamboo(s, (d * 2.2, .34, -.34), (d * 2.2, .34, .34), .022, .3, 7)
    bamboo(s, (-2.42, 1.54, 0), (2.42, 1.54, 0), .036, .5, 9)
    bamboo(s, (-2.3, .36, .3), (2.3, .36, .3), .028, .5, 8)
    # A box with reels.
    s.box((2.74, .17, .1), (.5, .3, .4), 'wood', .012)
    s.box((2.74, .325, .1), (.44, .012, .34), 'dark', 0)
    for x, z in ((2.62, .06), (2.84, .16), (2.7, .22)):
        s.cyl((x, .37, z), .05, .14, 'cream', 'x', 14, .008, None, (0, z * 3, .2))
