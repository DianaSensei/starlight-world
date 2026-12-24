"""What the people of the town wear besides their hats: aprons, robes, shawls, beards, glasses, and what hangs on them.

Everything lies on the body of a bean and shares its origin, see beans.py: angles count from the front towards its left hand.
The models are called d_wear_* and go into dress.bin. Cloth, hides and hair take their colour from each copy;
apps/web/src/view/wear.ts says who wears what."""
import math
from contextlib import contextmanager

from mathutils import Vector

from beans import curve, on, ribbon, wide

PI = math.pi
TAU = math.tau
WEAR = {}


def model(fn):
    WEAR['d_wear_' + fn.__name__.rstrip('_')] = fn
    return fn


# ------------------------------------------------------------------ tailoring
def soft(a, b, v):
    t = min(1, max(0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def under(a):
    """Height right below the hem of the face at an angle: cloth goes up beside it, never over it."""
    x = min(.999, abs(math.sin(a)) * 1.416) if abs(a) < 1.5 else .999
    return .1 - .158 * math.sqrt(1 - x * x)


def keyed(keys, ring=False):
    """A smooth line through (angle, height). `ring`: it goes round the body and meets itself."""
    if ring:
        keys = [(keys[-1][0] - TAU, keys[-1][1]), *keys, (keys[0][0] + TAU, keys[0][1]), (keys[1][0] + TAU, keys[1][1])]

    def f(a):
        if ring:
            a %= TAU
        else:
            a = min(keys[-1][0], max(keys[0][0], a))
        k = next((i for i in range(len(keys) - 1) if keys[i][0] <= a <= keys[i + 1][0]), 0)
        (x0, y0), (x1, y1) = keys[k], keys[k + 1]
        slope = lambda i: (keys[min(i + 1, len(keys) - 1)][1] - keys[max(i - 1, 0)][1]) / max(1e-6, keys[min(i + 1, len(keys) - 1)][0] - keys[max(i - 1, 0)][0])  # noqa: E731
        t, w = (a - x0) / (x1 - x0), x1 - x0
        return y0 * (1 + 2 * t) * (1 - t) ** 2 + slope(k) * w * t * (1 - t) ** 2 + y1 * t * t * (3 - 2 * t) + slope(k + 1) * w * t * t * (t - 1)
    return f


def same(f):
    """The same on both sides."""
    def g(a):
        a = abs((a + PI) % TAU - PI)
        return f(a)
    return g


# Over the left shoulder and under the right arm.
SLING = keyed([(0, -.08), (.4, -.052), (.62, -.014), (.8, .07), (1.0, .16), (1.35, .222), (1.75, .232), (2.4, .185), (PI, .07), (3.9, -.06), (4.71, -.15), (5.48, -.15), (5.93, -.11)], True)


def drape(s, a0, a1, top, foot, surf, cols=28, rows=9, out=.009, thick=.007, fall=-.17, folds=None, wrap=False):
    """A sheet of cloth over the body from angle a0 to a1 with its edges at the heights top(a) and foot(a). Below `fall` it hangs straight down.
    folds(a, v): how far it stands off besides, v from 0 at the top to 1 at the foot. surf: a name, or surf(i, j) for each field.
    Gives back the place on it at an angle and a height."""
    def at(a, y, lift=0.0):
        t, f = top(a), foot(a)
        r = wide(max(y, fall)) + out + lift + (folds(a, min(1, max(0, (t - y) / max(1e-4, t - f)))) if folds else 0)
        return Vector((math.sin(a) * r, y, math.cos(a) * r))
    angle = lambda i: a0 + (a1 - a0) * i / cols  # noqa: E731
    n = cols if wrap else cols + 1
    grid = [[at(angle(i), top(angle(i)) + (foot(angle(i)) - top(angle(i))) * j / rows) for i in range(n)] for j in range(rows + 1)]
    back = [[p - Vector((p.x, 0, p.z)).normalized() * thick for p in row] for row in grid]
    by = {}
    put = lambda i, j, poly: by.setdefault(surf if isinstance(surf, str) else surf(min(i, cols - 1), min(j, rows - 1)), []).append(poly)  # noqa: E731
    for i in range(cols):
        k = (i + 1) % n
        for j in range(rows):
            put(i, j, [grid[j][i], grid[j + 1][i], grid[j + 1][k], grid[j][k]])
            if grid[j + 1][i].y < fall + .02:
                put(i, j, [back[j][k], back[j + 1][k], back[j + 1][i], back[j][i]])
        put(i, 0, [grid[0][i], grid[0][k], back[0][k], back[0][i]])
        put(i, rows, [grid[rows][k], grid[rows][i], back[rows][i], back[rows][k]])
    if not wrap:
        for j in range(rows):
            put(0, j, [grid[j + 1][0], grid[j][0], back[j][0], back[j + 1][0]])
            put(cols, j, [grid[j][cols], grid[j + 1][cols], back[j + 1][cols], back[j][cols]])
    for name, polys in by.items():
        s.faces(polys, name)
    return at


def patch(s, at, a0, a1, y0, y1, surf, lift=.006, cols=10, rows=4, belly=.0, lip=None):
    """A piece sewn onto a sheet: a pocket that bulges by `belly`, with a lip along its upper edge."""
    def on_it(a, y, more=0.0):
        u, v = (a - a0) / (a1 - a0), (y - y0) / (y1 - y0)
        return at(a, y, lift + more + belly * max(0, math.sin(PI * min(1, max(0, u)))) ** .6 * (.35 + .65 * v))
    spot = lambda i, j, m=0.0: on_it(a0 + (a1 - a0) * i / cols, y0 + (y1 - y0) * j / rows, m)  # noqa: E731
    low = lambda i, j: at(a0 + (a1 - a0) * i / cols, y0 + (y1 - y0) * j / rows, -.002)  # noqa: E731
    polys = [[spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)] for i in range(cols) for j in range(rows)]
    edge = []
    for i in range(cols):
        edge += [[spot(i + 1, 0), spot(i, 0), low(i, 0), low(i + 1, 0)], [spot(i, rows), spot(i + 1, rows), low(i + 1, rows), low(i, rows)]]
    for j in range(rows):
        edge += [[spot(0, j), spot(0, j + 1), low(0, j + 1), low(0, j)], [spot(cols, j + 1), spot(cols, j), low(cols, j), low(cols, j + 1)]]
    s.faces(polys + edge, surf)
    if lip:
        h = .011
        s.faces([[on_it(a0 + (a1 - a0) * i / cols, y1 - h, .0035), on_it(a0 + (a1 - a0) * (i + 1) / cols, y1 - h, .0035), on_it(a0 + (a1 - a0) * (i + 1) / cols, y1 + .001, .0035), on_it(a0 + (a1 - a0) * i / cols, y1 + .001, .0035)] for i in range(cols)], lip)
    return on_it


def stitches(s, at, line, surf='welt', step=.0145, long=.0088, w=.0034, lift=.0013):
    """Stitches along (angle, height) points on a sheet."""
    pts = [at(a, y, lift) for a, y, _ in curve([(a, y, 0) for a, y in line], 10)]
    quads = []
    walk, i = step / 2, 0
    total = 0.0
    while i < len(pts) - 1:
        a, b = pts[i], pts[i + 1]
        d = (b - a).length
        if total + d < walk:
            total += d
            i += 1
            continue
        c = a.lerp(b, (walk - total) / max(1e-6, d))
        along = (b - a).normalized()
        n = Vector((c.x, 0, c.z)).normalized()
        side = n.cross(along).normalized()
        p, q = along * long / 2, side * w / 2
        quads.append([c - p - q, c + p - q, c + p + q, c - p + q])
        walk += step
    s.faces(quads, surf)


def mark(s, at, a, y, line, surf, lift=.0016, r=.25):
    """A flat shape in metres around the point (a, y), printed or sewn on a sheet."""
    mid = at(a, y, lift)
    ring = [at(a + px / r, y + py, lift) for px, py in line]
    s.faces([[mid, ring[i], ring[(i + 1) % len(ring)]] for i in range(len(ring))], surf)


def disc(r, n=12, k=1.0, turn=0.0):
    return [(math.cos(turn + i / n * TAU) * r, math.sin(turn + i / n * TAU) * r * k) for i in range(n)]


@contextmanager
def facing(s, p, n=None, roll=0.0, k=1.0):
    """Inside, +Z looks away from the body at `p` and +Y goes up; all is `k` times as large."""
    z = (Vector(n) if n else Vector((p[0], 0, p[2]))).normalized()
    x = Vector((0, 1, 0)).cross(z).normalized()
    y = z.cross(x)
    s.turn(p, (x * math.cos(roll) + y * math.sin(roll)) * k, (y * math.cos(roll) - x * math.sin(roll)) * k, z * k)
    yield s
    s.frame = None


def button(s, p, r=.0125, surf='brass', holes='dark'):
    with facing(s, p):
        s.cyl((0, 0, .002), r, .007, surf, 'z', 10, .002)
        if holes:
            for x in (-1, 1):
                s.stud((x * r * .32, 0, .0056), r * .17, .0006, holes, 5)


def bow(s, p, k=1.0, surf='cloth', dark='hem'):
    """The knot of a tie: two loops and two ends."""
    with facing(s, p):
        for x in (-1, 1):
            loop = [(x * .004, 0, .004), (x * .022 * k, .016 * k, .011), (x * .043 * k, .013 * k, .012), (x * .047 * k, -.004 * k, .01), (x * .026 * k, -.007 * k, .008), (x * .004, -.002, .006)]
            s.limb(loop, .0078 * k, .0078 * k, surf, 6, 3, .1)
            s.limb([(x * .003, -.002, .006), (x * .016 * k, -.034 * k, .015), (x * .021 * k, -.074 * k, .011)], .0085 * k, .0105 * k, surf, 6, 3, .1)
        s.ball((0, 0, .01), .0125 * k, dark, (1.1, 1, .8), 8)


def loop(s, height, r, surf, seg=36, ring=6, out=0.0, flat=1.0, twist=0, base=None):
    """A cord or a rolled cloth all round the body, `height(a)` high. `base`: its radius, if it does not lie on the body."""
    spot = lambda a: Vector((math.sin(a) * base, height(a), math.cos(a) * base)) if base else Vector(on(a, height(a), out + r * .55))  # noqa: E731
    rows = []
    for i in range(seg):
        a = i / seg * TAU
        p = spot(a)
        n = Vector((p.x, 0, p.z)).normalized()
        q = spot(a + .03)
        down = (q - p).normalized().cross(n).normalized()
        k = r * (1 + (.14 * math.sin(i * 2.4) if twist else 0))
        rows.append([p + n * math.cos(b) * k * flat + down * math.sin(b) * k for b in (j / ring * TAU + i * twist for j in range(ring))])
    if isinstance(surf, str):
        s.loft([*rows, rows[0]], surf, (False, False))
        return
    by = {}
    for i in range(seg):
        for j in range(ring):
            a, b, k = rows[i], rows[(i + 1) % seg], (j + 1) % ring
            by.setdefault(surf(i, j), []).append([a[j], a[k], b[k], b[j]])
    for name, polys in by.items():
        s.faces(polys, name)


# -------------------------------------------------------------------- aprons
CORNER = .66


def bib(a, waist=-.098, wide_=1.16):
    k = abs(a)
    if k < CORNER:
        return under(a) - .004
    return under(CORNER) - .004 + (waist - under(CORNER) + .004) * soft(CORNER, wide_, k) ** .75


def cotton(a, v):
    return .0075 * v * v * (1.3 + math.sin(a * 8 + .6) + .4 * math.sin(a * 17))


def apron_sheet(s, surf, **kw):
    return drape(s, -1.16, 1.16, bib, lambda a: -.274 + .05 * (abs(a) / 1.16) ** 4, surf, 30, 9, **kw)


@model
def apron(s):
    """Of cotton, with a pocket, a tie behind the back and straps around the neck."""
    hem = lambda i, j: 'hem' if j == 8 or i in (0, 29) else 'cloth'  # noqa: E731
    at = apron_sheet(s, hem, folds=cotton)
    stitches(s, at, [(-1.02, -.215), (-.8, -.24), (-.4, -.248), (0, -.25), (.4, -.248), (.8, -.24), (1.02, -.215)])
    lies = patch(s, at, -.47, .47, -.212, -.125, 'cloth', .004, 12, 4, .009, 'hem')
    stitches(s, lies, [(-.42, -.13), (-.43, -.18), (-.4, -.205), (0, -.207), (.4, -.205), (.43, -.18), (.42, -.13)], step=.013)
    stitches(s, lies, [(.0, -.2), (.0, -.17), (.0, -.13)], step=.013)
    for x in (-1, 1):
        ribbon(s, x, [at(x * .6, -.012, .003)], [(.7, .03), (.86, .11), (1.1, .185), (1.6, .222), (2.3, .23), (PI, .232)], [], .0125, .0045, 'hem')
        stitches(s, at, [(x * .57, -.012), (x * .63, -.012)], step=.008, long=.005)
    ribbon(s, 1, [at(1.13, -.106, .002)], [(1.3, -.106), (1.8, -.1), (2.5, -.096), (PI, -.095), (TAU - 2.5, -.096), (TAU - 1.8, -.1), (TAU - 1.3, -.106)], [at(-1.13, -.106, .002)], .0115, .005, 'hem')
    bow(s, on(PI, -.093, .006), 1.15)
    # A wooden spoon looks out of the pocket.
    p, q = lies(.24, -.15, -.004), lies(.17, -.062, .004)
    s.rod(p, q, .0062, 'wood', 7)
    with facing(s, q, roll=.25):
        s.ball((0, .017, 0), .0185, 'wood', (.85, 1.2, .5), 10)


@model
def towel(s):
    """A checked cloth over the tie at the right hip."""
    checks = lambda i, j: 'check' + str((i % 3 == 1) + (j % 3 == 1))  # noqa: E731
    drape(s, -1.12, -.8, lambda a: -.092, lambda a: -.225 - .012 * math.sin(a * 9), checks, 8, 9, .02, .009, folds=lambda a, v: .006 * math.sin(a * 21) * (.4 + v))


@model
def dye(s):
    """What a dyer cannot wash out of an apron any more, and a strip of cloth just out of the tub."""
    bare = drape(None_(), -1.16, 1.16, bib, lambda a: -.274 + .05 * (abs(a) / 1.16) ** 4, 'cloth', 2, 2, folds=cotton)
    spots = [(-.72, -.12, .034, 'silkblue'), (-.86, -.19, .021, 'silkblue'), (.62, -.08, .026, 'silkpink'), (.8, -.16, .036, 'silkviolet'), (.68, -.225, .02, 'silkgold'), (-.6, -.235, .024, 'silkgreen'), (.95, -.11, .014, 'silkpink'), (-.38, -.09, .019, 'silkgold'), (.12, -.235, .017, 'silkblue'), (-.98, -.15, .013, 'silkgreen'), (.3, -.092, .013, 'silkviolet')]
    for n, (a, y, r, c) in enumerate(spots):
        ring = [(math.cos(t) * r * k, math.sin(t) * r * k * .92 - (r * .5 if i == 9 else 0)) for i in range(12) for t, k in ((i / 12 * TAU, 1 + .22 * math.sin(i * 2.7 + n * 1.9) + .1 * math.sin(i * 5.1 + n)),)]
        mark(s, bare, a, y, ring, c, .0022)
        for i in range(3):
            t = n * 1.7 + i * 2.2
            mark(s, bare, a + math.cos(t) * r * 1.7 / .25, y + math.sin(t) * r * 1.45, disc(r * (.16 + .05 * i), 6), c, .0022)
    waves = lambda i, j: 'silkblue' if (j + (i in (2, 3))) % 3 else 'glaze'  # noqa: E731
    drape(s, .86, 1.2, lambda a: -.09, lambda a: -.24 + .01 * math.sin(a * 11), ('silkblue' if not waves else waves), 6, 9, .021, .009, folds=lambda a, v: .006 * math.sin(a * 23) * (.4 + v))


class None_:
    """Takes a drawing and keeps nothing: for asking where a sheet lies."""
    frame = None

    def faces(self, *_):
        return self


@model
def leather(s):
    """The thick apron of whoever saws or forges: riveted corners, crossed straps, a row of pockets."""
    edge = lambda i, j: 'hide2' if j in (0, 8) or i in (0, 29) else 'hide'  # noqa: E731
    at = apron_sheet(s, edge, out=.011, thick=.011, folds=lambda a, v: .004 * v * (1 + math.sin(a * 5 + 1)))
    stitches(s, at, [(-1.0, -.12), (-1.03, -.2), (-.85, -.232), (-.4, -.246), (0, -.248), (.4, -.246), (.85, -.232), (1.03, -.2), (1.0, -.12)], step=.0165)
    lies = patch(s, at, -.6, .6, -.222, -.13, 'hide', .004, 15, 4, .011, 'hide2')
    for a in (-.2, .2):
        stitches(s, lies, [(a, -.214), (a, -.17), (a, -.134)], step=.013)
    stitches(s, lies, [(-.56, -.136), (-.565, -.2), (-.5, -.216), (0, -.217), (.5, -.216), (.565, -.2), (.56, -.136)], step=.0165)
    for a in (-.58, .58):
        for y in (-.128, -.214):
            with facing(s, lies(a, y, .002)):
                s.stud((0, 0, 0), .0075, .0048, 'copper', 7)
    for x in (-1, 1):
        ribbon(s, x, [at(x * .58, -.015, .004)], [(.7, .03), (.86, .11), (1.1, .185), (1.55, .212), (2.1, .17), (2.65, .075), (PI, 0), (3.6, -.068), (4.1, -.1), (4.6, -.108), (TAU - 1.3, -.108)], [at(-x * 1.13, -.108, .003)], .0155, .006, 'hide2')
        with facing(s, at(x * .585, -.012, .012)):
            s.cyl((0, 0, 0), .0125, .006, 'brass', 'z', 10, .002)
            s.stud((0, 0, .003), .006, .004, 'copper', 6)
    with facing(s, on(PI, 0, .012)):
        s.box((0, 0, 0), (.04, .04, .008), 'hide', .006, (0, 0, PI / 4))
        s.stud((0, 0, .004), .008, .005, 'copper', 7)


@model
def tools(s):
    """What sticks out of the pockets of a carpenter: chisels, a flat pencil, a folding rule, and a mallet at the hip."""
    at = drape(None_(), -1.16, 1.16, bib, lambda a: -.274, 'hide', 2, 2, .02)
    for a, h, lean in ((-.46, .062, -.1), (-.33, .05, .05), (.38, .058, .1)):
        p = at(a, -.14, .002)
        with facing(s, p, roll=lean):
            s.box((0, .012, 0), (.013, .05, .005), 'steel', .001)
            s.lathe((0, .036, 0), [(.0075, 0), (.0115, .004), (.0085, .012), (.0125, h * .55), (.0115, h * .85), (.005, h)], 'wood', 9)
            s.torus((0, .0385, 0), .0108, .0028, 'brass', 'y', 10, 5)
            s.torus((0, .034 + h * .82, 0), .0118, .0026, 'red', 'y', 10, 5)
    with facing(s, at(.0, -.135, .002), roll=-.08):
        s.box((-.012, .03, 0), (.013, .1, .009), 'yellow', .002)
        s.box((-.012, .028, .0052), (.0022, .08, .0012), 'black', 0)
        s.box((.003, .024, 0), (.013, .088, .009), 'yellow', .002)
        for i in range(7):
            s.box((.0055, -.012 + i * .0115, .005), (.0075 if i % 2 else .0045, .0016, .0012), 'black', 0)
    with facing(s, at(.16, -.135, .003), roll=.14):
        s.box((0, .024, 0), (.0115, .09, .0085), 'red', .002)
        s.lathe((0, .069, 0), [(.0062, 0), (.0024, .014), (0, .019)], 'wood', 6)
        s.ball((0, .0865, 0), .0026, 'black', seg=5)
    # A mallet in a loop at the right side.
    p = Vector(on(-1.42, -.135, .03))
    with facing(s, p, roll=.06):
        s.rod((0, -.09, 0), (0, .05, 0), .0095, 'wood2', 8)
        s.box((0, .062, 0), (.082, .046, .044), 'wood', .008)
        for x in (-1, 1):
            s.box((x * .0415, .062, 0), (.004, .04, .038), 'wood2', .004)
        s.torus((0, .024, -.004), .0165, .0055, 'leather2', 'y', 12, 5)
        s.box((0, .032, -.022), (.026, .038, .007), 'leather2', .002)


@model
def tongs(s):
    """Of a smith: tongs and a forge hammer at the hips, and scorched holes."""
    at = drape(None_(), -1.16, 1.16, bib, lambda a: -.274, 'hide', 2, 2, .0118)
    for n, (a, y, r) in enumerate(((-.8, -.1, .012), (.78, -.2, .015), (.35, -.095, .01), (-.7, -.235, .01), (.95, -.13, .009), (-.2, -.24, .008))):
        mark(s, at, a, y, [(x * (1 + .25 * math.sin(i * 2.9 + n)), z) for i, (x, z) in enumerate(disc(r * 1.6, 10))], 'leather2', .0014)
        mark(s, at, a, y, [(x * (1 + .3 * math.sin(i * 2.9 + n)), z) for i, (x, z) in enumerate(disc(r, 9))], 'black', .0024)
    p = Vector(on(1.4, -.12, .03))
    with facing(s, p, roll=-.08):
        for x in (-1, 1):
            s.limb([(x * .009, -.125, 0), (x * .017, -.07, 0), (x * .006, -.01, 0), (0, .012, 0), (-x * .013, .028, 0), (-x * .012, .05, 0), (-x * .002, .062, 0)], .0062, .0058, 'nail', 6, 3, 0)
        s.cyl((0, .012, .004), .0105, .014, 'iron', 'z', 9, .002)
        s.torus((0, -.02, -.003), .019, .005, 'leather2', 'y', 12, 5)
        s.box((0, -.01, -.022), (.03, .036, .007), 'leather2', .002)
    p = Vector(on(-1.42, -.125, .032))
    with facing(s, p, roll=.07):
        s.rod((0, -.1, 0), (0, .052, 0), .0098, 'wood2', 8)
        s.box((0, .058, 0), (.05, .043, .04), 'iron2', .007)
        s.cyl((-.037, .058, 0), .017, .034, 'iron2', 'x', 9, .004)
        s.box((.036, .058, 0), (.03, .02, .036), 'iron2', .004, (0, 0, .1))
        s.torus((0, .022, -.004), .0165, .0055, 'leather2', 'y', 12, 5)
        s.box((0, .03, -.022), (.026, .038, .007), 'leather2', .002)


@model
def goggles(s):
    """Pushed down around the neck."""
    loop(s, same(keyed([(0, -.078), (.5, -.055), (.85, .04), (1.3, .13), (2.2, .17), (PI, .175)])), .013, 'leather2', 34, 6, .004, .5)
    for x in (-1, 1):
        with facing(s, on(x * .2, -.083, .017)):
            s.cyl((0, 0, 0), .043, .03, 'leather2', 'z', 16, .006, .038)
            s.torus((0, 0, .015), .034, .0072, 'brass', 'z', 18, 6)
            s.ball((0, 0, .011), .031, 'glazebrown', (1, 1, .34), 14)
            s.ball((-.011, .012, .0205), .0065, 'white', (1.3, .8, .35), 6)
    with facing(s, on(0, -.08, .032)):
        s.box((0, 0, 0), (.024, .011, .008), 'brass', .003)


# ------------------------------------------------------------- robes, shirts
@model
def robe(s):
    """A long cloth over the left shoulder, laid in folds that run down to the right hip."""
    foot = lambda a: -.282 + .008 * math.sin(a * 7)  # noqa: E731

    def folds(a, v):
        # They run together at the right side, where there is little room.
        return .013 * abs(math.sin(PI * (v * 5 + .22 * math.sin(a * 2)))) ** .7 + .009 * v * v * (1 + math.sin(a * 9 + 2))
    at = drape(s, 0, TAU, SLING, foot, lambda i, j: 'hem' if j == 19 else 'cloth', 44, 20, .009, .009, -.16, folds, True)
    loop(s, SLING, .0135, 'cloth', 44, 6, .008, 1.05, .35)
    # The end of it is thrown back over the shoulder.
    drape(s, 1.62, 2.35, lambda a: .236, lambda a: -.13 + .02 * math.sin(a * 5), lambda i, j: 'hem' if j in (9, 10) or i in (0, 7) else 'cloth', 8, 12, .03, .008, -.02, lambda a, v: .008 * math.sin(a * 15) * (.4 + v))
    stitches(s, at, [(-.9, -.262), (-.4, -.262), (0, -.262), (.5, -.262), (1.0, -.262), (1.5, -.262)], 'gold', .02, .012, .004)


@model
def beads(s):
    """A long string of wooden beads with a tassel."""
    line = same(keyed([(0, -.158), (.3, -.142), (.62, -.09), (.86, -.005), (1.1, .1), (1.5, .185), (2.2, .222), (PI, .228)]))
    loop(s, line, .0036, 'cord', 30, 4, .024)
    n = 17
    for i in range(n):
        a = (i / (n - 1) - .5) * 2 * 1.06
        # Even steps along the string, not along the angle.
        a = math.copysign(abs(a) ** .86, a)
        big = i == n // 2
        s.ball(on(a, line(a), .027), .0165 if big else .0125, 'glazebrown' if not big else 'gold', seg=8 if big else 7)
    p = Vector(on(0, line(0) - .017, .029))
    s.rod(p, p - Vector((0, .013, 0)), .0042, 'gold', 6)
    s.lathe(p - Vector((0, .055, 0)), [(.0155, 0), (.0145, .02), (.0075, .04), (.003, .044)], 'silkred', 10, .16)


@model
def shirt(s):
    """The loose shirt of the delta: buttons down the front, two wide pockets, open at the sides."""
    top = same(lambda a: under(a) - .003 if a < .785 else keyed([(.785, .09), (.95, .152), (1.3, .2), (2.2, .222), (PI, .226)])(a))
    foot = same(lambda a: -.248 + .062 * max(0, 1 - abs(a - PI / 2) / .1) ** .8)
    at = drape(s, 0, TAU, top, foot, lambda i, j: 'hem' if j in (0, 11) else 'cloth', 52, 12, .009, .008, -.15, lambda a, v: .009 * v * v * (1 + math.sin(a * 7 + 1)) + .0025 * (1 + math.sin(a * 13 + v * 3)), True)
    lies = patch(s, at, -.075, .075, -.244, -.064, 'hem', .003, 2, 9)
    for y in (-.082, -.127, -.172, -.217):
        button(s, lies(0, y, .001), .0118, 'mother')
    for x in (-1, 1):
        a0, a1 = sorted((x * .2, x * .72))
        pocket = patch(s, at, a0, a1, -.226, -.135, 'cloth', .003, 7, 4, .009, 'hem')
        stitches(s, pocket, [(a0 + .04, -.14), (a0 + .04, -.2), (a0 + .09, -.219), (a1 - .09, -.219), (a1 - .04, -.2), (a1 - .04, -.14)], step=.0125)
    stitches(s, at, [(1.75, -.225), (2.3, -.229), (PI, -.229), (4.0, -.229), (4.53, -.225)], step=.018)


@model
def tunic(s):
    """The long robe of scholars: it closes at the right side, with knotted buttons, and has round signs of long life in its silk."""
    top = same(lambda a: under(a) - .003 if a < .785 else keyed([(.785, .09), (.95, .152), (1.3, .2), (2.2, .222), (PI, .226)])(a))
    foot = lambda a: -.291 + .006 * math.sin(a * 6)  # noqa: E731
    at = drape(s, 0, TAU, top, foot, lambda i, j: 'hem' if j in (0, 13) else 'cloth', 52, 14, .009, .008, -.15, lambda a, v: .012 * v * v * (1 + math.sin(a * 7 + .4)) + .002 * (1 + math.sin(a * 13)), True)
    seam = [(.05, -.066), (-.15, -.08), (-.45, -.088), (-.8, -.08), (-1.1, -.09), (-1.22, -.14), (-1.25, -.2), (-1.26, -.27)]
    line = [at(a, y, .003) for a, y, _ in curve([(a, y, 0) for a, y in seam], 4)]
    s.limb(line, .0046, .0046, 'silkgold', 5, 1, 0)
    for a, y in ((-.12, -.079), (-.5, -.088), (-.9, -.081), (-1.21, -.135), (-1.255, -.215)):
        with facing(s, at(a, y, .006)):
            s.ball((0, 0, .002), .0088, 'gold', seg=8)
            for x in (-1, 1):
                s.torus((x * .0155, 0, .0), .0075, .003, 'silkgold', 'z', 9, 4)
    for a, y in ((-.42, -.185), (.42, -.185), (1.3, -.16), (2.1, -.14), (2.1, .06), (3.0, -.19), (3.0, -.03), (3.0, .12), (4.0, -.12), (4.1, .07), (4.85, -.2), (1.25, .03), (5.05, .02)):
        k = 1.0 if y < -.1 else .86
        with_ring(s, at, a, y, k)


def with_ring(s, at, a, y, k):
    """A round sign: a ring with bars across it."""
    def quad(x0, y0, x1, y1):
        return [at(a + px / .25, y + py, .0018) for px, py in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    polys = []
    n = 14
    for i in range(n):
        t0, t1 = i / n * TAU, (i + 1) / n * TAU
        polys.append([at(a + math.cos(t) * r * k / .25, y + math.sin(t) * r * k, .0018) for r, t in ((.0225, t0), (.0275, t0), (.0275, t1), (.0225, t1))])
    for x0, y0, x1, y1 in ((-.013, .0105, .013, .014), (-.0095, .003, .0095, .0065), (-.013, -.0045, .013, -.001), (-.0095, -.012, .0095, -.0085), (-.0019, -.018, .0019, .018)):
        polys.append(quad(x0 * k, y0 * k, x1 * k, y1 * k))
    s.faces(polys, 'silkgold')


VEST = keyed([(.5, -.03), (.62, .002), (.785, .075), (.95, .15), (1.3, .196), (2.2, .216), (PI, .22)])


@model
def vest(s):
    """Open in front, with piping, brass buttons, two pockets, and a lantern stitched on the back."""
    top = same(VEST)
    foot = same(keyed([(.5, -.168), (.6, -.195), (.8, -.21), (1.3, -.205), (PI, -.212)]))
    at = drape(s, .5, TAU - .5, top, foot, 'cloth', 44, 11, .011, .01, -.16, lambda a, v: .006 * v * v * (1 + math.sin(a * 6)))
    rim = [(a, top(a) - .002) for a in (.52, .62, .72, .85, 1.0, 1.3, 1.7, 2.2, 2.7, PI, 3.58, 4.08, 4.58, 4.98, 5.28, 5.43, 5.56, 5.66, TAU - .52)]
    s.limb([at(a, y, .001) for a, y in rim], .006, .006, 'silkgold', 5, 2, 0)
    for x in (1, -1):
        f = lambda a: a if x > 0 else TAU - a  # noqa: E731, B023
        s.limb([at(f(.515), y, .001) for y in (-.03, -.08, -.13, -.168)] + [at(f(a), foot(a) + .003, .001) for a in (.56, .64, .75)], .006, .006, 'silkgold', 5, 2, 0)
        a0, a1 = sorted((f(.72), f(1.2)))
        pocket = patch(s, at, a0, a1, -.185, -.105, 'cloth', .003, 6, 3, .008, 'hem')
        stitches(s, pocket, [(a0 + .04, -.11), (a0 + .04, -.165), (a0 + .09, -.178), (a1 - .09, -.178), (a1 - .04, -.165), (a1 - .04, -.11)], step=.0125)
    for y in (-.055, -.1, -.145):
        button(s, at(.585, y, .002), .0115)
    # A lantern in gold thread on the back.
    a, y = PI, .02
    mark(s, at, a, y, [(px * (1 + .0 * py), py) for px, py in disc(.05, 18, .92)], 'silkred', .0018)
    for k in (-.026, 0, .026):
        w = math.sqrt(max(0, .05 ** 2 - (k / .92) ** 2))
        s.limb([at(a + px / .25, y + k, .003) for px in (-w, 0, w)], .0028, .0028, 'silkgold', 4, 3, 0)
    for k, w in ((.052, .024), (-.052, .02)):
        mark(s, at, a, y + k, [(-w, -.006), (w, -.006), (w, .006), (-w, .006)], 'silkgold', .0028)
    for px in (-.012, 0, .012):
        s.limb([at(a + px / .25, y - .056, .003), at(a + px * 1.2 / .25, y - .09, .003)], .0025, .0025, 'silkgold', 4, 1, 0)


@model
def lamp(s):
    """A small lantern that burns at the right hip."""
    p = Vector(on(-1.12, -.105, .02))
    n = Vector((p.x, 0, p.z)).normalized()
    s.box(p, (.024, .04, .012), 'leather2', .004, (0, math.atan2(n.x, n.z), 0))
    c = p + n * .034
    s.limb([p + Vector((0, .008, 0)) + n * .004, p + n * .024 + Vector((0, .016, 0)), c + Vector((0, .004, 0))], .004, .004, 'nail', 5, 3, 0)
    o = c - Vector((0, .064, 0))
    s.torus(c - Vector((0, .006, 0)), .009, .0028, 'brass', 'x', 10, 4)
    s.lathe(o, [(.02, .038), (.024, .044), (.012, .05), (0, .052)], 'brass', 12)
    s.lathe(o, [(.0, -.04), (.014, -.04), (.018, -.036), (.018, -.031)], 'brass', 12)
    s.lathe(o, [(.018, -.031), (.031, -.018), (.0275, -.012), (.0375, 0), (.0325, .006), (.0375, .013), (.029, .026), (.02, .038)], 'flame', 16)
    s.lathe(o - Vector((0, .075, 0)), [(.0095, 0), (.0085, .018), (.003, .034)], 'silkred', 8, .16)


@model
def overall(s):
    """Trousers with a bib, straps with big buttons, a pocket and a patch."""
    waist = -.088
    top = same(lambda a: bib(a, waist, 1.05) if a < 1.05 else waist)
    foot = lambda a: -.303  # noqa: E731
    at = drape(s, -PI, PI, top, foot, lambda i, j: 'hem' if j == 0 else 'cloth', 44, 11, .0115, .01, -.33, lambda a, v: .004 * (1 + math.sin(a * 5)) * v + .0025 * (1 + math.sin(a * 11 + v * 5)), True)
    stitches(s, at, [(-.95, waist - .012), (-.75, waist - .016), (-.4, waist - .02), (0, waist - .021), (.4, waist - .02), (.75, waist - .016), (.95, waist - .012)], step=.0135)
    for x in (-1, 1):
        # Seams down the sides and pockets that open slantwise.
        for d in (-.022, .022):
            stitches(s, at, [(x * PI / 2 + d, waist - .01), (x * PI / 2 + d, -.17), (x * PI / 2 + d, -.27)], step=.0145)
        stitches(s, at, [(x * 1.0, waist - .012), (x * 1.12, -.14), (x * 1.42, -.165)], step=.012)
        ribbon(s, x, [at(x * .55, -.022, .003)], [(.7, .03), (.86, .11), (1.1, .185), (1.55, .212), (2.1, .17), (2.65, .075), (PI, 0), (3.5, -.05)], [at(-x * 2.65, waist - .004, .003)], .0165, .006, 'cloth')
        button(s, at(x * .56, -.022, .011), .0165)
        button(s, at(-x * 2.66, waist - .004, .01), .012)
    pocket = patch(s, at, -.3, .3, -.2, -.115, 'cloth', .004, 8, 4, .009, 'hem')
    stitches(s, pocket, [(-.26, -.12), (-.265, -.17), (-.22, -.191), (0, -.193), (.22, -.191), (.265, -.17), (.26, -.12)], step=.0125)
    # A patch from another cloth over a hole on the seat.
    mend = patch(s, at, 2.35, 2.8, -.19, -.115, 'check1', .002, 6, 4)
    stitches(s, mend, [(2.38, -.12), (2.38, -.185), (2.77, -.185), (2.77, -.12), (2.38, -.12)], 'silkred', .0125)


@model
def cloak(s):
    """Against the rain: palm leaves in three rows, tied under the chin."""
    top = same(lambda a: under(a) - .004 if a < .785 else keyed([(.785, .09), (.95, .15), (1.3, .205), (2.2, .232), (PI, .236)])(a))
    for tier, (drop, low, out, n) in enumerate(((.15, -.292, .02, 46), (.075, -.2, .03, 44), (0, -.085, .038, 42))):
        for i in range(n):
            a, w = (i + .5 * (tier % 2)) / n * TAU, TAU / n * .62
            y0 = min(top(a), .2) - drop * (.5 if abs((a + PI) % TAU - PI) < 1 else 1)
            y1 = low + .016 * math.sin(i * 2.9 + tier) + (.06 * (top(a) + .06) if tier == 2 else 0)
            y1 = min(y1, y0 - .05)
            s.tone = 1 + .13 * math.sin(i * 2.7 + tier) + .07 * math.sin(i * 5.3)
            spot = lambda b, y, k: Vector((math.sin(b) * (wide(max(y, -.1)) + out + k), y, math.cos(b) * (wide(max(y, -.1)) + out + k)))  # noqa: E731, B023
            ym = y0 + (y1 - y0) * .6
            lift = .004 * (i % 2)
            l0, r0 = spot(a - w, y0, -.018), spot(a + w, y0, -.018)
            l1, r1, m1 = spot(a - w * .95, ym, lift + .004), spot(a + w * .95, ym, lift + .004), spot(a, ym, lift + .011)
            m0, tip = spot(a, y0, -.014), spot(a + .02 * math.sin(i * 1.7), y1, lift + .017)
            polys = [[l0, l1, m1, m0], [m0, m1, r1, r0], [l1, tip, m1], [m1, tip, r1]]
            s.faces(polys, 'straw' if i % 3 else 'straw2')
            if tier == 0:
                s.faces([p[::-1] for p in polys[2:]], 'straw2')
    s.tone = 1
    loop(s, lambda a: min(top(a), .2) - .008, .0085, 'rope', 44, 6, .034, 1, .8)
    bow(s, on(.0, -.07, .05), .9, 'rope', 'rope')


# -------------------------------------------------------------- shawls, scarves
def knitted(rows):
    """Fields of a knitted border, one letter each: o the plain wool, x the pattern, w white."""
    return lambda i, j: {'o': 'wool', 'x': 'wool2', 'w': 'woolwhite'}[rows[j % len(rows)][i % len(rows[0])]]


SNOW = ['oooooooo', 'wwwwwwww', 'oxoooxoo', 'xoxoxoxo', 'oxoooxoo', 'wwwwwwww', 'oowooowo', 'owowowow', 'owooowoo', 'oooooooo']


@model
def shawl(s):
    """Thick wool around the shoulders with a border of snow and stars, a point behind and a fringe."""
    top = same(keyed([(0, -.062), (.4, -.04), (.7, .02), (.95, .1), (1.4, .158), (2.2, .185), (PI, .19)]))
    foot = same(keyed([(0, -.158), (.5, -.15), (1.1, -.112), (1.6, -.105), (2.3, -.145), (PI, -.235)]))
    ribs = 64
    rib = lambda a, v: .0042 * math.cos(a * ribs / 2) + .006 * math.sin(v * PI)  # noqa: E731
    at = drape(s, 0, TAU, top, foot, knitted(SNOW), ribs, 10, .013, .013, -.2, rib, True)
    for i in range(0, ribs, 2):
        a = i / ribs * TAU
        p = at(a, foot(a), -.004)
        s.rod(p + Vector((0, .004, 0)), p - Vector((-math.sin(i * 3) * .003, .024, math.cos(i * 2) * .003)), .0042, 'woolwhite', 4)
    # Its ends cross in front and are held by a pin.
    for a0, a1, low, lift in ((-.3, .03, -.262, .012), (-.02, .33, -.25, .022)):
        end = drape(s, a0, a1, lambda a: -.075, lambda a, low=low: low, knitted(['oooo', 'wwww', 'oxox', 'xoxo', 'oxox', 'wwww']), 8, 9, lift, .011, -.13, lambda a, v: .0035 * math.cos((a - a0) / (a1 - a0) * 8 * PI))  # noqa: B023
        for i in range(5):
            p = end(a0 + (a1 - a0) * (i + .5) / 5, low, -.004)
            s.rod(p + Vector((0, .004, 0)), p - Vector((0, .024, 0)), .0044, 'woolwhite', 4)
    with facing(s, on(.0, -.094, .037)):
        s.torus((0, 0, 0), .0215, .0052, 'brass', 'z', 16, 6)
        s.ball((0, 0, .001), .0145, 'red', (1, 1, .55), 10)
        s.rod((-.035, -.02, .002), (.036, .021, .004), .0032, 'brass', 5)


@model
def scarf(s):
    """A checked cloth around the neck, knotted at the left."""
    line = same(keyed([(0, -.078), (.45, -.05), (.72, .012), (.95, .08), (1.4, .135), (2.2, .16), (PI, .165)]))
    crease = lambda i, j: 'check' + str((i % 2 == 0) + (j % 2 == 0))  # noqa: E731
    loop(s, line, .027, crease, 46, 8, -.002, .62, .0)
    loop(s, lambda a: line(a) - .021, .018, crease, 46, 6, .004, .6, .0)
    a = .36
    p = Vector(on(a, line(a) - .012, .026))
    s.melt(lambda t: [t.ball(p, .021, 'check1', (1, .95, .9), 10), t.ball(p + Vector((.014, .006, .0)), .014, 'check1', seg=8), t.ball(p - Vector((.014, -.004, .0)), .014, 'check1', seg=8)], 'check1', 110, .005, 3)
    for k, (dx, long) in enumerate(((-.030, .092), (.045, .074))):
        rows = 6
        grid = []
        for j in range(rows + 1):
            u = j / rows
            c = p + Vector((dx * u, -.01 - long * u, .006 * math.sin(u * PI) - .006 * u + k * .004))
            w = .011 + .016 * u ** .8
            grid.append([c + Vector((w * (x / 2 - 1), 0, .004 * math.cos(x * PI / 2 + k))) for x in range(5)])
        by = {}
        for j in range(rows):
            for i in range(4):
                q = [grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]]
                by.setdefault(crease(i, j), []).extend([q, [v - Vector((0, 0, .004)) for v in q[::-1]]])
        for surf, polys in by.items():
            s.faces(polys, surf)
        for i in range(5):
            e = grid[-1][i]
            s.rod(e, e - Vector((0, .014, 0)), .0021, 'check0', 3)


# ----------------------------------------------------------- hung over the shoulder
@model
def rope(s):
    """Three turns of thick rope from the left shoulder to the right hip, with a hook: for whoever carries for others."""
    for k, d in enumerate((-.022, .002, .026)):
        loop(s, lambda a, d=d: SLING(a) - .022 - d + .004 * math.sin(a * 3 + d * 90), .0115, 'rope', 46, 6, .006 + .004 * (k == 1), 1, .9)
    a = 5.35
    for d in (-.02, -.007, .006, .019):
        q = Vector(on(a + d * 4, SLING(a) - .024, .012))
        q2 = Vector(on(a + d * 4 + .01, SLING(a) - .024, .012))
        along = (q2 - q).normalized()
        n = Vector((q.x, 0, q.z)).normalized()
        up = n.cross(along)
        ring = [q + n * math.cos(t) * .017 + up * math.sin(t) * .044 for t in (i / 12 * TAU for i in range(12))]
        s.limb([*ring, ring[0]], .0058, .0058, 'rope', 5, 1, 0)
    p = Vector(on(a, SLING(a) - .075, .02))
    with facing(s, p):
        s.torus((0, .012, 0), .0125, .0042, 'iron', 'x', 12, 5)
        s.limb([(0, .002, 0), (0, -.022, 0), (.002, -.046, 0), (.02, -.06, 0), (.034, -.046, 0), (.031, -.031, 0)], .0062, .0036, 'iron', 7, 3, 0)


@model
def satchel(s):
    """A cat for a bag, on a strap from the right shoulder to the left hip."""
    line = lambda a: SLING(-a)  # noqa: E731
    rows = []
    n = 46
    for i in range(n):
        a = i / n * TAU
        c = Vector(on(a, line(a) - .012, .0045))
        q = Vector(on(a + .03, line(a + .03) - .012, .0045))
        out = Vector((c.x, 0, c.z)).normalized()
        up = (q - c).normalized().cross(out).normalized()
        rows.append([c - up * .0125, c - up * .01 + out * .0055, c + up * .01 + out * .0055, c + up * .0125])
    s.loft([*rows, rows[0]], 'leather', (False, False), False)
    with facing(s, on(1.06, -.165, .044), roll=-.06, k=1.32):
        s.melt(lambda t: [t.ball((0, 0, 0), .05, 'cloth', (1.14, .95, .66), 16), *(t.lathe((x * .034, .03, 0), [(.02, 0), (.014, .016), (.003, .034)], 'cloth', 10, 0, (0, 0, -x * .3)) for x in (-1, 1))], 'cloth', 460, .0058, 3)
        for x in (-1, 1):
            s.faces([[(x * .034 - .008, .044, .0118), (x * .034 + .008, .044, .0118), (x * .0395, .061, .0085)]], 'pink')
            s.torus((x * .02, .003, .0318), .0085, .0024, 'eye', 'z', 12, 5, .5, (0, x * .3, 0))
            s.ball((x * .033, -.0125, .0275), .0085, 'pink', (1.1, .7, .3), 8)
            for k in (-1, 0, 1):
                s.rod((x * .037, -.004 + k * .0055, .0272), (x * .066, -.004 + k * .0105, .024), .0011, 'eye', 3)
        s.ball((0, -.0045, .0335), .0046, 'pink', (1.3, .85, .6), 6)
        for x in (-1, 1):
            s.torus((x * .0048, -.0095, .0325), .0048, .0014, 'eye', 'z', 10, 4, .5, (0, 0, PI))
        s.cyl((0, -.0475, .002), .0085, .012, 'gold', 'y', 10, .003)
        s.torus((0, .046, -.004), .0095, .0032, 'brass', 'x', 10, 4)


# ---------------------------------------------------------------------- faces
def lock(s, pts, r0, r1, surf='hair'):
    s.limb(pts, r0, r1, surf, 7, 4, .05)


@model
def beard(s):
    """Long and white, with a thin moustache whose ends hang down."""
    def draw(t):
        for i in range(11):
            u = (i / 10 - .5) * 2
            a = u * .62
            p = Vector(on(a, under(a) + .012, .004))
            tip = Vector((u * .05 + .006 * math.sin(i * 2.3), -.222 + .1 * abs(u) ** 1.5 + .012 * math.sin(i * 1.9), .302 - .03 * abs(u)))
            mid = p.lerp(tip, .5) + Vector((u * .022, .0, .022))
            t.limb([p, mid, tip], .0215 - .004 * abs(u), .005, 'hair', 8, 5, .06)
        for i in range(5):
            u = (i / 4 - .5) * 2
            t.limb([(u * .05, -.045, .287), (u * .046, -.11, .315), (u * .024 + .004 * math.sin(i * 3), -.2 + .02 * abs(u), .315)], .0165, .0045, 'hair', 8, 4, .06)
    s.melt(draw, 'hair', 900, .0052, 1)
    for x in (-1, 1):
        lock(s, [(x * .003, .0845, .2925), (x * .03, .0835, .2925), (x * .062, .054, .279), (x * .083, .004, .273), (x * .087, -.06, .283)], .0088, .0026)
    # Eyebrows as long as his patience.
    for x in (-1, 1):
        lock(s, [(x * .038, .186, .283), (x * .068, .196, .273), (x * .104, .181, .254), (x * .121, .15, .249)], .0072, .0026)


@model
def whiskers(s):
    """A round beard from ear to ear, as fishermen have it."""
    def draw(t):
        for i in range(15):
            u = (i / 14 - .5) * 2
            a = u * .84
            p = Vector(on(a, under(a) + .014, .001))
            down = Vector((math.sin(a) * .42 + .1 * math.sin(i * 4.1), -1, .36 * math.cos(a))).normalized()
            l = .088 * (1 - .5 * abs(u) ** 2.2) * (1 + .1 * math.sin(i * 2.4))
            t.limb([p, p + down * l * .5 + Vector((0, 0, .016)), p + down * l + Vector((0, 0, .004))], .0275 - .008 * abs(u), .0115, 'hair', 9, 4, .05)
        for i in range(7):
            u = (i / 6 - .5) * 2
            p = Vector(on(u * .42, under(u * .42) - .012, .02))
            t.limb([p, p + Vector((u * .012, -.042, .01)), p + Vector((u * .004, -.078 + .02 * abs(u), .0))], .021, .009, 'hair', 8, 4, .05)
    s.melt(draw, 'hair', 820, .0055, 1)
    for x in (-1, 1):
        lock(s, [(x * .002, .086, .293), (x * .026, .087, .2935), (x * .055, .068, .286), (x * .077, .043, .275)], .0125, .0052)
        lock(s, [(x * .036, .188, .283), (x * .066, .199, .274), (x * .1, .188, .257)], .0088, .0048)


@model
def tache(s):
    """A thick moustache with its ends turned up."""
    for x in (-1, 1):
        lock(s, [(x * .001, .0875, .295), (x * .027, .081, .2985), (x * .055, .064, .289), (x * .08, .066, .2745), (x * .0915, .083, .266)], .0142, .0036)
        lock(s, [(x * .004, .0795, .2965), (x * .027, .0705, .2965), (x * .05, .058, .2885)], .0088, .004, 'hair2')


@model
def specs(s):
    """Round glasses, low on the nose."""
    for x in (-1, 1):
        c = Vector((x * .0665, .108, .2945))
        with facing(s, c, (x * .27, -.03, 1)):
            s.torus((0, 0, 0), .0505, .0042, 'brass', 'z', 30, 6)
            for k, w in ((0, .007), (.0125, .0034)):
                s.faces([[(-.032 + k, -.012, .001), (-.032 + k + w, -.016, .001), (-.004 + k + w, .031, .001), (-.004 + k, .034, .001)]], 'glint')
        p = c + Vector((x * .047, .004, -.0145))
        s.limb([p, Vector((x * .165, .117, .222)), Vector((x * .235, .122, .135)), Vector((x * .266, .118, .06)), Vector((x * .268, .098, .02))], .0036, .0036, 'brass', 5, 3, 0)
    s.limb([(-.0195, .114, .3065), (0, .1215, .3125), (.0195, .114, .3065)], .0036, .0036, 'brass', 5, 3, 0)


@model
def brush(s):
    """A writing brush behind the ear, still wet."""
    a, b = Vector((-.262, .128, .175)), Vector((-.288, .206, -.085))
    d = (a - b).normalized()
    s.rod(b, a, .0072, 'bamboo', 8)
    for k in (.03, .13):
        s.rod(b + d * k, b + d * (k + .006), .0085, 'bamboo2', 8)
    s.rod(a, a + d * .012, .0092, 'lacquer', 8)
    e = a + d * .012
    s.limb([e, e + d * .016, e + d * .034, e + d * .05], .0098, .0014, 'white', 8, 2, 0)
    s.limb([e + d * .024, e + d * .036, e + d * .052], .0083, .0012, 'black', 8, 2, 0)
    s.torus(b - d * .008, .0078, .002, 'silkred', 'x', 8, 4)
