"""What lives in the sea and comes out of it on a hook. Every fish is one metre long here, its nose towards +Z and its back up,
whatever its kind: the game draws it as long as it is. All of it has the one roughness `SKIN`, by which the shader knows what
bends like a swimming fish (see `SWIM` in apps/web/src/gfx/material.ts)."""
import math
import random

from mathutils import Vector
from mathutils.kdtree import KDTree

from fittings import _euler
from kit import SURF, lin

PI, TAU = math.pi, math.tau
FISHES = {}
SKIN, SQUID = .29, .23
SURF.update({
    # White, so that all colour comes from dyes. `f_foil` is skin that throws the light back like tin.
    'f_skin': ('ffffff', SKIN, .1, 0, 0), 'f_foil': ('ffffff', SKIN, .38, 0, 0), 'f_fin': ('ffffff', SKIN, 0, 0, 0), 'f_pupil': ('0c0b10', SKIN, 0, 0, 0),
    's_skin': ('ffffff', SQUID, .06, 0, 0), 's_foil': ('ffffff', SQUID, .4, 0, 0), 's_pupil': ('0c0b10', SQUID, 0, 0, 0),
})


def model(fn):
    # What belongs to a fish but is drawn by itself has a dot in its name.
    FISHES[fn.__name__.replace('__', '.')] = fn
    return fn


def hue(h):
    return Vector(lin(h))


def mix(a, b, t):
    return a + (b - a) * min(1, max(0, t))


def ease(a, b, x):
    """0 below a, 1 above b, soft in between."""
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def grain(z, a, k=1.0):
    """A little unevenness, the same way every time: -1..1."""
    return math.sin(z * 61 * k + math.cos(a) * 9) * .5 + math.sin(z * 23 * k + a * 7 + 1.3) * .3 + math.sin(a * 13 - z * 37 * k) * .2


def dye(points, colours):
    """What `Shape.dyed` wants: each corner takes the colour of the point it was made from."""
    tree = KDTree(len(points))
    for i, p in enumerate(points):
        tree.insert(p, i)
    tree.balance()
    return lambda p: colours[tree.find(p)[1]]


class Body:
    """The skin of a fish between the tip of its nose and the root of its tail. `rows`, nose first: place along Z, how far it
    reaches up, down and to the side. `lens` above 1 presses it to an edge along back and belly."""

    def __init__(self, s, rows, lens=1.0, surf='f_skin', foil='f_foil'):
        self.s, self.rows, self.lens, self.surf, self.foil = s, rows, lens, surf, foil

    def at(self, z):
        r = self.rows
        if z >= r[0][0]:
            return r[0][1:]
        if z <= r[-1][0]:
            return r[-1][1:]
        i = next(i for i in range(len(r) - 1) if r[i][0] >= z >= r[i + 1][0])
        a, b = r[i], r[i + 1]
        h = b[0] - a[0]
        t = (z - a[0]) / h

        def slope(k, c):
            """How fast a measure changes at row k; none at the ends and at its peaks, so that nothing bulges."""
            if k in (0, len(r) - 1):
                k = max(1, min(len(r) - 1, k + (k == 0)))
                return (r[k][c] - r[k - 1][c]) / (r[k][0] - r[k - 1][0])
            u, v = (r[k][c] - r[k - 1][c]) / (r[k][0] - r[k - 1][0]), (r[k + 1][c] - r[k][c]) / (r[k + 1][0] - r[k][0])
            return 0 if u * v <= 0 else 2 * u * v / (u + v)
        out = []
        for c in (1, 2, 3):
            m, n = slope(i, c) * h, slope(i + 1, c) * h
            out.append(a[c] * (2 * t ** 3 - 3 * t * t + 1) + m * (t ** 3 - 2 * t * t + t) + b[c] * (3 * t * t - 2 * t ** 3) + n * (t ** 3 - t * t))
        return out

    def p(self, z, a, off=0.0):
        """A place on the skin, or `off` outside it. a: 0 on its left side (+X), a quarter turn up the back."""
        up, low, wide = self.at(z)
        c, q = math.cos(a), math.sin(a)
        return Vector(((wide + off) * math.copysign(abs(c) ** self.lens, c), q * ((up if q > 0 else low) + off), z))

    def out(self, z, a):
        """Which way the skin looks there, and which way along it leads to the nose."""
        e = 1e-3
        ahead = (self.p(z + e, a) - self.p(z - e, a)).normalized()
        round_ = (self.p(z, a + e) - self.p(z, a - e)).normalized()
        n = ahead.cross(round_).normalized()
        return (n if n.dot(Vector((math.cos(a), math.sin(a), 0))) > 0 else -n), ahead

    def high(self, z, a):
        """-1 on the belly, 0 along the side, 1 on the back."""
        return math.sin(a)

    def skin(self, colour, n=40, seg=26, foil=None, dense=1.2, gill=None):
        """`colour(z, a, scale)` for every corner; `scale` is 1 and -1 by turns, like scales that overlap. `foil(z, a)`: is it silver there?
        `gill`: the covers behind the head, which lift off towards the back and end in a curve over a dark gap: place, how far they
        reach back, colour of the gap, and from which angle to which."""
        z0, z1 = self.rows[0][0], self.rows[-1][0]
        zs = [z0 + (z1 - z0) * (i / n) ** dense for i in range(n + 1)]
        at = -1
        if gill:
            z, back, gap, (a0, a1), lift = (*gill, *((-.95, .72), .0075)[len(gill) - 3:])
            at = min(range(n), key=lambda i: abs(zs[i] - z))
            zs[at], zs[at + 1] = z, z - .0075
        angles = [(j + .5) / seg * TAU for j in range(seg)]
        rows, colours = [], []
        for i in range(n + 1):
            row = []
            for j, a in enumerate(angles):
                u, off, c = zs[i], 0, None
                if gill:
                    # Both sides alike: the angle as it would be on the left.
                    b = math.atan2(math.sin(a), abs(math.cos(a)))
                    v = 1 - ((2 * b - a0 - a1) / (a1 - a0)) ** 2
                    if v > 0:
                        near = 1 - (at - i) / 7 if i <= at else 1 - (i - at - 1) / 4
                        u -= back * v * max(0, near)
                        k = min(1, v * 3)
                        if i <= at:
                            off = lift * k * max(0, near) ** 2
                        elif i == at + 1:
                            off, c = -.004 * k, mix(colour(u, a, 0), gap, k)
                row.append(self.p(u, a, off))
                colours.append(c or colour(u, a, 1 if (i + j) % 2 else -1))
            rows.append(row)
        points = [p for row in rows for p in row]
        s = self.s
        first = len(s.bm.faces)
        with s.dyed(dye(points, colours)):
            s.loft(rows, self.surf)
        if foil:
            k = s.keys.index(self.foil)
            s.bm.faces.ensure_lookup_table()
            for f in s.bm.faces[first:]:
                c = f.calc_center_median()
                up, low, wide = self.at(c.z)
                if foil(c.z, math.atan2(c.y / max(1e-4, up if c.y > 0 else low), c.x / max(1e-4, wide))):
                    f[s.layer] = k
        return self

    def patch(self, rings, colour, surf=None):
        """Polygons on the skin, each a list of (z, angle, how far out). `colour`: one for all, or one for each corner of every polygon."""
        s = self.s
        polys, points, colours = [], [], []
        for k, ring in enumerate(rings):
            q = [self.p(*c) for c in ring]
            n, _ = self.out(sum(c[0] for c in ring) / len(ring), sum(c[1] for c in ring) / len(ring))
            turn = sum((q[i - 1].cross(q[i]) for i in range(len(q))), Vector())
            polys.append(q if turn.dot(n) > 0 else q[::-1])
            points += q
            colours += [colour] * len(q) if isinstance(colour, Vector) else colour[k]
        with s.dyed(dye(points, colours)):
            s.faces(polys, surf or self.surf)

    def spot(self, z, a, r, colour, n=8, off=.0014, long=1.0, surf=None):
        """A round mark, `r` in metres; on both sides if it does not sit on the back. It bends with the skin."""
        e = 1e-3
        k = max(.012, (self.p(z, a + e) - self.p(z, a - e)).length / (2 * e))
        for b in {a, PI - a}:
            rim = [(z + math.cos(t) * r * long, b + math.sin(t) * r / k, off) for t in (i / n * TAU for i in range(n))]
            self.patch([[rim[i - 1], rim[i], (z, b, off * 1.4)] for i in range(n)], colour, surf)

    def stripe(self, way, w, colour, off=.0016, tail=(.15, .15), surf=None, both=True):
        """A band along places (z, angle), `w` wide in its middle, thinner towards both ends."""
        way = [(p.x, p.y) for p in arc([(z, a, 0) for z, a in way], max(1, round(max(abs(q[0] - p[0]) + abs(q[1] - p[1]) * .06 for p, q in zip(way, way[1:])) / .02)))]
        n = len(way)
        for m in (1, -1) if both else (1,):
            rows = []
            for i, (z, a) in enumerate(way):
                u = i / (n - 1)
                k = min(1, max(tail[0] if u < .5 else tail[1], math.sin(PI * min(1, max(0, u))) * 1.6)) * w / 2
                z0, a0 = way[max(0, i - 1)]
                z1, a1 = way[min(n - 1, i + 1)]
                per = max(.012, (self.p(z, a + .01) - self.p(z, a - .01)).length / .02)
                dz, da = z1 - z0, (a1 - a0) * per
                l = math.hypot(dz, da) or 1
                b = a if m > 0 else PI - a
                rows.append(((z - da / l * k, b + m * dz / l * k / per, off), (z + da / l * k, b - m * dz / l * k / per, off)))
            self.patch([[rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]] for i in range(n - 1)], colour, surf)

    def eye(self, z, a, r, iris, lid, look=0.0, pupil=.6, out=.0, black='f_pupil'):
        """A round eye on both sides in a ring of skin, with the sky in it. `look`: turned forward."""
        s = self.s
        for m in (1, -1):
            b = a if m > 0 else PI - a
            n, ahead = self.out(z, b)
            n = (n + ahead * look).normalized()
            ahead = (ahead - n * ahead.dot(n)).normalized()
            with s.place(self.p(z, b, out - r * .12), _euler(n.cross(ahead), n, ahead)):
                s.tone = tuple(lid)
                s.lathe((0, 0, 0), [(r * 1.34, -r * .25), (r * 1.26, r * .1), (r * 1.08, r * .24), (r * .96, r * .2)], self.surf, 16)
                s.tone = tuple(iris)
                s.lathe((0, 0, 0), [(r, r * .1), (r * .93, r * .32), (r * pupil, r * .5)], self.surf, 16)
                s.tone = 1
                s.lathe((0, 0, 0), [(r * pupil * 1.03, r * .48), (r * pupil * .6, r * .6), (0, r * .65)], black, 14)
                if not s.speck:
                    for x, w in ((.24, .15), (-.2, .07)):
                        q = [(m * r * x + math.cos(t) * r * w, r * .665 - abs(x) * r * .12, r * x + math.sin(t) * r * w) for t in (i / 6 * TAU for i in range(6))]
                        s.faces([q[::-1]], self.surf)


