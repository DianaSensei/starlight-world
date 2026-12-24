"""The people of Phố Đậu: plump paper lanterns with a face, gloves and boots, and what they wear.

A bean stands on y = -.48 or so, its body reaches from -.32 to .43 and is .27 wide; it looks along +Z, so its left hand is at +X.
Hands, boots, eyes and mouths are models of their own: apps/web/src/view/beans.ts moves them.
Hands: the fingers point up along +Y and the palm looks along +Z. A fist has its origin on the bar it holds, which lies along X."""
import math

from mathutils import Vector

PI = math.pi
TAU = math.tau
BEANS = {}
FOLDS = 7


def model(fn):
    BEANS[fn.__name__.rstrip('_').replace('__', '.')] = fn
    return fn


def hull(u):
    """Radius of the body at height u of 0..1: a plump bean, wider below."""
    return .272 * (1 - abs(2 * u - 1) ** 2.5) ** (1 / 2.15) * (1.045 - .1 * u)


def bean(u):
    """The same with the folds of the paper, which bulges between its hoops."""
    fold = abs(math.sin(u * PI * FOLDS))
    return hull(u) * (.972 + .028 * min(1, fold * 1.7) ** .8)


def tall(u):
    return -.32 + .75 * u


def wide(y):
    return hull(min(.999, max(.001, (y + .32) / .75)))


def on(a, y, out=0.0):
    """A place on the body: `a` counts from the front towards its left hand."""
    r = wide(y) + out
    return (math.sin(a) * r, y, math.cos(a) * r)


# ------------------------------------------------------------------- body
@model
def b_body(s):
    # Rows close to each hoop are pressed in and darker: the paper is glued there.
    us = {0.0, 1.0}
    for k in range(FOLDS):
        a = k / FOLDS
        us |= {a + d / FOLDS for d in (.055, .2, .5, .8, .945)}
    us = sorted(us)
    dark = lambda u: min(u * FOLDS % 1, 1 - u * FOLDS % 1) < .06
    rows = [(bean(u) if 0 < u < 1 else 0, tall(u)) for u in us]
    i = 0
    while i < len(rows) - 1:
        crease = dark((us[i] + us[i + 1]) / 2)
        j = i + 1
        while j < len(rows) - 1 and dark((us[j] + us[j + 1]) / 2) == crease:
            j += 1
        s.lathe((0, 0, 0), rows[i:j + 1], 'crease' if crease else 'paper', 40)
        i = j
    waves(s)
    for y, r, t in ((-.287, .122, .018), (.405, .085, .014)):
        s.torus((0, y, 0), r, t, 'wood2', 'y', 28, 7)


def waves(s):
    """Rows of waves printed around the hem, as on cloth for feast days."""
    n = 18
    for row, y0 in enumerate((-.235, -.188)):
        for i in range(n):
            a0 = (i + row / 2) / n * TAU
            for r0, r1 in ((.0425, .034), (.0225, .014)):
                pts = []
                for k in range(7):
                    t = k / 6 * PI
                    pts.append([on(a0 + math.cos(t) * r * 1.02 / wide(y0), y0 + math.sin(t) * r * 1.12, .0035) for r in (r0, r1)])
                s.faces([[a[0], b[0], b[1], a[1]] for a, b in zip(pts, pts[1:])], 'print')


# ------------------------------------------------------------------- face
FACE = ((0, .1, .172), .172, (1, .84, .7))


def rim():
    """Where the face comes out of the body."""
    (_, cy, cz), r, (_, ky, kz) = FACE
    line = []
    for i in range(40):
        a = i / 40 * TAU
        lo, hi = .05, r * .999
        for _ in range(24):
            m = (lo + hi) / 2
            x, y = math.cos(a) * m, math.sin(a) * m * ky
            face = cz + kz * math.sqrt(max(0, r * r - m * m))
            w = wide(cy + y)
            body = math.sqrt(max(0, w * w - x * x))
            lo, hi = (m, hi) if face > body else (lo, m)
        x, y = math.cos(a) * lo, math.sin(a) * lo * ky
        w = wide(cy + y)
        line.append(Vector((x, cy + y, math.sqrt(max(0, w * w - x * x)))))
    return line


