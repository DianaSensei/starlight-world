"""What belongs to the folk festivals beside the market: five-coloured flags, pennants, the bamboo poles of the pole dance
with their mats, and clay pots to be broken blindfold."""
import math
import random

from kit import SURF
from mathutils import Vector

FAIR = {}
TAU = math.tau
# Everything with the roughness of `flag` waves in the wind.
SURF.update({'y_red': ('d9382c', .875, 0, 0, 0), 'y_yellow': ('f3b92c', .875, 0, 0, 0), 'y_white': ('f7efdc', .875, 0, 0, 0), 'y_green': ('3f9a5e', .875, 0, 0, 0), 'y_blue': ('2f6fb5', .875, 0, 0, 0),
             'y_clay': ('a65436', .8, 0, 0, 0), 'y_clay2': ('783a24', .8, 0, 0, 0), 'y_reed': ('d8b86a', .9, 0, 0, 0), 'y_reed2': ('a9803c', .9, 0, 0, 0)})


def fair(f):
    FAIR[f.__name__.replace('__', '.')] = f
    return f


def bamboo(s, a, b, r, every=.42, seg=9):
    """A cane with its knots."""
    a, b = Vector(a), Vector(b)
    s.rod(a, b, r, 'bamboo', seg)
    n = max(1, int((b - a).length / every))
    axis = 'x' if abs((b - a).x) > abs((b - a).y) else 'y'
    for i in range(1, n):
        s.torus(a.lerp(b, i / n), r * .98, r * .17, 'bamboo2', axis, seg + 1, 4)


@fair
def t_fairflag(s):
    """The square flag of village festivals: squares of five colours one inside the other, teeth all round, on a long cane."""
    s.lathe((0, 0, 0), [(.17, 0), (.17, .07), (.1, .15), (0, .15)], 'stone2', 14)
    bamboo(s, (0, .05, 0), (0, 3.95, 0), .036)
    s.ball((0, 4.0, 0), .055, 'brass', seg=12)
    s.cyl((0, 4.09, 0), .018, .16, 'brass', 'y', 8, 0, .002)
    n, w = 14, .083
    x0, y0 = .05, 3.56 - n * w
    colours = ['y_green', 'y_green', 'y_white', 'y_white', 'y_yellow', 'flag', 'flag']
    cards = []
    for i in range(n):
        for j in range(n):
            a, b, c, d = x0 + i * w, x0 + (i + 1) * w, y0 + j * w, y0 + (j + 1) * w
            surf = colours[min(i, j, n - 1 - i, n - 1 - j)]
            for z, turn in ((.004, 1), (-.004, -1)):
                cards.append(([Vector((a, c, z)), Vector((b, c, z)), Vector((b, d, z)), Vector((a, d, z))][::turn], surf))
    x1, y1 = x0 + n * w, y0 + n * w
    for i in range(n):
        lo, hi, mid = i * w, (i + 1) * w, (i + .5) * w
        for tri in ([(x1, y0 + lo), (x1 + .1, y0 + mid), (x1, y0 + hi)], [(x0 + lo, y1), (x0 + hi, y1), (x0 + mid, y1 + .1)], [(x0 + lo, y0), (x0 + mid, y0 - .1), (x0 + hi, y0)]):
            area = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[2][0] - tri[0][0]) * (tri[1][1] - tri[0][1])
            pts = tri if area > 0 else tri[::-1]
            for z, turn in ((.004, 1), (-.004, -1)):
                cards.append(([Vector((x, y, z)) for x, y in pts][::turn], 'y_red'))
    s._cards(cards, lambda p: Vector((0, 0, p.z)))
    for y in (y0 + .02, (y0 + y1) / 2, y1 - .02):
        s.torus((.02, y, 0), .034, .008, 'y_red', 'y', 10, 4)


@fair
def t_pennant(s):
    """A small swallow-tailed flag that hangs from a string."""
    cards = []
    w, h, n = .24, .34, 4
    for j in range(n):
        a, b = j / n, (j + 1) / n
        # It narrows a little and ends in two points.
        ha, hb = w / 2 * (1 - .15 * a), w / 2 * (1 - .15 * b)
        for x0, x1, k in ((-1, 0, 1), (0, 1, -1)):
            cut = .1
            ya0, ya1 = -h * a, -h * a
            yb0, yb1 = -h * b - (cut if j == n - 1 and x0 == -1 else 0), -h * b - (cut if j == n - 1 and x1 == 1 else 0)
            pts = [Vector((x0 * hb + .12, yb0, 0)), Vector((x1 * hb + .12, yb1, 0)), Vector((x1 * ha + .12, ya1, 0)), Vector((x0 * ha + .12, ya0, 0))]
            for z, turn in ((.003, 1), (-.003, -1)):
                cards.append(([p + Vector((0, 0, z)) for p in pts][::turn], 'flag' if j else 'y_white'))
    s._cards(cards, lambda p: Vector((0, 0, p.z)))


