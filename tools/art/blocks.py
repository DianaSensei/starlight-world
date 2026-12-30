"""What walls, decks and frames are made of. A cell is .5 m wide, and cells that touch grow together: boards run on from one
to the next, frames only follow the free edges, poles are shared. apps/web/src/view/blocks.ts puts these pieces together.

Panels lie in the plane of a face: x runs along them, +Z looks out of the wall, and the origin is in the middle of the run.
Beams, bars and brackets lie behind the edge (or the corner) of the cell: their origin is on it, and they reach into -Y and -Z.
Most take their whole colour from the copy, so the same boards are bare timber, grey with age or painted."""
import math
import random

from mathutils import Vector

from kit import Shape

PI = math.pi
TAU = math.tau
BLOCKS = {}
H = .25
AXES = [Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))]
# Bare timber, cane, iron, brick: the colour of cells nobody has painted, as in apps/web/src/gfx/kit.ts. Here for the icons.
# These are as simple as they can be, or have a model of their own for afar.
PLAIN = {'bamboo.knot', 'bamboo.tie', 'glass.pane', 'glass.box', *(f'{k}.cove{n}' for k in ('wood', 'brick', 'foundation') for n in (1, 2, 3)), *(f'glass.{k}{n}' for k in ('bar', 'sill') for n in (1, 2, 3))}
BARE = {'wood': 'b9814f', 'wedge': 'b9814f', 'iron': '9aa5b4', 'bamboo': 'd9bd62', 'brick': 'c9654b', 'foundation': 'ffffff', 'glass': 'ffffff', 'c_pho': 'c8322c', 'c_cream': '3da5ff'}


def model(fn):
    BLOCKS[fn.__name__.rstrip('_').replace('__', '.')] = fn
    return fn


def many(name, ns, fn):
    """The same piece in several lengths or looks: name1, name2 …"""
    for n in ns:
        BLOCKS[f'{name}{n}'] = lambda s, n=n: fn(s, n)


def ways():
    """The six sides of a cell: across, up and out."""
    for i, n in enumerate((AXES[0], -AXES[0], AXES[2], -AXES[2], AXES[1], -AXES[1])):
        v = AXES[1] if i < 4 else AXES[2]
        yield v.cross(n), v, n


def edges():
    """The twelve edges of a cell: along it, and the two ways out of the cell."""
    for a in range(3):
        for i in (-1, 1):
            for k in (-1, 1):
                b, c = AXES[(a + 1) % 3] * i, AXES[(a + 2) % 3] * k
                b, c = (b, c) if i * k > 0 else (c, b)
                yield b.cross(c), b, c


def corners():
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1):
                a, b, c = AXES[0] * x, AXES[1] * y, AXES[2] * z
                yield (a, b, c) if x * y * z > 0 else (b, a, c)


def wobble(line, rnd, k):
    return [(x + rnd.uniform(-k, k), y + rnd.uniform(-k, k)) for x, y in line]


def flat(s, line, top, drop, slope, surf):
    """A board, a brick or a plate. From afar nobody sees its rim."""
    if not s.speck:
        return s.slab(line, top, drop, slope, surf)
    return s.faces([[(x, y, top) for x, y in s.plain(line, True)]], surf)


# ------------------------------------------------------------------- wood
WIDE = 1 / 6
DEEP = .013


def board(s, n, seed=0, surf='plank', under='plankgap', nail='nail'):
    """A board `n` cells long, one of three across a cell, with what is dark behind it."""
    rnd = random.Random(seed * 31 + n)
    l, w = n * H - .0016, WIDE / 2 - .0024
    cut = [rnd.uniform(.002, .008) for _ in range(4)]
    low = [(-l + cut[0], -w), *[(-l + 2 * l * i / (2 * n), -w + rnd.uniform(-.0014, .0022)) for i in range(1, 2 * n)], (l - cut[1], -w), (l, -w + cut[1])]
    high = [(l, w - cut[2]), (l - cut[2], w), *[(l - 2 * l * i / (2 * n), w - rnd.uniform(-.0014, .0022)) for i in range(1, 2 * n)], (-l + cut[3], w), (-l, w - cut[3]), (-l, -w + cut[0])]
    flat(s, low + high, -DEEP, .008, .0042, surf)
    s.faces([[(-n * H, -WIDE / 2, -.026), (n * H, -WIDE / 2, -.026), (n * H, WIDE / 2, -.026), (-n * H, WIDE / 2, -.026)]], under)
    for i in range(n + 1):
        for x in ([-l + .024] if i == 0 else [l - .024] if i == n else [-n * H + i * .5]):
            for y in (-.043, .043):
                s.stud((x + rnd.uniform(-.003, .003), y + rnd.uniform(-.006, .006), -DEEP), .0085, .0036, nail, 6, rnd.random())