def fin(s, root, rim, base, edge, n=9, thick=.006, cut=.14, side=None, rib=.72, bow=0.0, surf='f_fin', bands=0, rows=3):
    """A membrane over `n` rays. Both ends of the rays run along lines of points, `root` and `rim`. Rays are thicker and darker than what
    is stretched between them (`cut`: how far that stays behind at the rim). `bow` bends it to the side; `bands`: dark bars across it."""
    root, rim = [[Vector(p) for p in line] for line in (root, rim)]

    def along(line, u):
        x = u * (len(line) - 1)
        i = min(int(x), len(line) - 2)
        return line[i].lerp(line[i + 1], x - i)
    if side is None:
        side = (rim[0] - root[0]).cross(rim[-1] - root[-1])
        if side.length < 1e-5:
            side = (rim[len(rim) // 2] - root[0]).cross(root[-1] - root[0])
    side = Vector(side).normalized()
    if s.speck:
        n, cut, rows = max(2, n // 4), cut * .5, 1 if not bow else 2
    cols = n if s.speck else n * 2
    grid = []
    for i in range(cols + 1):
        a, b = along(root, i / cols), along(rim, i / cols)
        web = i % 2 and not s.speck
        if web:
            b = b.lerp(a, cut)
        line = []
        for j in range(rows + 1):
            v = j / rows
            p = a.lerp(b, v) + side * bow * v * v
            t = thick * (1 - v) ** .6 * (.35 if web else 1) + (0 if j == rows else thick * .1)
            c = mix(base, edge, v ** 1.3) * (1 if web or s.speck else rib)
            if bands and math.sin(v * bands * TAU) > .2:
                c = c * .55
            line.append((p, t, c))
        grid.append(line)
    points, colours, polys = [], [], []
    for line in grid:
        for p, t, c in line:
            for d in (1, -1):
                points.append(p + side * t * d)
                colours.append(c)
    for i in range(cols):
        for j in range(rows):
            q = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]
            for d in (1, -1):
                f = [p + side * t * d for p, t, _ in q]
                turn = sum((f[k - 1].cross(f[k]) for k in range(4)), Vector())
                polys.append(f if turn.dot(side) * d > 0 else f[::-1])
    with s.dyed(dye(points, colours)):
        s.faces(polys, surf)


def spines(s, places, r, colour):
    """Hard rays that stand out of a fin: (foot, tip) each."""
    if s.speck:
        return
    s.tone = tuple(colour)
    for a, b in places:
        s.limb([a, Vector(a).lerp(Vector(b), .5), b], r, r * .25, 'f_fin', 5, 1, 0)
    s.tone = 1


def arc(points, n=8):
    """A soft line through a few points."""
    p = [Vector(q) for q in points]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for k in range(n):
            t = k / n
            out.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out + [p[-2]]


def flat(points, x=0.0):
    """Points (z, y) in the middle plane of the fish."""
    return [(x, y, z) for z, y in points]


def finlets(s, b, at, size, colour, up=True):
    """The row of little fins that runs down to the tail of those that never stop swimming."""
    for z in at:
        y = b.p(z, PI / 2 if up else -PI / 2)[1]
        d = 1 if up else -1
        fin(s, flat([(z + size * .5, y - d * .004), (z - size * .1, y - d * .004)]), flat([(z - size * .35, y + d * size * .75), (z - size * .8, y + d * size * .2)]), colour, colour * .8, 1, .003, .1)


SILVER, WHITE, INK = hue('dfe7ea'), hue('fbf8f0'), hue('14151c')


@model
def c_fish_nuc(s):
    """Round scad: slim, blue-green above, silver below, a line of brass between the two."""
    b = Body(s, [(.47, .004, .004, .004), (.455, .018, .02, .014), (.41, .044, .044, .031), (.33, .07, .072, .047), (.2, .088, .093, .056), (.05, .09, .098, .058), (-.1, .078, .084, .05), (-.25, .052, .055, .034), (-.35, .027, .028, .02), (-.41, .016, .016, .014)], 1.05)
    back, blue, brass, low = hue('27677c'), hue('4f9fae'), hue('ecc65c'), hue('eef3f3')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(blue, back, ease(.45, .95, h))
        c = mix(SILVER * 1.02, c, ease(.24, .5, h))
        c = mix(c, brass, math.exp(-((h - .3) / .085) ** 2) * ease(.42, .3, z) * .85)
        c = mix(low, c, ease(-.8, -.2, h))
        return c * (1 + .06 * k * ease(-.6, .2, h) + .05 * grain(z, a))
    b.skin(colour, 40, 26, lambda z, a: math.sin(a) < .34, gill=(.262, .034, hue('47626b')))
    b.spot(.214, .4, .0125, INK, 9)
    b.stripe([(.466, -.35), (.45, -.55), (.425, -.62), (.405, -.6)], .006, hue('4a5a60'), .001)
    b.eye(.385, .28, .0215, hue('f4e6b0'), hue('9fb5b8'))
    # Bony scutes along the rear of the side line.
    b.stripe([(z, .1 * math.sin((.02 - z) * 9)) for z in (.02, -.06, -.14, -.22, -.3, -.37, -.4)], .017, hue('c7d3d4'), .0022, (.2, .7), 'f_foil')
    y = hue('d9b95a')
    fin(s, flat([(.17, .084), (.05, .088)]), flat([(.12, .158), (.085, .128), (.03, .092)]), hue('7f9aa0'), hue('5f7d86'), 6)
    fin(s, flat([(.03, .086), (-.1, .074), (-.3, .036)]), flat([(-.015, .132), (-.12, .092), (-.32, .056)]), hue('8aa39a'), hue('6f8a86'), 12)
    fin(s, flat([(-.05, -.084), (-.16, -.07), (-.3, -.038)]), flat([(-.085, -.122), (-.18, -.088), (-.32, -.056)]), hue('d8dcd2'), hue('b9c2b9'), 10)
    finlets(s, b, (-.335,), .045, y)
    finlets(s, b, (-.335,), .045, y, False)
    fin(s, flat([(-.395, .014), (-.405, 0), (-.395, -.014)]), flat(arc([(-.53, .128), (-.498, .075), (-.458, .018), (-.452, 0), (-.458, -.018), (-.498, -.075), (-.53, -.128)], 3)), y, hue('8a8450'), 10, .006, .05)
    for m in (1, -1):
        at = b.p(.222, -.12 if m > 0 else PI + .12)
        fin(s, [at + Vector((0, .008, 0)), at + Vector((0, -.012, 0))], [at + Vector((m * .024, .004, -.135)), at + Vector((m * .02, -.034, -.05))], hue('cfd5c4'), hue('e4e2c8'), 5, .003, .1)
        fin(s, [(m * .012, -.09, .2), (m * .014, -.09, .175)], [(m * .024, -.112, .125), (m * .02, -.1, .11)], WHITE, WHITE, 3, .003, .1)


@model
def c_fish_hong(s):
    """Red snapper: deep in the body, hard rays along the back, rose red that runs out into white."""
    b = Body(s, [(.47, .006, .006, .006), (.452, .036, .03, .022), (.39, .088, .068, .043), (.29, .144, .104, .062), (.16, .183, .13, .075), (0, .184, .134, .074), (-.15, .15, .112, .06), (-.28, .088, .07, .038), (-.36, .052, .046, .024), (-.41, .043, .04, .018)], 1.12)
    back, side, rose, gold = hue('a3252a'), hue('df4a45'), hue('f7b3a4'), hue('ffcf8a')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(side, back, ease(.35, 1, h))
        c = mix(rose, c, ease(-.75, .15, h))
        c = mix(WHITE, c, ease(-1.05, -.6, h))
        # Rows of scales, each with a brighter middle, on slanting lines.
        on = ease(.33, .22, z) * ease(-.42, -.3, z) * ease(-.95, -.4, h)
        c = mix(c, gold, .13 * on * (.5 + .5 * math.sin(a * 21 + z * 9)))
        return c * (1 + .13 * k * on + .05 * grain(z, a))
    b.skin(colour, 44, 32, gill=(.232, .042, hue('6d1219'), (-1.0, .66)))
    b.stripe([(.462, -.2), (.44, -.5), (.41, -.62), (.385, -.6)], .008, hue('6d1a20'), .001)
    b.eye(.36, .5, .0265, hue('ff9a45'), hue('c23c3a'))
    b.stripe([(.2, .62), (.1, .58), (-.05, .5), (-.2, .36), (-.32, .16), (-.4, .04)], .0045, hue('8f2228'), .0012, (1, 1))
    red, pale = hue('c5303a'), hue('ef7a63')
    tips = [(.15, .262), (.115, .285), (.075, .29), (.03, .284), (-.02, .272), (-.065, .256)]
    foot = [(.18, .172), (.14, .176), (.095, .178), (.05, .178), (0, .176), (-.05, .168)]
    fin(s, flat(foot), flat(tips), red, pale, 9, .007, .36)
    spines(s, [((0, y, z), (0, v + .012, u - .004)) for (z, y), (u, v) in zip(foot, tips)], .0042, hue('8f2630'))
    fin(s, flat([(-.05, .166), (-.15, .142), (-.28, .084)]), flat(arc([(-.09, .258), (-.19, .236), (-.29, .172), (-.33, .108)], 3)), red, pale, 9, .006, .08)
    fin(s, flat([(-.1, -.12), (-.18, -.098), (-.27, -.07)]), flat(arc([(-.16, -.212), (-.24, -.19), (-.3, -.13)], 3)), red, pale, 7, .006, .1)
    fin(s, flat([(-.4, .04), (-.41, 0), (-.4, -.037)]), flat(arc([(-.53, .148), (-.5, .08), (-.485, 0), (-.5, -.078), (-.53, -.142)], 3)), red, hue('a3303a'), 11, .009, .07)
    for m in (1, -1):
        at = b.p(.2, -.32 if m > 0 else PI + .32)
        fin(s, [at + Vector((0, .018, 0)), at + Vector((0, -.018, 0))], [at + Vector((m * .045, .012, -.17)), at + Vector((m * .05, -.045, -.12)), at + Vector((m * .034, -.056, -.05))], pale, hue('ffc0a8'), 7, .004, .1)
        fin(s, [(m * .022, -.122, .17), (m * .026, -.124, .13)], [(m * .05, -.22, .08), (m * .044, -.185, .03)], red, pale, 5, .005, .14)


def bars(b, n, z0, z1, w, colour, seed=3, reach=(-.62, .72)):
    """Wavy bars across the side, no two alike."""
    rnd = random.Random(seed)
    for i in range(n):
        z = z0 + (z1 - z0) * i / (n - 1) + rnd.uniform(-.004, .004)
        lo, hi = reach[0] + rnd.uniform(-.1, .28), reach[1] + rnd.uniform(-.08, .1)
        turn = rnd.uniform(0, 6)
        b.stripe([(z + .0065 * math.sin(k * 1.35 + turn) - .012 * k / 5, hi + (lo - hi) * k / 5) for k in range(6)], w * rnd.uniform(.75, 1.15), colour, .0014, (.55, .12))


@model
def c_fish_thu(s):
    """Spanish mackerel: an arrow with teeth, dark bars all along its silver sides."""
    b = Body(s, [(.47, .003, .004, .003), (.445, .017, .018, .012), (.37, .045, .046, .028), (.25, .073, .077, .042), (.08, .086, .094, .049), (-.08, .078, .084, .044), (-.22, .052, .056, .032), (-.33, .024, .026, .02), (-.4, .012, .012, .014), (-.425, .011, .011, .012)], 1.08)
    back, steel, low = hue('1d4557'), hue('6f9dab'), hue('f4f7f6')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(steel, back, ease(.45, .92, h))
        c = mix(SILVER, c, ease(.18, .62, h))
        c = mix(low, c, ease(-.9, -.3, h))
        return c * (1 + .035 * k + .05 * grain(z, a))
    b.skin(colour, 40, 26, lambda z, a: math.sin(a) < .4, gill=(.246, .034, hue('2d4450')))
    bars(b, 17, .19, -.34, .0135, hue('37505f'))
    b.stripe([(.462, -.3), (.43, -.42), (.395, -.4), (.365, -.32)], .008, hue('22343c'), .001)
    b.eye(.345, .3, .0165, hue('f1ead0'), hue('8aa2aa'))
    if not s.speck:
        s.tone = 1
        for m in (1, -1):
            for i in range(7):
                q = b.p(.452 - i * .011, -.34 if m > 0 else PI + .34, .0015)
                s.limb([q + Vector((0, .002, 0)), q + Vector((0, -.0085, 0))], .0034, .0006, 'f_fin', 4, 1, 0)
    dark, grey = hue('22333d'), hue('56707c')
    fin(s, flat([(.2, .08), (.1, .085), (-.03, .08)]), flat([(.18, .142), (.08, .112), (-.035, .088)]), dark, hue('2f4550'), 9, .005, .3)
    fin(s, flat([(-.04, .078), (-.13, .068)]), flat([(-.13, .158), (-.105, .092), (-.15, .072)]), grey, dark, 6, .005, .06)
    fin(s, flat([(-.05, -.084), (-.14, -.072)]), flat([(-.145, -.162), (-.115, -.098), (-.16, -.076)]), hue('b7c4c6'), grey, 6, .005, .06)
    finlets(s, b, [-.165 - i * .029 for i in range(8)], .036, grey)
    finlets(s, b, [-.175 - i * .029 for i in range(8)], .036, hue('a9b8ba'), False)
    fin(s, flat([(-.405, .013), (-.42, 0), (-.405, -.013)]), flat(arc([(-.53, .17), (-.478, .095), (-.442, .022), (-.437, 0), (-.442, -.022), (-.478, -.095), (-.53, -.17)], 3)), dark, hue('3b525e'), 10, .008, .03)
    for m in (1, -1):
        # Keels that cut the water beside the root of the tail.
        s.tone = tuple(steel)
        s.faces([[(m * .012, .004, -.33), (m * .031, 0, -.385), (m * .012, 0, -.43)][::m], [(m * .012, -.004, -.33), (m * .012, 0, -.43), (m * .031, 0, -.385)][::m]], 'f_skin')
        s.tone = 1
        at = b.p(.215, .05 if m > 0 else PI - .05)
        fin(s, [at + Vector((0, .01, 0)), at + Vector((0, -.012, 0))], [at + Vector((m * .03, .012, -.13)), at + Vector((m * .024, -.03, -.045))], grey, dark, 5, .004, .05)
        fin(s, [(m * .012, -.082, .2), (m * .014, -.084, .18)], [(m * .024, -.104, .14), (m * .02, -.096, .125)], WHITE, grey, 3, .003, .1)


@model
def c_fish_ngu(s):
    """Tuna: hard as a barrel and made for speed, fins like sickles, yellow finlets."""
    b = Body(s, [(.47, .005, .006, .005), (.445, .036, .034, .026), (.37, .08, .08, .06), (.25, .121, .12, .09), (.1, .136, .14, .102), (-.06, .122, .125, .09), (-.2, .082, .085, .061), (-.31, .036, .038, .03), (-.385, .014, .015, .019), (-.425, .012, .012, .015)])
    back, sheen, side, low = hue('10244a'), hue('2f6fb8'), hue('b9c9d2'), hue('f1f5f6')

    def colour(z, a, k):
        h = math.sin(a)
        # Light lines and dots cross the belly, and leave it when the fish dies.
        c = mix(low, side, ease(-.95, .1, h))
        lines = (.5 + .5 * math.sin(z * 88 + math.sin(a * 5) * .5)) * ease(.15, -.1, h) * ease(-.95, -.5, h) * ease(.2, .05, z)
        c = mix(c, hue('8fa6b4'), .5 * lines)
        edge = .3 - .3 * ease(-.05, .3, z) * 0 - .12 * ease(.2, .42, z)
        c = mix(c, sheen, ease(edge - .1, edge + .06, h))
        c = mix(c, back, ease(edge + .06, edge + .26, h))
        # The corselet: scales as hard as mail behind the head.
        mail = ease(.3, .22, z) * ease(.02, .12, z) * ease(-.5, .1, h)
        return c * (1 + .12 * k * mail + .02 * k + .04 * grain(z, a))
    b.skin(colour, 44, 32, lambda z, a: math.sin(a) < .3, gill=(.266, .04, hue('1b3150'), (-1.0, .85), .009))
    b.stripe([(.462, -.25), (.43, -.42), (.4, -.45), (.372, -.4)], .009, hue('26333f'), .001)
    b.eye(.36, .22, .0215, hue('f2efe0'), hue('6f8aa2'))
    b.stripe([(.24, .42), (.16, .62), (.02, .52), (-.15, .38), (-.3, .2), (-.39, .05)], .004, hue('0b1a36'), .0012, (1, 1))
    y, gold, navy = hue('ffc72e'), hue('f0a51e'), hue('1a2f58')
    fin(s, flat([(.2, .124), (.1, .132), (0, .126)]), flat([(.15, .225), (.07, .168), (-.01, .138)]), navy, hue('3a5384'), 8, .007, .26)
    fin(s, flat([(-.02, .122), (-.1, .108)]), flat(arc([(-.215, .3), (-.13, .175), (-.125, .118)], 3)), gold, y, 6, .007, .02)
    fin(s, flat([(-.05, -.122), (-.13, -.104)]), flat(arc([(-.235, -.3), (-.155, -.175), (-.15, -.112)], 3)), gold, y, 6, .007, .02)
    finlets(s, b, [-.155 - i * .0285 for i in range(8)], .043, y)
    finlets(s, b, [-.17 - i * .0285 for i in range(7)], .043, y, False)
    fin(s, flat([(-.4, .014), (-.425, 0), (-.4, -.014)]), flat(arc([(-.53, .225), (-.482, .15), (-.452, .05), (-.44, 0), (-.452, -.05), (-.482, -.15), (-.53, -.225)], 3)), navy, hue('2b4270'), 10, .01, .02)
    for m in (1, -1):
        s.tone = tuple(navy)
        s.faces([[(m * .016, .006, -.31), (m * .045, 0, -.375), (m * .014, 0, -.43)][::m], [(m * .016, -.006, -.31), (m * .014, 0, -.43), (m * .045, 0, -.375)][::m]], 'f_skin')
        s.tone = 1
        at = b.p(.21, .12 if m > 0 else PI - .12)
        fin(s, [at + Vector((0, .014, .004)), at + Vector((0, -.012, -.012))], [at + Vector((m * .06, -.03, -.25)), at + Vector((m * .04, -.035, -.09))], navy, hue('2e4674'), 5, .006, .02)
        fin(s, [(m * .024, -.128, .2), (m * .028, -.13, .17)], [(m * .046, -.176, .1), (m * .036, -.15, .1)], hue('c9b36a'), y, 4, .005, .08)


@model
def c_fish_mu(s):
    """Grouper: thick lips, a mouth like a cellar door, saddles and spots like the rock it sits in."""
    b = Body(s, [(.47, .014, .03, .024), (.452, .042, .056, .05), (.38, .088, .098, .08), (.26, .136, .14, .1), (.11, .163, .154, .108), (-.05, .152, .14, .096), (-.2, .114, .108, .07), (-.31, .076, .073, .044), (-.4, .06, .057, .027)], .95)
    brown, dark, pale, sand = hue('86603a'), hue('4a3222'), hue('d9b988'), hue('efdcb8')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(sand, brown, ease(-1, -.2, h))
        saddle = max(math.exp(-((z - q) / .04) ** 2) for q in (.33, .13, -.06, -.23, -.37)) * ease(-.45, .35, h + .25 * math.sin(z * 40))
        c = mix(c, dark, .82 * saddle)
        c = mix(c, pale, .35 * ease(.25, .8, grain(z, a, .8)) * ease(-.8, 0, h))
        return c * (1 + .07 * k * ease(.3, .2, z) + .06 * grain(z, a, 2))
    b.skin(colour, 42, 32, gill=(.21, .05, hue('241512'), (-1.05, .84), .011))
    rnd = random.Random(5)
    if not s.speck:
        for i in range(38):
            z, a = rnd.uniform(-.36, .38), rnd.uniform(-.75, 1.35)
            b.spot(z, a, rnd.uniform(.0055, .0105), hue(rnd.choice(('c8622e', 'd98a48', 'b04f28'))), 7, .0014 + (.011 if .17 < z < .27 and a < .8 else 0))
    # Lips: a thick roll round the mouth, the lower jaw in front.
    s.tone = tuple(hue('a87850'))
    top, low = [], []
    for i in range(9):
        u = (i / 8 - .5) * 2
        z = .478 - .088 * abs(u) ** 1.7
        w = b.at(z)[2] * .93 + .004
        top.append((math.copysign(w * min(1, abs(u) * 1.6) ** .8, u), .004 - .036 * abs(u) ** 1.5, z))
        low.append((math.copysign(w * min(1, abs(u) * 1.6) ** .8, u), -.024 - .024 * abs(u) ** 1.3, z + .008 * (1 - abs(u))))
    for line, r in ((top, .0135), (low, .0165)):
        for half in (line[4:], line[4::-1]):
            s.limb(half, r, r * .55, 'f_skin', 8, 2, 0)
            s.ball(half[-1], r * .55, 'f_skin', (1, 1, 1), 8)
    s.tone = tuple(hue('2a1614'))
    s.limb([(x * .985, (y + v) / 2, z - .002) for (x, y, z), (_, v, _) in zip(top, low)], .008, .008, 'f_skin', 5, 2, 0)
    s.tone = 1
    b.eye(.352, .82, .025, hue('e39a3e'), hue('6d4c30'), .15)
    base, rim = hue('5a3d28'), hue('b98a55')
    foot = [(.2, .146), (.15, .155), (.1, .16), (.05, .16), (0, .156), (-.04, .15)]
    tips = [(.165, .21), (.12, .23), (.07, .238), (.02, .236), (-.03, .23), (-.07, .222)]
    fin(s, flat(foot), flat(tips), base, rim, 9, .009, .34, bands=1.5)
    spines(s, [((0, y, z), (0, v + .01, u - .003)) for (z, y), (u, v) in zip(foot, tips)], .0055, rim)
    fin(s, flat([(-.04, .148), (-.15, .13), (-.29, .08)]), flat(arc([(-.07, .235), (-.19, .24), (-.3, .19), (-.34, .11)], 3)), base, rim, 9, .008, .07, bands=2)
    fin(s, flat([(-.1, -.128), (-.18, -.112), (-.28, -.078)]), flat(arc([(-.13, -.205), (-.23, -.212), (-.32, -.15), (-.32, -.1)], 3)), base, rim, 7, .008, .07, bands=2)
    fin(s, flat([(-.385, .056), (-.4, 0), (-.385, -.053)]), flat(arc([(-.46, .125), (-.512, .08), (-.53, 0), (-.512, -.078), (-.46, -.12)], 3)), base, rim, 11, .011, .05, bands=2.5)
    for m in (1, -1):
        at = b.p(.18, -.38 if m > 0 else PI + .38)
        fin(s, [at + Vector((0, .034, 0)), at + Vector((0, -.03, 0))], arc([at + Vector((m * .05, .05, -.09)), at + Vector((m * .075, .0, -.15)), at + Vector((m * .07, -.05, -.12)), at + Vector((m * .035, -.06, -.05))], 3), hue('8a5f3c'), hue('d09a5c'), 9, .006, .05, bands=2.5)
        fin(s, [(m * .04, -.142, .18), (m * .046, -.144, .14)], arc([(m * .075, -.21, .1), (m * .07, -.19, .05), (m * .055, -.155, .06)], 2), base, rim, 5, .007, .1)


def puffer(s, b, colour, beak, eye):
    """What a puffer has whether it is angry or not: the beak, the eyes and its small fins."""
    s.tone = 1
    z, y, r = beak
    for d in (1, -1):
        s.tone = tuple(hue('fff6dc'))
        s.loft([[(math.cos(t) * r * q, y + d * (.002 + math.sin(t) * r * .72 * q), z + o) for t in (i / 6 * PI for i in range(7))] + [(0, y + d * .002, z + o)] for q, o in ((1, -.01), (.96, .008), (.6, .017))], 'f_skin')
    s.tone = 1
    b.eye(*eye, hue('f7d35c'), hue('8a6c34'), .1, .55)


NOC_BACK, NOC_DARK, NOC_LOW = hue('b98f3a'), hue('4a3318'), hue('fbf6e6')


def noc_tint(z, a, k):
    h = math.sin(a)
    c = mix(NOC_LOW, NOC_BACK, ease(-.12, .22, h + .06 * math.sin(z * 30)))
    c = mix(c, hue('e8c65c'), .6 * math.exp(-((h - .06) / .1) ** 2))
    return c * (1 + .07 * grain(z, a, 1.4) + .03 * k)


def noc_spots(b, z, seed=9, n=26, r=(.012, .021), off=.0016, apart=.046):
    rnd = random.Random(seed)
    placed = []
    while len(placed) < n:
        at = (rnd.uniform(*z), rnd.uniform(.25, PI / 2))
        q = b.p(*at)
        if all((q - p).length > apart for p in placed):
            placed.append(q)
            b.spot(*at, rnd.uniform(*r), NOC_DARK, 7, off)


@model
def c_fish_noc(s):
    """Puffer, in a good mood."""
    b = Body(s, [(.462, .024, .024, .028), (.445, .044, .046, .05), (.37, .083, .096, .09), (.25, .114, .14, .124), (.1, .12, .152, .131), (-.06, .105, .126, .11), (-.2, .07, .08, .07), (-.31, .041, .043, .037), (-.4, .03, .03, .02)], .92)
    b.skin(noc_tint, 34, 28)
    noc_spots(b, (-.34, .33))
    puffer(s, b, noc_tint, (.462, 0, .026), (.35, .72, .031))
    gold, pale = hue('d9a93c'), hue('f5dc8c')
    fin(s, flat([(-.17, .078), (-.25, .054)]), flat(arc([(-.215, .165), (-.275, .16), (-.31, .09)], 3)), gold, pale, 6, .006, .06)
    fin(s, flat([(-.18, -.084), (-.26, -.056)]), flat(arc([(-.225, -.155), (-.285, -.148), (-.315, -.085)], 3)), gold, pale, 6, .006, .06)
    fin(s, flat([(-.39, .028), (-.4, 0), (-.39, -.028)]), flat(arc([(-.51, .072), (-.53, .03), (-.53, -.03), (-.51, -.072)], 3)), gold, hue('7a5320'), 8, .008, .05)
    for m in (1, -1):
        at = b.p(.13, .02 if m > 0 else PI - .02)
        fin(s, [at + Vector((-m * .004, .034, .008)), at + Vector((-m * .004, -.034, .002))], arc([at + Vector((m * .05, .062, -.05)), at + Vector((m * .075, .02, -.09)), at + Vector((m * .07, -.035, -.085)), at + Vector((m * .04, -.062, -.05))], 3), gold, pale, 8, .005, .05)


@model
def f_noc_puff(s):
    """Puffer, in a bad one: a ball of water with a face, all its spines on end."""
    b = Body(s, [(.462, .024, .024, .028), (.445, .05, .052, .056), (.4, .13, .14, .145), (.3, .27, .29, .29), (.15, .355, .375, .372), (0, .372, .392, .385), (-.14, .315, .33, .32), (-.24, .19, .2, .185), (-.31, .075, .08, .068), (-.4, .032, .032, .022)], .97)
    b.skin(noc_tint, 34, 34, dense=1.0)
    noc_spots(b, (-.2, .32), 9, 22, (.022, .038), .002, .095)
    puffer(s, b, noc_tint, (.462, 0, .026), (.375, .75, .031))
    # Spines, spread as evenly as seeds in a sunflower.
    n = 150 if not s.speck else 60
    for i in range(n):
        y = 1 - 2 * (i + .5) / n
        t = i * 2.39996
        r = math.sqrt(1 - y * y)
        d = Vector((math.cos(t) * r, math.sin(t) * r, y))
        z = .02 + d.z * .33
        if z > .37 or z < -.25:
            continue
        a = math.atan2(d.y, d.x)
        o, ahead = b.out(z, a)
        at = b.p(z, a, -.004)
        way = (o - ahead * .25).normalized()
        g = way.cross(ahead).normalized() * .0085
        u = way.cross(g).normalized() * .0085
        tip = at + way * .062
        foot = [at + g, at - g * .5 + u * .87, at - g * .5 - u * .87]
        c = noc_tint(z, a, 0)
        with s.dyed(dye([*foot, tip], [c * .8] * 3 + [hue('fffbea')])):
            s.faces([[foot[j], foot[(j + 1) % 3], tip] if (foot[(j + 1) % 3] - foot[j]).cross(tip - foot[j]).dot(foot[j] - foot[(j + 2) % 3]) > 0 else [foot[(j + 1) % 3], foot[j], tip] for j in range(3)], 'f_skin')
    gold, pale = hue('d9a93c'), hue('f5dc8c')
    fin(s, flat([(-.2, .25), (-.26, .16)]), flat(arc([(-.27, .31), (-.33, .25), (-.33, .15)], 3)), gold, pale, 6, .006, .06)
    fin(s, flat([(-.2, -.26), (-.26, -.17)]), flat(arc([(-.27, -.31), (-.33, -.25), (-.33, -.15)], 3)), gold, pale, 6, .006, .06)
    fin(s, flat([(-.39, .03), (-.4, 0), (-.39, -.03)]), flat(arc([(-.51, .076), (-.53, .03), (-.53, -.03), (-.51, -.076)], 3)), gold, hue('7a5320'), 8, .008, .05)
    for m in (1, -1):
        at = b.p(.1, .02 if m > 0 else PI - .02)
        fin(s, [at + Vector((-m * .01, .034, .008)), at + Vector((-m * .01, -.034, .002))], arc([at + Vector((m * .06, .062, -.03)), at + Vector((m * .09, .02, -.05)), at + Vector((m * .085, -.035, -.05)), at + Vector((m * .05, -.062, -.03))], 3), gold, pale, 8, .005, .05)


@model
def c_fish_muc(s):
    """Reef squid: a glassy mantle with a fin all round it, freckles that come and go, and ten arms."""
    b = Body(s, [(.115, .084, .084, .09), (.09, .092, .09, .1), (0, .099, .094, .107), (-.15, .096, .09, .102), (-.3, .072, .066, .078), (-.41, .036, .033, .04), (-.48, .01, .01, .011), (-.495, .003, .003, .003)], 1, 's_skin', 's_foil')
    milk, rust, rose, sea = hue('f3dccd'), hue('b4553a'), hue('e3a58c'), hue('9fd8c8')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(milk, rose, .75 * ease(-.1, .9, h))
        c = mix(c, sea, .3 * ease(.3, .7, abs(math.sin(z * 9 + 1))) * ease(.1, .6, h))
        return c * (1 + .06 * grain(z, a))
    b.skin(colour, 30, 26)
    rnd = random.Random(4)
    if not s.speck:
        for i in range(54):
            z, a = rnd.uniform(-.42, .08), rnd.uniform(.12, PI / 2)
            b.spot(z, a, rnd.uniform(.0035, .0095), mix(rust, rose, rnd.uniform(0, .75)), 7)
    # The rim of the mantle, and the head that sits loose in it.
    s.tone = tuple(rose * .9)
    s.torus((0, 0, .112), .087, .0065, 's_skin', 'z', 22, 6)
    s.tone = 1
    head = Body(s, [(.225, .04, .042, .046), (.2, .054, .055, .062), (.16, .06, .06, .07), (.12, .055, .055, .062), (.08, .05, .05, .055)], 1, 's_skin', 's_foil')
    head.skin(lambda z, a, k: colour(z, a, k) * .95, 8, 18)
    if not s.speck:
        for i in range(12):
            head.spot(rnd.uniform(.13, .21), rnd.uniform(.5, PI / 2), rnd.uniform(.004, .008), rust, 6)
    # Eyes with a silver ring and a pupil like a wave.
    head.eye(.17, .04, .03, hue('cfe9df'), hue('7fc4b4'), .12, .5, .002, 's_pupil')
    fan, clear = hue('eebfa8'), hue('fdf0e6')
    for m in (1, -1):
        way = [.075, 0, -.1, -.2, -.3, -.39, -.46]
        fin(s, [b.p(z, .12 if m > 0 else PI - .12, -.003) for z in way], [(m * x, .012, z) for x, z in ((.135, .07), (.205, -.02), (.232, -.12), (.22, -.23), (.175, -.34), (.105, -.43), (.03, -.485))], fan, clear, 13, .007, .03, (0, 1, 0), .84, surf='s_skin', rows=3)
    # Eight arms in a crown, two long ones with clubs.
    for i in range(8):
        t = (i + .5) / 8 * TAU
        c, q = math.cos(t), math.sin(t)
        l = .2 + .03 * math.sin(i * 2.4)
        w = .05 + .035 * abs(math.sin(i * 1.7 + 1))
        way = [(c * .034, q * .03, .21), (c * (.034 + w * .5), q * (.03 + w * .4) - .004, .21 + l * .35), (c * (.03 + w * .8), q * (.026 + w * .6) - .012, .21 + l * .7), (c * (.02 + w * .5), q * (.018 + w * .4) - .03 * (1 + .4 * math.sin(i)), .21 + l)]
        s.tone = tuple(mix(rose, rust, .25 if q > 0 else 0))
        s.limb(way, .0125, .0028, 's_skin', 6, 4, .04)
        if not s.speck:
            s.tone = tuple(hue('fff7ef'))
            for k in range(1, 6):
                u = k / 6 * 2.99
                j = int(u)
                p = Vector(way[j]).lerp(Vector(way[j + 1]), u - j)
                r = .0105 * (1 - k / 7.3)
                o = Vector((-c, -q, 0)) * r
                s.limb([p + o * .7, p + o * 1.25], .0042 * (1 - k / 10), .003 * (1 - k / 10), 's_skin', 5, 1, 0)
    for m in (1, -1):
        s.tone = tuple(milk)
        s.limb([(m * .02, -.012, .21), (m * .06, -.03, .29), (m * .045, -.045, .37), (m * .06, -.03, .435)], .0062, .005, 's_skin', 6, 5, 0)
        s.limb([(m * .06, -.03, .43), (m * .068, -.02, .455), (m * .062, -.008, .47)], .0115, .003, 's_skin', 6, 3, 0)
    s.tone = 1


@model
def c_fish_duoi(s):
    """Electric ray: a warm sandy pancake with five eyes painted on it, and two muscles that are a battery."""
    b = Body(s, [(.44, .012, .01, .12), (.43, .02, .016, .19), (.38, .034, .026, .262), (.28, .05, .032, .305), (.16, .06, .034, .312), (.04, .06, .034, .27), (-.05, .055, .032, .19), (-.12, .046, .028, .1), (-.2, .038, .024, .056), (-.31, .026, .018, .034), (-.42, .016, .014, .019)], .8)
    sand, dark, low = hue('b57f4c'), hue('75492a'), hue('fbf2e4')

    def colour(z, a, k):
        h = math.sin(a)
        x = abs(math.cos(a))
        c = mix(sand, dark, .55 * ease(.2, .9, grain(z, a * .6, .7) * .5 + .5) * (1 - .5 * x))
        c = mix(c, hue('d9a56c'), .7 * ease(.86, .99, x))
        c = mix(low, c, ease(-.16, .02, h))
        return c * (1 + .05 * grain(z, a, 2.1))
    b.skin(colour, 36, 34, dense=1.05)
    # Eyes that are not eyes: they look back at whoever hunts from above.
    for z, a in ((.33, 1.02), (.14, .98), (.25, PI / 2)):
        for r, c, n, off in ((.036, 'e7c98f', 12, .0014), (.0275, '2a1a14', 12, .0022), (.018, '2f7fd0', 10, .003), (.008, '9fe0ff', 8, .0038)):
            b.spot(z, a, r, hue(c), n, off)
    # Over the two batteries the skin shows their cells.
    if not s.speck:
        for i in range(-2, 3):
            for j in range(-3, 4):
                z, a = .215 + j * .027 + (i % 2) * .0135, .66 + i * .072
                if (i / 2.6) ** 2 + (j / 3.6) ** 2 < 1:
                    b.spot(z, a, .0092, hue('9c6a3c'), 6, .0012)
    b.eye(.375, 1.3, .0125, hue('f2cf7a'), dark, .2, .6, .004)
    for m in (1, -1):
        s.tone = tuple(hue('2a1a14'))
        s.ball(b.p(.345, 1.27 if m > 0 else PI - 1.27, -.002), .0085, 'f_skin', (1, .5, 1), 8)
    s.tone = 1
    f0, f1 = hue('a06c40'), hue('d9a96f')
    for z, h in ((-.2, .085), (-.3, .07)):
        y = b.p(z, PI / 2)[1]
        fin(s, flat([(z + .03, y - .004), (z - .03, y - .01)]), flat(arc([(z - .01, y + h), (z - .05, y + h * .9), (z - .06, y + h * .25)], 3)), f0, f1, 5, .007, .05)
    fin(s, flat([(-.4, .016), (-.415, 0), (-.4, -.014)]), flat(arc([(-.5, .1), (-.53, .055), (-.53, -.02), (-.505, -.07), (-.45, -.075)], 3)), f0, f1, 8, .008, .05)
    for m in (1, -1):
        fin(s, [(m * .14, .0, -.04), (m * .07, .002, -.135)], arc([(m * .185, -.006, -.1), (m * .165, -.01, -.165), (m * .1, -.008, -.2), (m * .055, -.004, -.18)], 3), f0, f1, 7, .009, .04, (0, 1, 0))


@model
def c_fish_den(s):
    """Lantern fish: all mouth, with a rod of its own growing out of its forehead. The lamp is `.lamp`."""
    b = Body(s, [(.42, .05, .09, .075), (.405, .09, .125, .11), (.34, .145, .168, .15), (.24, .182, .195, .175), (.1, .19, .19, .172), (-.04, .165, .16, .142), (-.17, .112, .112, .09), (-.27, .07, .07, .052), (-.35, .05, .05, .032), (-.4, .045, .045, .024)], .97)
    night, plum, low = hue('332a44'), hue('5d4668'), hue('8b6d7e')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(plum, night, ease(0, .9, h))
        c = mix(low, c, ease(-1, -.35, h))
        c = mix(c, hue('241c33'), .5 * ease(.1, .8, grain(z, a, .9)))
        return c * (1 + .1 * grain(z, a, 2.3))
    b.skin(colour, 36, 30, dense=1.05)
    # The mouth runs round its whole front and up at both ends, so that it always seems to laugh.
    n = 21

    def lip(u, y, off):
        """On the skin, `u` of the way from the middle of the mouth to its left (1) or right (-1) corner, at the height y."""
        t = abs(u)
        z = .421 - .175 * max(0, (t - .3) / .7) ** 1.35
        top, low, wide = b.at(z)
        a = math.asin(max(-1, min(1, y / (top if y > 0 else low))))
        x = b.p(z, a, off).x * (t / .3 if t < .3 else 1)
        return Vector((math.copysign(x, u), y, z + off * max(0, 1 - t)))
    us = [(i / (n - 1) - .5) * 2 for i in range(n)]
    high, deep = lambda t: .004 + .066 * t ** 1.6, lambda t: -.082 + .152 * t ** 2.0  # noqa: E731
    up, down = [lip(u, high(abs(u)), .004) for u in us], [lip(u, deep(abs(u)), .009) for u in us]
    mid = [lip(u, (high(abs(u)) + deep(abs(u))) / 2, .003) for u in us]
    polys = [[r[i], r[i + 1], q[i + 1], q[i]] for r, q in ((down, mid), (mid, up)) for i in range(n - 1)]
    s.tone = tuple(hue('1a0a14'))
    s.faces([q if (q[1] - q[0]).cross(q[2] - q[0]).dot(q[0] - Vector((0, 0, .1))) > 0 else q[::-1] for q in polys if (q[0] - q[3]).length > 1e-4 or (q[1] - q[2]).length > 1e-4], 'f_skin')
    s.tone = tuple(hue('745672'))
    s.limb(up, .0095, .0095, 'f_skin', 7, 1, 0)
    s.limb(down, .013, .013, 'f_skin', 7, 1, 0)
    s.tone = tuple(hue('f7f0d8'))
    for i in range(1, n - 1):
        for line, d, l in ((up, -1, .036), (down, 1, .044)):
            if i % 2 == (d > 0) and (not s.speck or i % 4 < 2):
                gap = (up[i] - down[i]).length
                q = min(gap * .72, l * (.62 + .38 * math.sin(i * 2.3 + d)))
                out = Vector((line[i].x, 0, line[i].z - .1)).normalized() * .006
                s.limb([line[i] + out, line[i] + out * 1.6 + Vector((0, d * q * .6, 0)), line[i] + out * .8 + Vector((0, d * q, 0))], .0058, .001, 'f_skin', 5, 1, 0)
    s.tone = 1
    b.eye(.335, .74, .026, hue('8fe6d8'), hue('4a3a58'), .35, .5, .004)
    # Warts and little skin tags.
    rnd = random.Random(2)
    if not s.speck:
        for i in range(34):
            z, a = rnd.uniform(-.3, .28), rnd.uniform(-1.1, 1.4)
            for q in (a, PI - a):
                o, ahead = b.out(z, q)
                with s.place(b.p(z, q, -.001), _euler(o.cross(ahead), o, ahead)):
                    s.tone = tuple(plum * rnd.uniform(1.05, 1.5))
                    r = rnd.uniform(.004, .009)
                    s.lathe((0, 0, 0), [(r, 0), (r * .7, r * .7), (0, r)], 'f_skin', 6)
    # The rod: the first ray of its back fin.
    s.tone = tuple(plum)
    s.limb([(0, .165, .27), (0, .25, .32), (0, .305, .42), (0, .29, .5), (0, .262, .52)], .0085, .0034, 'f_skin', 6, 5, 0)
    s.tone = 1
    f0, f1 = hue('4a3758'), hue('8d6a92')
    fin(s, flat([(-.1, .13), (-.24, .078)]), flat(arc([(-.14, .225), (-.23, .215), (-.3, .13)], 3)), f0, f1, 7, .008, .28)
    fin(s, flat([(-.14, -.118), (-.26, -.07)]), flat(arc([(-.18, -.195), (-.25, -.18), (-.31, -.11)], 3)), f0, f1, 6, .008, .28)
    fin(s, flat([(-.385, .044), (-.4, 0), (-.385, -.044)]), flat(arc([(-.5, .115), (-.53, .05), (-.53, -.05), (-.5, -.115)], 3)), f0, f1, 9, .01, .16)
    for m in (1, -1):
        at = b.p(.04, -.15 if m > 0 else PI + .15)
        fin(s, [at + Vector((-m * .006, .03, 0)), at + Vector((-m * .006, -.03, 0))], arc([at + Vector((m * .055, .05, -.06)), at + Vector((m * .08, 0, -.09)), at + Vector((m * .06, -.05, -.06))], 3), f0, f1, 7, .006, .2)


@model
def c_fish_den__lamp(s):
    """What dangles before it: a paper lantern no larger than a plum. Its top is at the end of the rod."""
    s.lathe((0, -.052, 0), [(.012, -.03), (.03, -.022), (.04, 0), (.03, .022), (.012, .03)], 'paper', 16, .06)
    s.lathe((0, -.052, 0), [(.013, .028), (.014, .036), (.004, .04), (0, .04)], 'gold', 10)
    s.lathe((0, -.052, 0), [(0, -.037), (.013, -.036), (.012, -.028)], 'gold', 10)
    s.rod((0, -.014, 0), (0, .004, 0), .0025, 'gold', 5)
    s.rod((0, -.088, 0), (0, -.125, 0), .004, 'inkred', 5)


@model
def c_fish_tuyet(s):
    """Cod: three fins on its back, a beard on its chin, freckled like bread."""
    b = Body(s, [(.47, .012, .008, .012), (.45, .038, .032, .03), (.38, .079, .076, .053), (.26, .109, .115, .068), (.11, .113, .126, .07), (-.05, .094, .103, .056), (-.2, .061, .066, .037), (-.31, .035, .037, .023), (-.4, .025, .025, .014)], 1.0)
    olive, brown, low = hue('9a8650'), hue('5c4a2a'), hue('fbf7ec')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(olive, brown, ease(.4, 1, h))
        c = mix(low, c, ease(-.55, .12, h))
        return c * (1 + .05 * k + .08 * grain(z, a, 1.3))
    b.skin(colour, 40, 28, gill=(.232, .04, hue('382c19'), (-1.0, .74)))
    rnd = random.Random(8)
    if not s.speck:
        for i in range(70):
            z, a = rnd.uniform(-.36, .36), rnd.uniform(.05, 1.45)
            b.spot(z, a, rnd.uniform(.0045, .0095), hue(rnd.choice(('5a4425', '6b5230', '4b391f'))), 6, .0014 + (.008 if .19 < z < .28 and a < .7 else 0))
    b.stripe([(.21, .62), (.13, .66), (.04, .52), (-.04, .3), (-.16, .16), (-.3, .1), (-.39, .04)], .0058, hue('ddd0a2'), .0018, (.6, .6))
    b.stripe([(.458, -.45), (.43, -.62), (.4, -.62), (.38, -.56)], .008, hue('4a3622'), .001)
    b.eye(.362, .5, .0245, hue('ead9a0'), hue('8a7446'))
    s.tone = tuple(low)
    s.limb([(0, -.034, .43), (0, -.056, .428), (0, -.074, .418)], .0042, .0012, 'f_fin', 5, 2, 0)
    s.tone = 1
    f0, f1 = hue('7d6b3e'), hue('b5a06a')
    for z0, z1, h in ((.17, .05, .098), (.03, -.13, .085), (-.15, -.29, .066)):
        y0, y1 = b.p(z0, PI / 2)[1] - .004, b.p(z1, PI / 2)[1] - .004
        fin(s, flat([(z0, y0), (z1, y1)]), flat(arc([(z0 - .045, y0 + h), (z0 - .075, y0 + h * .82), (z1 - .025, y1 + .014)], 3)), f0, f1, 9, .006, .07)
    for z0, z1, h in ((.0, -.13, .08), (-.15, -.29, .062)):
        y0, y1 = b.p(z0, -PI / 2)[1] + .004, b.p(z1, -PI / 2)[1] + .004
        fin(s, flat([(z0, y0), (z1, y1)]), flat(arc([(z0 - .045, y0 - h), (z0 - .075, y0 - h * .85), (z1 - .025, y1 - .012)], 3)), hue('c9b98a'), f1, 8, .006, .07)
    fin(s, flat([(-.39, .025), (-.4, 0), (-.39, -.025)]), flat(arc([(-.525, .098), (-.518, .05), (-.512, 0), (-.518, -.05), (-.525, -.098)], 3)), f0, hue('6b5a34'), 10, .008, .05)
    for m in (1, -1):
        at = b.p(.2, -.1 if m > 0 else PI + .1)
        fin(s, [at + Vector((0, .017, 0)), at + Vector((0, -.017, 0))], arc([at + Vector((m * .034, .02, -.105)), at + Vector((m * .04, -.015, -.12)), at + Vector((m * .03, -.04, -.07))], 3), hue('a8945c'), f1, 7, .005, .06)
        fin(s, [(m * .02, -.11, .245), (m * .026, -.113, .215)], [(m * .034, -.155, .175), (m * .034, -.135, .15)], low, f1, 4, .004, .12)


CHUON = [(.47, .01, .01, .01), (.45, .028, .028, .024), (.37, .046, .05, .038), (.25, .056, .062, .045), (.05, .057, .064, .046), (-.15, .046, .051, .036), (-.3, .028, .03, .022), (-.4, .015, .016, .012)]


@model
def c_fish_chuon(s):
    """Flying fish without its wings: those are `.wings`, or folded `f_chuon_shut`."""
    b = Body(s, CHUON, 1.0)
    back, blue, low = hue('173a86'), hue('3f78c8'), hue('f3f7f8')

    def colour(z, a, k):
        h = math.sin(a)
        c = mix(blue, back, ease(.4, .85, h))
        c = mix(SILVER, c, ease(.12, .36, h))
        c = mix(low, c, ease(-.9, -.2, h))
        return c * (1 + .07 * k * ease(.33, .22, z) + .05 * grain(z, a))
    b.skin(colour, 36, 24, lambda z, a: math.sin(a) < .22, gill=(.266, .03, hue('38557c')))
    b.stripe([(.466, .1), (.455, -.15), (.44, -.3)], .006, hue('31465f'), .001)
    b.eye(.375, .3, .0235, hue('eef2e4'), hue('88a4c0'))
    f0, f1 = hue('4f6f9c'), hue('9db5d0')
    fin(s, flat([(-.12, .046), (-.28, .028)]), flat(arc([(-.18, .108), (-.24, .07), (-.32, .045)], 3)), f0, f1, 7, .004, .08)
    fin(s, flat([(-.16, -.048), (-.29, -.03)]), flat(arc([(-.21, -.092), (-.26, -.06), (-.32, -.042)], 3)), hue('c4d2de'), f1, 6, .004, .08)
    # The lower lobe of the tail is the longer one: it goes on sculling while the rest already flies.
    fin(s, flat([(-.39, .015), (-.4, 0), (-.39, -.015)]), flat(arc([(-.5, .1), (-.47, .05), (-.445, .008), (-.45, -.015), (-.485, -.08), (-.53, -.155)], 3)), hue('3f5f94'), hue('24447c'), 10, .007, .04)


def wing(s, b, m, z, a, tips, n, dark):
    # Twice as thick in the light model: seen from the front, wings far away would come and go between two rows of pixels.
    at = b.p(z, a if m > 0 else PI - a, -.004)
    fin(s, [at + Vector((0, .004, .026)), at + Vector((0, -.002, -.022))], [at + Vector((m * x, y, z)) for x, y, z in arc(tips, 3)], hue('4a72b8'), hue('bcd4ee'), n, .012 if s.speck else .0055, .05, (0, 1, .06), .6, .015, bands=dark, rows=4)


@model
def c_fish_chuon__wings(s):
    """Its fins wide open: with these it glides over the water for as long as somebody can hold their breath."""
    b = Body(s, CHUON, 1.0)
    for m in (1, -1):
        wing(s, b, m, .2, .42, [(.36, .05, .02), (.4, .05, -.08), (.35, .045, -.19), (.24, .035, -.26), (.11, .02, -.24)], 12, 2.5)
        wing(s, b, m, -.09, -.5, [(.15, -.012, -.05), (.16, -.012, -.1), (.12, -.01, -.15), (.05, -.008, -.13)], 7, 1.5)


@model
def f_chuon_shut(s):
    """The same fins laid along the body."""
    b = Body(s, CHUON, 1.0)
    for m in (1, -1):
        at = b.p(.2, .42 if m > 0 else PI - .42, .001)
        fin(s, [at + Vector((0, .008, .01)), at + Vector((m * .004, -.018, 0))], arc([at + Vector((-m * .012, .03, -.36)), at + Vector((m * .006, .008, -.42)), at + Vector((m * .008, -.016, -.36))], 2), hue('4a72b8'), hue('93b2dc'), 5, .004, .06, (m, .25, 0), .7)
        at = b.p(-.09, -.5 if m > 0 else PI + .5, .001)
        fin(s, [at + Vector((0, .006, .006)), at + Vector((0, -.008, 0))], [at + Vector((0, .008, -.17)), at + Vector((-m * .006, -.012, -.15))], hue('8fa9cc'), hue('c9d9ea'), 3, .003, .08, (m, -.2, 0), .7)