def shell(s, at, r, surf, scale, seg, back):
    """The front of a ball: what lies further back than `back` is never seen."""
    rows = []
    n = max(3, seg // 4)
    lim = math.acos(max(-1, min(1, back)))
    for j in range(1, n + 1):
        b = lim * j / n
        rows.append([(at[0] + math.sin(b) * math.cos(a) * r * scale[0], at[1] + math.sin(b) * math.sin(a) * r * scale[1], at[2] + math.cos(b) * r * scale[2]) for a in (i / seg * TAU for i in range(seg))])
    top = (at[0], at[1], at[2] + r * scale[2])
    s.faces([[top, rows[0][i], rows[0][(i + 1) % seg]] for i in range(seg)] + [[a[i], b[i], b[(i + 1) % seg], a[(i + 1) % seg]] for a, b in zip(rows, rows[1:]) for i in range(seg)], surf)


@model
def b_face(s):
    shell(s, *FACE[:2], 'skin', FACE[2], 32, .2)
    line = rim()
    # A hem of folded paper around it.
    rows = []
    for i, p in enumerate(line):
        t = (line[(i + 1) % 40] - line[i - 1]).normalized()
        out = Vector((p.x, 0, p.z)).normalized()
        side = t.cross(out).normalized()
        rows.append([p + (side * math.cos(b) * 1.35 + out * math.sin(b)) * .0105 for b in (k / 6 * TAU for k in range(6))])
    s.loft([*rows, rows[0]], 'knit', (False, False))
    for x in (-1, 1):
        shell(s, (x * .121, .05, .2465), .0265, 'blush', (1.2, .74, .42), 14, -.1)
        for k in (-1, 1):
            s.rod((x * .121 + k * .0085 - .003, .0435, .2585 - x * k * .0035), (x * .121 + k * .0085 + .003, .057, .2585 - x * k * .0035), .0021, 'tongue', 5)


@model
def b_eye(s):
    """One eye, its origin in the middle. It is made flat for a blink and moved to look around."""
    shell(s, (0, 0, 0), .0395, 'eye', (.82, 1.34, .5), 22, -.35)
    shell(s, (0, -.0165, .0042), .0288, 'iris', (.86, 1.02, .56), 18, .05)
    shell(s, (0, -.0065, .0062), .0262, 'eye', (.84, 1.02, .56), 18, .05)
    shell(s, (-.011, .0245, .0142), .0138, 'white', (1, 1.12, .55), 12, 0)
    shell(s, (.0125, -.0245, .0145), .0068, 'white', (1, 1, .6), 8, 0)
    shell(s, (.0135, .012, .0165), .0042, 'white', (1, 1, .6), 6, 0)


@model
def b_shut(s):
    """A closed eye that laughs. Upside down it sleeps."""
    s.torus((0, -.012, 0), .0275, .0068, 'eye', 'z', 22, 6, .5)
    for x in (-1, 1):
        s.ball((x * .0275, -.012, 0), .0068, 'eye', seg=6)


@model
def b_brow(s):
    s.limb([(-.026, -.004, 0), (0, .0035, .001), (.026, -.002, 0)], .0062, .0062, 'eye', 6, 3, 0)


@model
def b_smile(s):
    s.torus((0, .004, 0), .0225, .0062, 'eye', 'z', 22, 6, .5, (0, 0, PI))
    for x in (-1, 1):
        s.ball((x * .0225, .005, 0), .0074, 'eye', seg=6)


def lens(s, w, h, y0, z, thick, surf, top=.18, seg=18):
    """A flat round shape with a straighter upper side."""
    ring = [(math.cos(a) * w, y0 + math.sin(a) * h * (top if math.sin(a) > 0 else 1)) for a in (i / seg * TAU for i in range(seg))]
    inner = [(x * .82, y0 + (y - y0) * .82) for x, y in ring]
    s.loft([[(x, y, z - thick) for x, y in ring], [(x, y, z) for x, y in ring], [(x, y, z + thick * .5) for x, y in inner]], surf, (False, True))


@model
def b_laugh(s):
    lens(s, .036, .041, .012, 0, .012, 'eye', .22)
    lens(s, .0305, .0345, .0095, .0045, .004, 'lips', .16)
    s.ball((0, -.0135, .0045), .0165, 'tongue', (1.12, .72, .4), 12)
    s.box((0, .0095, .0072), (.042, .0085, .004), 'white', .0015)


@model
def b_oh(s):
    s.ball((0, 0, 0), .0195, 'eye', (.92, 1.16, .5), 16)
    s.ball((0, -.0015, .0042), .0138, 'lips', (.92, 1.16, .5), 14)


@model
def b_grit(s):
    """Teeth clenched under a load."""
    s.box((0, 0, 0), (.06, .0285, .012), 'eye', .0095)
    s.box((0, 0, .0045), (.049, .0185, .01), 'white', .006)
    s.box((0, 0, .0092), (.05, .0026, .002), 'gloveseam', 0)
    for x in (-.0125, 0, .0125):
        s.box((x, 0, .0092), (.0022, .018, .002), 'gloveseam', 0)


# ------------------------------------------------------------------ gloves
def chain(t, pts, r):
    p = [Vector(q) for q in pts]
    t.ball(p[0], r, 'glove', seg=10)
    for a, b in zip(p, p[1:]):
        t.rod(a, b, r, 'glove', 10)
        t.ball(b, r, 'glove', seg=10)


def glove(s, side, pose):
    """`side`: 1 the left hand, -1 the right one, whose thumb is at +X."""
    # The bar in a fist, and the fingers from the knuckle to the tip: first, middle and little one, whose sideways place is `x`.
    bar = Vector((0, .016, .05)) if pose == 'fist' else Vector((0, 0, 0))

    def draw(t):
        t.ball((0, -.002, 0), .05, 'glove', (.98, 1.04, .62), 16)
        t.ball((-side * .02, -.02, .012), .03, 'glove', (1, 1, .85), 12)
        t.ball((side * .022, -.014, .008), .028, 'glove', (1, 1.1, .8), 12)
        t.rod((0, -.03, 0), (0, -.066, 0), .03, 'glove', 14)
        for k, (x, l) in enumerate(((-side * .032, .95), (0, 1.06), (side * .032, .86))):
            d = x * .26
            y = .036 if k == 1 else .031
            if pose == 'palm':
                pts = [(x, y, 0), (x + d, y + .034 * l, .003), (x + d * 1.7, y + .068 * l, .011)]
            elif pose == 'rest':
                pts = [(x, y, 0), (x + d * .5, y + .029 * l, .017), (x + d * .6, y + .042 * l, .047)]
            else:
                pts = [(x, .036, .004), (x, .052, .038), (x, .03, .075), (x, .0, .078), (x, -.008, .058)]
            chain(t, pts, .0192 if k < 2 else .0176)
        if pose == 'palm':
            thumb = [(-side * .034, -.016, .008), (-side * .062, .006, .017), (-side * .076, .034, .02)]
        elif pose == 'rest':
            thumb = [(-side * .032, -.016, .012), (-side * .052, .002, .033), (-side * .05, .024, .052)]
        else:
            thumb = [(-side * .034, -.02, .014), (-side * .05, -.016, .05), (-side * .03, -.012, .082), (-side * .004, -.008, .09)]
        chain(t, thumb, .0188)

    if pose == 'fist':
        inner = draw

        def draw(t):  # noqa: F811
            inner(t)
            for v in t.bm.verts:
                v.co -= bar
    s.melt(draw, 'glove', 620, .0052, 4)
    o = -bar
    # Three seams on the back of the hand.
    for x in (-.021, 0, .021):
        s.limb([(x * 1.15 + o.x, .03 + o.y, -.0215 + o.z), (x + o.x, .008 + o.y, -.0302 + o.z), (x * .7 + o.x, -.016 + o.y, -.0302 + o.z)], .0024, .0024, 'gloveseam', 5, 3, 0)
    s.lathe((o.x, o.y, o.z), [(0, -.08), (.027, -.084), (.0385, -.081), (.036, -.0755), (.039, -.07), (.036, -.0645), (.039, -.059), (.036, -.053), (.03, -.049)], 'knit', 16)


for _pose in ('palm', 'rest', 'fist'):
    for _n, _side in (('l', 1), ('r', -1)):
        BEANS[f'b_{_pose}.{_n}'] = lambda s, side=_side, pose=_pose: glove(s, side, pose)


# ------------------------------------------------------------------- boots
def print_(k, y, n=22, z0=.018):
    """Outline of a sole, `k` m wider than the boot, seen from above: broad at the toes, narrower at the heel."""
    out = []
    for i in range(n):
        a = i / n * TAU
        c, d = math.cos(a), math.sin(a)
        w = .0665 + .007 * d - .006 * (1 - abs(d)) * (d < 0)
        out.append((c * (w + k), y, z0 + d * ((.097 if d > 0 else .088) + k)))
    return out


@model
def b_foot(s):
    def upper(t):
        t.ball((0, .001, .058), .061, 'leather', (1.08, .82, .95), 18)
        t.ball((0, .008, .012), .062, 'leather', (1.0, .94, 1.1), 18)
        t.ball((0, .01, -.03), .058, 'leather', (1.0, 1.02, .95), 18)
        t.cyl((0, .042, -.028), .05, .062, 'leather', seg=18, bevel=.008)
    s.melt(upper, 'leather', 520, .0062, 5)
    # Sole, welt and heel.
    s.loft([print_(-.004, -.0625), print_(.001, -.0585), print_(.001, -.04)], 'sole')
    s.loft([print_(.003, -.0405), print_(.0055, -.037), print_(.0055, -.032), print_(-.004, -.0285)], 'welt')
    edge = print_(.0015, -.052, 26) if s.fine >= 1 else []
    for i, (x, y, z) in enumerate(edge):
        if i % 2 == 0:
            a = math.atan2(x, z - .018)
            s.box((x, y, z), (.0085, .0155, .006), 'sole', 0, (0, a, 0))
    # A cap over the toes, with a seam behind it.
    cap = []
    for k in range(5):
        b = PI / 2 * (1 - k / 5) + .06
        cap.append([(math.cos(a) * .0715 * math.sin(b), max(-.034, .0005 + math.sin(a) * .0555 * math.sin(b)), .058 + math.cos(b) * .0705) for a in (i / 20 * TAU for i in range(20))])
    s.loft(cap, 'toecap', (False, True))
    s.loft([[(p[0] * k, p[1] * k if p[1] > -.03 else p[1], p[2] + d) for p in cap[0]] for k, d in ((1.0, .004), (1.035, .002), (1.035, -.003), (.97, -.006))], 'leather2', (False, False))
    if s.fine < 1:
        return
    # Tongue, laces and their bow.
    s.limb([(0, .046, .05), (0, .067, .018), (0, .088, -.002)], .021, .023, 'leather2', 7, 2, 0)
    for z, y, w in ((.043, .0605, .027), (.026, .0735, .028), (.0095, .0865, .029)):
        s.limb([(-w, y - .012, z), (0, y + .0045, z + .006), (w, y - .012, z)], .0048, .0048, 'welt', 5, 2, 0)
        for x in (-1, 1):
            s.stud((x * w, y - .013, z), .0055, .004, 'brass', 5)
    for x in (-1, 1):
        s.torus((x * .018, .098, .008), .0135, .0042, 'welt', 'z', 10, 4, 1, (.5, 0, x * .4))
        s.limb([(0, .096, .012), (x * .017, .082, .027), (x * .026, .064, .034)], .0042, .0038, 'welt', 5, 2, 0)
    s.ball((0, .0965, .0115), .0072, 'welt', seg=6)
    # A knitted sock, and a loop to pull the boot on by.
    s.lathe((0, 0, -.028), [(.05, .07), (.0565, .076), (.0535, .0825), (.0565, .089), (.0535, .095), (.043, .101)], 'knit', 16)
    s.torus((0, .073, -.081), .0135, .0045, 'red', 'x', 10, 4, .62, (0, 0, 0))
    s.box((0, .035, -.0835), (.017, .05, .006), 'leather2', .002)


# ------------------------------------------------------- what they wear
def band(s, y0, y1, out, rows, seg, surf_of):
    """Cloth around the body between two heights."""
    grid = [[on(i / seg * TAU, y0 + (y1 - y0) * j / rows, out + .009 * math.sin(PI * j / rows) ** .5 + .002 * math.sin(i * 1.9 + j * 1.3)) for i in range(seg)] for j in range(rows + 1)]
    by = {}
    for j in range(rows):
        for i in range(seg):
            k = (i + 1) % seg
            by.setdefault(surf_of(i, j), []).append([grid[j][i], grid[j][k], grid[j + 1][k], grid[j + 1][i]])
    for surf, polys in by.items():
        s.faces(polys, surf)


def checks(i, j):
    """The scarf of the delta: thin stripes both ways, darkest where they cross."""
    return 'check' + str((i % 2 == 0) + (j % 2 == 0))


@model
def b_sash(s):
    """A checked scarf around the belly, knotted behind the left hip."""
    band(s, -.153, -.077, .003, 7, 56, checks)
    a = 2.45
    p = Vector(on(a, -.115, .022))
    out = Vector((math.sin(a), 0, math.cos(a)))
    side = Vector((math.cos(a), 0, -math.sin(a)))

    def knot(t):
        t.ball(p, .029, 'check1', (1, .95, 1), 12)
        t.ball(p + side * .021 + out * .003, .019, 'check1', seg=10)
        t.ball(p - side * .021 + out * .003, .019, 'check1', seg=10)
    s.melt(knot, 'check1', 160, .006, 3)
    for k, (lean, long) in enumerate(((-.30, .135), (.42, .118))):
        # Two ends hang down and stand off a little; checks again, and a fringe.
        rows = 7
        grid = []
        for j in range(rows + 1):
            u = j / rows
            c = p + side * (lean * long * u) + out * (.012 + .012 * math.sin(u * PI) + k * .006) - Vector((0, 1, 0)) * long * u
            w = .017 + .014 * u ** .7
            grid.append([c + side * w * (x / 2 - 1) + out * .005 * math.cos(x * PI / 2 + k) for x in range(5)])
        by = {}
        for j in range(rows):
            for i in range(4):
                q = [grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]]
                by.setdefault(checks(i, j), []).extend([q, [v - out * .004 for v in q[::-1]]])
        for surf, polys in by.items():
            s.faces(polys, surf)
        for i in range(5):
            e = grid[-1][i]
            s.rod(e, e - Vector((0, .017, 0)) + side * .003 * (i - 2), .0023, 'check0', 3)


