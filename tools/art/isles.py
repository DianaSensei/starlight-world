"""What stands on the other islands and along the ways: the shrine on the windy hill, the smithy by the volcano, the snow huts,
the gate to the arcade, stone lanterns, lamp posts. t_* are the buildings, d_* what only dresses them up."""
import math
import random

import bmesh
from mathutils import Vector

import wares
from dress import broom, courses, jar, lattice, logs
from wares import bowl, flower, leaf
from yard import nail

PI, TAU = math.pi, math.tau
ISLES = {}


def model(fn):
    ISLES[fn.__name__] = fn
    return fn


def block(s, pts, surf, bevel=.03):
    """A stone with eight corners: the four of its lower side in turn, then the four above them."""
    t = bmesh.new()
    v = [t.verts.new(p) for p in pts]
    for f in ((3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        t.faces.new([v[i] for i in f])
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    return s._add(t, surf, (0, 0, 0), (0, 0, 0), bevel)


def hip(s, w0, w1, y0, y1, lift=.24, surf='tile2', step=.2, trim='brass'):
    """A square roof of tiles in rows that hangs like a tent and turns up at its corners. w0, w1: half its width at the eaves and on top."""
    def at(x, t, o=0.0):
        half = w0 + (w1 - w0) * t
        u = max(-1, min(1, x / half))
        return Vector((u * half, y0 + (y1 - y0) * t ** 1.4 + lift * abs(u) ** 4 * (1 - t) ** 2 + o, half))
    nu, nt = 12, 5
    grid = lambda t, k, o: at((k / nu * 2 - 1) * (w0 + (w1 - w0) * t), t, o)  # noqa: E731
    for side in range(4):
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            up, low, edge = [], [], []
            for k in range(nu):
                for i in range(nt):
                    a, b = i / nt, (i + 1) / nt
                    up.append([grid(a, k, 0), grid(a, k + 1, 0), grid(b, k + 1, 0), grid(b, k, 0)])
                    low.append([grid(a, k + 1, -.08), grid(a, k, -.08), grid(b, k, -.08), grid(b, k + 1, -.08)])
                edge.append([grid(0, k, -.08), grid(0, k + 1, -.08), grid(0, k + 1, 0), grid(0, k, 0)])
            s.faces(up, surf)
            s.faces(low, 'wood2')
            s.faces(edge, 'red')
            n = round(w0 / step)
            for i in range(-n, n + 1):
                x = i * w0 * .97 / n
                top = min(1, (w0 - abs(x)) / (w0 - w1))
                if top < .1:
                    continue
                pts = [at(x, top * j / 3, .02) for j in range(4)]
                s.limb(pts, .043, .036, surf, 5, 1, 0)
                p = at(x, 0, .02)
                s.cyl((p.x, p.y, p.z + .008), .055, .035, trim if i % 3 == 0 else surf, 'z', 9, 0)
            for i in range(-2 * n, 2 * n + 1):
                p = at(i * w0 * .47 / n, 0, -.12)
                s.box((p.x, p.y, p.z - .2), (.05, .06, .42), 'red', 0)
            # The ridge down the corner ends in a curl.
            c = [at(w0 + (w1 - w0) * t, t, .06) for t in (0, .3, .65, 1)]
            s.limb(c[::-1], .06, .07, surf, 8, 3, 0)
            d = Vector((1, 0, 1)).normalized()
            s.limb([c[0], c[0] + d * .14 + Vector((0, .05, 0)), c[0] + d * .22 + Vector((0, .17, 0))], .06, .03, 'red', 8, 3, 0)
            q = c[0] + d * .23 + Vector((0, .2, 0))
            s.ball(tuple(q), .045, 'gold', seg=10)


@model
def t_shrine(s):
    rnd = random.Random(4)
    # A platform of hewn stone with a step in front.
    for side in range(4):
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            x = -2.0
            while x < 1.95:
                w = min(rnd.uniform(.5, .85), 2 - x) if 2 - x > .9 else 2 - x
                s.box((x + w / 2, .19, 1.88), (w - .02, .38, .24), 'stone' if rnd.random() < .6 else 'stone2', .02)
                x += w
            s.box((0, .43, 1.86), (3.35 if side % 2 else 4.06, .11, .36), 'stone', .02)
    s.box((0, .2, 0), (3.7, .4, 3.7), 'stone2', 0)
    for i in range(5):
        for j in range(5):
            s.box((-1.36 + i * .68, .42 + rnd.uniform(-.006, .006), -1.36 + j * .68), (.665, .12, .665), 'stone' if (i + j) % 2 else 'stone2', .015)
    s.box((0, .1, 2.18), (1.7, .2, .42), 'stone2', .03)
    s.box((0, .22, 2.08), (1.5, .16, .3), 'stone', .025)
    for x in (-1.3, 1.3):
        for z in (-1.3, 1.3):
            s.lathe((x, .46, z), [(.21, 0), (.22, .06), (.17, .13), (.13, .16), (0, .16)], 'stone', 16)
            s.cyl((x, 1.75, z), .105, 2.4, 'red', 'y', 18, .01)
            for y in (.72, 1.12, 2.3):
                s.torus((x, y, z), .107, .016, 'brass', 'y', 18, 6)
            s.cyl((x, .92, z), .11, .36, 'lacquer', 'y', 18, .003)
    for side in range(4):
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            s.box((0, 2.78, 1.3), (3.1, .16, .17), 'red', .02)
            s.box((0, 2.42, 1.3), (2.6, .09, .1), 'red', .015)
            for i in range(9):
                s.box((-1.04 + i * .26, 2.58, 1.3), (.035, .26, .035), 'gold', .006)
            for i in range(8):
                s.box((-.91 + i * .26, 2.58, 1.3), (.2, .22, .02), 'lacquer2', .004)
            for k in (-1, 1):
                s.prism([(k * 1.2, 2.36), (k * 1.2, 2.0), (k * 1.1, 2.06), (k * 1.04, 2.2), (k * .9, 2.24), (k * .84, 2.36)], 1.27, 1.33, 'lacquer2', .01)
                s.box((k * 1.62, 2.78, 1.3), (.06, .2, .21), 'gold', .012)
    hip(s, 2.16, .8, 2.9, 3.42, .26)
    # The upper storey: lattice windows all round.
    s.box((0, 3.62, 0), (1.42, .62, 1.42), 'cream', .02)
    for side in range(4):
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            for x in (-.68, .68):
                s.box((x, 3.62, .68), (.11, .64, .11), 'red', .015)
            s.box((0, 3.36, .72), (1.5, .07, .07), 'red', .012)
            s.box((0, 3.66, .712), (1.02, .36, .02), 'curtain', 0)
            lattice(s, 0, 3.66, 1.02, .36, 8, 3, .735, .022, 'lacquer')
    hip(s, 1.3, .1, 3.9, 4.5, .2, step=.17)
    s.lathe((0, 4.44, 0), [(.17, 0), (.18, .06), (.09, .12), (.07, .16), (.12, .24), (.12, .3), (.05, .38), (.03, .5), (0, .62)], 'gold', 16)
    with s.place((0, 0, 0)):
        s.box((0, 2.6, 1.37), (1.24, .4, .05), 'wood2', .012)
        s.box((0, 2.6, 1.385), (1.14, .31, .04), 'lacquer', .006)
        s.text((0, 2.6, 1.408), 'MIẾU GIÓ', .2, 'letters', wide=1.02)
    # The lantern that never goes out, in its cage of bamboo.
    s.rod((0, 2.44, 0), (0, 2.95, 0), .014, 'dark', 6)
    s.lathe((0, 1.9, 0), [(.14, -.5), (.4, -.36), (.52, 0), (.4, .36), (.14, .5)], 'glow', 22, .04)
    for y, r in ((-.42, .3), (-.25, .455), (0, .525), (.25, .455), (.42, .3)):
        s.torus((0, 1.9 + y, 0), r, .011, 'bamboo2', 'y', 28, 5)
    for y in (-.5, .5):
        s.cyl((0, 1.9 + y, 0), .18, .07, 'lacquer', 'y', 16, .012)
        s.torus((0, 1.9 + y, 0), .18, .012, 'gold', 'y', 16, 5)
    s.lathe((0, .98, 0), [(.05, 0), (.045, .16), (.02, .34), (0, .36)], 'silkred', 12, .15)
    s.ball((0, 1.35, 0), .04, 'gold', seg=10)


def chime(s, x, y, z):
    """A small bell under the eaves, with a strip of paper that catches the wind."""
    s.rod((x, y, z), (x, y - .16, z), .005, 'dark', 4)
    s.lathe((x, y - .3, z), [(.066, 0), (.058, .02), (.05, .09), (.03, .13), (0, .14)], 'brass', 14)
    s.rod((x, y - .3, z), (x, y - .4, z), .004, 'dark', 4)
    a = .5
    d = Vector((math.cos(a) * .035, 0, -math.sin(a) * .035))
    p = Vector((x, y - .4, z))
    q = [p - d, p + d, p + d + Vector((.03, -.2, .03)), p - d + Vector((.03, -.2, .03))]
    s._cards([(q[::-1], 'garlic'), ([v + Vector((0, 0, -.003)) for v in q], 'garlic')], lambda v: Vector((0, .2, 1)))


@model
def d_shrine0(s):
    s.by = ('t_shrine',)
    for x in (-1, 1):
        for z in (-1, 1):
            chime(s, x * 2.02, 3.02, z * 2.02)
            chime(s, x * 1.22, 3.98, z * 1.22)
    # Flags for the wind, from pillar to pillar.
    for side in (1, 3):
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            at = lambda t: Vector((-1.2 + 2.4 * t, 2.34 - .34 * 4 * t * (1 - t), 1.32))  # noqa: E731
            s.limb([at(i / 8) for i in range(9)], .009, .009, 'rope', 5, 2, 0)
            for i in range(11):
                p = at((i + .5) / 11)
                c = ('silkblue', 'garlic', 'silkred', 'silkgreen', 'silkgold')[i % 5]
                w = .085
                q = [p + Vector((-w, 0, .002)), p + Vector((w, 0, .002)), p + Vector((w + .01, -.24, .04)), p + Vector((-w + .01, -.23, .05))]
                s._cards([(q[::-1], c), ([v - Vector((0, 0, .005)) for v in q], c)], lambda v: Vector((0, 0, 1 if v.z > 1.323 else -1)))
    # An altar at the back: incense, candles, fruit and flowers.
    with s.place((0, .48, -1.22)):
        s.box((0, .5, 0), (1.3, .06, .42), 'lacquer', .012)
        s.box((0, .42, .19), (1.2, .12, .025), 'gold', .006)
        for x in (-.58, .58):
            for z in (-.16, .16):
                s.box((x, .24, z), (.07, .48, .07), 'lacquer', .012)
        bowl(s, (0, .53, .02), .14, .13, 'glazeblue', 'gold')
        s.cyl((0, .64, .02), .12, .02, 'sand', 'y', 14, 0)
        for i in range(7):
            a, r = i * 2.4, .018 * i ** .7
            p = Vector((math.cos(a) * r, .65, .02 + math.sin(a) * r))
            q = p + Vector((math.cos(a) * .02, .2 - (i % 3) * .03, math.sin(a) * .02))
            s.rod(tuple(p), tuple(q), .004, 'silkred', 4)
            s.ball(tuple(q), .007, 'redglow', seg=6)
        for x in (-.52, .52):
            s.lathe((x, .53, .04), [(.07, 0), (.03, .03), (.025, .1), (.06, .13), (.055, .15), (0, .15)], 'brass', 14)
            s.cyl((x, .76, .04), .026, .17, 'silkred', 'y', 12, .004)
            s.ball((x, .875, .04), .018, 'glow', (1, 1.9, 1), 8)
        bowl(s, (-.28, .53, .06), .12, .06, 'glaze', 'glazeblue')
        for i, c in enumerate(('orange', 'orange', 'orange', 'pitaya')):
            a = i * TAU / 3
            s.ball((-.28 + (math.cos(a) * .055 if i < 3 else 0), .63 if i < 3 else .7, .06 + (math.sin(a) * .055 if i < 3 else 0)), .052, c, (1, .92, 1), 12)
        wares.vase(s, (.28, .53, .05), [(.05, 0), (.075, .06), (.07, .12), (.035, .18), (.045, .21)], 'celadon')
        rnd = random.Random(8)
        for i in range(6):
            a = i * 1.1
            d = Vector((math.cos(a) * .3, 1, math.sin(a) * .3)).normalized()
            p = Vector((.28, .72, .05))
            q = p + d * (.16 + .03 * (i % 3))
            s.rod(tuple(p), tuple(q), .005, 'leaf', 4)
            flower(s, q, d, 'lily' if i % 2 else 'rose', .045, rnd)
    # Wishes written on small boards, hung up for the wind to read.
    with s.place((-1.3, .48, 0), (0, PI / 2, 0)):
        for x in (-.72, .72):
            s.cyl((x, .55, 0), .03, 1.1, 'bamboo', 'y', 10, .006)
        for y in (.62, .98):
            s.cyl((0, y, 0), .018, 1.52, 'bamboo2', 'x', 8, .004)
        words = ('VUI', 'ĐẬU', 'GIÓ', 'BẠN', 'NHÀ', 'BIỂN', 'ĐÈN', 'MƯA', 'DIỀU', 'PHỐ')
        for i, w in enumerate(words):
            x, y = -.54 + (i % 5) * .27, (.98 if i < 5 else .62) - .04
            with s.place((x, y, .022), (.05 * (i % 3), 0, .07 * ((i * 5) % 3 - 1))):
                s.rod((0, 0, 0), (0, -.05, 0), .004, 'silkred', 4)
                s.prism([(-.095, -.23), (.095, -.23), (.095, -.09), (0, -.045), (-.095, -.09)], -.008, .008, 'cane', .003)
                s.text((0, -.155, .0095), w, .062, 'ink', wide=.16)
                s.text((0, -.155, -.0095), w, .062, 'ink', (0, PI, 0), .16)


SNOW = lambda y: 1.86 * max(0, 1 - (y / 1.9) ** 2.6) ** .55  # noqa: E731


@model
def t_igloo(s):
    """Blocks cut from hard snow, laid in rings that lean inwards."""
    rnd = random.Random(3)
    ys = (0, .33, .66, .97, 1.25, 1.49, 1.68, 1.81)
    s.lathe((0, 0, 0), [(SNOW(y) * .93, y * .96) for y in ys] + [(.2, 1.76), (0, 1.77)], 'ice', 28)
    for c, (a, b) in enumerate(zip(ys, ys[1:])):
        r0, r1 = SNOW(a), SNOW(b)
        # Up to the crown of the way in the rings begin and end beside it.
        gap = math.asin(min(1, .68 / r0)) if b < 1.3 else 0
        n = max(6, round((TAU - 2 * gap) * r0 / .66))
        step = (TAU - 2 * gap) / n
        cuts = [gap + step * k for k in range(n + 1)] if c % 2 == 0 else [gap] + [gap + step * (k + .5) for k in range(n)] + [TAU - gap]
        for e0, e1 in zip(cuts, cuts[1:]):
            t0, t1 = e0 + .02 / r0, e1 - .02 / r0
            o = rnd.uniform(-.012, .02)
            p = lambda t, r, y: (math.sin(t) * r, y, math.cos(t) * r)  # noqa: E731
            block(s, [p(t0, r0 - .16, a + .012), p(t1, r0 - .16, a + .012), p(t1, r0 + o, a + .012), p(t0, r0 + o, a + .012), p(t0, r1 - .16, b - .012), p(t1, r1 - .16, b - .012), p(t1, r1 + o, b - .012), p(t0, r1 + o, b - .012)], 'snow', .032)
    s.lathe((0, 1.79, 0), [(.48, 0), (.42, .07), (.2, .13), (0, .14)], 'snow', 9)
    # The way in: two arches of blocks, and one of thicker ones at the mouth.
    for z0, z1, r, k in ((1.3, 1.74, .74, 7), (1.74, 2.12, .74, 6), (2.1, 2.3, .82, 7)):
        inner = .54
        for i in range(k):
            a0, a1 = (i + .02) / k * PI, (i + .98) / k * PI
            q = lambda a, rr, z: (math.cos(a) * rr, .42 + math.sin(a) * rr, z)  # noqa: E731
            block(s, [q(a0, inner, z0), q(a1, inner, z0), q(a1, inner, z1 - .012), q(a0, inner, z1 - .012), q(a0, r, z0), q(a1, r, z0), q(a1, r, z1 - .012), q(a0, r, z1 - .012)], 'snow', .026)
        for x in (-1, 1):
            w = r - inner
            s.box((x * (inner + w / 2), .21, (z0 + z1) / 2), (w, .4, z1 - z0 - .012), 'snow', .026)
    s.cyl((0, .42, 1.72), .55, .06, 'black', 'z', 22, 0)
    s.box((0, .21, 1.72), (1.08, .42, .06), 'black', 0)
    s.box((0, .02, 1.95), (1.0, .04, .9), 'sack', .01)
    for i in range(5):
        s.box((0, .043, 1.78 + i * .13), (.96, .008, .03), 'silkred' if i % 2 else 'silkblue', 0)
    # Round windows of clear ice, warm from inside.
    for a in (1.15, -1.15, 2.6):
        r = SNOW(.95) + .0
        with s.place((math.sin(a) * r, .97, math.cos(a) * r), (0, a, 0)):
            with s.place((0, 0, 0), (-.42, 0, 0)):
                s.cyl((0, 0, .0), .25, .1, 'snow', 'z', 18, .02)
                s.cyl((0, 0, .035), .2, .05, 'curtain', 'z', 18, 0)
                s.torus((0, 0, .06), .205, .026, 'wood2', 'z', 22, 7)
                s.box((0, 0, .064), (.38, .024, .02), 'wood2', .004)
                s.box((0, 0, .064), (.024, .38, .02), 'wood2', .004)
    # A stove pipe, and the drift the wind has laid round the foot.
    s.cyl((.5, 1.95, -.6), .075, .8, 'iron2', 'y', 14, .006)
    s.lathe((.5, 2.38, -.6), [(.15, 0), (.13, .03), (.03, .1), (0, .1)], 'iron2', 14)
    s.torus((.5, 1.68, -.6), .1, .04, 'snow', 'y', 14, 7)
    for i in range(34):
        a = i / 34 * TAU
        if abs(math.sin(a)) * 1.9 < .95 and math.cos(a) > 0:
            continue
        s.ball((math.sin(a) * 1.9, -.03, math.cos(a) * 1.9), rnd.uniform(.17, .27), 'snow', (1.3, .55, 1), 9, (0, a, 0))
    # A lantern hangs from the keystone.
    s.rod((0, 1.22, 2.36), (0, 1.12, 2.36), .006, 'dark', 4)
    s.torus((0, 1.24, 2.33), .03, .007, 'iron2', 'x', 10, 4)
    s.lathe((0, .9, 2.36), [(.05, 0), (.1, .05), (.115, .11), (.1, .17), (.05, .22)], 'glow', 16, .05)
    for y in (.9, 1.12):
        s.cyl((0, y, 2.36), .058, .025, 'wood2', 'y', 12, .004)


def ski(s, x, z, a, lean, surf):
    with s.place((x, 0, z), (0, a, lean)):
        s.box((0, .72, 0), (.085, 1.4, .022), surf, .008)
        s.limb([(0, 1.4, 0), (0, 1.52, .02), (0, 1.6, .09)], .034, .02, surf, 7, 3, 0)
        s.box((0, .62, .02), (.1, .16, .03), 'dark', .006)


@model
def d_igloo0(s):
    """The one who skis lives here."""
    s.by = ('t_igloo',)
    for x, a, l, c in ((1.62, .8, .13, 'silkred'), (1.76, .8, .17, 'silkred')):
        ski(s, x, 1.42 - (x - 1.62) * .8, a, l, c)
    for k in (0, .1):
        s.rod((1.95 + k, 0, 1.2 - k), (1.72 + k, 1.25, 1.0 - k), .013, 'steel', 7)
        s.torus((1.94 + k, .07, 1.19 - k), .045, .008, 'dark', 'y', 12, 4)
    with s.place((-1.32, 0, 2.05), (0, .5, 0)):
        s.cyl((0, .55, 0), .035, 1.1, 'wood2', 'y', 10, .008)
        s.box((0, .98, .03), (.86, .34, .045), 'wood', .012)
        s.text((0, .98, .054), 'NHÀ TUYẾT', .13, 'chalk', wide=.74)
        for x in (-.38, .38):
            nail(s, (x, 1.08, .054), .014)
        s.box((0, 1.165, .03), (.9, .05, .1), 'snow', .02)
    # Snowballs ready for the next fight.
    for i, (x, y, z) in enumerate([(0, 0, 0), (.2, 0, .03), (.1, 0, .17), (-.1, 0, .17), (.3, 0, .19), (.1, 0, -.16), (.05, .15, .06), (.22, .15, .08), (.12, .28, .06)]):
        s.ball((-1.5 + x, .1 + y, 1.3 + z), .1, 'snow', seg=12)
    broom(s, 1.18, 2.05)


@model
def d_igloo1(s):
    """The one who fishes through the ice."""
    s.by = ('t_igloo',)
    with s.place((1.5, 0, 1.9), (0, -.5, 0)):
        for x in (-.55, .55):
            for z in (-.18, .18):
                s.rod((x, 0, z), (x, 1.12, 0), .02, 'bamboo', 8)
        s.rod((-.66, 1.1, 0), (.66, 1.1, 0), .018, 'bamboo', 8)
        for i in range(5):
            x = -.42 + i * .21
            s.rod((x, 1.1, 0), (x, 1.0, 0), .004, 'dark', 4)
            with s.place((x, .84, 0), (0, 0, PI / 2 + .06 * (i % 3 - 1))):
                s.ball((0, 0, 0), .15, 'fish' if i % 2 else 'fishred', (1, .32, .2), 12)
                s.prism([(-.13, 0), (-.22, .06), (-.2, 0), (-.22, -.06)], -.006, .006, 'fish' if i % 2 else 'fishred', 0)
    jar(s, -1.35, 2.1, .16, .3, surf='wood', lid=False)
    s.cyl((-1.35, .27, 2.1), .14, .02, 'water', 'y', 14, 0)
    for i in range(3):
        s.box((-1.35 + (i - 1) * .07, .29, 2.1 + (i % 2) * .05), (.09, .07, .08), 'ice', .012, (.3 * i, i, .2))
    s.rod((-1.75, 0, 1.7), (-1.5, 1.6, 1.35), .016, 'bamboo', 8)
    s.rod((-1.5, 1.6, 1.35), (-1.5, .9, 1.36), .003, 'garlic', 4)
    with s.place((-1.62, 0, 1.2), (0, .9, 0)):
        logs(s, -.42, .42, 3, 0, .07)


@model
def t_smithy(s):
    rnd = random.Random(6)
    s.box((0, .07, 0), (4.3, .14, 3.5), 'stone2', 0)
    z = -1.8
    for j, d in enumerate((.72, .7, .78, .68, .72)):
        x = -2.2
        while x < 2.15:
            w = rnd.uniform(.62, .98)
            w = 2.2 - x if 2.2 - x - w < .4 else w
            s.box((x + w / 2, .1 + rnd.uniform(-.008, .006), z + d / 2), (w - .02, .2, d - .02), rnd.choice(('stone', 'stone2', 'basalt')), .02)
            x += w
        z += d
    with s.place((0, 0, -1.2)):
        courses(s, 4.1, .2, 2.4, .86, 17, .3)
    s.box((0, 2.45, -1.2), (4.3, .12, 1.0), 'stone', .025)
    # The mouth of the forge: a deep arch of stones, coals behind an iron sill.
    s.box((0, .8, -.79), (1.24, .86, .06), 'black', 0)
    s.cyl((0, 1.2, -.79), .62, .06, 'black', 'z', 28, 0)
    n = 9
    for i in range(n):
        a0, a1 = (i + .03) / n * PI, (i + .97) / n * PI
        q = lambda a, r, zz: (math.cos(a) * r, 1.2 + math.sin(a) * r, zz)  # noqa: E731
        r = .9 if i == n // 2 else .84
        block(s, [q(a0, .6, -.8), q(a1, .6, -.8), q(a1, .6, -.66), q(a0, .6, -.66), q(a0, r, -.8), q(a1, r, -.8), q(a1, r, -.66), q(a0, r, -.66)], 'stone' if i % 2 else 'stone2', .014)
    for x in (-1, 1):
        for i in range(4):
            s.box((x * .72, .32 + i * .245, -.72), (.24, .23, .14 + .02 * (i % 2)), 'stone' if i % 2 else 'stone2', .016)
    s.box((0, .42, -.55), (1.7, .1, .46), 'iron2', .015)
    s.box((0, .3, -.6), (1.5, .2, .34), 'stone2', .02)
    for i in range(46):
        a, r = i * 2.4, math.sqrt(i / 46)
        s.rock((math.cos(a) * r * .56, .52 + .1 * (1 - r * r) + rnd.uniform(-.01, .02), -.62 + math.sin(a) * r * .13), rnd.uniform(.045, .075), 'x_coal' if i % 3 == 0 else 'x_lava', i, .8, 1)
    s.box((0, .56, -.755), (1.12, .12, .02), 'x_lava', 0)
    # A hood of iron leads the smoke into the chimney.
    s.prism([(-.98, 2.08), (.98, 2.08), (.62, 2.44), (-.62, 2.44)], -.78, -.5, 'iron2', .012)
    s.box((0, 2.07, -.62), (2.02, .06, .36), 'iron', .01)
    for i in range(9):
        s.stud((-.92 + i * .23, 2.07, -.44), .014, .01, 'iron2')
    with s.place((1.2, 0, -1.2)):
        courses(s, .84, 2.5, 3.3, .8, 7, .27)
        s.box((0, 3.32, 0), (.92, .08, .88), 'stone', .015)
        courses(s, .66, 3.36, 3.98, .62, 6, .22)
        s.box((0, 4.0, 0), (.78, .07, .74), 'stone', .015)
        s.lathe((0, 4.03, 0), [(.2, 0), (.17, .2), (.21, .24), (.17, .24), (.14, .04), (0, .04)], 'clay2', 18)
    # Four posts, braces and a roof of tiles that leans on the wall.
    for x in (-2, 2):
        s.lathe((x, .18, 1.4), [(.2, 0), (.19, .08), (.13, .14), (0, .14)], 'stone', 12)
        s.box((x, 1.42, 1.4), (.17, 2.24, .17), 'wood2', .02)
        s.rod((x, 1.95, 1.4), (x * .72, 2.5, 1.4), .05, 'wood2', 8)
        s.rod((x, 1.95, 1.4), (x, 2.6, .75), .05, 'wood2', 8)
        for y in (.5, 2.2):
            s.box((x, y, 1.4), (.19, .05, .19), 'iron2', .006)
    s.box((0, 2.5, 1.4), (4.5, .14, .13), 'wood2', .015)
    with s.place((0, 2.76, .1), (.12, 0, 0)):
        s.box((0, 0, 0), (4.9, .07, 3.7), 'wood', .01)
        for i in range(8):
            s.box((-2.2 + i * .63, -.08, .1), (.08, .1, 3.5), 'wood2', .01)
        s.box((0, .055, 0), (4.92, .05, 3.72), 'tile2', .012)
        for i in range(21):
            x = -2.4 + i * .24
            s.limb([(x, .09, -1.86), (x, .1, 0), (x, .085, 1.88)], .05, .054, 'tile2', 8, 2, .05)
            s.cyl((x, .085, 1.89), .064, .035, 'brass' if i % 4 == 0 else 'tile2', 'z', 12, .006)
        for i in range(7):
            s.box((0, .088, -1.6 + i * .52), (4.86, .02, .03), 'tile2', .004)
        s.cyl((0, .13, -1.84), .09, 5.0, 'tile2', 'x', 12, .02)
    s.box((0, 2.72, 1.98), (1.5, .4, .06), 'wood2', .014)
    s.box((0, 2.72, 1.995), (1.4, .31, .05), 'lacquer', .006)
    s.text((0, 2.72, 2.022), 'LÒ RÈN', .22, 'letters', wide=1.2)
    # The anvil on its stump.
    s.lathe((-1.1, .2, .7), [(.3, 0), (.28, .06), (.25, .4), (.26, .46), (0, .46)], 'wood2', 18)
    s.torus((-1.1, .34, .7), .275, .016, 'iron2', 'y', 22, 6)
    s.torus((-1.1, .58, .7), .262, .016, 'iron2', 'y', 22, 6)
    s.box((-1.1, .7, .7), (.42, .08, .24), 'iron2', .014)
    s.box((-1.1, .79, .7), (.2, .14, .15), 'iron2', .02)
    s.box((-1.1, .92, .7), (.52, .13, .2), 'iron', .014)
    s.lathe((-.84, .935, .7), [(.07, 0), (.062, .12), (.035, .24), (0, .32)], 'iron', 14, 0, (0, 0, -PI / 2))
    s.box((-1.18, 1.0, .7), (.3, .035, .07), 'x_lava', .008, (0, .2, 0))
    # A trough of water to quench in.
    with s.place((1.15, .2, .85), (0, .15, 0)):
        for z in (-.24, .24):
            s.box((0, .24, z), (1.05, .4, .05), 'wood', .01)
        for x in (-.5, .5):
            s.box((x, .24, 0), (.05, .4, .46), 'wood', .01)
            s.box((x * .72, .24, 0), (.05, .42, .56), 'iron2', .006)
        s.box((0, .33, 0), (.96, .02, .44), 'water', 0)


def tongs(s, l=.5):
    for k in (-1, 1):
        s.limb([(k * .035, -l * .62, 0), (k * .028, -.05, 0), (0, 0, .004 * k), (-k * .035, .08, 0), (-k * .012, .16, 0)], .009, .011, 'iron2', 6, 2, 0)
    s.cyl((0, 0, 0), .018, .03, 'iron', 'z', 8, .003)


def hammer(s, l, w, surf='iron2'):
    s.rod((0, -l, 0), (0, 0, 0), .014, 'wood', 7)
    s.box((0, 0, 0), (w, w * .45, w * .42), surf, .01)


@model
def d_smithy0(s):
    s.by = ('t_smithy',)
    # Tools on a rail along the wall, each on its hook.
    for x0 in (-1.5, 1.5):
        s.box((x0, 1.72, -.74), (.98, .06, .035), 'wood2', .008)
        for i in range(5):
            s.torus((x0 - .4 + i * .2, 1.7, -.715), .016, .005, 'iron', 'x', 8, 4)
    for i in range(5):
        with s.place((-1.9 + i * .2, 1.62, -.7), (0, 0, .04 * (i % 3 - 1))):
            if i % 2:
                tongs(s, .5)
            else:
                hammer(s, .36, .1 + i * .015)
    for i in range(4):
        with s.place((1.12 + i * .21, 1.6, -.71)):
            if i == 1:
                s.torus((0, -.12, 0), .1, .017, 'iron', 'z', 18, 6, .8, (0, 0, -PI / 2 + .63 + PI))
            elif i == 3:
                for k in range(6):
                    s.torus((0, -.05 - k * .055, 0), .025, .008, 'iron2', 'z' if k % 2 else 'x', 10, 4)
            else:
                s.limb([(0, -.34, 0), (0, -.14, 0), (.06, -.02, 0), (.17, .0, 0), (.22, -.08, 0)], .012, .006, 'steel', 6, 3, 0)
                s.cyl((0, -.3, 0), .018, .14, 'wood', 'y', 8, .004)
    # What he made this week: cog wheels, a bell, a pan.
    for x, y, r, k in ((-1.72, .52, .3, 14), (-1.35, .42, .2, 10)):
        with s.place((x, y, -.62), (-.18, 0, x)):
            s.cyl((0, 0, 0), r * .86, .05, 'iron', 'z', 26, .008)
            s.cyl((0, 0, .02), r * .3, .06, 'iron2', 'z', 14, .008)
            for i in range(k):
                a = i / k * TAU
                s.box((math.cos(a) * r * .92, math.sin(a) * r * .92, 0), (r * .22, r * .26, .05), 'iron', .008, (0, 0, a))
            for i in range(5):
                a = i / 5 * TAU
                s.cyl((math.cos(a) * r * .58, math.sin(a) * r * .58, .022), r * .13, .02, 'dark', 'z', 12, 0)
    # The bellows: two boards and a bag of leather in folds.
    with s.place((1.28, .2, -.38), (0, 0, 0)):
        for x in (-.3, .3):
            s.box((x, .2, 0), (.06, .4, .4), 'wood2', .01)
        for i in range(5):
            y = .46 + i * .065
            s.box((.02, y, 0), (.7 - .05 * (i % 2), .055, .42 - .05 * (i % 2)), 'glazebrown', .02)
        for y in (.41, .78):
            s.box((0, y, 0), (.8, .04, .48), 'wood', .012)
        s.rod((-.4, .55, 0), (-.72, .52, -.12), .035, 'iron2', 8)
        s.rod((.36, .8, 0), (.62, .98, 0), .02, 'wood', 8)
    # Coal in a heap, bars of iron and copper on a pallet.
    rnd = random.Random(2)
    for i in range(34):
        a, r = i * 2.4, math.sqrt(i / 34)
        s.rock((1.75 + math.cos(a) * r * .3, .22 + .22 * (1 - r), .05 + math.sin(a) * r * .3), rnd.uniform(.06, .1), 'x_coal', i, .8, 1)
    with s.place((-1.78, .2, .05), (0, .1, 0)):
        for z in (-.22, 0, .22):
            s.box((0, .03, z), (.62, .05, .09), 'wood', .008)
        for r, m in ((0, 3), (1, 2), (2, 1)):
            for i in range(m):
                s.box((0, .1 + r * .085, (i - (m - 1) / 2) * .17), (.46, .08, .14), 'copper' if (i + r) % 3 == 0 else 'iron', .018)
    # An apron and a pair of gloves on the post, a cup of tea on the wall.
    with s.place((-2, 1.62, 1.5)):
        s.prism([(-.13, 0), (.13, 0), (.17, -.22), (.18, -.62), (-.18, -.62), (-.17, -.22)], 0, .02, 'glazebrown', .008)
        s.box((0, -.42, .022), (.2, .15, .012), 'cane', .005)
        s.torus((0, .05, .01), .07, .008, 'cane', 'z', 14, 4)
    bowl(s, (-.62, 2.51, -.86), .06, .07)


@model
def t_portal(s):
    """The gate to the arcade: a cabinet one can walk through, with lamps that run along its edge."""
    for x in (-1, 1):
        p = x * 1.5
        s.box((p, .1, 0), (.62, .2, .74), 'dark', .03)
        s.box((p, .24, 0), (.54, .1, .64), 'iron2', .02)
        s.box((p, 1.75, 0), (.42, 3.1, .5), 'blue', .04)
        for z in (-1, 1):
            with s.place((p, 0, 0), (0, 0 if z > 0 else PI, 0)):
                s.box((0, 1.75, .252), (.3, 2.84, .02), 'dark', .006)
                # Neon along the edges, and lamps in a row between.
                for k in (-1, 1):
                    s.rod((k * .17, .36, .27), (k * .17, 3.16, .27), .013, 'cyan', 6)
                for i in range(8):
                    if i in (3, 4):
                        continue
                    y = .52 + i * .36
                    s.cyl((0, y, .264), .05, .02, 'iron', 'z', 14, .004)
                    s.ball((0, y, .275), .036, 'glow' if i % 2 else 'redglow', (1, 1, .7), 9)
                # A monster in dots on one side, a coin on the other.
                if x < 0:
                    for r, row in enumerate(('..#...#..', '...#.#...', '..#####..', '.##.#.##.', '#########', '#.#####.#', '#.#...#.#', '...#.#...')):
                        for c, ch in enumerate(row):
                            if ch == '#':
                                s.box(((c - 4) * .03, 1.92 - r * .03, .268), (.028, .028, .012), 'cyan', 0)
                else:
                    s.cyl((0, 1.81, .27), .13, .025, 'gold', 'z', 26, .006)
                    s.torus((0, 1.81, .284), .105, .008, 'brass', 'z', 26, 5)
                    s.text((0, 1.81, .2845), 'XU', .1, 'lacquer', wide=.16)
        for y in (.33, 3.26):
            s.box((p, y, 0), (.48, .06, .56), 'brass', .012)
        # Outside: a joystick and two buttons, as on the side of a cabinet.
        with s.place((x * 1.71, 1.25, 0), (0, x * PI / 2, 0)):
            s.box((0, 0, .06), (.36, .06, .16), 'dark', .012, (.35, 0, 0))
            s.rod((-.09, .03, .08), (-.09, .15, .11), .012, 'steel', 7)
            s.ball((-.09, .17, .115), .034, 'red', seg=14)
            for i in range(2):
                s.cyl((.05 + i * .09, .036, .085), .027, .02, 'yellow' if i else 'redglow', 'y', 12, .004, None, (.35, 0, 0))
    s.box((0, 3.62, 0), (3.95, .74, .56), 'blue', .07)
    s.box((0, 4.02, 0), (3.6, .1, .5), 'dark', .02)
    s.box((0, 3.24, 0), (3.5, .06, .5), 'dark', .012)
    for z in (-1, 1):
        with s.place((0, 0, 0), (0, 0 if z > 0 else PI, 0)):
            s.box((0, 3.62, .285), (3.5, .56, .03), 'black', .01)
            s.text((.0, 3.66, .3015), 'ARCADE', .36, 'letters', wide=2.3)
            s.text((0, 3.42, .3015), 'STARLIGHT', .1, 'cyan', wide=1.2)
            for y in (3.36, 3.88):
                s.rod((-1.72, y, .3), (1.72, y, .3), .013, 'cyan', 6)
            for k in (-1, 1):
                s.rod((k * 1.72, 3.36, .3), (k * 1.72, 3.88, .3), .013, 'cyan', 6)
                wares.star(s, k * 1.45, 3.63, .3, .13, 'gold', 'brass')
            for i in range(25):
                s.ball((-1.86 + i * .155, 3.95, .27), .028, 'glow' if i % 2 else 'redglow', seg=6)
            for i in range(9):
                s.ball((-1.24 + i * .31, 3.245, .25), .028, 'redglow' if i % 2 else 'glow', seg=8)
    with s.place((0, 4.34, 0)):
        wares.star(s, 0, 0, .03, .32, 'gold', 'brass')
        wares.star(s, 0, 0, -.03, .32, 'gold', 'brass')
    s.cyl((0, 4.1, 0), .06, .14, 'iron2', 'y', 12, .01)
    # A floor of tiles that light up.
    s.box((0, .03, 0), (3.6, .06, 1.4), 'dark', .015)
    for i in range(6):
        for j in range(3):
            if (i + j) % 2 == 0:
                s.box((-1.0 + i * .4, .062, -.4 + j * .4), (.36, .012, .36), 'cyan' if j == 1 else 'silkviolet', .004)


@model
def t_toro(s):
    """A small stone lantern beside a path."""
    s.lathe((0, 0, 0), [(.28, 0), (.28, .07), (.24, .1), (.24, .14), (.15, .22), (0, .22)], 'stone', 6)
    for i in range(12):
        a = i * TAU / 12
        s.ball((math.cos(a) * .17, .185, math.sin(a) * .17), .05, 'stone2', (1, .7, 1), 7, (0, -a, 0))
    s.lathe((0, .2, 0), [(.115, 0), (.1, .06), (.095, .2), (.11, .24), (.11, .27), (.095, .31), (.1, .44), (0, .44)], 'stone', 12)
    s.lathe((0, .62, 0), [(.1, 0), (.2, .08), (.25, .1), (.25, .17), (.2, .19), (0, .19)], 'stone', 6)
    s.lathe((0, .8, 0), [(.13, 0), (.145, .14), (.13, .28), (0, .28)], 'glow', 6)
    for i in range(6):
        a = i / 6 * TAU
        s.box((math.cos(a) * .162, .94, math.sin(a) * .162), (.05, .3, .05), 'stone2', .01, (0, -a, 0))
        b = a + TAU / 12
        for y in (.815, 1.065):
            s.box((math.cos(b) * .142, y, math.sin(b) * .142), (.03, .035, .14), 'stone2', .006, (0, -b, 0))
        s.box((math.cos(b) * .146, .94, math.sin(b) * .146), (.012, .24, .012), 'stone2', 0, (0, -b, 0))
    s.lathe((0, 1.08, 0), [(.3, 0), (.35, .03), (.34, .07), (.19, .15), (.09, .22), (.06, .25), (.085, .29), (.07, .35), (.025, .4), (0, .43)], 'stone', 6)
    for i in range(6):
        a = i / 6 * TAU
        d = Vector((math.cos(a), 0, math.sin(a)))
        s.limb([d * .1 + Vector((0, 1.3, 0)), d * .22 + Vector((0, 1.22, 0)), d * .345 + Vector((0, 1.155, 0)), d * .4 + Vector((0, 1.2, 0))], .02, .03, 'stone2', 6, 2, .1)
    for a, r, h in ((.6, .24, 1.19), (1.5, .28, 1.165), (3.6, .26, 1.18), (4.1, .15, 1.255)):
        s.ball((math.cos(a) * r, h, math.sin(a) * r), .06, 'moss', (1.2, .28, 1.2), 9)
    for a in (.3, 2.2, 5.0):
        s.ball((math.cos(a) * .25, .08, math.sin(a) * .25), .055, 'moss', (1.1, .5, 1.1), 8)


@model
def t_streetlamp(s):
    """A lamp that the town puts up beside its paths: a bamboo pole with a crook, and on its tip an eye that knows when it gets dark."""
    # Stones wedge it into the ground.
    for i, (r, k) in enumerate(((.13, .088), (.12, .07), (.135, .08), (.115, .064), (.13, .076))):
        a = i / 5 * TAU + .3
        s.rock((math.cos(a) * r, k * .34, math.sin(a) * r), k, 'stone' if i % 2 else 'stone2', i + 3, .72, 2)
    s.ball((-.05, .035, .16), .05, 'moss', (1.3, .45, 1), 8)
    s.ball((.15, .03, -.06), .045, 'moss', (1, .45, 1.3), 8)
    at = lambda y: (.012 * math.sin(y * 1.5), y, -.02 * math.sin(y * 1.1))  # noqa: E731
    s.limb([at(y) for y in (0, .6, 1.2, 1.8, 2.4, 2.98)], .047, .034, 'bamboo', 12, 3, 0)
    for i in range(7):
        y = .28 + i * .42
        s.torus(at(y), .0475 - y * .0044, .0055, 'bamboo2', 'y', 14, 5)
        s.torus(at(y + .017), .046 - y * .0044, .0035, 'cream', 'y', 14, 4)
    # Two leaves that nobody has cut off.
    for y, d, l in ((1.96, .5, .26), (2.02, .95, .2)):
        x, h, z = at(y)
        s.blade((x - .03, h, z), (x - .03 - math.cos(d) * l, h + math.sin(d) * l * .55, z - .06), .034, .004, 'culm', .004)
    # The crook, bound on with red cord.
    s.limb([(.004, 2.3, .02), (.004, 2.62, .12), (.004, 2.86, .3), (.004, 2.9, .47), (.004, 2.84, .56)], .021, .012, 'bamboo2', 8, 4, .03)
    for y, n in ((2.32, 5), (2.86, 0)):
        for i in range(n):
            s.torus((at(y)[0], y + i * .017, .008), .052, .0085, 'red', 'y', 14, 5)
    s.limb([(.05, 2.34, .02), (.075, 2.24, .03), (.07, 2.14, .028)], .007, .006, 'red', 5, 3, 0)
    s.ball((.07, 2.12, .028), .017, 'silkgold', seg=8)
    s.lathe((.07, 2.0, .028), [(0, 0), (.02, .004), (.015, .07), (.009, .11), (0, .115)], 'red', 8, .2)
    # What the lantern hangs from.
    s.torus((.004, 2.8, .545), .02, .0055, 'iron2', 'x', 12, 5)
    s.rod((.004, 2.78, .545), (.004, 2.7, .545), .0045, 'dark', 5)
    # The eye that waits for the dark: a glass bead in a brass collar under a small roof, and its wire down to the lantern.
    s.lathe((at(2.98)[0], 2.96, at(2.98)[2]), [(.036, 0), (.05, .012), (.05, .05), (.042, .062), (0, .062)], 'brass', 14)
    s.ball((at(2.98)[0], 3.045, at(2.98)[2]), .036, 'cyan', (1, 1.05, 1), 14)
    for i in range(3):
        a = i / 3 * TAU + .5
        s.rod((at(2.98)[0] + math.cos(a) * .042, 3.02, at(2.98)[2] + math.sin(a) * .042), (at(2.98)[0] + math.cos(a) * .042, 3.11, at(2.98)[2] + math.sin(a) * .042), .005, 'brass', 5)
    s.lathe((at(2.98)[0], 3.1, at(2.98)[2]), [(.085, 0), (.088, .008), (.05, .035), (.018, .062), (.02, .078), (0, .09)], 'tile2', 14)
    s.limb([(.03, 2.98, .03), (.034, 2.93, .14), (.026, 2.905, .3), (.022, 2.925, .46), (.012, 2.84, .54), (.006, 2.72, .546)], .0048, .0048, 'dark', 5, 4, 0)


@model
def t_dango(s):
    """A sign with a tasty picture: three sweet balls on a stick."""
    s.lathe((0, 0, 0), [(.24, 0), (.24, .07), (.15, .13), (.07, .17), (0, .17)], 'stone2', 16)
    s.box((0, .72, -.02), (.085, 1.2, .085), 'wood2', .012)
    for x in (-1, 1):
        s.rod((0, .92, -.02), (x * .3, 1.24, -.02), .025, 'wood2', 7)
        s.box((x * .43, 1.75, 0), (.07, 1.12, .12), 'wood2', .012)
    for y in (1.21, 2.29):
        s.box((0, y, 0), (.98, .07, .13), 'wood2', .012)
    for i in range(4):
        s.box((-.3 + i * .2, 1.75, 0), (.19, 1.04, .05), 'wood', .006)
    for z in (-1, 1):
        with s.place((0, 0, 0), (0, 0 if z > 0 else PI, 0)):
            s.box((0, 1.82, .034), (.7, .8, .016), 'cream', .005)
            for k in (-1, 1):
                s.box((k * .33, 1.82, .043), (.012, .76, .004), 'silkred', 0)
                s.box((0, 1.82 + k * .38, .043), (.67, .012, .004), 'silkred', 0)
            with s.place((0, 0, .06), (0, 0, 0)):
                s.rod((.1, 1.5, 0), (-.1, 2.16, 0), .014, 'bamboo2', 7)
                for t, c in ((.3, 'leaf2'), (.56, 'garlic'), (.82, 'pink')):
                    s.ball((.1 - .2 * t, 1.5 + .66 * t, .012), .095, c, (1, .96, .62), 18)
                    s.ball((.07 - .2 * t, 1.535 + .66 * t, .062), .018, 'white', (1.4, .8, .5), 8)
            s.text((0, 1.32, .0265), 'BÁNH TRÔI', .105, 'chalk', wide=.72)
    # A little roof of its own, and a paper lamp on the corner.
    for z in (-1, 1):
        s.box((0, 2.43, z * .13), (1.2, .035, .34), 'tile2', .01, (z * .5, 0, 0))
        for i in range(8):
            x = -.54 + i * .154
            s.rod((x, 2.375, z * .275), (x, 2.52, z * .01), .024, 'tile2', 7)
    s.cyl((0, 2.53, 0), .036, 1.24, 'tile2', 'x', 10, .01)
    s.rod((.47, 2.3, .02), (.66, 2.3, .02), .012, 'dark', 5)
    s.rod((.64, 2.3, .02), (.64, 2.22, .02), .004, 'dark', 4)
    s.lathe((.64, 2.0, .02), [(.03, 0), (.075, .05), (.085, .11), (.075, .17), (.03, .22)], 'curtain', 14, .05)
    s.lathe((.64, 1.86, .02), [(.02, 0), (.016, .08), (0, .13)], 'silkred', 8)


@model
def t_post(s):
    """A post for a lantern that is let down on a rope to be lit: a foot of stone with lotus petals, and a couplet on red paper."""
    s.lathe((0, 0, 0), [(.3, 0), (.3, .06), (.27, .085), (.255, .09), (.25, .13), (.2, .15), (.178, .18), (.172, .25), (.13, .29), (.12, .31), (0, .31)], 'stone', 16)
    for i in range(12):
        a = i / 12 * TAU
        s.ball((math.cos(a) * .214, .15, math.sin(a) * .214), .052, 'stone' if i % 2 else 'stone2', (.42, 1, .8), 8, (0, -a, .5))
    s.ball((-.2, .02, .24), .06, 'moss', (1.4, .4, 1), 8)
    s.ball((.26, .015, .17), .045, 'moss', (1, .45, 1.4), 8)
    s.cyl((0, 1.8, 0), .075, 3.3, 'wood2', 'y', 14, .015, .06)
    # Four words of a couplet on each side, one below the other.
    for z, words in ((1, ('ĐÈN', 'SÁNG', 'PHỐ', 'VUI')), (-1, ('BIỂN', 'LẶNG', 'TÀU', 'VỀ'))):
        with s.place((0, 1.72, 0), (0, 0 if z > 0 else PI, 0)):
            s.box((0, 0, .0745), (.14, .72, .005), 'silkred', 0)
            for y in (-.366, .366):
                s.rod((-.08, y, .0755), (.08, y, .0755), .0085, 'wood', 7)
            for x in (-.062, .062):
                s.box((x, 0, .0775), (.004, .69, .001), 'silkgold', 0)
            for i, w in enumerate(words):
                s.text((0, .255 - i * .17, .0785), w, .07, 'letters', wide=.108)
            s.lathe((0, -.45, .0755), [(.004, -.045), (.012, -.04), (.009, .045), (.004, .055)], 'silkgold', 8)
    # The rope of the lantern runs over the arm and is made fast on a cleat, so that it can be let down.
    s.rod((.66, 3.42, .012), (.1, 3.42, .012), .0085, 'rope', 6)
    s.limb([(.1, 3.42, .012), (.085, 3.3, .03), (.082, 2.6, .03), (.085, 1.32, .02)], .0085, .0085, 'rope', 6, 3, 0)
    s.box((.083, 1.24, 0), (.03, .05, .03), 'iron2', .004)
    s.limb([(.1, 1.33, 0), (.112, 1.27, 0), (.112, 1.21, 0), (.1, 1.15, 0)], .008, .008, 'iron2', 6, 3, 0)
    for i in range(4):
        s.torus((.108, 1.24, 0), .036 + i * .0035, .008, 'rope', 'x', 12, 5, 1, (.25 * (i % 2 * 2 - 1), 0, 0))
    s.limb([(.112, 1.2, .02), (.12, 1.06, .03), (.112, .93, .018)], .008, .007, 'rope', 6, 3, 0)
    for y, r in ((.42, .077), (.5, .077), (2.86, .066)):
        s.torus((0, y, 0), r, .013, 'brass', 'y', 16, 5)
    # Rope wound round it where the brace is let in.
    for i in range(4):
        s.torus((0, 2.94 + i * .026, 0), .068, .014, 'rope', 'y', 14, 5)
    s.box((.32, 3.36, 0), (1.0, .085, .075), 'wood2', .014)
    s.box((-.2, 3.36, 0), (.05, .1, .09), 'brass', .008)
    s.limb([(.05, 2.98, 0), (.22, 3.1, 0), (.36, 3.32, 0)], .034, .026, 'wood2', 7, 4, 0)
    s.box((0, 3.36, 0), (.17, .13, .16), 'wood2', .018)
    s.lathe((0, 3.44, 0), [(.17, -.02), (.16, .02), (.07, .09), (.035, .14), (.05, .18), (0, .24)], 'tile2', 14)
    # An iron scroll carries the hook.
    s.torus((.7, 3.27, 0), .04, .01, 'iron2', 'z', 14, 5, .75, (0, 0, -.4))
    s.rod((.7, 3.23, 0), (.7, 3.05, 0), .008, 'dark', 5)
