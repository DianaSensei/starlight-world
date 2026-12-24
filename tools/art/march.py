"""The lantern walk of the autumn festival: paper lanterns on sticks, the small drum that leads the line and the paper flower
that carries a candle out to sea."""
import math

from kit import SURF
from mathutils import Vector

MARCH = {}
TAU = math.tau
# Coloured film over bamboo: the nearer to the candle, the brighter.
SURF.update({'film': ('ffffff', .5, 0, .95, 1), 'film2': ('ffffff', .5, 0, .56, 1), 'film3': ('ffffff', .5, 0, .28, 1), 'filmgold': ('ffd65c', .5, 0, .6, 0), 'filmpink': ('ff9db8', .5, 0, .5, 0), 'filmrose': ('ffc4d0', .5, 0, .85, 0), 'filmleaf': ('8fd07a', .5, 0, .34, 0), 'filmcream': ('fff0d8', .5, 0, .7, 0), 'fringe': ('ffe08a', .85, 0, .3, 0), 'fringe2': ('ff8fae', .85, 0, .3, 0), 'wax': ('fff4dc', .5, 0, .6, 0)})


def march(f):
    MARCH[f.__name__.replace('__', '.')] = f
    return f


def film(s, a, b, c, far, axis=Vector((0, 0, 0))):
    """A three-cornered sheet of film in bands, brighter towards `a`, where the candle is. Normals look away from `axis`."""
    a, b, c = Vector(a), Vector(b), Vector(c)
    n = (b - a).cross(c - a).normalized()
    if n.dot((a + b + c) / 3 - axis) < 0:
        b, c, n = c, b, -n
    at = [a, *[a + (b - a) * k for k in far], b], [a, *[a + (c - a) * k for k in far], c]
    for i, surf in enumerate(('film', 'film2', 'film3')[:len(far) + 1]):
        p, q = at[0][i:i + 2], at[1][i:i + 2]
        s._cards([([p[0], p[1], q[1]] if i == 0 else [p[0], p[1], q[1], q[0]], surf)], lambda _, n=n: n)


def tassel(s, at, k=1.0, surf='red'):
    x, y, z = at
    s.rod((x, y, z), (x, y - .05 * k, z), .006 * k, surf, 5)
    s.ball((x, y - .06 * k, z), .02 * k, 'brass', seg=8)
    s.lathe((x, y - .21 * k, z), [(0, 0), (.03 * k, .004), (.024 * k, .08 * k), (.01 * k, .14 * k), (0, .15 * k)], surf, 8, .25)


@march
def t_starlamp(s):
    """Đèn ông sao: a star of film over bamboo in a hoop with a paper fringe, seen from the front. The origin is its middle."""
    tip, inner, deep = .285, .118, .088
    out = [(math.sin(i / 10 * TAU) * (tip if i % 2 == 0 else inner), math.cos(i / 10 * TAU) * (tip if i % 2 == 0 else inner), 0) for i in range(10)]
    for z in (1, -1):
        mid = (0, 0, deep * z)
        for i in range(10):
            film(s, mid, out[i], out[(i + 1) % 10], (.42, .74))
        for i in range(0, 10, 2):
            s.rod(mid, out[i], .0055, 'bamboo', 5)
    for i in range(10):
        s.rod(out[i], out[(i + 1) % 10], .0065, 'bamboo', 5)
    r = tip + .012
    s.torus((0, 0, 0), r, .009, 'bamboo', 'z', 34, 5)
    # Two rows of cut paper stand round the hoop, one a little ahead of the other.
    n = 44
    cards = []
    for k, (z, long, surf) in enumerate(((.006, .05, 'fringe'), (-.006, .062, 'fringe2'))):
        for i in range(n):
            a, b, m = (i + k / 2) / n * TAU, (i + .86 + k / 2) / n * TAU, (i + .43 + k / 2) / n * TAU
            pts = [Vector((math.sin(a) * r, math.cos(a) * r, z)), Vector((math.sin(b) * r, math.cos(b) * r, z)), Vector((math.sin(m) * (r + long), math.cos(m) * (r + long), z * 2.4))]
            cards += [(pts, surf), ([p + Vector((0, 0, -.002)) for p in pts[::-1]], surf)]
    s._cards(cards, lambda p: Vector((p.x * .3, p.y * .3, 1 if p.z > 0 else -1)))
    for x in (-.19, .19):
        tassel(s, (x, -.24, 0), .8)


