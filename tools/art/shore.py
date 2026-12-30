"""What stands by the water and on it: boats with eyes on their bows, basket boats, the landing stage and its gear,
lotus and mushrooms, the lamp towers of the garden in the clouds and the flags of the festival."""
import math
import random

from dress import disc
from isles import block
from landmarks import lotus, net, on, sheet
from mathutils import Vector

PI, TAU = math.pi, math.tau
SHORE = {}


def model(fn):
    SHORE[fn.__name__] = fn
    return fn


def weave(s, at, nu, nv, look, surfs=('cane', 'rope'), lift=.007, back=None):
    """Split bamboo woven over and under: at(u, v) lies on the surface, look(p) points away from it. Each strip bulges in its middle."""
    for i in range(nu):
        for j in range(nv):
            u0, u1, v0, v1 = i / nu, (i + 1) / nu, j / nv, (j + 1) / nv
            p = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]
            mid = (p[0] + p[2]) / 2
            n = look(mid).normalized()
            if s.speck * 2 > lift:
                # From afar only its colours tell one strip from the next.
                q = p if (p[1] - p[0]).cross(p[2] - p[0]).dot(n) > 0 else p[::-1]
                s._cards([(q, surfs[(i * 7 + j * 3 + i * j) % len(surfs)])], lambda _, m=n: m)
                continue
            across = (i + j) % 2
            a, b = ((p[0] + p[1]) / 2, (p[3] + p[2]) / 2) if across else ((p[0] + p[3]) / 2, (p[1] + p[2]) / 2)
            a, b = a + n * lift, b + n * lift
            one, two = ([p[0], a, b, p[3]], [a, p[1], p[2], b]) if across else ([p[0], p[1], b, a], [a, b, p[2], p[3]])
            side = ((p[1] - p[0]) if across else (p[3] - p[0])).normalized()
            for q, d in ((one, -1), (two, 1)):
                if (q[1] - q[0]).cross(q[2] - q[0]).dot(n) < 0:
                    q = q[::-1]
                s._cards([(q, surfs[(i * 7 + j * 3 + i * j) % len(surfs)])], lambda _, m=n + side * d * .45: m)
                if back:
                    s._cards([([c - n * .012 for c in q[::-1]], back)], lambda _, m=-n: m)


class Hull:
    """A wooden boat of planks that overlap: high at the bow, cut off at the stern. u runs from stern (-1) to bow (1), v from keel to gunwale."""

    def __init__(self, l=1.75, w=.56, deep=.42, bow=.36, stern=.15, back=.52, rake=.3):
        self.l, self.w, self.deep, self.bow, self.stern, self.back, self.rake = l, w, deep, bow, stern, back, rake

    def at(self, u, v, side=1, out=0.0):
        def p(v):
            wide = self.w * (1 - max(0, u) ** 2.5) ** .85 * (1 - (1 - self.back) * max(0, -u) ** 2.2)
            low = .3 * max(0, u) ** 3.2 + .13 * max(0, -u) ** 2.6
            top = self.deep + self.bow * max(0, u) ** 2.4 + self.stern * max(0, -u) ** 2
            a = v * PI / 2
            return Vector((wide * math.sin(a) ** .72 if a > 0 else 0, low + (top - low) * (1 - math.cos(a)), self.l * u + self.rake * v * (max(0, u) ** 3 - .45 * max(0, -u) ** 3)))
        q = p(v)
        if out:
            t = p(min(1, v + .02)) - p(max(0, v - .02))
            q = q + Vector((t.y, -t.x, 0)).normalized() * out if t.length > 1e-5 else q
        return Vector((q.x * side, q.y, q.z))

    def normal(self, u, v, side):
        a, b = self.at(u + .02, v, side) - self.at(u - .02, v, side), self.at(u, min(1, v + .03), side) - self.at(u, v - .03, side)
        n = a.cross(b).normalized()
        return n if n.x * side > 0 else -n

    def draw(self, s, bands, n=20, rows=6, inner='wood', keel='wood2'):
        us = [i / n * 2 - 1 for i in range(n + 1)]
        for side in (-1, 1):
            turn = -side
            for k in range(rows):
                v0, v1 = max(0, k / rows - .012), (k + 1) / rows
                polys, lips = [], []
                for a, b in zip(us, us[1:]):
                    # The lower edge of each plank stands out over the one beneath it.
                    q = [self.at(a, v0, side, .024), self.at(b, v0, side, .024), self.at(b, (v0 + v1) / 2, side, .015), self.at(a, (v0 + v1) / 2, side, .015)]
                    r = [q[3], q[2], self.at(b, v1, side, .006), self.at(a, v1, side, .006)]
                    lip = [self.at(a, v0, side), self.at(b, v0, side), q[1], q[0]]
                    polys += [q[::turn], r[::turn]]
                    lips.append(lip[::turn])
                s.faces(polys, bands[k])
                if k:
                    s.faces(lips, 'dark')
            skin = []
            for a, b in zip(us, us[1:]):
                for k in range(rows):
                    v0, v1 = k / rows, (k + 1) / rows
                    skin.append([self.at(a, v0, side, -.018), self.at(b, v0, side, -.018), self.at(b, v1, side, -.018), self.at(a, v1, side, -.018)][::-turn])
            s.faces(skin, inner)
            s.limb([tuple(self.at(u, 1, side, -.004)) for u in us[::2]], .034, .034, 'wood2', 6, 2, 0)
            # Ribs, and the nails that hold the planks to them.
            for i in range(9):
                u = -.86 + i * .2
                s.limb([tuple(self.at(u, v, side, -.03)) for v in (.02, .25, .5, .75, .97)], .017, .015, 'wood2', 5, 1, 0)
                for k in range(1, rows):
                    s.ball(tuple(self.at(u, (k + .3) / rows, side, .021)), .008, 'iron2', seg=5)
        # Transom, stem and keel.
        t = [self.at(-1, k / 6, 1) for k in range(7)] + [self.at(-1, k / 6, -1) for k in range(6, 0, -1)]
        s.faces([t[::-1], [p + Vector((0, 0, .04)) for p in t]], 'wood2')
        s.limb([tuple(self.at(-1, 1, -1)), tuple((self.at(-1, 1, 1) + self.at(-1, 1, -1)) / 2 + Vector((0, .02, 0))), tuple(self.at(-1, 1, 1))], .036, .036, 'wood2', 6, 2, 0)
        s.limb([tuple(self.at(u, 0) + Vector((0, -.012, 0))) for u in (-1, -.6, 0, .5, .8, 1)], .032, .03, keel, 6, 2, 0)
        s.limb([tuple(self.at(1, v) + Vector((0, 0, .015))) for v in (0, .4, .8, 1)] + [tuple(self.at(1, 1) + Vector((0, .11, .07)))], .04, .032, keel, 7, 2, 0)

    def inside(self, u, y):
        """Half the room between the planks at a height above the keel."""
        lo, hi = 0, 1
        for _ in range(14):
            v = (lo + hi) / 2
            lo, hi = (v, hi) if self.at(u, v).y < y else (lo, v)
        return self.at(u, lo).x - .03

    def eye(self, s, u, v, r):
        """The eyes that find the way through fog and frighten what lives below."""
        for side in (-1, 1):
            p, n = self.at(u, v, side, .03), self.normal(u, v, side)
            x = Vector((0, 1, 0)).cross(n).normalized()
            y = n.cross(x)
            for dx, dy, k, surf, z, flat in ((0, 0, 1.28, 'inkred', 0, .72), (0, 0, 1, 'garlic', .005, .72), (.12 * side, 0, .5, 'black', .01, 1), (.12 * side + .16, .18, .15, 'white', .014, 1)):
                c = p + x * dx * r + y * dy * r + n * z
                s._cards([([c + x * math.cos(i / 18 * TAU) * k * r + y * math.sin(i / 18 * TAU) * k * r * flat for i in range(18)], surf)], lambda _, m=n: m)

    def seat(self, s, u, y, deep=.22, surf='wood'):
        w = self.inside(u, y)
        s.box((0, y, self.at(u, .5).z), (w * 2, .034, deep), surf, .008)
        for d in (-1, 1):
            s.box((d * w * .72, y - .07, self.at(u, .5).z), (.035, .12, deep * .5), 'wood2', .005)

    def floor(self, s, u0, u1, y=.15, n=5):
        w = min(self.inside(u0, y), self.inside(u1, y))
        z0, z1 = self.at(u0, .4).z, self.at(u1, .4).z
        for i in range(n):
            x = (i + .5) / n * 2 * w - w
            s.box((x, y, (z0 + z1) / 2), (2 * w / n - .014, .022, z1 - z0), ('wood', 'cane', 'wood')[i % 3], .005)


    def lid(self, s, n=16, v=.93):
        """Closes the open hull right under the gunwale. Never seen, see gfx/dry.ts."""
        us = [i / n * 2 - 1 for i in range(n + 1)]
        rim = [[self.at(u, v, side, -.01) for u in us] for side in (-1, 1)]
        s.faces([[rim[0][i], rim[0][i + 1], rim[1][i + 1], rim[1][i]][::-1] for i in range(n)], 'wood')