BEAM = .085


def beam(s, n, seed=0, surf='plank2', peg='plank'):
    """The timber along a free edge, hewn by hand, with a peg through every cell of it."""
    rnd = random.Random(seed * 17 + n)
    t, c = BEAM, .013
    line = [(-t, -.03), (-t, -c * .6), (-t + c * .6, 0), (-c, 0), (0, -c), (0, -t + c * .6), (-c * .6, -t), (-.03, -t)]
    rows = []
    for i in range(2 * n + 1):
        x = -n * H + i * H
        k = .0016 if 0 < i < 2 * n else 0
        rows.append([(x, y + rnd.uniform(-k, k), z + rnd.uniform(-k, k)) for y, z in line])
    rows = list(zip(*s.plain(list(zip(*s.plain(rows))))))
    s.faces([[a[j], b[j], b[j + 1], a[j + 1]] for a, b in zip(rows, rows[1:]) for j in range(len(rows[0]) - 1)] + [rows[0], rows[-1][::-1]], surf)
    for i in range(n):
        x = -n * H + (i + .5) * .5 + rnd.uniform(-.03, .03)
        for j, d in enumerate((.013, -.013)):
            f = s.frame
            y, z = (AXES[1], AXES[2]) if j == 0 else (-AXES[2], AXES[1])
            m = Shape.turn(s, (0, 0, 0), AXES[0], y, z).frame
            s.frame = f @ m if f else m
            s.stud((x + d, -t / 2 if j == 0 else t / 2, -.0008), .0125, .0034, peg, 7, j)
            s.frame = f


def bracket(s, r=.118, t=.0032, arm=.045, bolts=((.03, .03), (.092, .022), (.022, .092)), surf='bracket', head='nail', size=.0105):
    """Three plates over the corner of a cell, bolted down."""
    f = s.frame
    for i in range(3):
        a, b, c = AXES[(i + 1) % 3], AXES[(i + 2) % 3], AXES[i]
        m = Shape.turn(s, (0, 0, 0), a, b, c).frame
        s.frame = f @ m if f else m
        flat(s, [(t, t), (-r, t), (-r, -arm), (-arm, -r), (t, -r)], t, .0044, .003, surf)
        for x, y in bolts:
            s.stud((-x, -y, t), size, .0055, head, 6, .3)
    s.frame = f


def cove(s, n, surf, r=.016):
    """A strip in an inner corner, where two walls meet: they stand towards +Y and +Z of it. It closes the gap behind their boards."""
    c = r * .45
    line = [(-.03, r), (c, r), (r, c), (r, -.03)]
    a, b = [[(x, y, z) for y, z in line] for x in (-n * H, n * H)]
    s.faces([[a[j + 1], b[j + 1], b[j], a[j]][::-1] for j in range(3)], surf)


many('wood.cove', (1, 2, 3), lambda s, n: cove(s, n, 'plank2'))
many('brick.cove', (1, 2, 3), lambda s, n: cove(s, n, 'mortar', .002))
many('foundation.cove', (1, 2, 3), lambda s, n: cove(s, n, 'mortar', .002))
many('wood.board', (1, 2, 3), board)
many('wood.plain', (1, 2, 3), lambda s, n: board(s, n, 5))
many('wood.beam', (1, 2, 3), beam)


@model
def wood__corner(s):
    bracket(s)


@model
def wood(s):
    """One cell by itself."""
    k = 0
    for u, v, n in ways():
        for i in (-1, 0, 1):
            k += 1
            s.tone = (1.08, .94, 1.02, .9, 1)[k * 3 % 5]
            s.turn(n * H + v * i * WIDE, u, v, n)
            board(s, 1, k % 2 * 5)
    s.tone = 1
    for k, (a, b, c) in enumerate(edges()):
        beam(s.turn((b + c) * H, a, b, c), 1, k % 3)
    for a, b, c in corners():
        bracket(s.turn((a + b + c) * H, a, b, c))
    s.frame = None


# A ramp: its slope faces +Z, half a cell up in the middle, and x runs across it.
SLOPE = math.sqrt(.5)
STEP = SLOPE / 5


