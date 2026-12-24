"""The lion of the festival, danced by two: one under the head, the other under the tail, and a cloth between them.

Everything looks along +Z and is centred on the bean that wears it, whose own face looks out between the jaws. A shell of lacquered paper,
silk with scales sewn on, and fur by the hundred strands. The models are called d_lion_* and go into dress.bin; apps/web/src/view/lion.ts
moves them. What says `l_silk`, `l_shell` or `l_dye` takes the colour of the copy, so that the two lions differ."""
import math
import random

from dragon import lock
from kit import SURF
from mathutils import Euler, Vector

PI = math.pi
TAU = math.tau
UP = Vector((0, 1, 0))
LION = {}
for k, v in {
    # name: colour, roughness, metalness, glow, takes paint
    'l_shell': ('ffffff', .32, 0, .05, 1), 'l_silk': ('ffffff', .46, .08, .05, 1), 'l_silk2': ('c8bcc4', .46, .08, .05, 1), 'l_dye': ('ffffff', .8, 0, .05, 1), 'l_dye2': ('d6c2c6', .8, 0, .04, 1),
    'l_fur': ('fff6e6', .8, 0, .08, 0), 'l_fur2': ('ffdc8e', .8, 0, .08, 0), 'l_fur3': ('e8d6bd', .8, 0, .05, 0), 'l_gold': ('f6b32e', .3, .5, .08, 0), 'l_gold2': ('d98f1c', .36, .5, .05, 0),
    'l_dark': ('5a1f1d', .8, 0, .02, 0), 'l_lip': ('ff8f7a', .5, 0, .08, 0), 'l_lip2': ('e8604f', .5, 0, .05, 0), 'l_cream': ('fff3dc', .34, 0, .08, 0),
    'l_green': ('2fa37c', .3, .05, .08, 0), 'l_white': ('fffaf0', .24, 0, .12, 0), 'l_iris': ('ffb21f', .22, .1, .12, 0), 'l_black': ('17151c', .14, 0, 0, 0), 'l_mirror': ('e8f4ff', .06, .9, .1, 0), 'l_red': ('e2402f', .5, 0, .08, 0), 'l_redfur': ('e8412f', .8, 0, .08, 0),
    'l_lac': ('a82a1f', .26, 0, .03, 0), 'l_lac2': ('7a1a16', .3, 0, .02, 0), 'l_leaf': ('8ed24a', .6, 0, .08, 0), 'l_leaf2': ('5fb23a', .6, 0, .05, 0), 'l_leaf3': ('d9f0a4', .6, 0, .08, 0), 'l_env': ('e23a2c', .55, 0, .1, 0), 'l_fuse': ('d9c39a', .8, 0, 0, 0),
}.items():
    SURF.setdefault(k, v)
# The dome of the head: its middle and its half axes.
MID, HALF = Vector((0, .30, .02)), Vector((.50, .44, .47))


def lion(f):
    LION['d_' + f.__name__] = f
    return f