def oar(s, a, b, blade=.36):
    """An oar from its grip at `a` to the tip of its blade at `b`."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    side = d.cross(Vector((0, 1, 0))).normalized()
    up = side.cross(d)
    s.rod(tuple(a), tuple(b - d * blade * .8), .017, 'cane', 7)
    s.rod(tuple(a - side * .06), tuple(a + side * .06), .016, 'wood2', 6)
    q = b - d * blade
    line = [(0, .017), (.25, .05), (.7, .068), (1, .055)]
    for (t0, w0), (t1, w1) in zip(line, line[1:]):
        p0, p1 = q + d * blade * t0, q + d * blade * t1
        block(s, [p0 - side * w0 - up * .009, p0 + side * w0 - up * .009, p1 + side * w1 - up * .009, p1 - side * w1 - up * .009, p0 - side * w0 + up * .009, p0 + side * w0 + up * .009, p1 + side * w1 + up * .009, p1 - side * w1 + up * .009], 'cane' if t1 < 1 else 'silkred', 0)


def coil(s, x, y, z, r, n=4, thick=.022, surf='rope'):
    pts = []
    m = 10 + round(r * 36)
    for i in range(n * m + 1):
        a = i / m * TAU
        k = r * (1 - .035 * (i / m) + .02 * math.sin(a * 1.31))
        pts.append((x + math.cos(a) * k, y + i / m * thick * 1.7, z + math.sin(a) * k))
    for a, b in zip(pts, pts[1:]):
        s.rod(a, b, thick, surf, 6)


def creel(s, x, y, z, r, h, fill=None, seed=0):
    """A basket of split bamboo; fill: fish on top."""
    look = lambda p: Vector((p.x - x, .1, p.z - z))  # noqa: E731
    k = lambda v: r * (.78 + .3 * math.sin(v * 1.9))  # noqa: E731
    weave(s, lambda u, v: Vector((x + math.cos(u * TAU) * k(v), y + v * h, z + math.sin(u * TAU) * k(v))), 18, 5, look, ('cane', 'rope', 'cane'), .01)
    s.lathe((x, y, z), [(k(0) * .97, .004), (k(1) * .94, h - .005), (0, h * .55)], 'cane', 18)
    s.torus((x, y + h, z), k(1), .02, 'bamboo2', 'y', 20, 6)
    for i in range(10):
        a = i / 10 * TAU
        s.torus((x + math.cos(a) * k(1), y + h, z + math.sin(a) * k(1)), .024, .006, 'rope', 'z', 7, 4, 1, (0, -a, 0))
    rnd = random.Random(seed)
    for i in range(7 if fill else 0):
        a, q = i * 2.4, r * .55 * math.sqrt((i + .3) / 7)
        herring(s, x + math.cos(a) * q, y + h * .84 + .03 * (i % 3), z + math.sin(a) * q, r * rnd.uniform(.95, 1.2), rnd.uniform(0, 6), ('fish', 'fishred', 'fish')[i % 3])


def herring(s, x, y, z, l, yaw, surf='fish'):
    with s.place((x, y, z), (0, yaw, .12)):
        s.ball((0, 0, 0), l * .5, surf, (1, .3, .17), 9)
        s.faces([[(-l * .42, 0, 0), (-l * .66, .0, l * .14), (-l * .6, .004, 0), (-l * .66, .0, -l * .14)][::-1], [(-l * .42, .003, 0), (-l * .66, .003, l * .14), (-l * .6, .007, 0), (-l * .66, .003, -l * .14)]], surf)
        for d in (-1, 1):
            s.ball((l * .34, l * .06, d * l * .055), l * .03, 'eye', seg=5)


BANDS = ('basalt', 'basalt', 'wood', 'paint', 'garlic', 'paint')


SAMPAN = (2.3, .66, .44, .34, .24, .6, .34)


@model
def t_boat_lid(s):
    Hull().lid(s)


@model
def t_sampan_lid(s):
    Hull(*SAMPAN).lid(s)


@model
def t_thung_lid(s):
    s.faces([[(math.cos(-i / 24 * TAU) * .8, .42, math.sin(-i / 24 * TAU) * .8) for i in range(24)]], 'wood')


@model
def t_boat(s):
    """A rowing boat: painted planks over tarred ones, two oars, a basket for the catch and a lamp for the night."""
    h = Hull()
    h.draw(s, BANDS)
    h.eye(s, .68, .72, .085)
    h.floor(s, -.7, .55)
    for u, y in ((-.62, .34), (-.08, .32), (.46, .38)):
        h.seat(s, u, y)
    for side in (-1, 1):
        p = h.at(-.22, 1, side)
        for d in (-.035, .035):
            s.rod((p.x, p.y, p.z + d), (p.x, p.y + .1, p.z + d), .012, 'iron2', 6)
        s.torus((p.x, p.y + .05, p.z), .045, .01, 'rope', 'y', 9, 5)
    oar(s, (.2, .5, -1.0), (.36, .37, 1.02))
    oar(s, (-.1, .37, -1.12), (-.29, .37, .82))
    creel(s, -.02, .165, .43, .17, .19, True, 3)
    coil(s, .02, .26, 1.18, .14, 4, .018)
    # A net heaped up behind the last seat, with its corks.
    rnd = random.Random(2)
    for i in range(26):
        a, q = i * 2.4, .26 * math.sqrt(i / 26)
        p = Vector((math.cos(a) * q, .19 + .14 * (1 - i / 26), -1.33 + math.sin(a) * q * .8))
        w = Vector((rnd.uniform(-1, 1), rnd.uniform(-.2, .2), rnd.uniform(-1, 1))).normalized() * .13
        s.limb([tuple(p - w), tuple(p + Vector((0, .04, 0))), tuple(p + w)], .02, .016, 'silkgreen' if i % 3 else 'celadon', 5, 2, 0)
    for i in range(6):
        a = i * 1.1
        s.ball((math.cos(a) * .19, .32 + .03 * (i % 2), -1.33 + math.sin(a) * .15), .035, ('foam', 'garlic')[i % 2], (1.3, 1, 1), 8)
    # The lamp at the bow on a bent rod.
    b = h.at(1, 1)
    s.limb([(0, b.y, b.z - .2), (0, b.y + .3, b.z - .22), (0, b.y + .42, b.z - .06), (0, b.y + .4, b.z + .04)], .017, .012, 'bamboo2', 6, 3, 0)
    s.lathe((0, b.y + .12, b.z + .04), [(.03, 0), (.075, .05), (.085, .11), (.07, .18), (.03, .22)], 'glow', 12)
    for y in (.115, .335):
        s.cyl((0, b.y + y, b.z + .04), .038, .024, 'wood2', 'y', 10, .004)
    s.rod((0, b.y + .34, b.z + .04), (0, b.y + .4, b.z + .04), .005, 'dark', 4)


@model
def t_sampan(s):
    """A longer boat that somebody lives on: a roof of woven bamboo, a mat, a stove, washing on a line."""
    h = Hull(*SAMPAN)
    h.draw(s, ('basalt', 'basalt', 'paint', 'paint', 'garlic', 'silkred'), 24)
    h.eye(s, .72, .72, .1)
    h.floor(s, -.8, .62, .17, 6)
    h.seat(s, .62, .36, .24)
    z0, z1, r = -1.02, .72, .6
    y0 = h.deep + .02

    def arch(u, v):
        a = v * PI
        return Vector((-math.cos(a) * r, y0 + math.sin(a) * .74, z0 + (z1 - z0) * u))
    look = lambda p: Vector((p.x, max(.05, p.y - y0), 0))  # noqa: E731
    weave(s, arch, 14, 16, look, ('cane', 'rope', 'cane', 'thatch'), .012)
    for a, b in zip(range(16), range(1, 17)):
        p, q = arch(0, a / 16), arch(0, b / 16)
        d = Vector((0, 0, z1 - z0))
        for k, c in ((-.004, 'cane'), (-.008, 'wood2')):
            quad = [v + look(v).normalized() * k for v in (p, p + d, q + d, q)]
            quad = quad if (quad[1] - quad[0]).cross(quad[2] - quad[0]).dot(look(p)) * (1 if c == 'cane' else -1) > 0 else quad[::-1]
            s._cards([(quad, c)], lambda v, m=(1 if c == 'cane' else -1): look(v) * m)
    for u in (-.012, .33, .67, 1.012):
        for lift, c, t in ((.022, 'bamboo', .021), (-.028, 'bamboo2', .016)):
            pts = [arch(u, k / 8) for k in range(9)]
            s.limb([tuple(p + look(p).normalized() * lift) for p in pts], t, t, c, 6, 2, 0)
    for v in (.25, .5, .75):
        a, b = arch(-.03, v), arch(1.03, v)
        d = look(a).normalized() * .035
        s.rod(tuple(a + d), tuple(b + d), .015, 'bamboo', 6)
    # Home: a mat, a pillow, a pot on a clay stove, a jar of water.
    s.box((0, .19, -.15), (.74, .02, 1.3), 'rope', .004)
    for i in range(6):
        s.box((0, .2015, -.7 + i * .22), (.72, .004, .05), ('silkred', 'silkgreen')[i % 2], 0)
    s.box((0, .25, .32), (.42, .1, .2), 'silkblue', .04)
    s.lathe((.02, .185, 1.02), [(.13, 0), (.15, .1), (.17, .17), (.13, .17), (.11, .1), (0, .1)], 'clay2', 14)
    s.lathe((.02, .33, 1.02), [(0, 0), (.1, .01), (.14, .08), (.13, .15), (.15, .165), (.12, .17), (0, .2)], 'iron2', 14)
    s.ball((.02, .545, 1.02), .022, 'wood2', seg=7)
    s.lathe((-.24, .18, -1.3), [(.08, 0), (.14, .08), (.15, .2), (.09, .3), (.1, .33), (.07, .33), (0, .3)], 'glazebrown', 14)
    # Red paper on the arch for the new year, and washing behind it.
    s.box((0, y0 + .66, z1 + .035), (.24, .24, .01), 'silkred', 0, (0, 0, PI / 4))
    with s.place((0, y0 + .66, z1 + .042)):
        disc(s, 0, 0, .07, 'silkgold', .001, 1, 12)
        disc(s, 0, 0, .035, 'silkred', .003, 1, 10)
    top = Vector((0, 1.62, -1.92))
    s.limb([(0, .3, -1.9), (0, 1.0, -1.94), tuple(top)], .025, .018, 'bamboo', 7, 2, 0)
    end = arch(0, .5) + Vector((0, .05, 0))
    line = [top.lerp(end, k / 6) - Vector((0, .1 * math.sin(k / 6 * PI), 0)) for k in range(7)]
    for a, b in zip(line, line[1:]):
        s.rod(tuple(a), tuple(b), .006, 'rope', 4)
    for k, (surf, w, l) in enumerate((('celadon', .2, .3), ('silkgold', .17, .22), ('silkpink', .2, .3), ('garlic', .2, .2))):
        a, b = line[1 + k], line[1 + k].lerp(line[2 + k], .84)
        sheet(s, [([a, a - Vector((0, l, 0)), b - Vector((0, l * .96, 0)), b], surf)], (1, .1, 0))
    # A long oar at the stern, and the rope it turns in.
    oar(s, (.3, 1.06, -1.35), (.62, -.12, -3.3), .62)
    p = h.at(-1, 1)
    s.torus((.36, p.y + .08, -2.13), .05, .012, 'rope', 'z', 10, 5)
    s.rod((.36, p.y - .1, -2.1), (.36, p.y + .13, -2.1), .02, 'wood2', 6)
    s.lathe((-.3, .4, 1.36), [(.03, 0), (.08, .05), (.09, .12), (.075, .19), (.03, .23)], 'glow', 12)
    s.rod((-.3, .63, 1.36), (-.22, .8, 1.3), .008, 'dark', 4)
    s.rod((-.3, .2, 1.36), (-.3, .42, 1.36), .02, 'wood2', 6)


@model
def t_thung(s):
    """A basket boat: woven bamboo tarred on the outside, round like a bowl, with one paddle."""
    r, deep = .82, .46
    bowl = lambda u, v, o=0.0: Vector((math.cos(u * TAU) * (r * math.sin(min(1, .12 + v * .9) * PI / 2) ** .8 + o), deep * v ** 1.9, math.sin(u * TAU) * (r * math.sin(min(1, .12 + v * .9) * PI / 2) ** .8 + o)))  # noqa: E731
    out = lambda p: Vector((p.x, -.5 + p.y, p.z))  # noqa: E731
    weave(s, bowl, 40, 9, out, ('basalt', 'pepper', 'basalt'), .011)
    turn = [bowl(0, k / 8) for k in range(9)]
    s.lathe((0, 0, 0), [(0, .008)] + [(p.x - .008, p.y + .006) for p in turn] + [(p.x - .017, p.y + .012) for p in turn[::-1]] + [(0, .016)], 'pepper', 40)
    weave(s, lambda u, v: bowl(u, v, -.022) + Vector((0, .02, 0)), 40, 9, lambda p: -out(p), ('cane', 'rope', 'thatch'), .008)
    # A loose floor keeps feet and fish out of what splashes in.
    s.lathe((0, .15, 0), [(.7, 0), (0, 0)], 'cane', 32)
    weave(s, lambda u, v: Vector((math.cos(u * TAU) * .7 * (1 - v), .152, math.sin(u * TAU) * .7 * (1 - v))), 28, 5, lambda _: Vector((0, 1, 0)), ('rope', 'cane', 'thatch'), .006)
    for y, k, c in ((deep, .03, 'bamboo'), (deep - .05, .02, 'bamboo2')):
        s.torus((0, y, 0), r + .012, k, c, 'y', 40, 7)
    for i in range(26):
        a = i / 26 * TAU
        s.torus((math.cos(a) * (r + .01), deep - .02, math.sin(a) * (r + .01)), .05, .009, 'rope', 'z', 8, 4, 1, (0, -a, 0))
    # Two ribs cross on the bottom; a board to sit on.
    for a in (.3, .3 + PI / 2):
        s.limb([tuple(bowl(a / TAU, v, -.04) + Vector((0, .035, 0))) for v in (.98, .7, .4, .1)] + [tuple(bowl(a / TAU + .5, v, -.04) + Vector((0, .035, 0))) for v in (.1, .4, .7, .98)], .02, .02, 'bamboo2', 6, 2, 0)
    s.box((0, .33, -.2), (1.46, .035, .24), 'wood', .008, (0, .1, 0))
    oar(s, (-.5, .43, -.3), (.86, .57, .62), .38)
    creel(s, .02, .155, .3, .17, .17, True, 7)
    coil(s, -.36, .165, .22, .11, 3, .016)


def lashing(s, x, y, z, r, turns=4, thick=.011):
    """Rope wound round poles that meet."""
    for i in range(turns):
        s.torus((x, y + (i - (turns - 1) / 2) * thick * 1.7, z), r, thick, ('rope', 'cord')[i % 2], 'y', 14, 5, 1, (.12 * (-1) ** i, 0, .1))


@model
def t_beacon(s):
    """What makes a buoy of a basket boat: three poles lashed to a mast, an arm for a lantern on either side, a bronze bell with a leaf for
    the wind below it, a pennant in the colour of the lane, and jars for ballast. The basket is t_thung; both have the same origin."""
    top = 2.62
    s.limb([(0, .15, 0), (.012, .9, .006), (-.006, 1.8, 0), (.004, top, 0)], .036, .024, 'bamboo', 10, 4, .16)
    knot = Vector((0, 1.34, 0))
    for i in range(3):
        a = i / 3 * TAU + .5
        foot = Vector((math.cos(a) * .7, .44, math.sin(a) * .7))
        s.limb([tuple(foot), tuple(foot.lerp(knot, .5) + Vector((0, .02, 0))), tuple(knot + (knot - foot).normalized() * .12 + Vector((math.cos(a + 1.6) * .035, 0, math.sin(a + 1.6) * .035)))], .022, .017, 'bamboo2', 8, 3, .14)
        lashing(s, foot.x * .985, foot.y + .035, foot.z * .985, .034, 3, .009)
        # A line from each foot down through the weave to the stone on the bed.
        s.rod(tuple(foot), (math.cos(a) * .9, .12, math.sin(a) * .9), .008, 'rope', 5)
        s.torus((math.cos(a) * .9, .1, math.sin(a) * .9), .026, .008, 'rope', 'z', 8, 4, 1, (0, -a, 0))
    lashing(s, 0, 1.36, 0, .056, 6, .012)
    # The arm bends under its lanterns; a stay on either side carries it.
    arm = [(-.6, 2.06, 0), (-.36, 2.17, 0), (0, 2.21, .034), (.36, 2.17, 0), (.6, 2.06, 0)]
    s.limb(arm, .019, .019, 'bamboo', 8, 4, .1)
    lashing(s, 0, 2.21, .012, .046, 5, .01)
    for x in (-1, 1):
        s.rod((0, 2.5, 0), (x * .5, 2.115, 0), .006, 'rope', 4)
        lashing(s, x * .5, 2.112, 0, .024, 3, .007)
        s.torus((x * .575, 2.035, 0), .026, .006, 'iron2', 'z', 10, 4)
        # Two streamers of red cloth, one shorter than the other.
        for z, l in ((.018, .2), (-.016, .27)):
            a, b = x * .62, x * .65 - .006
            for line in ([(a, 2.05), (a + .018, 2.05), (b + .018, 2.075 - l), (b, 2.05 - l)], [(a + .018, 2.05), (a + .036, 2.05), (b + .036, 2.05 - l), (b + .018, 2.075 - l)]):
                s._cards([([Vector((px, py, z + .004 * t)) for px, py in line][::-t], 'flagred') for t in (1, -1)], lambda p, m=z: Vector((0, 0, p.z - m)))
    # A bell under the arm: the leaf below its clapper catches the wind.
    y = 1.98
    s.torus((0, y + .1, .07), .02, .006, 'iron2', 'x', 8, 4)
    s.rod((0, 2.19, .06), (0, y + .11, .07), .006, 'cord', 4)
    s.lathe((0, y - .1, .07), [(0, .15), (.05, .13), (.066, .02), (.084, 0), (.09, 0), (.092, .012), (.074, .03), (.066, .1), (.055, .155), (.02, .185), (0, .188)], 'brass', 18)
    s.torus((0, y - .07, .07), .076, .005, 'copper', 'y', 18, 4)
    s.rod((0, y + .02, .07), (0, y - .2, .07), .005, 'cord', 4)
    s.ball((0, y - .1, .07), .022, 'iron2', seg=8)
    s.box((0, y - .25, .07), (.075, .1, .008), 'silkred', .003)
    # The pennant, and a knob on the mast.
    s.flag(.03, .56, 2.3, 2.56, 'flag', 'flagtrim', 6, 3, .035)
    for q in (2.32, 2.43, 2.54):
        s.torus((.018, q, 0), .028, .006, 'rope', 'y', 10, 4)
    s.lathe((0, top - .02, 0), [(.03, 0), (.044, .02), (.03, .045), (.05, .075), (.03, .115), (.01, .14), (0, .2)], 'brass', 12)
    # Ballast on the floor of the basket, behind the board: jars with corks, a net float.
    for x, z, k in ((.32, -.42, 1), (.13, -.52, .8)):
        s.lathe((x, .165, z), [(0, 0), (.075 * k, 0), (.105 * k, .07 * k), (.1 * k, .14 * k), (.05 * k, .19 * k), (.045 * k, .22 * k), (.06 * k, .235 * k), (0, .235 * k)], 'glazebrown', 16)
        s.lathe((x, .165 + .23 * k, z), [(.045 * k, 0), (.04 * k, .035 * k), (0, .038 * k)], 'cane', 10)
        s.torus((x, .165 + .19 * k, z), .054 * k, .008, 'rope', 'y', 12, 4)
    s.ball((-.27, .235, -.46), .08, 'glass', seg=12)
    for a in (0, PI / 3, 2 * PI / 3):
        s.torus((-.27, .235, -.46), .082, .005, 'rope', 'z', 14, 4, 1, (0, a, 0))


def cleat(s, x, y, z):
    s.box((x, y + .03, z), (.05, .06, .1), 'iron2', .01)
    s.cyl((x, y + .075, z), .022, .3, 'iron2', 'z', 8, .008)


def weed(s, x, z, r, y, rnd, n=10):
    """What the tide leaves on a post: a green collar, mussels in clumps, a few threads of weed."""
    for i in range(34):
        a, h = i * 2.4 + rnd.uniform(-.2, .2), y - .3 + .36 * ((i * .618) % 1) ** 1.3
        s.ball((x + math.cos(a) * (r - .006), h, z + math.sin(a) * (r - .006)), rnd.uniform(.035, .065), ('leafdeep', 'moss', 'pepper', 'leafshade')[i % 4], (.38, .8 + .5 * (i % 3), 1.1), 6, (0, -a, 0))
    for i in range(n):
        a, h = rnd.uniform(0, TAU), y + rnd.uniform(-.3, .02)
        s.ball((x + math.cos(a) * (r + .012), h, z + math.sin(a) * (r + .012)), rnd.uniform(.026, .042), ('basalt', 'garlic', 'slate')[i % 3], (.55, 1.3, .8), 6, (rnd.uniform(-.5, .5), -a, 0))
    for i in range(4):
        a = rnd.uniform(0, TAU)
        p = Vector((x + math.cos(a) * (r + .02), y - .02, z + math.sin(a) * (r + .02)))
        s.limb([tuple(p), tuple(p + Vector((math.cos(a) * .03, -.14, math.sin(a) * .03))), tuple(p + Vector((math.cos(a) * .01, -.3, math.sin(a) * .01)))], .014, .005, 'leafdeep', 4, 2, 0)


@model
def t_dock(s):
    """A landing stage laid over the edge of a harbour: the edge runs along z, the water lies towards +x."""
    rnd = random.Random(4)
    n = 42
    w = 12.2 / n
    for i in range(n):
        z = -6.1 + (i + .5) * w
        y = -.02 + rnd.uniform(-.006, .008)
        l = 2.52 + rnd.uniform(-.05, .02)
        # Now and then two short boards instead of a long one; a new one here and there.
        parts = [(-1.12, l)] if i % 7 != 3 else [(-1.12 - l * .25 - .005, l * .5 - .01), (-1.12 + l * .25 + .005, l * .5 - .01)]
        surf = 'cane' if i in (9, 27) else ('wood', 'wood', 'wood2')[rnd.randrange(3)]
        for x, k in parts:
            s.box((x + rnd.uniform(-.015, .015), y, z), (k, .09, w - .022), surf, .012, (0, rnd.uniform(-.004, .004), 0))
        with s.place((0, 0, 0), (-PI / 2, 0, 0)):
            for x in (-2.2, -1.12, .02):
                for d in (-.07, .07):
                    s.stud((x, -(z + d), y + .046), .013, .006, 'nail', 6, i)
    s.box((-1.12, -.03, 0), (2.4, .06, 12.1), 'dark', 0)
    # Kerb on the shore side, half sunk in the sand.
    z = -6.1
    while z < 6:
        l = min(rnd.uniform(.5, .85), 6.12 - z)
        s.box((-2.5, -.02, z + l / 2), (.3, .22, l - .025), ('stone', 'stone2')[rnd.randrange(2)], .035, (0, rnd.uniform(-.03, .03), 0))
        z += l
    # The face: planks down into the water, a stout beam on top with iron straps.
    for k in range(4):
        s.box((.2, -.24 - k * .27, 0), (.09, .25, 12.2), ('wood2', 'wood')[k % 2], .012)
    s.box((.2, .05, 0), (.2, .17, 12.36), 'wood2', .03)
    for z in (-4.55, -1.55, 1.3, 4.3):
        s.box((.2, .05, z), (.215, .185, .09), 'iron2', .008)
        s.box((.262, -.4, z), (.02, .8, .07), 'iron2', .004)
        for y in (.05, -.16, -.42, -.68):
            s.ball((.31 if y > 0 else .274, y, z), .016, 'nail', (.6, 1, 1), 6)
    # Weed and mussels where the tide comes up to, below the lowest planks.
    for i in range(46):
        z = -6.0 + i * .265 + rnd.uniform(-.1, .1)
        s.ball((.248, -.9 + rnd.uniform(-.1, .12), z), rnd.uniform(.03, .05), ('basalt', 'slate', 'garlic', 'moss')[rnd.randrange(4)], (.5, 1.2, .9), 6, (rnd.uniform(-.6, .6), 0, 0))
        if i % 3 == 0:
            s.limb([(.25, -.8, z), (.29, -.95, z + .03), (.27, -1.15, z - .02)], .016, .006, 'leafdeep', 4, 2, 0)
    posts = [-6.1, -3.05, 0, 3.05, 6.1]
    for i, z in enumerate(posts):
        top = .95 if i in (0, 4) else .5
        s.limb([(.4, -2.6, z), (.4, -1.2, z + .015), (.4, 0, z - .01), (.4, top, z)], .152, .137, 'wood2', 16, 3, .04)
        weed(s, .4, z, .15, -.86, rnd)
        # Rope wound round and round, one end hanging.
        for k in range(5):
            s.torus((.4, top - .28 + k * .046, z), .15, .025, 'rope', 'y', 18, 6, 1, (.03 * (k % 2), 0, .03))
        s.limb([(.5, top - .28, z + .1), (.56, top - .42, z + .12), (.55, top - .6, z + .1)], .02, .016, 'rope', 6, 2, 0)
        s.cyl((.4, top + .01, z), .142, .035, 'iron2', 'y', 16, .01)
        s.cyl((.4, top + .035, z), .115, .03, 'paint', 'y', 16, .01)
        if top > .9:
            s.cyl((.4, top + .065, z), .1, .04, 'brass', 'y', 14, .01)
            s.lathe((.4, top + .085, z), [(.066, 0), (.082, .06), (.078, .17), (.055, .22), (0, .225)], 'glow', 14)
            for a in range(6):
                p = lambda r, y: (.4 + math.cos(a * PI / 3) * r, top + y, z + math.sin(a * PI / 3) * r)  # noqa: E731, B023
                s.rod(p(.092, .08), p(.092, .27), .008, 'brass', 5)
                s.rod(p(.092, .27), p(.05, .33), .008, 'brass', 5)
            for y in (.15, .21):
                s.torus((.4, top + y, z), .092, .006, 'brass', 'y', 14, 4)
            s.lathe((.4, top + .32, z), [(.12, 0), (.115, .02), (.05, .075), (.02, .1), (0, .1)], 'brass', 14)
            s.torus((.4, top + .45, z), .032, .008, 'brass', 'z', 10, 5)
        else:
            # A gull was here.
            s.ball((.43, top + .052, z - .03), .035, 'garlic', (1, .16, 1.3), 7)
    for z in (-2.45, -.55, .62, 1.72):
        cleat(s, .2, .132, z)
    # Rope along the two outer bays; the middle is open for boarding. Old tyres against the hulls.
    for a, b in ((posts[0], posts[1]), (posts[3], posts[4])):
        ya, yb = [(.72 if p in (posts[0], posts[4]) else .34) for p in (a, b)]
        pts = [(.42, ya + (yb - ya) * u - .74 * u * (1 - u), a + (b - a) * u) for u in [i / 12 for i in range(13)]]
        for p, q in zip(pts, pts[1:]):
            s.rod(p, q, .023, 'rope', 7)
        for i in (3, 6, 9):
            s.torus(pts[i], .026, .01, 'silkred', 'z', 10, 5)
    for m in (-4.6, -1.9, 1.15, 4.6):
        s.torus((.36, -.62, m), .25, .085, 'rubber', 'x', 26, 10)
        for i in range(20):
            a = i / 20 * TAU
            s.box((.36, -.62 + math.sin(a) * .334, m + math.cos(a) * .334), (.1, .012, .034), 'dark', 0, (-a - PI / 2, 0, 0))
        for d in (-.12, .12):
            s.rod((.3, .1, m + d), (.36, -.42, m + d * .8), .014, 'rope', 6)
        s.torus((.23, .1, m), .13, .014, 'rope', 'x', 14, 5)
    # A ladder for whoever fell in.
    for z in (2.0, 2.52):
        s.rod((.34, .62, z), (.34, -1.7, z), .035, 'bamboo', 10)
        s.rod((.34, .6, z), (-.05, .56, z), .03, 'bamboo', 10)
        s.rod((-.05, .56, z), (-.08, 0, z), .03, 'bamboo', 10)
        for y in (.3, -.36, -1.0):
            s.torus((.34, y, z), .036, .008, 'bamboo2', 'y', 10, 4)
    for i in range(6):
        y = -.1 - i * .26
        s.rod((.34, y, 1.96), (.34, y, 2.56), .026, 'bamboo2', 8)
        for z in (2.0, 2.52):
            for k in (-1, 1):
                s.rod((.375, y + .04, z - k * .035), (.375, y - .04, z + k * .035), .01, 'rope', 5)
    # Coiled rope with its end led to the first cleat, a crate of floats, a sign with an anchor.
    coil(s, -1.75, .05, -4.9, .3, 5, .03)
    tail = [(-1.45, .055, -4.86), (-1.3, .055, -4.6), (-.98, .055, -4.52), (-.62, .055, -4.7), (-.3, .055, -4.62), (-.02, .06, -4.3), (.12, .16, -4.1)]
    s.limb(tail, .028, .026, 'rope', 7, 3, 0)
    with s.place((-1.85, 0, 4.75), (0, .2, 0)):
        s.box((0, .22, 0), (.62, .34, .62), 'dark', 0)
        for k in range(4):
            with s.place((0, 0, 0), (0, k * PI / 2, 0)):
                for i in range(3):
                    s.box((0, .1 + i * .145, .335), (.7, .125, .026), ('wood', 'cane', 'wood')[(i + k) % 3], .006)
                for d in (-1, 1):
                    s.box((d * .31, .23, .355), (.07, .42, .024), 'wood2', .005)
                    for i in range(3):
                        s.ball((d * .31, .1 + i * .145, .369), .008, 'nail', seg=5)
        for x, y, z, c in ((-.17, .47, -.15, 'foam'), (.16, .46, -.12, 'garlic'), (-.12, .47, .17, 'silkred'), (.17, .46, .18, 'foam'), (.02, .6, .02, 'silkgold')):
            s.ball((x, y, z), .15, c, seg=14)
            s.torus((x, y, z), .15, .009, 'rope', 'y', 16, 4, 1, (.4, 0, x * 3))
            s.torus((x, y, z), .15, .009, 'rope', 'z', 16, 4, 1, (.4, z * 4, 0))
            s.cyl((x, y + .15, z), .03, .04, 'dark', 'y', 8, .006)
    s.limb([(-2.1, -.05, -5.7), (-2.1, 1.0, -5.69), (-2.1, 2.24, -5.7)], .066, .055, 'wood2', 12, 3, .04)
    s.lathe((-2.1, 2.24, -5.7), [(.1, 0), (.1, .03), (.03, .1), (0, .13)], 'tile2', 14)
    s.box((-2.1, 1.72, -5.7), (.07, .82, .98), 'wood2', .03)
    for d in (-1, 1):
        x = -2.1 + d * .06
        s.box((-2.1 + d * .04, 1.72, -5.7), (.02, .68, .84), 'paint', .008)
        with s.place((-2.1 + d * .051, 1.93, -5.7), (0, d * PI / 2, 0)):
            s.text((0, .06, 0), 'BẾN THUYỀN', .085, 'garlic', wide=.7)
        for y in (1.42, 2.02):
            for z in (-6.08, -5.32):
                s.ball((x - d * .004, y, z), .014, 'nail', seg=6)
        k = .78
        s.torus((x, 1.55 + .27 * k, -5.7), .05, .017, 'garlic', 'x', 14, 6)
        s.rod((x, 1.55 + .22 * k, -5.7), (x, 1.55 - .18 * k, -5.7), .022, 'garlic', 8)
        s.rod((x, 1.55 + .12 * k, -5.8), (x, 1.55 + .12 * k, -5.6), .018, 'garlic', 8)
        for i in range(8):
            a0, a1 = [(-.92 + (i + q) / 8 * 1.84) for q in (0, 1)]
            s.rod((x, 1.55 + (.03 - math.cos(a0) * .23) * k, -5.7 + math.sin(a0) * .23), (x, 1.55 + (.03 - math.cos(a1) * .23) * k, -5.7 + math.sin(a1) * .23), .022, 'garlic', 8)


def trap(s, x, y, z, yaw):
    """A trap for crabs: hoops with a net over them."""
    with s.place((x, y, z), (0, yaw, 0)):
        for i in range(3):
            s.torus((-.26 + i * .26, .17, 0), .17, .012, 'bamboo2', 'x', 16, 5)
        for i in range(8):
            a = i / 8 * TAU
            p = lambda t, u: (u, .17 + math.cos(t) * .168, math.sin(t) * .168)  # noqa: E731
            for k in range(4):
                u0, u1 = -.26 + k * .13, -.13 + k * .13
                s.rod(p(a, u0), p(a + TAU / 8, u1), .005, 'silkgreen', 3)
                s.rod(p(a + TAU / 8, u0), p(a, u1), .005, 'silkgreen', 3)
        s.rod((-.28, .34, 0), (.28, .34, 0), .012, 'rope', 5)


def buoy(s, at, c, r=.12):
    x, y, z = at
    s.lathe((x, y, z), [(0, -r * 1.3), (r * .5, -r * 1.05), (r, -r * .1), (r * .85, r * .5), (r * .3, r * 1.0), (0, r * 1.05)], c, 14)
    s.lathe((x, y, z), [(r * 1.02, -r * .16), (r * 1.03, r * .06), (r * .99, r * .16)], 'garlic', 14)


def splay(s, x, z, y0=.03):
    """A rack where squid and fish dry in the wind; it stands on the kerb, out of the way."""
    for k in (0, 1):
        zz = z + k * 1.15
        for d in (-1, 1):
            s.rod((x + d * .3, y0, zz), (x - d * .04, y0 + 1.35, zz), .024, 'bamboo', 7)
        s.torus((x, y0 + 1.24, zz), .04, .014, 'rope', 'z', 10, 5)
    for h, off in ((1.27, 0), (.86, .12), (.86, -.12)):
        s.rod((x + off, y0 + h, z - .12), (x + off, y0 + h, z + 1.27), .014, 'bamboo2', 6)
        for i in range(6):
            zz, y = z + .08 + i * .2, y0 + h - .02
            if (i + (h > 1)) % 3:
                # Squid: a flat hood and a bunch of arms.
                p = [Vector((x + off, y, zz - .05)), Vector((x + off, y - .2, zz - .065)), Vector((x + off, y - .24, zz)), Vector((x + off, y - .2, zz + .065)), Vector((x + off, y, zz + .05)), Vector((x + off, y + .03, zz))]
                sheet(s, [(p, 'silkpink' if i % 2 else 'garlic')], (1, .1, 0))
                for j in range(4):
                    s.rod((x + off, y - .21, zz - .036 + j * .024), (x + off + .01 * (j % 2), y - .34 - .02 * (j % 3), zz - .05 + j * .034), .006, 'silkpink' if i % 2 else 'garlic', 4)
            else:
                herring_up(s, x + off, y, zz, .26)


def herring_up(s, x, y, z, l):
    s.ball((x, y - l * .5, z), l * .5, 'fish', (.16, 1, .3), 8)
    sheet(s, [([Vector((x, y - .02, z)), Vector((x, y + .04, z - l * .15)), Vector((x, y + .02, z)), Vector((x, y + .04, z + l * .15))][::-1], 'fish')], (1, .1, 0))
    for d in (-1, 1):
        s.ball((x + d * l * .05, y - l * .84, z), l * .028, 'eye', seg=5)


@model
def d_dock0(s):
    """The stage of the night market: jars of fish sauce, sacks, baskets of fish on ice."""
    s.by = ('t_dock',)
    for i, (x, z) in enumerate(((-2.1, 5.62), (-1.68, 5.7), (-1.26, 5.66))):
        s.lathe((x, .02, z), [(.13, 0), (.2, .14), (.21, .34), (.13, .5), (.14, .54), (.12, .56), (0, .56)], 'glazebrown', 16)
        s.lathe((x, .55, z), [(.17, -.03), (.15, .03), (.09, .05), (0, .06)], 'silkred', 14)
        s.torus((x, .535, z), .145, .01, 'rope', 'y', 14, 5)
        with s.place((x, .3, z - .213), (0, PI, 0)):
            s.box((0, 0, 0), (.2, .14, .006), 'garlic', 0, (0, 0, PI / 4 if i == 1 else 0))
            s.text((0, 0, .005), ('MẮM', 'NHĨ', 'MẮM')[i], .06, 'inkred')
    creel(s, -2.0, .025, 4.05, .24, .24, True, 1)
    creel(s, -1.62, .025, 3.78, .19, .2, True, 5)
    trap(s, -2.05, .03, -4.28, 1.4)
    trap(s, -2.05, .37, -4.3, 1.55)
    net(s, (.42, .68, -6.0), (.42, .3, -3.2), .5, .1, 'silkgreen')
    for i, c in enumerate(('foam', 'silkred', 'silkgold')):
        z = 4.0 + i * .34
        buoy(s, (.5, -.14 - .06 * (i % 2), z), c)
        s.rod((.5, 0, z), (.42, .28 + .06 * i, z), .008, 'rope', 4)


@model
def d_dock1(s):
    """The stage of the fishing village: squid that dries in the wind, nets, a basket boat drawn up."""
    s.by = ('t_dock',)
    splay(s, -2.12, -4.2)
    creel(s, -1.62, .025, 4.02, .22, .22, True, 2)
    with s.place((-2.18, .5, 5.5), (.0, .0, 1.25)):
        t_thung(s)
    net(s, (.42, .68, 6.0), (.42, .3, 3.2), .55, .1, 'silkblue')
    for i, c in enumerate(('silkred', 'foam', 'garlic', 'foam')):
        z = -5.2 + i * .42
        buoy(s, (.5, -.12 - .07 * (i % 2), z), c, .11)
        s.rod((.5, 0, z), (.42, .32, z), .008, 'rope', 4)
    # Where boats unload: chalked on the planks, to be read from the water, with a derrick of bamboo and two lamps that are lit all night.
    for z in (-1.32, 1.32):
        s.box((-.72, .0335, z), (1.5, .003, .05), 'chalk', 0)
    for x in (-1.46, .02):
        s.box((x, .0335, 0), (.05, .003, 2.69), 'chalk', 0)
    with s.place((-.62, .036, 0), (0, PI / 2, 0)):
        s.text((0, 0, 0), 'DỠ HÀNG', .4, 'chalk', (-PI / 2, 0, 0), 2.2)
    with s.place((-1.16, .036, 0), (0, PI / 2, 0)):
        s.text((0, 0, 0), 'LÀNG CHÀI', .17, 'chalk', (-PI / 2, 0, 0), 1.3)
    foot, top = (-2.16, .02, -1.75), (-1.3, 2.75, -1.6)
    s.limb([foot, (-1.78, 1.2, -1.69), top], .055, .042, 'bamboo', 10, 4, .06)
    for q in ((-2.24, .02, -.85), (-2.24, .02, -2.5)):
        s.limb([q, (-1.52, 2.05, -1.64)], .036, .03, 'bamboo2', 8, 3, .05)
    for i in range(4):
        s.torus((-1.52, 2.02 + i * .026, -1.64), .062, .012, 'rope', 'y', 12, 5, 1, (0, 0, -.3))
    s.cyl((-1.3, 2.62, -1.6), .062, .035, 'wood2', 'z', 14, .006)
    s.torus((-1.3, 2.7, -1.6), .03, .009, 'iron2', 'z', 10, 5)
    # A sling with two melons hangs from it, and its rope is belayed at the foot.
    s.limb([(-1.24, 2.62, -1.6), (-1.24, 1.28, -1.6)], .009, .009, 'rope', 5, 1, 0)
    s.limb([(-1.36, 2.62, -1.6), (-1.72, 1.4, -1.66), (-2.02, .5, -1.7)], .009, .009, 'rope', 5, 3, 0)
    for i in range(3):
        s.torus((-2.05, .46 + i * .022, -1.72), .068, .01, 'rope', 'y', 12, 5, 1, (0, 0, -.3))
    for i, (x, y, z) in enumerate(((-1.3, .86, -1.68), (-1.18, .9, -1.5))):
        s.ball((x, y, z), .145, 'melon', (1.12, .96, 1), 14)
        for j in range(6):
            b = j / 6 * TAU
            s.limb([(x + math.cos(b) * .147 * math.sin(t) * 1.12, y + math.cos(t) * .141, z + math.sin(b) * .147 * math.sin(t)) for t in (.3, .9, 1.57, 2.2, 2.8)], .008, .008, 'melon2', 4, 2, 0)
    for j in range(8):
        b = j / 8 * TAU
        c, d = math.cos(b), math.sin(b)
        s.limb([(-1.24, 1.28, -1.6), (-1.24 + c * .2, 1.0, -1.59 + d * .24), (-1.24 + c * .22, .84, -1.59 + d * .27), (-1.24 + c * .1, .7, -1.59 + d * .12), (-1.24, .68, -1.59)], .0055, .0055, 'rope', 4, 3, 0)
    for y, r in ((1.06, .17), (.92, .235), (.78, .19)):
        s.torus((-1.24, y, -1.59), r, .005, 'rope', 'y', 16, 4)
    for z, k in ((-1.02, 1), (-2.2, .84)):
        # Storm lamps on the legs of the derrick.
        t = .68 if z > -1.6 else .62
        x, y = -2.24 + (.72 * t), .02 + 2.03 * t
        q = -.85 - .79 * t if z > -1.6 else -2.5 + .86 * t
        s.rod((x, y, q), (x + .13, y + .02, q), .009, 'iron2', 5)
        s.torus((x + .13, y - .05, q), .05 * k, .004, 'iron2', 'z', 12, 4)
        s.lathe((x + .13, y - .3 * k, q), [(.05 * k, 0), (.055 * k, .02 * k), (.045 * k, .035 * k)], 'iron2', 12)
        s.lathe((x + .13, y - .3 * k, q), [(.036 * k, .035 * k), (.052 * k, .08 * k), (.05 * k, .12 * k), (.032 * k, .165 * k)], 'glow', 12)
        s.lathe((x + .13, y - .3 * k, q), [(.036 * k, .165 * k), (.058 * k, .175 * k), (.03 * k, .215 * k), (0, .225 * k)], 'iron2', 12)
    # Two oars and a cone hat wait against the edge of the bank.
    for i, z in enumerate((2.2, 2.42)):
        s.rod((-2.2, .05, z), (-2.34, 1.72, z + .16 - i * .06), .019, 'wood', 7)
        s.box((-2.213, .24, z + .017), (.022, .46, .135), 'wood2', .012, (0, 0, .083))
    s.lathe((-2.12, .86, 2.62), [(.2, 0), (.1, .1), (0, .165)], 'straw', 18, 0, (0, 0, -1.2))
    s.rod((-2.33, .9, 2.62), (-2.1, .94, 2.62), .014, 'wood2', 6)


@model
def d_dock2(s):
    """The stage of the forge: bars of ore under a cloth, a hand winch, barrels of water against sparks."""
    s.by = ('t_dock',)
    for i in range(9):
        k = i // 3
        s.box((-2.12 + (i % 3) * .2, .06 + k * .11, 5.72 - k * .02), (.16, .09, .5), ('copper', 'iron', 'copper', 'iron2')[(i * 5) % 4], .02)
    for z in (5.55, 5.9):
        s.rod((-2.26, .36, z), (-1.56, .36, z), .012, 'rope', 5)
    for x, z in ((-2.12, 4.08), (-1.7, 3.95)):
        s.lathe((x, .025, z), [(.16, 0), (.2, .2), (.2, .32), (.17, .5), (.15, .5), (.15, .45), (0, .45)], 'wood', 16)
        for y in (.1, .24, .4):
            s.torus((x, .025 + y, z), .198 - abs(y - .26) * .1, .011, 'iron2', 'y', 16, 4)
        s.cyl((x, .478, z), .15, .01, 'water', 'y', 14, 0)
    # A winch.
    for d in (-.3, .3):
        s.box((-2.1, .35, -4.2 + d), (.09, .7, .07), 'wood2', .012)
        s.box((-2.1, .06, -4.2 + d), (.5, .09, .08), 'wood2', .012)
        s.rod((-1.88, .08, -4.2 + d), (-2.08, .5, -4.2 + d), .025, 'wood2', 6)
    s.cyl((-2.1, .58, -4.2), .1, .5, 'wood', 'z', 14, .01)
    for i in range(12):
        s.torus((-2.1, .58, -4.4 + i * .036), .118, .018, 'rope', 'z', 14, 5)
    s.rod((-2.1, .58, -4.62), (-2.1, .58, -3.76), .022, 'iron2', 8)
    for z, d in ((-4.62, 1), (-3.76, -1)):
        s.rod((-2.1, .58, z), (-2.1 + d * .2, .72, z), .018, 'iron2', 6)
        s.rod((-2.1 + d * .2, .72, z - .06), (-2.1 + d * .2, .72, z + .08), .022, 'wood', 7)
    s.limb([(-1.98, .56, -4.2), (-1.6, .1, -4.1), (-1.2, .05, -3.9), (-.6, .05, -3.95)], .018, .016, 'rope', 6, 3, 0)
    for i in range(9):
        s.torus((.45, .3 - i * .07, -4.3), .034, .011, 'iron2', ('x', 'z')[i % 2], 8, 4)
    s.torus((.45, -.42, -4.3), .07, .018, 'iron2', 'x', 10, 5, .72, (1.2, 0, 0))


# ----------------------------------------------------------------- plants of the water and the wood
def pad(s, x, z, r, y, turn, surf, veins='leaf2', cup=.02):
    """A floating leaf: round with a slit to its middle, a rim that turns up, and veins."""
    n, open_ = 22, .16
    at = lambda k, q, h: Vector((x + math.cos(turn + open_ + (TAU - 2 * open_) * k / n) * q, y + h, z + math.sin(turn + open_ + (TAU - 2 * open_) * k / n) * q))  # noqa: E731
    edge = lambda k: r * (1 + .025 * math.sin(k * 1.9) + .02 * math.sin(k * 3.7))  # noqa: E731
    c = Vector((x, y + .004, z))
    cards = []
    for k in range(n):
        cards.append(([c, at(k + 1, edge(k + 1) * .72, .006), at(k, edge(k) * .72, .006)], surf))
        cards.append(([at(k, edge(k) * .72, .006), at(k + 1, edge(k + 1) * .72, .006), at(k + 1, edge(k + 1), cup), at(k, edge(k), cup)], surf))
        cards.append(([at(k + 1, edge(k + 1), cup), at(k + 1, edge(k + 1) * 1.02, -.004), at(k, edge(k) * 1.02, -.004), at(k, edge(k), cup)][::-1], 'silkred' if r > .25 else veins))
    s._cards(cards, lambda p: Vector(((p.x - x) * .3, r, (p.z - z) * .3)))
    for k in range(1, n, 3):
        t = at(k, edge(k) * .9, .0145)
        side = (t - c).cross(Vector((0, 1, 0))).normalized() * .008 * (.5 + r)
        s._cards([([c + side + Vector((0, .006, 0)), t, c - side + Vector((0, .006, 0))], veins)], lambda _: Vector((0, 1, 0)))


def bloom(s, x, y, z, k=1.0, surf='pink', tips='silkpink', turn=0.0):
    """A lotus: three rings of pointed petals round a yellow heart with its seed head."""
    for ring, (n, l, up, w) in enumerate(((8, .19, .35, .062), (8, .165, .8, .056), (6, .13, 1.18, .046))):
        for i in range(n):
            a = turn + (i + ring * .5) / n * TAU
            d = Vector((math.cos(a), 0, math.sin(a)))
            side = Vector((-d.z, 0, d.x))
            f = lambda t, bend: Vector((x, y, z)) + (d * (math.cos(up) * t * l + .02) + Vector((0, math.sin(up) * t * l + bend * l, 0))) * k  # noqa: E731, B023
            p = [f(0, 0), f(.5, -.1) + side * w * k, f(.82, 0) + side * w * .62 * k, f(1.05, .12), f(.82, 0) - side * w * .62 * k, f(.5, -.1) - side * w * k]
            mid = f(.5, -.17)
            inn = lambda _, m=(-d * math.sin(up) + Vector((0, math.cos(up) + .4, 0))): m  # noqa: E731
            for j in range(6):
                q = [mid, p[j], p[(j + 1) % 6]]
                c = tips if j in (2, 3) else surf
                away = (d * math.sin(up) - Vector((0, math.cos(up), 0))) * .006 * k
                s._cards([(q[::-1], c)], inn)
                s._cards([([v + away for v in q], c)], lambda _, m=(d * math.sin(up) + Vector((0, .25, 0))): m)
    s.lathe((x, y, z), [(.018 * k, .01 * k), (.04 * k, .07 * k), (.038 * k, .08 * k), (0, .082 * k)], 'silkgold', 10)
    for i in range(12):
        a = i / 12 * TAU
        s.rod((x + math.cos(a) * .03 * k, y + .02 * k, z + math.sin(a) * .03 * k), (x + math.cos(a) * .06 * k, y + .085 * k, z + math.sin(a) * .06 * k), .005 * k, 'yellow', 3)


@model
def p_lily(s):
    """Leaves of lotus on the water, one flower open, one bud and an old seed head."""
    pad(s, 0, 0, .34, .012, .6, 'leaf')
    pad(s, .5, .22, .24, .016, 3.4, 'leafdeep')
    pad(s, -.3, .42, .2, .01, 5.0, 'leaf')
    pad(s, .2, -.47, .15, .012, 2.0, 'leaf2', 'leaf')
    s.rod((.06, -.02, .02), (.08, .1, .04), .012, 'leaf', 6)
    bloom(s, .08, .09, .04)
    s.limb([(.4, -.05, -.12), (.41, .14, -.13), (.45, .26, -.13)], .011, .009, 'leaf', 5, 2, 0)
    s.lathe((.45, .25, -.13), [(.012, 0), (.045, .05), (.04, .1), (.012, .16), (0, .17)], 'silkpink', 9)
    s.limb([(-.12, -.05, -.32), (-.14, .16, -.34), (-.2, .24, -.34)], .01, .009, 'leaf', 5, 2, 0)
    s.lathe((-.2, .23, -.34), [(.012, 0), (.03, .03), (.05, .06), (.046, .068), (0, .07)], 'culm', 10)


def shroom(s, x, z, h, r, lean, seed, surf='redglow'):
    """A stalk with a ring on it, a cap with warts, and gills under the cap."""
    d = Vector((math.cos(seed), 0, math.sin(seed))) * lean
    top = Vector((x, h, z)) + d
    s.limb([(x, -.02, z), tuple(Vector((x, h * .5, z)) + d * .4), tuple(top)], r * .34, r * .22, 'garlic', 9, 3, .03)
    s.ball((x, .01, z), r * .4, 'garlic', (1, .7, 1), 9)
    with s.place(tuple(top), (d.z * 1.6, 0, -d.x * 1.6)):
        s.lathe((0, 0, 0), [(r * .26, -.1 * r), (r * .52, -.42 * r), (r * .48, -.44 * r), (r * .2, -.2 * r)], 'garlic', 12)
        s.lathe((0, 0, 0), [(r * .2, .16 * r), (r * .94, .0), (r, .03 * r), (r * .98, .18 * r), (r * .76, .52 * r), (r * .4, .74 * r), (0, .82 * r)], surf, 18)
        for i in range(20):
            a = i / 20 * TAU
            p = lambda q, y: Vector((math.cos(a) * q * r, y * r, math.sin(a) * q * r))  # noqa: E731, B023
            sheet(s, [([p(.24, .15), p(.24, .02), p(.86, -.05), p(.93, .0)], 'cream')], (-math.sin(a), 0, math.cos(a)))
        rnd = random.Random(seed)
        for i in range(11):
            up = .25 + .72 * ((i * .618) % 1)
            a = i * 2.4
            q = math.sqrt(max(0, 1 - up * up)) * .98
            s.ball((math.cos(a) * q * r, up * .8 * r, math.sin(a) * q * r), r * rnd.uniform(.07, .13), 'white', (1, .55, 1), 6)


@model
def p_mushroom(s):
    shroom(s, 0, 0, .26, .17, .03, 1.0)
    shroom(s, .17, .09, .15, .105, .03, 5.4)
    shroom(s, -.06, .19, .09, .07, .015, 2.6)
    for i in range(7):
        a = i * 2.4
        s.ball((math.cos(a) * .13, .0, math.sin(a) * .13), .045, 'moss', (1.2, .5, 1), 6)


# ----------------------------------------------------------------- the garden in the clouds, and the festival
@model
def t_pagoda(s):
    """A lamp tower with three roofs of tiles: stone steps and a railing below, fretwork before the light, a bell at every corner."""
    s.lathe((0, 0, 0), [(1.02, 0), (1.02, .1), (.98, .13), (.0, .13)], 'stone2', 8)
    for i in range(8):
        a, b = (i + .015) / 8 * TAU, (i + .985) / 8 * TAU
        block(s, [on(a, .92, .12), on(b, .92, .12), on(b, .5, .12), on(a, .5, .12), on(a, .92, .24), on(b, .92, .24), on(b, .5, .24), on(a, .5, .24)], 'stone' if i % 3 else 'stone2', .014)
    lotus(s, .6, .235, .1, 16, 'stone', .09)
    s.lathe((0, .22, 0), [(.6, 0), (.6, .1), (.58, .12), (0, .12)], 'stone', 16)
    for i in range(8):
        # A railing with a gap at the front.
        a, b = i / 8 * TAU, (i + 1) / 8 * TAU
        p, q = on(a, .87, .24), on(b, .87, .24)
        s.box((p.x, .35, p.z), (.055, .24, .055), 'stone', .008, (0, -a, 0))
        s.ball((p.x, .49, p.z), .034, 'stone', seg=8)
        if i != 1:
            for y in (.3, .42):
                s.rod((p.x, y, p.z), (q.x, y, q.z), .014, 'stone2', 5)
            for k in (1, 2, 3):
                m = p.lerp(q, k / 4)
                s.rod((m.x, .3, m.z), (m.x, .42, m.z), .01, 'stone', 5)
    y, w = .34, .62
    for k in range(3):
        h = .62 - k * .08
        s.lathe((0, y, 0), [(w * .78, 0), (w * .78, h), (0, h)], 'glow', 8)
        for i in range(8):
            a, b = i / 8 * TAU, (i + 1) / 8 * TAU
            p, q = on(a, w * .84, y), on(b, w * .84, y)
            s.rod(tuple(p), (p.x, y + h, p.z), .034, 'red', 8)
            for f, t in ((.05, .02), (.93, .02), (.78, .012)):
                s.rod((p.x, y + h * f, p.z), (q.x, y + h * f, q.z), t, 'lacquer', 5)
            # Fretwork: a round window in a grid.
            mid = (p + q) / 2
            with s.place((mid.x, y + h * .42, mid.z), (0, PI / 2 - (a + b) / 2, 0)):
                l = (q - p).length
                s.torus((0, 0, 0), l * .2, .009, 'lacquer', 'z', 14, 4)
                for t in range(4):
                    c = t * PI / 2 + PI / 4
                    s.rod((math.cos(c) * l * .2, math.sin(c) * l * .2, 0), (math.cos(c) * l * .46, math.sin(c) * h * .4, 0), .008, 'lacquer', 4)
                for d in (-1, 1):
                    s.rod((d * l * .2, 0, 0), (d * l * .45, 0, 0), .008, 'lacquer', 4)
                    s.rod((0, d * l * .2, 0), (0, d * h * .34, 0), .008, 'lacquer', 4)
                # Clouds under the beam.
                s.prism([(-l * .42, h * .5), (-l * .42, h * .38), (-l * .22, h * .45), (0, h * .4), (l * .22, h * .45), (l * .42, h * .38), (l * .42, h * .5)], -.012, .012, 'gold', .003)
        y += h
        # Eight sides of tiles, turned up at the corners.
        ro, ri, drop = w * 1.78, w * .74, .34
        at = lambda a, t, o=0.0: on(a, (ro + (ri - ro) * t) * (math.cos(PI / 8) / math.cos((a % (TAU / 8)) - PI / 8)), y - .05 + drop * t ** 1.5 + .1 * (1 - t) ** 2 * abs(((a % (TAU / 8)) / (TAU / 8)) * 2 - 1) ** 3 + o)  # noqa: E731, B023
        up, low, edge = [], [], []
        m = 6
        for i in range(8 * m):
            a, b = i / (8 * m) * TAU + 1e-6, (i + 1) / (8 * m) * TAU - 1e-6
            for j in range(3):
                t0, t1 = j / 3, (j + 1) / 3
                up.append([at(b, t0), at(a, t0), at(a, t1), at(b, t1)])
                low.append([at(a, t0, -.045), at(b, t0, -.045), at(b, t1, -.045), at(a, t1, -.045)])
            edge.append([at(a, 0, -.045), at(a, 0), at(b, 0), at(b, 0, -.045)])
        s.faces(up, 'tile2')
        s.faces(low, 'lacquer')
        s.faces(edge, 'red')
        for i in range(8):
            for j in range(1, m):
                a = (i + j / m) / 8 * TAU
                top = .95 if 1 < j < m - 1 else .62
                s.limb([tuple(at(a, t * top, .008)) for t in (0, .34, .67, 1)], .021, .016, 'tile2', 5, 1, 0)
                p = at(a, 0, .004)
                s.ball(tuple(p + Vector((p.x, 0, p.z)).normalized() * .008), .026, 'brass' if j % 2 else 'tile2', seg=6)
            a = i / 8 * TAU + 1e-6
            r = [at(a, t, .02) for t in (0, .3, .65, 1)]
            d = Vector((math.cos(a), 0, math.sin(a)))
            s.limb([tuple(q) for q in r[::-1]] + [tuple(r[0] + d * .06 + Vector((0, .035, 0)))], .03, .028, 'tile', 7, 2, 0)
            s.limb([tuple(r[0] + d * .05 + Vector((0, .03, 0))), tuple(r[0] + d * .1 + Vector((0, .075, 0))), tuple(r[0] + d * .11 + Vector((0, .13, 0)))], .03, .018, 'red', 7, 2, 0)
            s.ball(tuple(r[0] + d * .11 + Vector((0, .15, 0))), .026, 'gold', seg=7)
            q = r[0] + d * .02
            s.rod((q.x, q.y - .05, q.z), (q.x, q.y - .1, q.z), .005, 'dark', 4)
            s.lathe((q.x, q.y - .18, q.z), [(.036, 0), (.03, .02), (.024, .06), (0, .085)], 'brass', 8)
            s.ball((q.x, q.y - .19, q.z), .011, 'brass', seg=5)
        y += drop - .07
        s.lathe((0, y - .02, 0), [(w * .8, 0), (w * .8, .05), (0, .05)], 'lacquer2', 8)
        w *= .8
    s.lathe((0, y, 0), [(.22, 0), (.24, .04), (.14, .1), (.1, .14), (.14, .2), (.06, .28), (.05, .34)], 'gold', 16)
    for k in range(5):
        s.torus((0, y + .36 + k * .065, 0), .085 - k * .012, .015, 'gold', 'y', 16, 5)
    s.rod((0, y + .3, 0), (0, y + .82, 0), .018, 'gold', 8)
    s.ball((0, y + .72, 0), .045, 'gold', seg=10)
    s.ball((0, y + .84, 0), .024, 'gold', seg=8)


def cloudlet(x, y, k, flip=1):
    """The curl of a cloud as it is stitched on silk: circles joined by a bar."""
    out = []
    for dx, dy, r in ((-.09, 0, .042), (-.025, .03, .056), (.05, .012, .046), (.11, -.004, .03)):
        out.append([(x + flip * dx * k + math.cos(t / 12 * TAU) * r * k, y + dy * k + math.sin(t / 12 * TAU) * r * k) for t in range(12)])
    out.append([(x - .1 * k, y - .045 * k), (x + .12 * k, y - .045 * k), (x + .13 * k, y - .012 * k), (x - .1 * k, y - .005 * k)])
    return out


@model
def t_banner(s):
    """A tall festival flag, sewn to its pole along one side and to a bar on top: stitched clouds, the bean of the town, its name, a fringe."""
    s.lathe((0, 0, 0), [(.23, 0), (.23, .06), (.2, .09), (.17, .1), (.15, .16), (.1, .2), (0, .2)], 'stone2', 18)
    for i in range(4):
        a = i * PI / 2 + .4
        s.box((math.cos(a) * .09, .23, math.sin(a) * .09), (.1, .09, .025), 'wood2', .006, (0, -a, .5))
    s.torus((0, .3, 0), .05, .014, 'rope', 'y', 12, 5)
    s.torus((0, .325, 0), .05, .014, 'rope', 'y', 12, 5)
    s.cyl((0, 1.9, 0), .04, 3.7, 'bamboo', 'y', 12, .01)
    for y in (.75, 1.5, 2.25, 3.0):
        s.torus((0, y, 0), .041, .008, 'bamboo2', 'y', 12, 5)
    s.lathe((0, 3.74, 0), [(.05, 0), (.075, .02), (.05, .05), (.085, .1), (.06, .16), (.02, .2), (.012, .32), (0, .34)], 'brass', 12)
    s.rod((-.08, 3.56, 0), (.76, 3.56, 0), .024, 'bamboo2', 8)
    for x in (-.08, .76):
        s.ball((x, 3.56, 0), .036, 'brass', seg=8)
    s.rod((.0, 3.78, 0), (.7, 3.57, 0), .007, 'rope', 4)
    # Tassels at the ends of the bar.
    s.ball((.75, 3.49, 0), .026, 'silkgold', seg=7)
    s.lathe((.75, 3.27, 0), [(.036, 0), (.03, .1), (.018, .2), (0, .22)], 'silkred', 8)
    s.flag(.055, .7, 1.05, 3.53, 'flag', 'flagtrim')
    for i in range(6):
        y = 1.2 + i * .44
        s.torus((.045, y, 0), .024, .007, 'rope', 'y', 10, 4)
    faces = []
    put = lambda pts, surf, z: faces.append((pts, surf, z))  # noqa: E731
    ring = lambda x, y, r, sy=1, n=24: [(x + math.cos(t / n * TAU) * r, y + math.sin(t / n * TAU) * r * sy) for t in range(n)]  # noqa: E731
    put(ring(.378, 3.04, .2), 'flagcream', .010)
    put(ring(.378, 3.04, .185), 'flagred', .013)
    put(ring(.378, 3.04, .172), 'flagcream', .016)
    put(ring(.378, 3.03, .1, 1.28), 'flagred', .020)
    for x in (.345, .411):
        put(ring(x, 3.06, .014, 1.7, 10), 'flagink', .024)
    put([(.352, 3.0), (.365, 2.988), (.378, 2.984), (.391, 2.988), (.404, 3.0), (.391, 2.98), (.378, 2.974), (.365, 2.98)][::-1], 'flagink', .024)
    # Rays of stitches round the sun of the bean.
    for i in range(16):
        a = i / 16 * TAU
        c, d = math.cos(a), math.sin(a)
        put([(.378 + c * .212 - d * .008, 3.04 + d * .212 + c * .008), (.378 + c * .212 + d * .008, 3.04 + d * .212 - c * .008), (.378 + c * .238, 3.04 + d * .238)], 'flagcream', .010)
    for x, y, k, f in ((.24, 1.4, .72, 1), (.52, 1.56, .8, -1), (.36, 1.25, .62, 1)):
        for j, p in enumerate(cloudlet(x, y, k, f)):
            put(p, 'flagcream', .010 + j * .003)
    # Waves along the foot of the cloth.
    for i in range(5):
        x = .155 + i * .112
        for r in (.052, .036, .02):
            put([(x + math.cos(t / 8 * PI) * r, 1.145 + math.sin(t / 8 * PI) * r) for t in range(9)], ('flagcream', 'flagred')[r in (.036,)], .010 + (.052 - r) * .15)
    cards = []
    for pts, surf, z in faces:
        if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) < 0:
            pts = pts[::-1]
        for d in (1, -1):
            cards.append(([Vector((x, y, z * d)) for x, y in pts][::d], surf))
    # A fringe that hangs from the lower hem.
    for i in range(26):
        x = .065 + i * .0245
        for d in (1, -1):
            cards.append(([Vector((x, 1.055, .003 * d)), Vector((x + .004, .95 - .012 * (i % 3), .003 * d)), Vector((x + .016, .95 - .012 * (i % 3), .003 * d)), Vector((x + .02, 1.055, .003 * d))][::d], 'flagred' if i % 4 else 'flagcream'))
    s._cards(cards, lambda p: Vector((0, 0, p.z)))
    for d in (0, PI):
        for i, c in enumerate('PHỐĐẬU'):
            with s.place((.378, 2.62 - i * .172 - (.05 if i > 2 else 0), .0), (0, d, 0)):
                s.text((0, 0, .012), c, .115, 'flagcream')