def bowl(u, a, r0=.074, r1=.108, h=.235):
    """The wall of the basket: square at its foot, round at its mouth."""
    p = 4.6 - 2.6 * min(1, u * 1.25)
    c, d = math.cos(a), math.sin(a)
    k = (abs(c) ** p + abs(d) ** p) ** (-1 / p)
    r = (r0 + (r1 - r0) * u ** .85) * (1 + .05 * math.sin(PI * u))
    return Vector((c * k * r, -.155 + h * u, d * k * r))


BACK = Vector((0, .03, -.352))


@model
def b_gui(s):
    """A woven basket on the back, and what a builder keeps in it: plans, a hammer, a folding rule and a small lantern."""
    seg, rows = 28, 9
    turn = TAU / 4 / 2
    wall = [[BACK + bowl(j / rows, i / seg * TAU + turn) for i in range(seg)] for j in range(rows + 1)]
    s.loft(wall, 'weave2', (True, False))
    s.loft([[BACK + Vector((0, p.y, 0)) + Vector((p.x, 0, p.z)) * .93 for p in (bowl(j / rows, i / seg * TAU + turn) for i in range(seg))] for j in range(rows, 4, -1)], 'weave2', (False, True))
    pads = []
    for j in range(rows):
        for i in range(seg):
            if (i + j) % 2:
                continue
            a0, a1 = (i - .06) / seg * TAU + turn, (i + 1.06) / seg * TAU + turn
            u0, u1 = (j + .1) / rows, (j + .9) / rows
            am, um = (a0 + a1) / 2, (u0 + u1) / 2

            def lift(u, a, k):
                p = bowl(u, a)
                n = Vector((p.x, 0, p.z)).normalized()
                return BACK + p + n * k
            c = [lift(u0, a0, .0005), lift(u1, a0, .0005), lift(u1, a1, .0005), lift(u0, a1, .0005)]
            m = [lift(u0, am, .0062), lift(u1, am, .0062)]
            pads += [[c[0], c[1], m[1], m[0]], [m[0], m[1], c[2], c[3]], [c[0], m[0], c[3]], [c[1], c[2], m[1]]]
    s.faces(pads, 'weave')
    s.torus(BACK + Vector((0, .08, 0)), .109, .0095, 'bamboo', 'y', 28, 6)
    for i in range(10):
        a = i / 10 * TAU + .13
        s.torus(BACK + Vector((math.cos(a) * .109, .08, math.sin(a) * .109)), .0112, .0034, 'cord', 'z', 7, 4, 1, (0, -a, 0))
    s.torus(BACK + Vector((0, -.05, 0)), .101, .0055, 'bamboo2', 'y', 28, 4)
    # Four feet of split cane run up the corners.
    for i in range(4):
        a = i * PI / 2 + PI / 4
        q = [BACK + bowl(u, a) * 1 + Vector((math.cos(a), 0, math.sin(a))) * .006 for u in (0, .35, .7, .98)]
        s.limb([q[0] - Vector((0, .022, 0)), *q], .0085, .0072, 'bamboo', 6, 2, .06)
    # Straps come over the shoulders and go back under the arms.
    for x in (-1, 1):
        ribbon(s, x, [BACK + Vector((x * .05, .07, .1)), BACK + Vector((x * .07, .13, .098))], [(2.55, .222), (2.1, .262), (1.62, .262), (1.25, .2), (1.08, .1), (1.06, 0), (1.25, -.05), (1.75, -.066), (2.3, -.068), (2.75, -.07), (3.0, -.072)], [], .0155, .0055, 'leather')
        c = Vector(on(x * 1.063, .045, .0125))
        n = Vector((c.x, 0, c.z)).normalized()
        s.box(c, (.037, .03, .009), 'brass', .004, (0, math.atan2(n.x, n.z), 0))
        s.box(c + n * .004, (.02, .014, .008), 'leather2', 0, (0, math.atan2(n.x, n.z), 0))
    # Plans, rolled up and tied.
    for (x, z, l, lean, turnz) in ((-.045, .02, .3, .1, .16), (-.012, .045, .27, .16, -.05)):
        a = BACK + Vector((x, -.05, z))
        d = Vector((math.sin(turnz) * -1, 1, -math.sin(lean) * .4)).normalized()
        s.rod(a, a + d * l, .0195, 'cream', 14)
        s.rod(a + d * (l - .001), a + d * (l + .0012), .0125, 'inkblue', 10)
        for h in (l - .045, l - .028):
            s.rod(a + d * h, a + d * (h + .008), .0207, 'red', 14)
    # A hammer, head up.
    a = BACK + Vector((.056, -.03, -.012))
    d = Vector((.16, 1, -.1)).normalized()
    e = a + d * .235
    s.rod(a, e, .0105, 'wood', 8)
    s.box(e, (.078, .034, .034), 'iron2', .008, (0, .5, -.16))
    # A folding rule.
    s.box(BACK + Vector((.03, .1, -.052)), (.012, .13, .03), 'yellow', .003, (-.12, .4, -.1))
    s.box(BACK + Vector((.045, .092, -.052)), (.012, .12, .03), 'yellow', .003, (-.12, .4, -.16))
    # A little cloth over the edge.
    s.melt(lambda t: [t.ball(BACK + Vector(p), r, 'red', k, 12) for p, r, k in (((-.055, .092, -.045), .034, (1.1, .7, 1)), ((-.02, .098, -.06), .03, (1.2, .7, .9)), ((-.075, .07, -.082), .02, (.9, 1.5, .5)))], 'red', 200, .006, 4)


def curve(p, n):
    """A smooth line through points."""
    p = [Vector(q) for q in p]
    p = [p[0] * 2 - p[1], *p, p[-1] * 2 - p[-2]]
    line = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        line += [((b * 2) + (c - a) * u + (a * 2 - b * 5 + c * 4 - d) * u * u + (b * 3 - a - c * 3 + d) * u ** 3) * .5 for u in (k / n for k in range(n))]
    return [*line, p[-2]]


def ribbon(s, x, start, way, end, w, t, surf):
    """A strap w to each side: from `start` over the body, along `way` (angle from the front, height), to `end`."""
    lies = [Vector(on(x * q.x, q.y, .0045)) for q in curve([(a, y, 0) for a, y in way], 3)]
    line = [*(Vector(q) for q in start), *lies, *(Vector(q) for q in end)]
    rows = []
    for i, q in enumerate(line):
        along = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
        n = Vector((q.x, max(-.05, (q.y - .06)) * .7, q.z))
        n = (n - along * n.dot(along)).normalized()
        side = along.cross(n)
        rows.append([q - side * w - n * .002, q - side * w * .82 + n * t, q + side * w * .82 + n * t, q + side * w - n * .002])
    s.loft(rows, surf, (False, False), False)