def tread(s, n, seed, high):
    """A board across a ramp. Every other one stands up a little, so that feet and wheels find a hold."""
    rnd = random.Random(seed * 7 + n)
    l, w, z = n * H - .0016, STEP / 2 - .003, (.004 if high else -.006)
    line = [(-l + .003, -w), *[(-l + 2 * l * i / (2 * n), -w + rnd.uniform(-.0012, .0018)) for i in range(1, 2 * n)], (l - .003, -w), (l, -w + .004), (l, w - .004), (l - .003, w), *[(l - 2 * l * i / (2 * n), w - rnd.uniform(-.0012, .0018)) for i in range(1, 2 * n)], (-l + .003, w), (-l, w - .004), (-l, -w + .004)]
    flat(s, line, z, .012 if high else .008, .005, 'plank2' if high else 'plank')
    s.faces([[(-n * H, -STEP / 2, -.022), (n * H, -STEP / 2, -.022), (n * H, STEP / 2, -.022), (-n * H, STEP / 2, -.022)]], 'plankgap')
    for i in range(n + 1):
        x = -l + .024 if i == 0 else l - .024 if i == n else -n * H + i * .5
        for y in (-.034, .034):
            s.stud((x + rnd.uniform(-.003, .003), y, z), .0085, .0036, 'nail', 6, rnd.random())


many('wedge.board', (1, 2, 3), lambda s, n: tread(s, n, 1, False))
many('wedge.tread', (1, 2, 3), lambda s, n: tread(s, n, 2, True))


def cheek(s, k):
    """The side of a ramp in its own plane: x runs from the foot (k = 1: to the right) to the back, y up, +Z out of it."""
    f = lambda pts: [(x * k, y) for x, y in pts][::k]  # noqa: E731
    s.faces([[(x, y, -.026) for x, y in f([(-H, -H), (H, -H), (H, H)])]], 'plankgap')
    # Boards stand, the frame runs around them.
    for i in range(3):
        a, b = -.215 + i * .14 + .003, -.215 + (i + 1) * .14 - .003
        s.tone = (.94, 1.06, 1)[i]
        flat(s, f([(a, -H + .02), (b, -H + .02), (b, b + .02), (a, a + .02)]), -DEEP, .008, .004, 'plank')
        s.stud((k * (a + b) / 2, -.13, -DEEP), .0085, .0036, 'nail', 6, .4)
    s.tone = 1
    t = .06
    for line in ([(-H + t * 1.2, -H), (H, -H), (H, -H + t), (-H + t * 2.2, -H + t)], [(H - t, -H + t), (H, -H + t), (H, H), (H - t, H - t)], [(-H, -H), (-H + t * 1.4, -H), (H, H - t * 1.4), (H, H)]):
        flat(s, f(line), 0 if line[0][0] > -H else .001, .014, .005, 'plank2')
    for x, y in ((H - .03, -H + .03), (H - .028, .1), (-.02, -.055)):
        s.stud((k * x, y, .001), .0105, .005, 'nail', 6, .3)


@model
def wedge__right(s):
    cheek(s, 1)


@model
def wedge__left(s):
    cheek(s, -1)


@model
def wedge(s):
    X, Y, Z = AXES
    q = math.sqrt(.5)
    up, out = Vector((0, q, -q)), Vector((0, q, q))
    for i in range(5):
        s.tone = (1, .92, 1.06, .97, 1.03)[i]
        tread(s.turn(up * (i - 2) * STEP, X, up, out), 1, i, i % 2)
    s.tone = 1
    # The foot points along +Z: seen from +X it lies to the left.
    cheek(s.turn(X * H, -Z, Y, X), 1)
    cheek(s.turn(-X * H, Z, Y, -X), -1)
    for i in (-1, 0, 1):
        board(s.turn(-Z * H + Y * i * WIDE, -X, Y, -Z), 1, i + 1)
        board(s.turn(-Y * H + Z * i * WIDE, X, Z, -Y), 1, i + 4)
    s.frame = None


# ------------------------------------------------------------------- iron
FLANGE = .058