@fair
def t_sapole(s):
    """One pole of a pair, 4.1 m along X, with cloth in the colour of the pair wound round the ends that people hold."""
    bamboo(s, (-2.05, 0, 0), (2.05, 0, 0), .045, .46, 9)
    for d in (-1, 1):
        s.cyl((d * 1.8, 0, 0), .053, .44, 'paint', 'x', 10, .008)
        s.cyl((d * 1.56, 0, 0), .051, .04, 'cream', 'x', 10, .004)
        s.cyl((d * .45, 0, 0), .0475, .09, 'paint', 'x', 10, .002)
        s.ball((d * 2.05, 0, 0), .045, 'bamboo2', (.4, 1, 1), 9)


@fair
def t_sapbeam(s):
    """The thick cane on the ground that the poles are knocked on: 9 m along X."""
    bamboo(s, (-4.5, .075, 0), (4.5, .075, 0), .075, .62, 11)
    for x in (-3.6, 0, 3.6):
        for z in (-.1, .1):
            s.rod((x, -.06, z * 1.4), (x, .2, z * .9), .018, 'wood2', 6)
        s.torus((x, .16, 0), .07, .011, 'rope', 'x', 12, 5)


@fair
def t_sapmat(s):
    """A woven mat at either end of the poles, with a pair of feet on it."""
    nx, nz, w = 9, 22, .13
    for i in range(nx):
        for j in range(nz):
            x, z = (i - (nx - 1) / 2) * w, (j - (nz - 1) / 2) * w
            up = (i + j) % 2
            edge = i in (0, nx - 1) or j in (0, nz - 1)
            s.box((x, .012 + .004 * up, z), (w * (1.04 if up else .9), .014, w * (.9 if up else 1.04)), 'red' if edge else 'y_reed' if up else 'y_reed2', 0)
    for d in (-1, 1):
        s.ball((d * .05, .022, d * .16), .1, 'cream', (1.5, .12, .82), 14)
        s.ball((d * .05 + .17, .022, d * .16), .055, 'cream', (1, .16, 1.1), 10)


@fair
def t_claypot(s):
    """A clay pot in a net of rope, hung up by the origin, with a paper sign on it."""
    y = -.62
    s.lathe((0, y, 0), [(0, 0), (.1, 0), (.17, .05), (.215, .14), (.215, .22), (.17, .31), (.115, .35), (.115, .385), (.14, .41), (.128, .42), (.1, .39), (.1, .35), (0, .33)], 'y_clay', 26)
    s.torus((0, y + .19, 0), .217, .006, 'y_clay2', 'y', 30, 4)
    s.torus((0, y + .225, 0), .215, .005, 'y_clay2', 'y', 30, 4)
    s.torus((0, y + .36, 0), .121, .013, 'rope', 'y', 20, 5)
    for i in range(4):
        a = i / 4 * TAU + .4
        s.limb([(math.cos(a) * r, y + h, math.sin(a) * r) for r, h in ((.05, .004), (.175, .05), (.222, .15), (.222, .22), (.176, .31), (.124, .36))], .008, .008, 'rope', 5, 2, 0)
        s.rod((math.cos(a) * .124, y + .36, math.sin(a) * .124), (0, -.03, 0), .0065, 'rope', 5)
    s.torus((0, -.02, 0), .024, .008, 'rope', 'z', 12, 5)
    s.box((0, y + .18, .222), (.15, .15, .006), 'red', 0, (0, 0, TAU / 8))
    s.ball((0, y + .18, .226), .038, 'yellow', (1, 1, .12), 12)