@march
def t_carplamp(s):
    """Đèn cá chép: a carp of film that hangs from the origin and looks along Z."""
    mid = -.2
    prof = [(0, 0), (.055, .03), (.093, .09), (.108, .17), (.098, .26), (.07, .35), (.04, .41), (.026, .44)]
    n = 14
    # From the nose to the root of the tail, taller than wide.
    rows = [[Vector((math.cos(j / n * TAU) * r * .74, mid + math.sin(j / n * TAU) * r * 1.14, .22 - z)) for j in range(n)] for r, z in prof]
    for i, (a, b) in enumerate(zip(rows, rows[1:])):
        surf = 'filmcream' if i == 0 else ('film2', 'film', 'film', 'film', 'film2', 'film3', 'film3')[i]
        cards = [([a[j], b[j], b[(j + 1) % n], a[(j + 1) % n]] if i else [a[j], b[j], b[(j + 1) % n]], surf if j in range(1, n // 2) or i != 3 else 'filmgold') for j in range(n)]
        s._cards(cards, lambda p: Vector((p.x * 1.9, p.y - mid, (p.z - .05) * .3)))
    # Hoops of bamboo, and rows of scales drawn on the sides.
    for i in (1, 3, 5):
        r, z = prof[i]
        ring = [Vector((math.cos(j / n * TAU) * r * .74, mid + math.sin(j / n * TAU) * r * 1.14, .22 - z)) for j in range(n)]
        for j in range(n):
            s.rod(ring[j], ring[(j + 1) % n], .0045, 'bamboo', 3)
    for d in (-1, 1):
        for i, z in enumerate((.09, .035, -.02, -.075)):
            for y in (-.045, 0, .045):
                y += .022 * (i % 2)
                r = .108 * (1 - ((z - .05) / .27) ** 2)
                x = .74 * r * math.sqrt(max(0, 1 - (y / (1.14 * r)) ** 2)) + .002
                s.torus((d * x, mid + y, z), .021, .0032, 'fringe2', 'x', 10, 3)
        s.ball((d * .054, mid + .025, .155), .021, 'white', (.5, 1, 1), 10)
        s.ball((d * .063, mid + .025, .159), .012, 'black', (.5, 1, 1), 8)
        s.rod((d * .024, mid - .02, .205), (d * .05, mid - .055, .235), .004, 'fringe', 5)
    fins = [
        # Tail, back, belly, sides.
        ([(0, mid, -.2), (0, mid + .15, -.36), (0, mid + .05, -.32)], 'film3'), ([(0, mid, -.2), (0, mid + .05, -.32), (0, mid - .05, -.32)], 'film2'), ([(0, mid, -.2), (0, mid - .05, -.32), (0, mid - .15, -.36)], 'film3'),
        ([(0, mid + .1, .1), (0, mid + .19, -.02), (0, mid + .14, -.1), (0, mid + .075, -.1)], 'film3'), ([(0, mid - .1, .0), (0, mid - .17, -.09), (0, mid - .075, -.08)], 'film3'),
        ([(.07, mid - .04, .07), (.16, mid - .1, -.02), (.07, mid - .05, .0)], 'film3'), ([(-.07, mid - .04, .07), (-.16, mid - .1, -.02), (-.07, mid - .05, .0)], 'film3'),
    ]
    for pts, surf in fins:
        v = [Vector(p) for p in pts]
        nrm = (v[1] - v[0]).cross(v[2] - v[0]).normalized()
        for sign in (1, -1):
            s._cards([([p + nrm * .002 * sign for p in v][::sign], surf)], lambda _, m=nrm * sign: m)
        for a, b in zip(v, v[1:] + v[:1]):
            s.rod(a, b, .004, 'bamboo', 4)
    s.rod((0, 0, .02), (0, mid + .11, .02), .004, 'dark', 5)
    tassel(s, (0, mid - .115, .05), .8)


@march
def t_harelamp(s):
    """Đèn thỏ: the hare that lives in the moon, crouching, hung up by the origin; it looks along Z."""
    y = -.27
    parts = [((0, y, -.03), .118, (.84, .9, 1.2), 'film'), ((0, y + .085, .115), .076, (.94, .95, 1), 'film2'), ((0, y + .01, -.175), .034, (1, 1, 1), 'filmcream')]
    for at, r, k, surf in parts:
        s.ball(at, r, surf, k, 16)
    for d in (-1, 1):
        s.ball((d * .034, y + .195, .075), .027, 'film3', (.62, 3.0, .5), 10, (-.28, 0, -d * .16))
        s.ball((d * .034, y + .19, .087), .017, 'filmpink', (.6, 3.1, .5), 8, (-.28, 0, -d * .16))
        s.ball((d * .062, y + .1, .158), .013, 'black', (.6, 1.2, .7), 8)
        s.ball((d * .052, y + .068, .167), .014, 'filmpink', (1, .7, .5), 8)
        s.ball((d * .052, y - .095, .07), .034, 'film2', (.8, .55, 1.5), 10)
        s.ball((d * .066, y - .09, -.09), .042, 'film2', (.8, .6, 1.6), 10)
    s.ball((0, y + .078, .19), .008, 'fringe2', seg=6)
    # Bamboo hoops round the body, and the bow under the chin.
    for z in (-.12, .03):
        k = math.sqrt(1 - ((z + .03) / .142) ** 2)
        ring = [Vector((math.cos(j / 16 * TAU) * .101 * k, y + math.sin(j / 16 * TAU) * .108 * k, z)) for j in range(16)]
        for j in range(16):
            s.rod(ring[j], ring[(j + 1) % 16], .004, 'bamboo', 3)
    for d in (-1, 1):
        s.ball((d * .026, y + .026, .142), .022, 'red', (1.3, .8, .6), 8, (0, 0, d * .5))
    s.rod((0, 0, 0), (0, y + .1, 0), .004, 'dark', 5)
    tassel(s, (0, y - .1, -.03), .8)


@march
def t_lampstick(s):
    """The cane a lantern is carried by: one metre up the Y axis from the hand."""
    s.rod((0, -.14, 0), (0, 1, 0), .013, 'bamboo', 7)
    for y in (.16, .44, .72):
        s.torus((0, y, 0), .0128, .003, 'bamboo2', 'y', 8, 4)
    s.cyl((0, -.05, 0), .0165, .13, 'red', 'y', 8, 0)


@march
def t_lotuslamp(s):
    """Hoa đăng: a lotus of paper round a candle, afloat; the origin is the surface of the water."""
    s.lathe((0, 0, 0), [(0, -.02), (.12, -.02), (.2, .012), (.17, .02), (0, .02)], 'filmleaf', 16, .1)
    for ring, (n, root, wide, long, tilt, surf) in enumerate(((9, .1, .062, .16, .42, 'filmpink'), (8, .07, .054, .15, .85, 'filmpink'), (6, .045, .044, .125, 1.2, 'filmrose'))):
        for i in range(n):
            a = (i + ring * .5) / n * TAU
            out, side = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
            up = Vector((0, 1, 0))
            # A petal curls up towards its tip.
            line = [(0, tilt - .25, .55), (.4, tilt, 1), (.78, tilt + .25, .7), (1, tilt + .5, .02)]
            p, pts = out * root + up * .018, []
            last = 0
            for f, e, w in line:
                p = p + (out * math.cos(e) + up * math.sin(e)) * long * (f - last)
                last = f
                pts.append((p - side * wide * w, p + side * wide * w))
            nrm = (up * math.cos(tilt) - out * math.sin(tilt)).normalized()
            for k, (q, r) in enumerate(zip(pts, pts[1:])):
                sf = surf if k else 'filmrose'
                s._cards([([q[0], r[0], r[1], q[1]], sf)], lambda _, m=nrm: m)
                s._cards([([q[1] - nrm * .002, r[1] - nrm * .002, r[0] - nrm * .002, q[0] - nrm * .002], sf)], lambda _, m=-nrm: m)
    s.cyl((0, .05, 0), .022, .075, 'wax', 'y', 10, .004)
    s.lathe((0, .092, 0), [(0, 0), (.011, .012), (.012, .024), (.006, .044), (0, .062)], 'glow', 8)


@march
def t_kiddrum(s):
    """The drum of whoever leads the line, worn on a belt in front of the belly: its middle is the origin, its skin on top."""
    s.lathe((0, 0, 0), [(0, -.1), (.142, -.1), (.168, -.05), (.174, 0), (.168, .05), (.142, .1), (0, .1)], 'red', 24)
    for d in (-1, 1):
        s.cyl((0, d * .102, 0), .143, .012, 'cream', 'y', 24, .004)
        s.torus((0, d * .092, 0), .15, .011, 'gold', 'y', 24, 5)
    for i in range(14):
        a = i / 14 * TAU
        b = (i + .5) / 14 * TAU
        s.rod((math.cos(a) * .16, .085, math.sin(a) * .16), (math.cos(b) * .16, -.085, math.sin(b) * .16), .0045, 'cream', 4)