def angle(s, n, surf='bar', head='bar2'):
    """An angle iron along a free edge, with a row of rivets on both of its flanges."""
    t, c, w = .01, .005, FLANGE
    line = [(-w, 0), (-c, 0), (0, -c), (0, -w), (-t, -w), (-t, -t), (-w, -t)]
    a, b = [[(x, y, z) for y, z in line] for x in (-n * H, n * H)]
    s.faces([[a[j], b[j], b[(j + 1) % 7], a[(j + 1) % 7]] for j in range(7)] + [[a[0], a[1], a[2], a[5], a[6]], [a[2], a[3], a[4], a[5]], [b[6], b[5], b[2], b[1], b[0]], [b[5], b[4], b[3], b[2]]], surf)
    f = s.frame
    for j in range(2):
        y, z = (AXES[1], AXES[2]) if j == 0 else (-AXES[2], AXES[1])
        m = Shape.turn(s, (0, 0, 0), AXES[0], y, z).frame
        s.frame = f @ m if f else m
        for i in range(2 * n):
            s.stud((-n * H + (i + .5) * H, -.034 if j == 0 else .034, 0), .0085, .005, head, 6, .2)
    s.frame = f


def rib(s, n, deep=.004, surf='bar', head='bar2'):
    """A T bar across a wall, where two cells of it meet."""
    w, l = .024, n * H
    z, t = -deep, .009
    s.faces([[(-l, -w, z), (l, -w, z), (l, w, z), (-l, w, z)], [(-l, w, z - t), (l, w, z - t), (l, -w, z - t), (-l, -w, z - t)],
             [(-l, w, z), (l, w, z), (l, w, z - t), (-l, w, z - t)], [(-l, -w, z - t), (l, -w, z - t), (l, -w, z), (-l, -w, z)]], surf)
    for y in (-1, 1):
        a, b = (-l, l) if y < 0 else (l, -l)
        s.faces([[(a, y * .004, z - .05), (b, y * .004, z - .05), (b, y * .004, z - t), (a, y * .004, z - t)]], head)
    for i in range(n):
        for x in (-.16, .16):
            s.stud((-l + (i + .5) * .5 + x, 0, z), .008, .0045, head, 6, .2)


@model
def iron__brace(s, surf='bar', head='bar2'):
    """What fills one side of a cell: a bar from corner to corner, riveted to a plate at either end."""
    z = -.0125
    for k in (-1, 1):
        a, r = k * .246, k * .108
        flat(s, [(a, a), (a - r, a), (a - r, a - r * .28), (a - r * .28, a - r), (a, a - r)], z, .006, .002, head)
        for x, y in ((.045, .09), (.09, .045), (.052, .052)):
            s.stud((a - k * x, a - k * y, z), .0085, .005, surf, 6, .2)
    f = s.frame
    q = math.sqrt(.5)
    m = Shape.turn(s, (0, 0, -.019), Vector((q, q, 0)), Vector((-q, q, 0)), AXES[2]).frame
    s.frame = f @ m if f else m
    l, w = .262, .021
    s.faces([[(-l, -w, 0), (l, -w, 0), (l, w, 0), (-l, w, 0)], [(-l, w, -.007), (l, w, -.007), (l, -w, -.007), (-l, -w, -.007)],
             [(-l, w, 0), (l, w, 0), (l, w, -.007), (-l, w, -.007)], [(-l, -w, -.034), (l, -w, -.034), (l, -w, 0), (-l, -w, 0)], [(-l, -w + .006, -.007), (l, -w + .006, -.007), (l, -w + .006, -.034), (-l, -w + .006, -.034)][::-1]], surf)
    s.frame = f


many('iron.angle', (1, 2, 3), angle)
many('iron.rib', (1, 2, 3), rib)
# The other way across, a little deeper, so that two that cross never share a face.
many('iron.sill', (1, 2, 3), lambda s, n: rib(s, n, .0065))


@model
def iron__corner(s):
    bracket(s, .098, .003, .034, ((.024, .024), (.074, .02), (.02, .074)), 'bar2', 'bar', .0085)


@model
def iron(s):
    for k, (u, v, n) in enumerate(ways()):
        iron__brace(s.turn(n * H, u, v, n) if k % 2 else s.turn(n * H, v, -u, n))
    for a, b, c in edges():
        angle(s.turn((b + c) * H, a, b, c), 1)
    for a, b, c in corners():
        iron__corner(s.turn((a + b + c) * H, a, b, c))
    s.frame = None


# ----------------------------------------------------------------- bamboo
CANE = .033
# Poles stand this far behind a free edge.
INSET = .044