@fair
def t_shard(s):
    """A piece of a broken pot."""
    rnd = random.Random(4)
    out = [(math.cos(i / 6 * TAU) * rnd.uniform(.055, .095), math.sin(i / 6 * TAU) * rnd.uniform(.055, .095)) for i in range(6)]
    bow = lambda x, z, d: Vector((x, .05 - (x * x + z * z) * 2.4 + d, z))  # noqa: E731
    cards = []
    for d, turn, surf in ((.009, -1, 'y_clay'), (-.009, 1, 'y_clay2')):
        for i in range(6):
            a, b = out[i], out[(i + 1) % 6]
            cards.append(([bow(0, 0, d), bow(*a, d), bow(*b, d)][::turn], surf))
    for i in range(6):
        a, b = out[i], out[(i + 1) % 6]
        cards.append(([bow(*a, -.009), bow(*a, .009), bow(*b, .009), bow(*b, -.009)], 'y_clay2'))
    s._cards(cards, lambda p: Vector((p.x * 4, 1 if p.y > .03 else -1, p.z * 4)))


@fair
def t_whack(s):
    """The stick for the blindfolded: held at the origin, pointing up."""
    bamboo(s, (0, -.22, 0), (0, 1.0, 0), .024, .2, 8)
    s.cyl((0, -.02, 0), .031, .26, 'red', 'y', 10, .006)
    s.torus((0, .12, 0), .031, .007, 'yellow', 'y', 12, 4)
    s.rod((0, -.22, 0), (.05, -.36, .02), .007, 'y_clay2', 5)


@fair
def t_potframe(s):
    """The frame that clay pots hang from: two pairs of crossed canes with a beam 6.2 m long across them, along X, tied with red cloth."""
    for x in (-3.1, 3.1):
        d = 1 if x > 0 else -1
        for z in (-1, 1):
            bamboo(s, (x + d * .16, 0, z * .62), (x - d * .03, 2.92, -z * .13), .05, .5, 10)
            s.lathe((x + d * .16, 0, z * .62), [(.13, 0), (.12, .05), (.06, .09), (0, .09)], 'stone2', 10)
        bamboo(s, (x + d * .11, .82, -.47), (x + d * .11, .82, .47), .03, .4, 8)
        for y, r in ((2.56, .085), (2.62, .09), (2.68, .085)):
            s.torus((x, y, 0), r, .022, 'red', 'x', 14, 5)
        for z in (-1, 1):
            s.torus((x + d * .11, .82, z * .435), .058, .012, 'rope', 'z', 12, 5)
        # Ends of the cloth hang down.
        for z, l in ((.07, .5), (-.05, .36)):
            s.limb([(x + d * .05, 2.6, z), (x + d * .075, 2.6 - l * .5, z * 1.3), (x + d * .05, 2.6 - l, z * 1.7)], .022, .036, 'red', 6, 2, 0)
    bamboo(s, (-3.55, 2.62, 0), (3.55, 2.62, 0), .062, .52, 11)
    for x in (-3.55, 3.55):
        s.ball((x, 2.62, 0), .066, 'brass', (.5, 1, 1), 12)
    # Where the strings are tied, and a paper flower at the middle.
    for i in range(5):
        for k in (-1, 0, 1):
            s.torus(((i - 2) * 1.25 + k * .022, 2.62, 0), .066, .011, 'rope', 'x', 14, 5)
    for i in range(10):
        a = i / 10 * TAU
        s.ball((math.cos(a) * .11, 2.86 + math.sin(a) * .11, 0), .07, 'red' if i % 2 else 'yellow', (1, 1, .35), 10)
    s.ball((0, 2.86, .02), .06, 'cream', (1, 1, .5), 12)


@fair
def t_potstand(s):
    """A short post that the cloth and the stick for the pots wait at."""
    s.lathe((0, 0, 0), [(.15, 0), (.14, .06), (.07, .11), (0, .11)], 'stone2', 14)
    bamboo(s, (0, .05, 0), (0, .86, 0), .045, .3, 11)
    s.ball((0, .86, 0), .05, 'brass', (1, .5, 1), 12)
    s.rod((0, .42, -.02), (.2, .47, .02), .014, 'bamboo2', 7)
    for d in (-1, 1):
        s.ball((d * .05, .5, .045), .042, 'red', (1.2, .8, .6), 10, (0, 0, d * .5))
    s.ball((0, .5, .055), .022, 'yellow', seg=8)