# ------------------------------------------------------------------ fur
def pelt(s, strands, steps=3, fit=None):
    """Tufts of fur, each (root, way it grows, way it hangs, length, width, surface, surface of the tip): three-sided, full in the middle, and bent.
    They are lit half by themselves and half as the soft mass they are a part of. `fit`: brings a finished corner to where the model wants it."""
    new = s.bm.verts.new
    for p, d, h, l, w, surf, tip in strands:
        p, d, h = Vector(p), Vector(d).normalized(), Vector(h)
        x = d.cross(UP if abs(d.y) < .9 else Vector((0, 0, 1))).normalized()
        y = x.cross(d)
        rows = []
        for i in range(steps + 1):
            t = i / steps
            c = p + d * l * t + h * l * t * t
            k = w * 1.3 * (.62 + .9 * t - .3 * t * t) * (1 - t ** 2.3)
            row = []
            for q in range(3):
                r = x * math.cos(q * TAU / 3 + .5) + y * math.sin(q * TAU / 3 + .5)
                c2 = c + r * k
                row.append((fit(c2) if fit else c2, (r * .55 + d * (.35 + .3 * t) + UP * .12).normalized(), r))
            rows.append(row)
        for i in range(steps):
            key = s.keys.index(tip if tip and i >= steps - max(1, steps // 2) else surf)
            for q in range(3):
                j = (q + 1) % 3
                a, b = rows[i], rows[i + 1]
                pts = [a[q], a[j], b[j], b[q]] if i < steps - 1 else [a[q], a[j], b[q]]
                if (pts[1][0] - pts[0][0]).cross(pts[2][0] - pts[0][0]).dot(a[q][2] + a[j][2]) < 0:
                    pts = pts[::-1]
                vs = [new(c) for c, _, _ in pts]
                for v, (_, n, _) in zip(vs, pts):
                    v[s.nrm] = n
                for k in range(1, len(vs) - 1):
                    s.bm.faces.new((vs[0], vs[k], vs[k + 1]))[s.layer] = key


def hairs(seed):
    """Lengths, bends and colours that are never quite the same."""
    r = random.Random(seed)
    return lambda a, b: r.uniform(a, b)


def pompom(s, at, r, surf, tip=None, n=60, core=.7):
    c = Vector(at)
    s.ball(at, r * core, surf, seg=10)
    out = []
    for i in range(n):
        y = 1 - 2 * (i + .5) / n
        a = i * 2.399963
        q = Vector((math.cos(a) * math.sqrt(1 - y * y), y, math.sin(a) * math.sqrt(1 - y * y)))
        out.append((c + q * r * core * .8, q, (0, 0, 0), r * (.42 + .1 * (i % 3) / 2), r * 1.15 / math.sqrt(n), surf, tip))
    pelt(s, out, 2)


def tassel(s, at, l, surf='l_red', n=10, r=.02):
    """Hangs from `at`: a knot, a cap of gold and threads."""
    x, y, z = at
    s.ball((x, y, z), r * .62, 'l_gold', seg=8)
    s.cyl((x, y - r * 1.1, z), r * .72, r * 1.1, 'l_gold', seg=8, bevel=.002)
    pelt(s, [((x + math.cos(i / n * TAU) * r * .4, y - r * 1.5, z + math.sin(i / n * TAU) * r * .4), (math.cos(i / n * TAU) * .16, -1, math.sin(i / n * TAU) * .16), (0, 0, 0), l * (.9 + .1 * (i % 3)), r * .3, surf, None) for i in range(n)], 2)


# ---------------------------------------------------------------- the head
def dome(a, b, k=1.0):
    """A place on the head: `a` round it from the front (0) to the right, `b` up from the level of the middle, both in radians."""
    return MID + Vector((math.sin(a) * math.cos(b) * HALF.x, math.sin(b) * HALF.y, math.cos(a) * math.cos(b) * HALF.z)) * k


def out_of(p):
    return Vector([(p[i] - MID[i]) / HALF[i] ** 2 for i in range(3)]).normalized()


def hem(a):
    """How low the shell comes: high over the open mouth, down over the ears of the bean behind."""
    f = max(0, min(1, (abs(a) - .75) / .7))
    return .10 - .62 * f * f * (3 - 2 * f)


def face(a, b, off=0.0):
    """The shell bulges over the eyes, the cheeks are full, and the muzzle stands out."""
    k = 1 + off / .45 + .05 * math.exp(-((abs(a) - .55) / .35) ** 2 - ((b - .55) / .3) ** 2) + .045 * math.exp(-(a / .5) ** 2 - ((b - .2) / .2) ** 2)
    return dome(a, b, k)


def skin(s, at, nu, nv, surf, out, thick=.012, inside='l_dark'):
    """Cloth that looks outwards on one side and is dark on the other: `at(u, v, off)`, `surf(u, v)`, and `out(p)`, the way outwards."""
    for side, off in ((1, 0), (-1, -thick)):
        cards = []
        for i in range(nu):
            for j in range(nv):
                pts = [Vector(at(u, v, off)) for u, v in ((i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv))]
                n = (pts[1] - pts[0]).cross(pts[2] - pts[0]) + (pts[2] - pts[0]).cross(pts[3] - pts[0])
                if n.length > 1e-9:
                    cards.append((pts if n.dot(out(sum(pts, Vector()) / 4)) * side > 0 else pts[::-1], surf((i + .5) / nu, (j + .5) / nv) if side > 0 else inside))
        s._cards(cards, lambda p, k=side: out(p) * k)


def braid(s, line, r, surf='l_gold', seg=6, steps=2):
    s.limb([tuple(p) for p in line], r, r, surf, seg, steps, 0)


def curl(s, a, b, size, way=1, turns=1.5, r=.0085, surf='l_gold', start=0.0):
    """A curl of cloud laid on the shell."""
    n = 16
    line = []
    for i in range(n + 1):
        t = i / n
        k = size * (1 - .84 * t)
        w = start + way * t * turns * TAU
        line.append(face(a + k * math.cos(w) / max(.4, math.cos(b)), b + k * math.sin(w), .004))
    braid(s, line, r, surf, 6, 2)
    s.ball(tuple(line[-1]), r * 1.8, surf, seg=8)


@lion
def lion_head(s):
    """Shell, eyes, horn and nose. The jaw, the lids, the ears and the pompoms move and are models of their own."""
    go = hairs(4)
    muzzle = lambda a, b: (a / .94) ** 2 + ((b - .2) / .24) ** 2  # noqa: E731
    # A mask of cream round the eyes, its edge drawn in gold.
    mask = lambda a, b: ((abs(a) - .54) / .36) ** 2 + ((b - .62) / .36) ** 2  # noqa: E731

    def shell(u, v, off):
        a = (u - .5) * TAU
        lo = hem(a)
        return face(a, lo + (PI / 2 - lo) * v, off)

    def painted(u, v):
        a = (u - .5) * TAU
        lo = hem(a)
        b = lo + (PI / 2 - lo) * v
        if mask(a, b) < 1 or muzzle(a, b) < 1:
            return 'l_cream'
        return 'l_gold' if .13 < v < .16 and abs(a) > .9 else 'l_red' if v < .13 and abs(a) > .9 else 'l_shell'
    skin(s, shell, 88, 30, painted, out_of)
    for d in (-1, 1):
        braid(s, [face(d * (.54 + .36 * math.cos(w)), .62 + .36 * math.sin(w), .004) for w in [(-.6 + 4.6 * i / 18) for i in range(19)]], .009, 'l_gold', 6, 2)
        # Clouds on the cheeks and the temples, flames up the skull.
        curl(s, d * 1.36, .34, .17, d, 1.6, .0095, 'l_gold', 1.2)
        curl(s, d * 1.72, .52, .11, -d, 1.4, .008, 'l_gold', 2.4)
        curl(s, d * 1.66, .17, .1, d, 1.4, .008, 'l_gold', .4)
        curl(s, d * 2.14, .38, .15, d, 1.6, .009, 'l_gold', 1.0)
        for k, (a0, b0, a1, b1) in enumerate(((.22, 1.02, .9, 1.22), (.75, 1.0, 1.5, 1.14), (1.2, .84, 2.1, .98))):
            braid(s, [face(d * (a0 + (a1 - a0) * t), b0 + (b1 - b0) * t + .06 * math.sin(t * PI * 2), .004) for t in [i / 8 for i in range(9)]], .008, 'l_gold')
            s.ball(tuple(face(d * a1, b1, .006)), .014, 'l_red', seg=8)
        # Dots in the corners of the muzzle, where whiskers grow from.
        for a, b in ((.34, .2), (.43, .25), (.4, .15), (.5, .2)):
            s.ball(tuple(face(d * a, b, .003)), .0085, 'l_red', seg=7)
        pelt(s, [(face(d * a, b, .004), out_of(face(d * a, b)) + Vector((d * .8, -.05 - .2 * i, 0)), (0, -.25, 0), .15 + .02 * i, .0045, 'l_fur', None) for i, (a, b) in enumerate(((.43, .25), (.5, .2), (.4, .15)))], 3)
    for d in (-1, 1):
        braid(s, [face(d * a, hem(d * a) + .135, .008) for a in [.9 + (PI - .9) * i / 20 for i in range(21)]], .012, 'l_gold', 7, 1)
        for i in range(19):
            a = d * (.98 + (PI - 1.02) * i / 18)
            s.ball(tuple(face(a, hem(a) + .2, .006)), .0125, 'l_mirror' if i % 2 else 'l_gold', seg=8)
    # The upper lip curls, with teeth under it and a moustache over it.
    arc = [(-1.04 + 2.08 * i / 14) for i in range(15)]
    lip = [dome(a, .10 + .05 * math.cos(a * 3.2), 1.05) + Vector((0, -.01, .035 * math.cos(a))) for a in arc]
    s.limb([tuple(p) for p in lip], .044, .044, 'l_lip', 14, 3, 0)
    s.limb([tuple(p + Vector((0, -.024, .012 * math.cos(a)))) for p, a in zip(lip, arc)], .026, .026, 'l_lip2', 10, 3, 0)
    s.limb([tuple(p + Vector((0, .05, .004))) for p in lip], .015, .015, 'l_gold', 8, 3, 0)
    tash = []
    for i in range(54):
        a = -1.02 + 2.04 * (i + .5) / 54
        p = dome(a, .10 + .05 * math.cos(a * 3.2), 1.05) + Vector((0, .055, .035 * math.cos(a) + .004))
        tash.append((p, out_of(p) + Vector((math.copysign(.5 + abs(a), a), .55 - .3 * abs(a), 0)), (0, -.7, 0), go(.055, .08) + .03 * abs(a), .0105, 'l_fur', 'l_fur2' if i % 2 else 'l_fur3'))
    pelt(s, tash, 3)
    for i in range(10):
        a = -.66 + 1.32 * i / 9
        p = dome(a, .06, 1.0)
        if i in (1, 8):
            lock(s, [p + Vector((0, 0, .012)), p + Vector((0, -.05, .03)), p + Vector((0, -.105, .016))], .026, .02, 'l_white', across=(math.cos(a), 0, -math.sin(a)), steps=3)
        else:
            s.box((p.x, p.y - .034, p.z + .012), (.054, .066, .028), 'l_white', .011, (0, a, 0), .8)
    # A nose with wide wings, a red pompom on it and a roll of gold on either side.
    n = face(0, .34, .02)
    s.ball(tuple(n), .09, 'l_green', (1.2, .86, .9), 26)
    s.limb([(n.x, n.y + .03, n.z + .01), (0, n.y + .12, n.z - .02), (0, n.y + .185, n.z - .075)], .056, .036, 'l_green', 16, 5, 0)
    s.ball((0, n.y + .185, n.z - .075), .037, 'l_green', seg=16)
    for i in range(3):
        s.torus((0, n.y + .088 + .036 * i, n.z - .002 - .024 * i), .049 - .006 * i, .008, 'l_gold', 'y', 20, 6, 1, (-.55, 0, 0))
    pompom(s, (0, n.y + .05, n.z + .08), .036, 'l_redfur', None, 40)
    for d in (-1, 1):
        s.ball((n.x + d * .098, n.y - .022, n.z - .014), .06, 'l_green', (1, .85, .92), 20)
        s.torus((n.x + d * .075, n.y - .042, n.z + .042), .024, .009, 'l_gold', 'z', 16, 6, 1, (.35, d * .5, 0))
        s.ball((n.x + d * .075, n.y - .043, n.z + .043), .02, 'l_black', (1.1, .9, .5), 10)
        curl(s, d * .4, .36, .075, d, 1.35, .0085, 'l_red', PI if d > 0 else 0)
        # Eyes as large as fists: a gold iris, a rim of beads, and fur all round.
        e = dome(d * .5, .62, 1.05)
        turn = Euler((-.28, d * .42, 0), 'XYZ')
        m = turn.to_matrix()
        on = lambda x, y, z: e + m @ Vector((x, y, z))  # noqa: E731,B023
        s.ball(tuple(e), .128, 'l_white', (1, 1, .82), 32, tuple(turn))
        s.ball(tuple(on(-d * .012, -.006, .07)), .078, 'l_iris', (1, 1.05, .5), 28, tuple(turn))
        s.ball(tuple(on(-d * .012, -.006, .088)), .056, 'l_black', (1, 1.12, .5), 24, tuple(turn))
        s.ball(tuple(on(-d * .012 - .02, .024, .113)), .0185, 'l_white', (1, 1, .5), 12, tuple(turn))
        s.ball(tuple(on(-d * .012 + .022, -.03, .109)), .008, 'l_white', (1, 1, .5), 8, tuple(turn))
        s.torus(tuple(on(0, 0, .006)), .13, .019, 'l_gold', 'z', 36, 8, 1, tuple(turn))
        s.torus(tuple(on(0, 0, -.012)), .15, .012, 'l_red', 'z', 36, 7, 1, tuple(turn))
        ring = []
        for i in range(44):
            w = i / 44 * TAU
            r = m @ Vector((math.cos(w), math.sin(w), 0))
            ring.append((on(math.cos(w) * .146, math.sin(w) * .146, -.02), r + m @ Vector((0, 0, .35 + go(-.1, .1))), Vector((0, -.2, 0)), go(.05, .072), .0125, 'l_fur', 'l_fur3' if i % 3 == 0 else None))
        pelt(s, ring, 3)
        # Brows: flames that sweep up and out, three deep.
        brow = []
        for k in range(3):
            for i in range(13):
                t = (i + .5 * (k % 2)) / 12
                p = on(d * (-.13 + .3 * t), .142 - .06 * abs(t - .35) + .012 * k, .02 - .07 * t - .022 * k)
                way = m @ Vector((d * (-.35 + 1.45 * t), 1.0 - .5 * t, .22 - .1 * k))
                brow.append((p, way + Vector((0, 0, go(-.1, .1))), Vector((d * .35, -.1 - .3 * t, -.2)), go(.11, .15) + .03 * k + .03 * t, .0145, ('l_fur', 'l_dye', 'l_fur')[k], ('l_fur2', 'l_dye2', 'l_redfur')[k]))
        pelt(s, brow, 4)
        # Full cheeks with a curl in gold, and a tassel with a bell below the ear.
        c = dome(d * 1.02, .22, 1.02)
        s.ball(tuple(c), .098, 'l_shell', (.8, .95, .9), 24)
        o = out_of(c)
        for r, w in ((.056, 1.9), (.028, 1.4)):
            x = o.cross(UP).normalized()
            y = x.cross(o)
            s.limb([tuple(c + o * (.092 - r * .4) + (x * math.cos(q * d) + y * math.sin(q * d)) * r) for q in [w * PI * i / 12 for i in range(13)]], .009, .006, 'l_gold', 7, 2, 0)
        t = dome(d * 1.3, .02, 1.07)
        s.ball(tuple(t), .03, 'l_gold', seg=14)
        s.torus(tuple(t), .03, .004, 'l_gold2', 'y', 14, 5)
        s.box((t.x, t.y - .018, t.z), (.007, .03, .062), 'l_black', .002)
        tassel(s, (t.x, t.y - .045, t.z), .13, 'l_redfur', 12, .02)
    # A mirror on the forehead keeps bad luck away, in a flower of flames.
    f = face(0, 1.0, .012)
    m = Euler((-.95, 0, 0), 'XYZ').to_matrix()
    for i in range(12):
        w = i / 12 * TAU
        r = m @ Vector((math.cos(w), math.sin(w), 0))
        lock(s, [f + r * .055, f + r * .095 + m @ Vector((0, 0, .012)), f + r * (.135 if i % 2 else .118)], .021, .007, 'l_red' if i % 2 else 'l_gold', across=tuple(m @ Vector((-math.sin(w), math.cos(w), 0))), steps=3)
    s.ball(tuple(f), .06, 'l_mirror', (1, 1, .35), 28, (-.95, 0, 0))
    s.torus(tuple(f + m @ Vector((0, 0, .004))), .062, .012, 'l_gold', 'z', 30, 8, 1, (-.95, 0, 0))
    for i in range(16):
        w = i / 16 * TAU
        s.ball(tuple(f + m @ Vector((math.cos(w) * .082, math.sin(w) * .082, .002))), .0085, 'l_gold', seg=7)
    # Above it a horn with rings, in a collar of fur.
    h = dome(0, 1.42, 1.0)
    horn = [h + Vector(q) for q in ((0, -.04, 0), (0, .05, -.006), (0, .13, .004), (0, .2, .035), (0, .255, .085))]
    s.limb([tuple(p) for p in horn], .06, .014, 'l_gold', 18, 6, 0)
    for i, (k, r) in enumerate(((.02, .064), (.055, .058), (.09, .052), (.125, .045), (.16, .038))):
        lean = .1 + i * .16
        s.torus(tuple(h + Vector((0, k + .02, -.006 + .05 * (k / .2) ** 2))), r - .006, .0095, 'l_gold2' if i % 2 else 'l_red', 'y', 20, 7, 1, (lean, 0, 0))
    s.ball(tuple(horn[-1]), .021, 'l_red', seg=12)
    collar = []
    for k in range(3):
        for i in range(20):
            w = (i + k / 3) / 20 * TAU
            o = Vector((math.cos(w), 0, math.sin(w)))
            collar.append((h + o * (.052 + .012 * k) + Vector((0, .012 - .02 * k, 0)), o * (.75 + .35 * k) + Vector((0, .8 - .45 * k, 0)), (0, -.7, 0), go(.085, .115), .0135, ('l_fur', 'l_dye', 'l_fur')[k], ('l_fur2', None, 'l_fur3')[k]))
    pelt(s, collar, 3)


@lion
def lion_mane(s):
    """The fur of the head: it goes where that goes, and would be too much for one model."""
    go = hairs(5)
    # Fur all along the edge, long below, short and dyed above, under a braid with beads.
    under, over, line = [], [], []
    for i in range(104):
        a = (i + .5) / 104 * TAU - PI
        if abs(a) < .86:
            continue
        p = face(a, hem(a) + .03, .006)
        o = Vector((p.x, 0, p.z)).normalized()
        under.append((p, o * .5 + Vector((go(-.12, .12), -.8, go(-.12, .12))), o * -.12 + Vector((0, -.5, 0)), go(.13, .19), .017, 'l_fur', 'l_fur2' if i % 3 else 'l_fur3'))
        q = face(a, hem(a) + .1, .008)
        over.append((q, o * .75 + Vector((go(-.15, .15), -.6, go(-.15, .15))), (0, -.5, 0), go(.075, .11), .015, 'l_dye', 'l_dye2' if i % 2 else None))
    pelt(s, under, 4)
    pelt(s, over, 3)
    # A mane down the back of the head, longer the further down, dyed along the middle.
    mane = []
    for j in range(9):
        b = 1.22 - .19 * j
        n = 9 + 2 * j
        for i in range(n):
            a = PI + (i - (n - 1) / 2 + go(-.25, .25)) * .118
            p = face(a, b, .004)
            o = out_of(p)
            mid = abs(i - (n - 1) / 2) < 2.1
            mane.append((p, o + Vector((go(-.15, .15), .15 - .04 * j, 0)), Vector((0, -.85, 0)), go(.1, .13) + .006 * j, .0155, 'l_dye' if mid else 'l_fur', 'l_dye2' if mid else 'l_fur2' if (i + j) % 3 else 'l_fur3'))
    pelt(s, mane, 3)
    for b in (1.1, .72, .34):
        pompom(s, tuple(face(PI, b, .05)), .062, 'l_redfur', None, 70)


@lion
def lion_jaw(s):
    """The lower jaw, from its hinge at the origin: it closes when it is not turned."""
    go = hairs(8)
    pts = [(-.33, 0, .06), (-.3, -.02, .24), (-.17, -.03, .40), (0, -.035, .45), (.17, -.03, .40), (.3, -.02, .24), (.33, 0, .06)]
    s.limb(pts, .037, .037, 'l_lip', 14, 6, 0)
    s.limb([(x * .97, y + .022, z * .97) for x, y, z in pts], .022, .022, 'l_lip2', 10, 6, 0)
    s.limb([(x * 1.06, y - .043, z * 1.05) for x, y, z in pts], .02, .02, 'l_gold', 10, 6, 0)
    s.limb([(x * 1.09, y - .073, z * 1.075) for x, y, z in pts], .017, .017, 'l_shell', 10, 6, 0)
    for i in range(17):
        a = -1.2 + 2.4 * i / 16
        s.ball((math.sin(a) * .372, -.045 - .012 * math.cos(a), .115 + math.cos(a) * .385), .011, 'l_mirror' if i % 2 else 'l_red', seg=7)
    s.ball((0, -.045, .22), .27, 'l_red', (1.0, .12, .82), 28)
    # A tongue with a furrow, its tip curled up.
    for d in (-1, 1):
        s.limb([(d * .035, -.018, .1), (d * .046, .002, .22), (d * .042, .012, .32), (d * .03, .034, .39)], .058, .036, 'l_lip', 12, 4, 0)
    for i in range(8):
        x = (i - 3.5) * .068
        z = .425 - abs(x) ** 1.6 * .5
        if i in (0, 7):
            lock(s, [(x, .008, z), (x, .06, z + .012), (x, .105, z)], .025, .018, 'l_white', across=(1, 0, 0), steps=3)
        else:
            s.box((x, .032, z), (.05, .054, .025), 'l_white', .01, (0, x * 1.4, 0), .8)
    # A long beard in three layers.
    beard = []
    for k, (n, l, w) in enumerate(((30, .15, .012), (32, .24, .0135), (30, .33, .0145))):
        for i in range(n):
            a = -1.15 + 2.3 * (i + .5 * (k % 2)) / (n - 1)
            p = Vector((math.sin(a) * (.36 - .03 * k), -.078 - .008 * k, .1 + math.cos(a) * (.375 - .03 * k)))
            beard.append((p, Vector((math.sin(a) * (.5 - .15 * k) + go(-.08, .08), -1, .42 * math.cos(a) - .12 * k)), Vector((0, -.12, -.22 + go(-.1, .1))), l * (1 - .32 * abs(a) / 1.15) * go(.9, 1.1), w, ('l_dye', 'l_fur', 'l_fur')[k], ('l_dye2', 'l_fur2', 'l_fur3')[k] if i % 4 else 'l_gold2'))
    pelt(s, beard, 5)


@lion
def lion_lid(s):
    """The lid of one eye, the left one mirrored: it comes down in front of it."""
    cards = []
    n, m = 22, 9
    at = lambda i, j: Vector((math.cos(i / n * PI) * math.cos(j / m * PI / 2), math.sin(i / n * PI) * math.cos(j / m * PI / 2), math.sin(j / m * PI / 2) * .84)) * .14  # noqa: E731
    for i in range(n):
        for j in range(m):
            cards.append(([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], 'l_gold' if 5 <= j < 6 else 'l_shell'))
    s._cards(cards, lambda p: p)
    s.rod((-.14, 0, .0), (.14, 0, .0), .006, 'l_gold', 6)
    lash = []
    for i in range(17):
        a = (i + .5) / 17 * PI
        p = Vector((math.cos(a) * .132, .004, math.sin(a) * .111))
        lash.append((p, p.normalized() + Vector((0, -.25, 0)), (0, .35, 0), .052, .007, 'l_black', None))
    pelt(s, lash, 3)


@lion
def lion_ear(s):
    """An ear from its root at the origin, up along +Y; it looks along +Z."""
    go = hairs(3)
    s.ball((0, .1, 0), .1, 'l_shell', (.8, 1.25, .3), 24)
    s.ball((0, .1, .016), .078, 'l_gold', (.78, 1.22, .26), 22)
    s.ball((0, .098, .022), .068, 'l_lip', (.75, 1.2, .3), 20)
    rim = []
    for i in range(36):
        a = -.55 + (PI + 1.1) * i / 35
        o = Vector((math.cos(a), math.sin(a), 0))
        rim.append(((o.x * .074, .1 + o.y * .116, -.004), o + Vector((0, 0, go(-.25, .3))), (0, -.25, 0), go(.055, .08), .011, 'l_fur' if i % 2 else 'l_dye', 'l_fur2' if i % 2 else None))
    pelt(s, rim, 3)
    # Tufts out of the inside.
    pelt(s, [((-.02 + .02 * i, .05, .03), (-.3 + .3 * i, .8, .9), (0, -.3, 0), .07, .009, 'l_fur', None) for i in range(3)], 3)


@lion
def lion_pom(s):
    """A pompom on a spring, from its foot at the origin."""
    s.limb([(math.cos(i * .75) * .013, i * .0052, math.sin(i * .75) * .013) for i in range(35)], .0032, .0032, 'l_gold', 5, 1, 0)
    s.cyl((0, .004, 0), .018, .01, 'l_gold2', seg=12, bevel=.002)
    s.cyl((0, .184, 0), .014, .012, 'l_gold', seg=10, bevel=.002)
    pompom(s, (0, .225, 0), .062, 'l_redfur', 'l_red', 96)


# ---------------------------------------------------------------- the cloth
# One piece of the cloth is that long where the lion stands, m: what shall look round is drawn longer by as much.
PIECE = .28


def arch(u, v, off):
    """The cloth over the backs: `u` from hem to hem, `v` along it from the front. It opens towards the back, over the next piece."""
    a = (u - .5) * 2
    t = abs(a)
    x = math.sin(min(1, t * 1.35) * PI / 2) * .375 + .05 * max(0, t - .74) / .26
    y = .455 - .60 * t ** 2.1
    k = 1 + off / .35 + .055 * v
    return Vector((math.copysign(x, a) * k, y * (k if y > 0 else 1), .5 - v))


def long(p):
    """A corner of something drawn in metres, brought to a piece that will be squeezed."""
    return Vector((p.x, p.y, p.z / PIECE))


def short(p):
    """The other way round."""
    return Vector((p.x, p.y, p.z * PIECE))


def scales(s, at, out, rows, n, size, fit=None, wide=.94):
    """Scales in rows, one lapping over the next: a rim of gold round a field of silk. at(u, v): the cloth, v in rows from the front."""
    for j in range(rows):
        for i in range(n - j % 2):
            u = .5 + ((i + .5 * (j % 2)) / (n - 1) - .5) * wide
            c = at(u, j)
            o = out(u, j)
            back = Vector((0, 0, -1))
            back = (back - o * back.dot(o)).normalized()
            x = o.cross(back)
            for k, (r, up, surf) in enumerate(((1, .006, 'l_gold'), (.78, .0095, 'l_silk2' if (i + j) % 2 else 'l_silk'), (.34, .0125, 'l_gold'))):
                rim = [c + o * (up + .007) + (x * math.cos(w) * .92 + back * (math.sin(w) - .1) * 1.12) * size * r for w in [PI * q / 8 for q in range(9)]]
                top = c + o * up - back * size * .1 * r
                cards = []
                for a, b in zip(rim, rim[1:]):
                    pts = [top, a, b]
                    if (a - top).cross(b - top).dot(o) < 0:
                        pts = [top, b, a]
                    cards.append(([fit(p) for p in pts] if fit else pts, surf))
                s._cards(cards, lambda p, o=o: o)


@lion
def lion_band(s):
    """One metre of the cloth between the two, to be squeezed to any length: scales on silk, a braid with beads, and fringes over the next piece."""
    go = hairs(15)
    outward = lambda p: Vector((p.x, p.y + .1, 0)).normalized()  # noqa: E731

    def painted(u, v):
        a = abs(u - .5) * 2
        return 'l_red' if a > .91 else 'l_gold' if a > .87 else 'l_silk'
    skin(s, arch, 44, 5, painted, outward)
    scales(s, lambda u, j: short(arch(u, .27 + .27 * j, 0)), lambda u, j: outward(arch(u, .27 + .27 * j, 0)), 2, 13, .043, long, .84)
    # The braid along the back edge, beads on it, and the fringes under it.
    edge = lambda u, v=.93: short(arch(u, v, .006))  # noqa: E731
    for v, r, surf in ((.9, .009, 'l_gold'), (.97, .009, 'l_gold'), (.935, .011, 'l_red')):
        line = [edge(.03 + .94 * i / 22, v) for i in range(23)]
        cards = []
        for a, b in zip(line, line[1:]):
            for w in range(6):
                f = lambda p, q: long(p + (outward(p) * math.sin(q * PI / 5) + Vector((0, 0, math.cos(q * PI / 5)))) * r)  # noqa: E731,B023
                if w < 5:
                    pts = [f(a, w), f(b, w), f(b, w + 1), f(a, w + 1)]
                    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(outward(a)) < 0:
                        pts = pts[::-1]
                    cards.append((pts, surf))
        s._cards(cards, outward)
    fringe = []
    for k, (n, l, w) in enumerate(((58, .125, .0125), (50, .08, .011))):
        for i in range(n):
            u = .015 + .97 * (i + .5 * k) / (n - .5)
            p = edge(u, .985 - .05 * k)
            o = outward(p)
            fringe.append((p, Vector((go(-.12, .12), -.12, -1)) + o * (.4 + .3 * k), Vector((0, -.45, 0)) - o * .12, l * go(.88, 1.14), w, ('l_fur', 'l_dye')[k], ('l_fur2' if i % 3 else 'l_fur3', 'l_dye2' if i % 2 else 'l_fur2')[k]))
    pelt(s, fringe, 3, long)
    hems = []
    for d in (-1, 1):
        for i in range(11):
            p = arch(.5 + d * .492, .06 + .88 * i / 10, .004)
            hems.append((Vector((p.x, p.y + .012, p.z * PIECE)), (d * .22, -1, go(-.1, .1)), (0, -.1, 0), go(.08, .1), .010, 'l_fur2' if i % 2 else 'l_gold', None))
    pelt(s, hems, 2, long)
    # A row of tufts along the spine.
    pelt(s, [(edge(.5 + go(-.028, .028), .2 + .6 * i / 21), (go(-.5, .5), 1, -.7), (0, -.5, -.4), go(.055, .08), .0115, 'l_redfur' if i % 3 else 'l_fur', 'l_fur2' if i % 2 else None) for i in range(22)], 3, long)


@lion
def lion_tail(s):
    """The end of the cloth round whoever dances behind."""
    go = hairs(21)
    mid = Vector((0, .02, 0))

    def back(u, v, off=0.0):
        a = (u - .5) * PI
        b = -.42 + (PI / 2 + .42) * v
        k = 1 + off / .4
        return Vector((math.sin(a) * math.cos(b) * .395 * k, .02 + math.sin(b) * .455 * k, -math.cos(a) * math.cos(b) * .395 * k))
    out = lambda p: (p - mid).normalized()  # noqa: E731
    skin(s, back, 40, 18, lambda u, v: 'l_red' if v < .1 else 'l_gold' if v < .13 else 'l_silk', out)
    # Rows of scales that lie round the rump, and fringes between them.
    for j, (v, n) in enumerate(((.78, 9), (.66, 12), (.54, 14), (.42, 15), (.3, 16))):
        for i in range(n):
            u = .04 + .92 * (i + .5 * (j % 2)) / (n - .5)
            c = back(u, v)
            o = out(c)
            down = (back(u, v - .04) - back(u, v + .04)).normalized()
            x = o.cross(down)
            for r, up, surf in ((1, .006, 'l_gold'), (.78, .0095, 'l_silk2' if (i + j) % 2 else 'l_silk'), (.34, .0125, 'l_gold')):
                rim = [c + o * (up + .007) + (x * math.cos(w) * .95 + down * (math.sin(w) - .1) * 1.12) * .047 * r for w in [PI * q / 8 for q in range(9)]]
                top = c + o * up - down * .005
                s._cards([([top, a, b] if (a - top).cross(b - top).dot(o) > 0 else [top, b, a], surf) for a, b in zip(rim, rim[1:])], lambda p, o=o: o)
    fur = []
    for v, n, l, surf, tip in ((.02, 46, .15, 'l_fur', 'l_fur2'), (.09, 40, .09, 'l_dye', 'l_dye2'), (.84, 24, .085, 'l_dye', 'l_fur2'), (.93, 16, .1, 'l_fur', 'l_fur2')):
        for i in range(n):
            p = back((i + .5) / n, v, .008)
            o = out(p)
            fur.append((p, o * .7 + Vector((go(-.12, .12), -.75, 0)), (0, -.35, 0), l * go(.85, 1.15), .0145, surf, tip if i % 3 else None))
    pelt(s, fur, 4)
    s.limb([tuple(back(i / 22, .145, .008)) for i in range(23)], .011, .011, 'l_gold', 7, 1, 0)
    for i in range(18):
        s.ball(tuple(back(.03 + .94 * i / 17, .195, .006)), .012, 'l_mirror' if i % 2 else 'l_gold', seg=8)
    for d in (-1, 1):
        tassel(s, tuple(back(.5 + d * .3, .02, .03)), .1, 'l_redfur', 10, .017)


@lion
def lion_brush(s):
    """The tail itself, from its root at the origin, back along -Z and up."""
    go = hairs(33)
    line = [(0, 0, .03), (0, .1, -.12), (0, .26, -.17), (0, .4, -.12)]
    s.limb(line, .042, .03, 'l_silk', 14, 7, 0)
    for i, (y, z, r) in enumerate(((.055, -.06, .043), (.13, -.142, .041), (.2, -.166, .039), (.27, -.17, .037), (.335, -.152, .035))):
        s.torus((0, y, z), r, .009, 'l_gold' if i % 2 else 'l_red', 'y', 18, 6, 1, ((-.9, -.55, -.2, .1, .4)[i], 0, 0))
    # A collar at the root and rows of fur up the back of it.
    pelt(s, [((math.cos(w) * .03, .01 + math.sin(w) * .03, -.005), (math.cos(w), math.sin(w) + .2, -.7), (0, -.2, -.2), go(.07, .1), .0125, 'l_fur' if i % 2 else 'l_dye', 'l_fur2') for i, w in enumerate([q / 24 * TAU for q in range(24)])], 3)
    tuft = []
    for i in range(150):
        r = math.sqrt((i + .5) / 150)
        a = i * 2.399963
        d = Vector((math.cos(a) * r, 0, math.sin(a) * r))
        p = Vector((0, .37, -.128)) + d * .036 + Vector((0, .03 * (1 - r), 0))
        tuft.append((p, d * 1.15 + Vector((0, 1.05 - .55 * r, .12)), d * .25 + Vector((0, .15 - .65 * r, 0)), go(.17, .235), .0145, 'l_dye' if r > .82 else 'l_fur', 'l_redfur' if i % 5 == 0 else 'l_fur2' if i % 2 else 'l_fur3'))
    pelt(s, tuft, 4)


# ------------------------------------------------------- what belongs to it
@lion
def lion_stand(s):
    """The low table a lion waits on: lacquer and gold, with a cushion for the head. Its top is .5 over the ground."""
    for x in (-.4, .4):
        for z in (-.26, .26):
            dx, dz = math.copysign(1, x), math.copysign(1, z)
            s.limb([(x, .4, z), (x + dx * .035, .27, z + dz * .03), (x + dx * .005, .12, z + dz * .005), (x + dx * .05, .025, z + dz * .045)], .045, .03, 'l_lac', 12, 5, 0)
            s.ball((x + dx * .055, .028, z + dz * .05), .034, 'l_gold', (1, .8, 1), 14)
            s.ball((x + dx * .04, .3, z + dz * .034), .026, 'l_gold', seg=12)
    s.box((0, .405, 0), (1.0, .05, .7), 'l_lac', .018)
    s.box((0, .437, 0), (1.06, .022, .76), 'l_lac2', .009)
    for z in (-.352, .352):
        s.box((0, .405, z), (.92, .014, .008), 'l_gold', .003)
        # An apron cut in waves, with a cloud on it.
        s.prism([(-.4, .385), (.4, .385), (.4, .3), (.33, .335), (.22, .345), (.12, .32), (0, .29), (-.12, .32), (-.22, .345), (-.33, .335), (-.4, .3)][::-1], z - .012 if z > 0 else z - .002, z + .002 if z > 0 else z + .012, 'l_lac', .003)
        for d in (-1, 1):
            f = z + math.copysign(.004, z)
            s.limb([(d * (.05 + (.05 - .012 * k) * math.cos(k * .9)), .345 + (.03 - .006 * k) * math.sin(k * .9), f) for k in range(5)], .005, .004, 'l_gold', 6, 3, 0)
            s.limb([(d * .3 + d * (.035 - .006 * k) * math.cos(k), .362 + (.017 - .003 * k) * math.sin(k), f) for k in range(5)], .004, .003, 'l_gold', 6, 3, 0)
    for x in (-.502, .502):
        s.box((x, .405, 0), (.008, .014, .62), 'l_gold', .003)
        s.rod((x * .82, .13, -.26), (x * .82, .13, .26), .016, 'l_lac2', 10)
    # A cushion of brocade with cords and tassels.
    s.box((0, .475, 0), (.74, .07, .52), 'l_gold2', .034)
    s.box((0, .482, 0), (.7, .066, .48), 'l_red', .033)
    s.limb([(-.36, .476, -.25), (.36, .476, -.25), (.36, .476, .25), (-.36, .476, .25), (-.36, .476, -.25)], .011, .011, 'l_gold', 8, 1, 0)
    for x in (-.37, .37):
        for z in (-.26, .26):
            tassel(s, (x * 1.03, .47, z * 1.03), .1, 'l_fur2', 9, .016)


@lion
def lion_fold(s):
    """The cloth of a lion that waits, folded up on the ground behind it, with the end of the tail on top."""
    go = hairs(40)
    y = 0
    for i, (w, d, h) in enumerate(((.78, .5, .085), (.75, .48, .08), (.76, .46, .08), (.7, .43, .075))):
        x, z = go(-.012, .012), go(-.012, .012)
        s.box((x, y + h / 2, z), (w, h, d), ('l_silk', 'l_silk2')[i % 2], h * .46)
        # The fold itself is round at the front; at the back the fringe of each turn hangs out.
        s.limb([(x - w / 2 + .03, y + h / 2, z + d / 2 - .012), (x + w / 2 - .03, y + h / 2, z + d / 2 - .012)], h * .5, h * .5, 'l_silk', 12, 1, 0)
        s.limb([(x - w / 2 + .02, y + h * .98, z + d / 2 - .035), (x + w / 2 - .02, y + h * .98, z + d / 2 - .035)], .007, .007, 'l_gold', 6, 1, 0)
        pelt(s, [((x + (k / 27 - .5) * (w - .06), y + h * .55, z - d / 2 + .02), (go(-.15, .15), .1, -1), (0, -.75, 0), go(.08, .11), .012, 'l_fur' if k % 2 else 'l_dye', 'l_fur2') for k in range(28)], 3)
        for sx in (-1, 1):
            pelt(s, [((x + sx * (w / 2 - .02), y + h * .5, z + (k / 11 - .5) * (d - .08)), (sx, .05, go(-.15, .15)), (0, -.7, 0), go(.055, .075), .010, 'l_fur2', 'l_gold') for k in range(12)], 2)
        y += h
    scales(s, lambda u, j: Vector(((u - .5) * .62, y + .001, .13 - .085 * j)), lambda u, j: UP, 4, 8, .042)


@lion
def luck_green(s):
    """What hangs out for a lion: a head of lettuce on a red cord with an envelope under it. The knot of the cord is .36 above the origin, its middle."""
    rnd = random.Random(12)
    # Leaves with a wavy edge round a heart, pale at the rib.
    for k in range(4):
        n = (5, 7, 8, 9)[k]
        for i in range(n):
            a = (i + .5 * (k % 2)) / n * TAU + rnd.uniform(-.12, .12)
            o = Vector((math.cos(a), 0, math.sin(a)))
            x = Vector((-o.z, 0, o.x))
            tall, lean, wide = .25 - .016 * k, .035 + .043 * k, .085 + .014 * k
            cols, rows = 8, 6

            def at(c, r):
                u, v = c / cols * 2 - 1, r / rows
                w = wide * math.sin(min(1, .22 + .95 * v) * PI * .62) * (1 if v < .85 else .86)
                wave = .02 * v * v * math.sin(u * 9 + i * 2 + k) + .016 * v * math.sin(u * 17 + i)  # noqa: B023
                return o * (.028 + lean * (v ** 1.3) * 1.5 + wave - .035 * u * u * (1 - v * .6) + .03 * k * v * v) + x * u * w + UP * (-.11 + tall * v - .035 * u * u * v - .026 * k * v ** 3)  # noqa: B023
            cards = []
            for c in range(cols):
                for r in range(rows):
                    pts = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)]
                    surf = 'l_leaf3' if abs(c - 3.5) < 1 and r < 5 or r == 0 else 'l_leaf2' if r >= 5 or k == 3 else 'l_leaf'
                    cards.append((pts, surf))
                    cards.append(([p + o * .002 for p in pts][::-1], surf))
            s._cards(cards, lambda p, o=o: (p.normalized() + o * .6 + UP * .3))
    s.ball((0, -.115, 0), .036, 'l_leaf3', (1, .8, 1), 14)
    # The cord goes round it and is tied in a knot above.
    for w in (0, PI / 2):
        s.limb([(math.cos(w) * r, y, math.sin(w) * r) for r, y in ((0, .30), (.1, .14), (.135, .02), (.09, -.1), (0, -.15), (-.09, -.1), (-.135, .02), (-.1, .14), (0, .30))], .006, .006, 'l_red', 7, 4, 0)
    s.ball((0, .305, 0), .021, 'l_red', seg=12)
    s.torus((0, .335, 0), .018, .005, 'l_red', 'x', 14, 6)
    for d in (-1, 1):
        s.torus((d * .03, .31, 0), .022, .005, 'l_red', 'z', 14, 6)
    # The envelope: red paper, a gold frame and a gold coin, and a tassel.
    s.rod((0, -.15, 0), (0, -.2, 0), .004, 'l_red', 6)
    s.box((0, -.285, 0), (.115, .17, .012), 'l_env', .003)
    s.prism([(-.0575, -.2), (.0575, -.2), (0, -.245)][::-1], .006, .009, 'l_red', .001)
    for z in (-.0072, .0072):
        for x0, y0, x1, y1 in ((-.047, -.36, .047, -.36), (-.047, -.212, -.047, -.36), (.047, -.212, .047, -.36)):
            s.rod((x0, y0, z), (x1, y1, z), .0018, 'l_gold', 5)
        s.cyl((0, -.295, z), .026, .005, 'l_gold', 'z', 20, .001)
        s.box((0, -.295, z), (.011, .011, .0085), 'l_red', .001)
    tassel(s, (0, -.385, 0), .09, 'l_fur2', 10, .013)