def pole(s, n, seed=0, out=.035, seg=7):
    """A bamboo pole along x: rings where its leaves grew, and open ends."""
    rnd = random.Random(seed * 13 + n)
    l = n * H + out
    at = -l + rnd.uniform(.05, .16)
    rows = [(-l, CANE * .96)]
    while at < l - .04:
        rows += [(at - .009, CANE * .97), (at, CANE * 1.14), (at + .011, CANE)]
        at += rnd.uniform(.17, .25)
    rows.append((l, CANE * .96))
    if s.speck:
        # Rings are no more than painted on, and the holes are too small to be seen.
        seg = s.sides(seg, CANE)
        thick = CANE * s.wide(seg)
        rows = [(x, thick) for x, r in rows if r != CANE * 1.14]
    ring = lambda x, r: [(x, math.cos(j / seg * TAU) * r, math.sin(j / seg * TAU) * r) for j in range(seg)]  # noqa: E731
    parts = {'pole': [], 'pole2': []}
    for (x0, r0), (x1, r1) in zip(rows, rows[1:]):
        a, b = ring(x0, r0), ring(x1, r1)
        parts['pole2' if (abs(x1 - x0 - .02) < 1e-4 if s.speck else r1 > r0 and x1 - x0 < .01) else 'pole'] += [[a[j], b[j], b[(j + 1) % seg], a[(j + 1) % seg]][::-1] for j in range(seg)]
    for surf, polys in parts.items():
        if polys:
            s.faces(polys, surf)
    for x, k in ((-l, -1), (l, 1)):
        a, b = ring(x, CANE * .96), ring(x - k * .004, CANE * .62)
        if s.speck:
            s.faces([ring(x, rows[0][1])[::k]], 'pole2')
            continue
        s.faces([[a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]][::k] for j in range(seg)], 'pole2')
        s.faces([b[::k]], 'hole')
    return s


many('bamboo.pole', (1, 2, 3, 4), pole)
many('bamboo.cane', (1, 2, 3, 4), lambda s, n: pole(s, n, 3))


@model
def bamboo__knot(s):
    """Cord wound around poles that meet: turns that cross over a lump, and a loose end."""
    s.ball((0, 0, 0), .047, 'cord', (1, 1, 1), 9)
    for turn, tilt in ((PI / 4, .42), (-PI / 4, -.42)):
        for d in (-.0125, .0125):
            f = Vector((math.cos(turn), 0, -math.sin(turn)))
            s.torus(f * d, .0485, .0088, 'cord', 'x', 11, 5, 1, (tilt, turn, 0))
    s.torus((0, 0, 0), .0495, .0088, 'cord', 'y', 11, 5, 1, (.12, 0, .1))
    s.rod((.03, -.03, .038), (.05, -.082, .05), .0062, 'cord', 5)


@model
def bamboo__tie(s):
    """The same knot from afar."""
    s.ball((0, 0, 0), .058, 'cord', (1, 1, 1), 6)


@model
def bamboo(s):
    k = H - INSET
    for i, (a, b, c) in enumerate(edges()):
        pole(s.turn((b + c) * k, a, b, c), 1, i % 2 * 3, .03)
    for a, b, c in corners():
        bamboo__tie(s.turn((a + b + c) * k, a, b, c))
    s.frame = None


# ------------------------------------------------------------ brick, stone
def bricks(s, odd, seed):
    """One side of a cell of bricks in running bond. `odd`: which courses begin with a half."""
    rnd = random.Random(seed)
    s.faces([[(-H, -H, -.012), (H, -H, -.012), (H, H, -.012), (-H, H, -.012)]], 'mortar')
    h = .5 / 3
    for i in range(3):
        half = (i + odd) % 2
        y0, y1 = -H + i * h + .005, -H + (i + 1) * h - .005
        for x0, x1 in ([(-H, -.125), (-.125, .125), (.125, H)] if half else [(-H, 0), (0, H)]):
            # A half at the side goes on in the next cell: no joint there.
            a, b = x0 + (0 if half and x0 == -H else .005), x1 - (0 if half and x1 == H else .005)
            s.tone = rnd.choice((1, .92, 1.08, .84, 1.02, .95, 1.12 if seed % 2 else .74))
            z = -.0015 - rnd.uniform(0, .003)
            flat(s, [(a, y0), (b, y0), (b, y1), (a, y1)], z, .009, .0035 if a > -H and b < H else .0025, 'clinker')
    s.tone = 1