@fair
def t_potneck(s):
    """What is left on the string when the pot is gone: the neck in its loops of rope, with a broken edge."""
    y = -.62
    rnd = random.Random(8)
    n = 26
    cards = []
    rim = [(.14, .41), (.115, .385), (.115, .35)]
    ring = lambda r, h: [Vector((math.cos(i / n * TAU) * r, y + h, math.sin(i / n * TAU) * r)) for i in range(n)]  # noqa: E731
    low = [Vector((math.cos(i / n * TAU) * .162, y + .325 - rnd.uniform(0, .075), math.sin(i / n * TAU) * .162)) for i in range(n)]
    rows = [ring(*r) for r in rim] + [low]
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            cards.append(([a[i], a[j], b[j], b[i]], 'y_clay'))
            cards.append(([b[i], b[j], a[j], a[i]], 'y_clay2'))
    s._cards(cards, lambda p: Vector((p.x, .02, p.z)))
    s.torus((0, y + .36, 0), .121, .013, 'rope', 'y', 20, 5)
    for i in range(4):
        a = i / 4 * TAU + .4
        s.rod((math.cos(a) * .124, y + .36, math.sin(a) * .124), (0, -.03, 0), .0065, 'rope', 5)
        # The net below hangs loose.
        s.limb([(math.cos(a) * r, y + h, math.sin(a) * r) for r, h in ((.124, .36), (.15, .26), (.13, .12), (.10, .02))], .008, .006, 'rope', 5, 2, 0)
    s.torus((0, -.02, 0), .024, .008, 'rope', 'z', 12, 5)


@fair
def t_blind(s):
    """The cloth round the eyes of a bean, in the frame of its body, knotted behind."""
    n, rows = 40, [(-.012, .058), (.0, .08), (.004, .12), (.0, .16), (-.012, .186)]

    def at(a, d, y):
        # The body is round, the face is a flat ball that stands out of it.
        r = .272 * (1 - abs(2 * (y + .32) / .75 - 1) ** 2.5) ** (1 / 2.15) * (1.045 - .1 * (y + .32) / .75) + .012
        c, z = math.sin(a), math.cos(a)
        qa, qb = (c / .172) ** 2 + (z / .1204) ** 2, -2 * z * .172 / .1204 ** 2
        det = qb * qb - 4 * qa * ((.172 / .1204) ** 2 + ((y - .1) / .1445) ** 2 - 1)
        if det > 0 and z > 0:
            r = max(r, (-qb + math.sqrt(det)) / (2 * qa) + .014)
        return Vector((c * (r + d), y, z * (r + d)))

    cards = []
    for (d0, y0), (d1, y1) in zip(rows, rows[1:]):
        for i in range(n):
            a, b = i / n * TAU, (i + 1) / n * TAU
            # Folds of the cloth.
            f = lambda t, y: .004 * math.sin(t * 3 + y * 90)  # noqa: E731
            cards.append(([at(a, d0 + f(a, y0), y0), at(b, d0 + f(b, y0), y0), at(b, d1 + f(b, y1), y1), at(a, d1 + f(a, y1), y1)], 'red'))
    s._cards(cards, lambda p: Vector((p.x, (p.y - .12) * 1.4, p.z)))
    s.ball((0, .12, -.292), .036, 'red', (1.1, .95, .8), 12)
    for x, l, t in ((-1, .3, .35), (1, .24, .2)):
        tail = []
        m = 5
        for j in range(m):
            a, b = j / m, (j + 1) / m
            q = lambda u: Vector((x * (.02 + t * u * .5), .115 - l * u, -.30 - .10 * math.sin(u * 2.2)))  # noqa: E731
            w = lambda u: .02 + .026 * u  # noqa: E731
            pts = [q(a) - Vector((w(a), 0, 0)), q(a) + Vector((w(a), 0, 0)), q(b) + Vector((w(b), 0, 0)), q(b) - Vector((w(b), 0, 0))]
            tail += [(pts, 'red'), (pts[::-1], 'red')]
        s._cards(tail, lambda p: Vector((0, .2, -1)))


@fair
def t_icicle(s):
    """Hangs down from the origin."""
    s.lathe((0, -.2, 0), [(0, 0), (.007, .05), (.014, .12), (.021, .2), (0, .205)], 'ice', 9)


@fair
def t_sweet(s):
    """A sweet in twisted paper."""
    s.ball((0, 0, 0), .042, 'paint', (1.25, .9, .9), 12)
    s.torus((0, 0, 0), .04, .008, 'cream', 'x', 14, 5)
    for d in (-1, 1):
        s.cyl((d * .068, 0, 0), .009, .05, 'paint', 'x', 9, 0, .036, (0, 0, 0 if d > 0 else math.pi))