@lion
def luck_rod(s):
    """A bamboo rod of one metre along +Z from the origin, made longer by the page."""
    s.limb([(0, 0, 0), (0, 0, .33), (0, 0, .66), (0, 0, 1)], .024, .014, 'bamboo' if 'bamboo' in SURF else 'l_leaf3', 12, 2, 0)
    for i in range(5):
        z = .1 + .2 * i
        s.torus((0, 0, z), .0225 - .009 * z, .0032, 'bamboo2' if 'bamboo2' in SURF else 'l_fur3', 'z', 14, 6)
    s.torus((0, 0, .985), .014, .006, 'l_red', 'z', 12, 6)


@lion
def luck_string(s):
    """A fifth of a metre of a string of crackers, hanging from the origin: six pairs of red paper round one fuse."""
    s.rod((0, 0, 0), (0, -.2, 0), .004, 'l_fuse', 6)
    for i in range(6):
        y = -.02 - i / 30
        a = i * 1.9
        for d in (0, PI):
            o = Vector((math.cos(a + d), 0, math.sin(a + d)))
            p, q = o * .006 + UP * y, o * .042 + UP * (y - .038)
            s.rod(tuple(p), tuple(q), .0095, 'l_red' if (i + (d > 0)) % 4 else 'l_gold', 8)
            s.rod(tuple(q), tuple(q + (q - p).normalized() * .003), .0098, 'l_gold2', 8)