def paved(s, seed):
    """Bricks seen from above, a header next to the end of a stretcher."""
    rnd = random.Random(seed)
    s.faces([[(-H, -H, -.012), (H, -H, -.012), (H, H, -.012), (-H, H, -.012)]], 'mortar')
    for i in range(4):
        half = i % 2
        y0, y1 = -H + i * .125 + .005, -H + (i + 1) * .125 - .005
        for x0, x1 in ([(-H, -.125), (-.125, .125), (.125, H)] if half else [(-H, 0), (0, H)]):
            a, b = x0 + (0 if half and x0 == -H else .005), x1 - (0 if half and x1 == H else .005)
            s.tone = rnd.choice((1, .92, 1.06, .86, 1.02, .96))
            flat(s, [(a, y0), (b, y0), (b, y1), (a, y1)], -.0015 - rnd.uniform(0, .002), .009, .0035, 'clinker')
    s.tone = 1


for _n in range(4):
    BLOCKS[f'brick.wall{_n}'] = lambda s, n=_n: bricks(s, n % 2, 11 + n)
for _n in range(2):
    BLOCKS[f'brick.top{_n}'] = lambda s, n=_n: paved(s, 31 + n)


@model
def brick(s):
    for k, (u, v, n) in enumerate(ways()):
        s.turn(n * H, u, v, n)
        if k < 4:
            bricks(s, k // 2, 11 + k)
        else:
            paved(s, 27 + k)
    s.frame = None


def hewn(s, x0, y0, x1, y1, rnd, top=0, surf='stone', deep=.016, nx=3, ny=2, rough=.006):
    """The face of one hewn stone: a chamfer all round and an uneven middle."""
    e = .013
    xs = [x0, x0 + e] + [x0 + e + (x1 - x0 - 2 * e) * i / nx for i in range(1, nx)] + [x1 - e, x1]
    ys = [y0, y0 + e] + [y0 + e + (y1 - y0 - 2 * e) * i / ny for i in range(1, ny)] + [y1 - e, y1]
    pts = []
    for j, y in enumerate(ys):
        row = []
        for i, x in enumerate(xs):
            rim = i in (0, len(xs) - 1) or j in (0, len(ys) - 1)
            next_ = not rim and (i in (1, len(xs) - 2) or j in (1, len(ys) - 2))
            row.append((x + (0 if rim else rnd.uniform(-.004, .004)), y + (0 if rim else rnd.uniform(-.004, .004)), top - deep if rim else top - rnd.uniform(0, rough * (.5 if next_ else 1)) - (0 if not next_ else .002)))
        pts.append(row)
    # From afar it is flat.
    if s.speck:
        return s.faces([[(x, y, top - rough) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]], surf)
    s.faces([[pts[j][i], pts[j][i + 1], pts[j + 1][i + 1], pts[j + 1][i]] for j in range(len(ys) - 1) for i in range(len(xs) - 1)], surf)


def ashlar(s, seed):
    """One side of a stone cell: a long stone over two short ones that go on in the next cells."""
    rnd = random.Random(seed)
    s.faces([[(-H, -H, -.018), (H, -H, -.018), (H, H, -.018), (-H, H, -.018)]], 'mortar')
    g = .004
    for x0, y0, x1, y1 in ((-H + g, g, H - g, H - g), (-H, -H + g, -g, -g), (g, -H + g, H, -g)):
        s.tone = rnd.uniform(.86, 1.08)
        hewn(s, x0, y0, x1, y1, rnd, -.001, 'stone' if rnd.random() < .7 else 'stone2', nx=4 if x1 - x0 > .3 else 2)
    s.tone = 1


def flags(s, seed):
    """The top of a stone cell: slabs of several sizes."""
    rnd = random.Random(seed)
    s.faces([[(-H, -H, -.012), (H, -H, -.012), (H, H, -.012), (-H, H, -.012)]], 'mortar')
    a, b, c = (.06, -.05, .04) if seed % 2 else (-.05, .06, -.06)
    g = .0035
    for x0, y0, x1, y1 in ((-H + g, -H + g, a - g, b - g), (a + g, -H + g, H - g, c - g), (-H + g, b + g, a - g, H - g), (a + g, c + g, H - g, H - g)):
        s.tone = rnd.uniform(.9, 1.08)
        hewn(s, x0, y0, x1, y1, rnd, 0, 'stone2' if rnd.random() < .6 else 'stone', .01, 2, 2, .003)
    s.tone = 1


for _n in range(3):
    BLOCKS[f'foundation.wall{_n}'] = lambda s, n=_n: ashlar(s, 41 + n)
    BLOCKS[f'foundation.top{_n}'] = lambda s, n=_n: flags(s, 51 + n)


@model
def foundation(s):
    for k, (u, v, n) in enumerate(ways()):
        s.turn(n * H, u, v, n)
        if k < 4:
            ashlar(s, 41 + k % 3)
        else:
            flags(s, 47 + k)
    s.frame = None


@model
def foundation__leg(s):
    """Half a metre of the pier under a stone cell: two courses, the corners cut off."""
    rnd = random.Random(8)
    for y in (0, 1):
        s.tone = 1.02 if y else .92
        r, c = .186, .045
        line = [(r, -r + c), (r, r - c), (r - c, r), (-r + c, r), (-r, r - c), (-r, -r + c), (-r + c, -r), (r - c, -r)]
        a, b = -.5 + y * .25 + .006, -.5 + (y + 1) * .25 - .006
        rows = [[(x * k, h, z * k) for x, z in line] for h, k in ((a - .006, .955), (a, .965), (a + .012, 1), ((a + b) / 2, 1.012 + rnd.uniform(0, .012)), (b - .012, 1), (b, .965), (b + .006, .955))]
        rows = s.plain(rows)
        s.faces([[p[j], q[j], q[(j + 1) % 8], p[(j + 1) % 8]] for p, q in zip(rows, rows[1:]) for j in range(8)], 'stone2' if y else 'stone')
    s.tone = 1


# ------------------------------------------------------------------ glass
def sash(s, n):
    """The frame along a free edge of a glass wall: painted wood with a fillet that holds the pane."""
    t, c = .042, .006
    line = [(-t - .01, -.03), (-t - .01, -.016), (-t, -.016), (-t, -c * .5), (-t + c * .5, 0), (-c, 0), (0, -c), (0, -t + c * .5), (-c * .5, -t), (-.016, -t), (-.016, -t - .01), (-.03, -t - .01)]
    line = s.plain(line)
    a, b = [[(x, y, z) for y, z in line] for x in (-n * H, n * H)]
    s.faces([[a[j], b[j], b[j + 1], a[j + 1]] for j in range(len(line) - 1)] + [a, b[::-1]], 'white')


def muntin(s, n, deep=.003):
    """The thin bar between two panes."""
    l, w, z = n * H, .011, -deep
    rows = [(-w, z - .018), (-w, z - .004), (-w + .005, z), (w - .005, z), (w, z - .004), (w, z - .018)]
    s.faces([[(-l, *p), (l, *p), (l, *q), (-l, *q)] for p, q in zip(rows, rows[1:])], 'white')


many('glass.sash', (1, 2, 3), sash)
many('glass.bar', (1, 2, 3), muntin)
many('glass.sill', (1, 2, 3), lambda s, n: muntin(s, n, .0045))


@model
def glass__corner(s):
    f = s.frame
    for i in range(3):
        m = Shape.turn(s, (0, 0, 0), AXES[(i + 1) % 3], AXES[(i + 2) % 3], AXES[i]).frame
        s.frame = f @ m if f else m
        flat(s, [(.002, .002), (-.046, .002), (-.046, -.046), (.002, -.046)], .002, .004, .003, 'white')
        s.stud((-.022, -.022, .002), .008, .003, 'brass', 7)
    s.frame = f


@model
def glass__pane(s):
    """One pane with a light streak or two; how much shines through is up to the shader."""
    z = -.016
    s.faces([[(-H, -H, z), (H, -H, z), (H, H, z), (-H, H, z)]], 'pane')
    for x, w, a, b in ((-.05, .042, -.12, .13), (.022, .014, -.09, .1)):
        s.faces([[(x + a * .5, a, z + .0012), (x + w + a * .5, a, z + .0012), (x + w + b * .5, b, z + .0012), (x + b * .5, b, z + .0012)]], 'glint')


@model
def glass__box(s):
    """All six panes, for a cell that is not built yet and for its picture."""
    for u, v, n in ways():
        glass__pane(s.turn(n * H, u, v, n))
    s.frame = None


@model
def glass(s):
    for a, b, c in edges():
        sash(s.turn((b + c) * H, a, b, c), 1)
    for a, b, c in corners():
        glass__corner(s.turn((a + b + c) * H, a, b, c))
    s.frame = None


# ---------------------------------------------------------------- others
@model
def float_(s):
    """A foam block in two halves, strapped together, with a rope to hold on to and a valve."""
    for y in (-.1235, .1235):
        s.box((0, y, 0), (.49, .24, .49), 'foam', .05)
        # Grooves run around each half.
        s.box((0, y, 0), (.494, .05, .494), 'foam2', .02)
    for x in (-.14, .14):
        s.box((x, 0, 0), (.052, .502, .502), 'webbing', .055)
        s.box((x, .02, .252), (.07, .052, .012), 'steel', .004)
        s.box((x, .02, .2575), (.042, .024, .006), 'webbing', .002)
    for k in (-1, 1):
        pts = [Vector((k * .249, .06 - .05 * math.sin(i / 6 * PI), -.2 + i * .4 / 6)) for i in range(7)]
        for a, b in zip(pts, pts[1:]):
            s.rod(a, b, .011, 'rope', 6)
        for z in (-.2, .2):
            s.torus((k * .248, .06, z), .02, .006, 'steel', 'x', 10, 5)
    s.cyl((0, .248, -.12), .03, .014, 'dark', 'y', 12, .004)
    s.cyl((0, .256, -.12), .014, .014, 'steel', 'y', 8, .003)


@model
def ice(s):
    """What shows inside a block of ice: white cracks, a cloud in the middle and strings of bubbles."""
    rnd = random.Random(5)
    s.rock((.02, -.03, 0), .1, 'icecloud', 2, .8, 1, .12)
    for _ in range(9):
        a, h = rnd.uniform(0, TAU), rnd.uniform(-.7, .7)
        d = Vector((math.cos(a) * math.sqrt(1 - h * h), h, math.sin(a) * math.sqrt(1 - h * h)))
        side = d.cross(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))).normalized()
        p, q = d * rnd.uniform(.04, .1), d * rnd.uniform(.17, .235)
        w = rnd.uniform(.02, .05)
        mid = (p + q) / 2 + side * rnd.uniform(-.02, .02)
        pts = [tuple(p), tuple(mid + side * w), tuple(q), tuple(mid - side * w * .4)]
        s.faces([pts], 'icecloud')
        s.faces([pts[::-1]], 'icecloud')
    for _ in range(16):
        s.ball((rnd.uniform(-.19, .19), rnd.uniform(-.2, .2), rnd.uniform(-.19, .19)), rnd.uniform(.004, .011), 'icecloud', seg=5)