@fair
def t_feather(s):
    """A white feather that lies along X."""
    cards = []
    out = [(0, 0), (.03, .014), (.08, .024), (.13, .02), (.165, 0)]
    up = lambda x: .03 * math.sin(x / .165 * math.pi)  # noqa: E731
    for (x0, w0), (x1, w1) in zip(out, out[1:]):
        for side in (-1, 1):
            pts = [Vector((x0, up(x0), 0)), Vector((x1, up(x1), 0)), Vector((x1, up(x1) + .004, side * w1)), Vector((x0, up(x0) + .004, side * w0))]
            cards += [(pts, 'white'), (pts[::-1], 'white')]
    s._cards(cards, lambda p: Vector((0, 1, p.z * 6)))
    s.rod((-.035, -.006, 0), (.15, up(.15), 0), .0028, 'cream', 5)


@fair
def t_tugice(s):
    """Snow trodden to ice where the rope lies: a sheet 14 m along X with a low bank of snow round it, and the marks of feet."""
    rnd = random.Random(11)
    n = 56
    edge = []
    for i in range(n):
        a = i / n * TAU
        # Between an oval and a box, with a ragged outline.
        c, d = math.cos(a), math.sin(a)
        k = (abs(c) ** 3.4 + abs(d) ** 3.4) ** (-1 / 3.4)
        r = 1 + .05 * math.sin(a * 5 + .7) + .035 * math.sin(a * 11 + 2) + rnd.uniform(-.02, .02)
        edge.append(Vector((c * k * 7.1 * r, .012, d * k * 1.45 * r)))
    rings = [[Vector((p.x * (1 - (1 - k) * .8), .012 + .005 * (1 - k), p.z * k)) for p in edge] for k in (1, .9, .62, .3, .02)]
    up = lambda p: Vector((0, 1, 0))
    for o, r in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            s._cards([([r[i], r[j], o[j], o[i]], 'ice')], up)
    for f in s.bm.faces:
        f.normal_update()
        if f.normal.y < 0:
            f.normal_flip()
    # Scratches of soles that slid along the rope.
    for i in range(70):
        x, z, l, w = rnd.uniform(-6.2, 6.2), rnd.gauss(0, .5), rnd.uniform(.25, .9), rnd.uniform(.008, .022)
        t = rnd.gauss(0, .12)
        a, o = Vector((math.cos(t), 0, math.sin(t))) * l / 2, Vector((-math.sin(t), 0, math.cos(t))) * w
        m = Vector((x, .0205, max(-1.1, min(1.1, z))))
        s._cards([([m - a, m + o, m + a, m - o], 'snow')], up)
    s.bm.faces.ensure_lookup_table()
    for f in s.bm.faces:
        f.normal_update()
        if f.normal.y < 0:
            f.normal_flip()
    s.fine = .85
    for i in range(n):
        at = edge[i].lerp(edge[(i + 1) % n], rnd.uniform(.1, .6))
        s.ball((at.x * 1.008, -.01, at.z * 1.03), rnd.uniform(.12, .2), 'snow', (3.2, rnd.uniform(.35, .6), 1.15), 12, (0, rnd.uniform(-.3, .3) + (math.pi / 2 if abs(at.x) > 6.4 else 0), 0))
    s.fine = 1


@fair
def t_tugcloth(s):
    """The red cloth knotted round the middle of the rope, which runs along X through the origin. Its two ends hang down."""
    for x, r in ((-.06, .046), (0, .056), (.062, .048)):
        s.torus((x, 0, 0), r, .032, 'y_red', 'x', 18, 9)
    s.ball((0, .0, .085), .05, 'y_red', (1, 1.1, .8), 12)
    cards = []
    n = 6
    for side, tip, twist in ((-1, -.13, .05), (1, .1, -.04)):
        row = []
        for j in range(n + 1):
            f = j / n
            x, w = side * .015 + (tip - side * .015) * f, .035 + .05 * f
            y, z = -.03 - .4 * f, .1 + .02 * math.sin(f * 5 + side) - .03 * f
            row.append((Vector((x - w, y + (.05 if side < 0 else -.05) * (j == n), z + twist * f)), Vector((x + w, y - (.05 if side < 0 else -.05) * (j == n), z - twist * f))))
        for (a, b), (c, d) in zip(row, row[1:]):
            for off, turn in ((.003, 1), (-.003, -1)):
                cards.append(([p + Vector((0, 0, off)) for p in (c, d, b, a)][::turn], 'y_red'))
    s._cards(cards, lambda p: Vector((0, 0, p.z - .08)))