@model
def ice__shell(s):
    """The clear block around it, its edges melted round, with chips knocked out of it."""
    s.box((0, 0, 0), (.496, .496, .496), 'icepane', .035)
    for x, y, z, r in ((.2, .235, .05, .4), (-.235, -.1, .19, 1.2), (.05, .06, .24, 2.2)):
        s.rock((x, y, z), .035, 'iceedge', r, .5, 1, .1)


@model
def pad(s):
    """A sprung cushion: a steel tray, coils in the corners, a quilted top with a welt and buttons."""
    s.box((0, -.2, 0), (.5, .1, .5), 'dark', .02)
    s.box((0, -.145, 0), (.44, .02, .44), 'iron2', .006)
    for x in (-1, 1):
        for z in (-1, 1):
            s.cyl((x * .15, -.13, z * .15), .062, .014, 'iron', 'y', 14, .004)
            pts = [Vector((x * .15 + math.cos(t * 1.1) * .046, -.125 + t * .0098, z * .15 + math.sin(t * 1.1) * .046)) for t in range(23)]
            for a, b in zip(pts, pts[1:]):
                s.rod(a, b, .009, 'steel', 5)
    for k, (u, v, n) in enumerate(ways()):
        if k < 4:
            s.turn(n * H + v * -.2, u, v, n)
            for x in (-.19, .19):
                s.stud((x, 0, 0), .013, .006, 'steel', 6, .3)
    s.frame = None
    s.box((0, .112, 0), (.49, .024, .49), 'iron2', .008)
    s.box((0, .178, 0), (.492, .118, .492), 'pink', .05)
    for y in (.128, .226):
        for a, b in (((-.215, .243), (.215, .243)), ((-.215, -.243), (.215, -.243)), ((.243, -.215), (.243, .215)), ((-.243, -.215), (-.243, .215))):
            k = 1 if y < .2 else .93
            s.rod((a[0] * k, y, a[1] * k), (b[0] * k, y, b[1] * k), .008, 'white', 5)
    # A quilted star of seams around the button in the middle.
    s.torus((0, .234, 0), .15, .009, 'white', 'y', 28, 5)
    for i in range(4):
        a = i / 4 * TAU + PI / 4
        s.rod((math.cos(a) * .15, .236, math.sin(a) * .15), (math.cos(a) * .27, .232, math.sin(a) * .27), .007, 'white', 5)
    s.cyl((0, .236, 0), .034, .016, 'white', 'y', 14, .006)
