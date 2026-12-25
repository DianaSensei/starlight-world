"""What one goes fishing with, and what comes up instead of a fish: float, rod and reel, hook and bait, the sandal, and the dial
scale that stands at each harbour. Sizes are those of the game, but for the sandal, which is one metre long like every fish."""
import math
import random

from mathutils import Vector

from fishes import SKIN, dye, hue
from fittings import FLAT, around, bolt, decal, on
from kit import SURF

PI, TAU = math.pi, math.tau
TACKLE = {}
SURF.update({
    't_dial': ('fbf6e8', .4, 0, .16, 0), 't_teal': ('2f8f83', .34, 0, 0, 0), 't_teal2': ('1f6a63', .4, 0, 0, 0), 't_red': ('d23a2e', .34, 0, 0, 0), 't_cork': ('c99a63', .78, 0, 0, 0), 't_cork2': ('a97a46', .8, 0, 0, 0),
    't_line': ('eef6f2', .3, 0, .08, 0), 't_silk': ('c23b33', .5, 0, 0, 0), 't_tape': ('2b3140', .6, 0, 0, 0), 't_rice': ('fffaf0', .5, 0, .06, 0), 't_yolk': ('ffbe3d', .4, 0, 0, 0), 't_foam': ('ffffff', SKIN, 0, 0, 0), 't_shade': ('b9b1a3', .8, 0, 0, 0),
})


def model(fn):
    TACKLE[fn.__name__] = fn
    return fn


def outline(n=30):
    """The sole of a left foot, toes towards +Z: (x, z) of its edge."""
    keys = [(0, .47), (.1, .455), (.165, .38), (.178, .27), (.16, .13), (.132, -.02), (.122, -.18), (.13, -.33), (.118, -.45), (.06, -.52), (-.01, -.53), (-.08, -.515), (-.125, -.44), (-.135, -.32), (-.122, -.16), (-.128, .0), (-.15, .14), (-.165, .28), (-.145, .39), (-.08, .455)]
    n = len(keys)
    out = []
    for i in range(n):
        a, b, c, d = (Vector(keys[(i + k) % n]) for k in (-1, 0, 1, 2))
        for t in (0, .5):
            out.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return out


IVORY, IVORY2, GRIME = hue('efe0b4'), hue('d8c28c'), hue('8d7a4e')


@model
def c_fish_dep(s):
    """The sandal everybody's father wore: foam rubber, one strap full of holes like a honeycomb. Something has begun to live on it."""
    edge = outline()
    n = len(edge)
    mid = Vector((0, -.03))

    def ring(k, y):
        return [Vector((mid.x + (p.x - mid.x) * k, y, mid.y + (p.y - mid.y) * k)) for p in edge]
    tint = lambda p: IVORY * (1 - .35 * max(0, min(1, (-.04 - p.y) / .05))) * (1 + .05 * math.sin(p.x * 60 + p.z * 41))  # noqa: E731
    with s.dyed(tint):
        s.loft([ring(.95, -.095), ring(1, -.086), ring(1, -.055), ring(.985, -.05), ring(.985, -.04), ring(1, -.035), ring(1, -.008), ring(.955, .004), ring(.93, -.004)], 't_foam')
    # The bed of the foot is a net of six-cornered cells.
    if not s.speck:
        r = .0235
        inside = ring(.88, 0)
        for i in range(-6, 7):
            for j in range(-14, 13):
                x, z = i * r * 1.75, j * r * 2.02 + (i % 2) * r * 1.01
                turns = [(inside[k - 1].x - x) * (inside[k].z - z) - (inside[k].x - x) * (inside[k - 1].z - z) for k in range(n)]
                if all(t < 0 for t in turns) or all(t > 0 for t in turns):
                    q = [(x + math.cos(t) * r * .84, .0012, z + math.sin(t) * r * .84) for t in around(6)]
                    with s.dyed(lambda p: IVORY2 * .82):
                        decal(s, [q], 't_foam')
    # The strap: a bow over the foot, open cells between bars.
    cols, rows = (9, 4) if not s.speck else (6, 2)

    def bow(u, v, off):
        """u from the left edge over the foot to the right one, v from the toes back to the ankle."""
        a = PI * u
        z = .3 - .34 * v + .05 * math.sin(a)
        wide = .162 - .018 * v
        return Vector((math.cos(a) * (wide + off), -.03 + math.sin(a) ** .8 * (.17 + .05 * v + off), z))
    cell = []
    for j in range(rows):
        for i in range(cols):
            shift = .5 if j % 2 else 0
            u, v = (i + .5 + shift) / (cols + .5), (j + .5) / rows
            cell.append((u, v))
    polys = []

    def bar(a, b, w):
        """A little beam of foam from one place on the strap to another."""
        p, q = bow(*a, 0), bow(*b, 0)
        P, Q = bow(*a, .022), bow(*b, .022)
        d = (q - p).normalized()
        side = d.cross((P - p).normalized()) * w
        f = [[p - side, p + side, P + side, P - side], [q - side, q + side, Q + side, Q - side]]
        for k in range(4):
            m = (k + 1) % 4
            polys.append([f[0][k], f[0][m], f[1][m], f[1][k]])
    steps = 14 if not s.speck else 8
    for v in (0, 1):
        for i in range(steps):
            bar((i / steps, v), ((i + 1) / steps, v), .016)
    du, dv = 1 / (cols + .5), 1 / rows
    seen = set()
    for u, v in cell:
        six = [(u, v - dv * .62), (u + du / 2, v - dv * .3), (u + du / 2, v + dv * .3), (u, v + dv * .62), (u - du / 2, v + dv * .3), (u - du / 2, v - dv * .3)]
        for k in range(6):
            a, b = six[k], six[(k + 1) % 6]
            a, b = [(min(1, max(0, x)), min(1, max(0, y))) for x, y in (a, b)]
            key = tuple(sorted([(round(a[0], 2), round(a[1], 2)), (round(b[0], 2), round(b[1], 2))]))
            if key in seen or (abs(a[0] - b[0]) + abs(a[1] - b[1])) < .02:
                continue
            seen.add(key)
            bar(a, b, .0085)
    out = []
    for q in polys:
        c = sum(q, Vector()) / 4
        m = (q[1] - q[0]).cross(q[2] - q[0])
        out.append(q if m.length > 1e-9 else q)
    # Each beam is a closed tube: which side of it is outside is told by its own middle.
    fixed = []
    for i in range(0, len(out), 4):
        four = out[i:i + 4]
        c = sum((p for q in four for p in q), Vector()) / 16
        for q in four:
            m = (q[1] - q[0]).cross(q[2] - q[0])
            fixed.append(q if m.dot(sum(q, Vector()) / 4 - c) > 0 else q[::-1])
    with s.dyed(lambda p: IVORY * (1.04 if p.y > .1 else .96)):
        s.faces(fixed, 't_foam')
    for m in (1, -1):
        with s.dyed(lambda p: IVORY2):
            s.box((m * .158, -.03, .135), (.03, .05, .33), 't_foam', .01)
    # Barnacles on the heel and a thread of weed: it has been at sea for a while.
    rnd = random.Random(6)
    if not s.speck:
        for x, z, r in ((.06, -.38, .03), (.095, -.33, .022), (.03, -.43, .024), (.085, -.43, .019), (-.09, .33, .02)):
            with s.dyed(dye([Vector((x, 0, z)), Vector((x, .06, z))], [hue('a79f95'), hue('efe9df')])):
                s.lathe((x, 0, z), [(r, 0), (r * .86, r * .5), (r * .5, r * .95), (r * .36, r * .95), (r * .3, r * .5), (0, r * .45)], 't_foam', 8, .1, (0, rnd.uniform(0, 6), 0))
    with s.dyed(lambda p: hue('4f7a3a')):
        if s.speck:
            s.limb([(-.03, 0, -.43), (-.02, .01, -.55), (-.03, .01, -.665)], .024, .012, 't_foam', 4, 1, 0)
        else:
            for k in range(4):
                x, z = -.05 + k * .022, -.44 + .02 * math.sin(k * 2)
                s.limb([(x, 0, z), (x - .03, .012, z - .06), (x + .01, .004, z - .12), (x - .02, .01, z - .17 - .02 * k)], .007, .002, 't_foam', 4, 3, 0)


@model
def c_bob(s):
    """A float as it stands in the water: red above, white below, a thin mast with rings that can be seen from the quay."""
    s.lathe((0, 0, 0), [(.0035, .062), (.03, .05), (.054, .022), (.059, -.004)], 't_red', 20)
    s.lathe((0, 0, 0), [(.0592, -.004), (.0592, -.014)], 'm_ivory', 20)
    s.lathe((0, 0, 0), [(.059, -.014), (.05, -.034), (.026, -.056), (.0065, -.07), (.0055, -.1), (0, -.1)], 'white', 20)
    s.lathe((0, 0, 0), [(.0605, -.0005), (.0612, -.009), (.0605, -.0175)], 't_tape', 20)
    y = .058
    for i, c in enumerate(('yellow', 't_tape', 'yellow', 't_red')):
        s.lathe((0, 0, 0), [(.0062, y), (.0058, y + .026)], c, 8)
        y += .026
    s.ball((0, y + .004, 0), .0105, 't_red', (1, 1, 1), 12)
    s.torus((0, -.104, 0), .0062, .0016, 'steel', 'x', 10, 5)


@model
def f_grip(s):
    """The end of the rod one holds, along +Z, the hand at the origin: cork rings, a brass cap, red silk, and the seat of the reel below."""
    z = -.2
    rnd = random.Random(3)
    s.lathe((0, 0, z), [(0, -.006), (.014, -.006), (.0185, .002), (.0185, .016), (.016, .02)], 'brass', 14, 0, (PI / 2, 0, 0))
    z += .016
    for i in range(11):
        h = .026
        r = .0162 + .0026 * math.sin((i + .6) / 11 * PI) + (.001 if i % 2 else 0)
        s.tone = rnd.uniform(.88, 1.1)
        s.lathe((0, 0, z), [(r * .97, 0), (r, .003), (r, h - .003), (r * .97, h)], 't_cork' if i % 3 else 't_cork2', 14, 0, (PI / 2, 0, 0))
        z += h
    s.tone = 1
    s.lathe((0, 0, z), [(.0168, 0), (.0168, .014), (.0125, .02)], 'brass', 14, 0, (PI / 2, 0, 0))
    z += .02
    s.lathe((0, 0, z), [(.0125, 0), (.0118, .2)], 'bamboo', 12, 0, (PI / 2, 0, 0))
    for k in (.012, .1, .19):
        s.lathe((0, 0, z + k), [(.0128, -.011), (.0136, -.008), (.0136, .008), (.0126, .011)], 't_silk', 12, 0, (PI / 2, 0, 0))
        for d in (-.0125, .0125):
            s.lathe((0, 0, z + k + d), [(.0131, -.0012), (.0131, .0012)], 'gold', 12, 0, (PI / 2, 0, 0))
    # The foot of the reel, held by two rings.
    s.box((0, -.0195, .055), (.013, .005, .085), 'steel', .002)
    for d in (.018, .092):
        s.torus((0, -.0015, d), .0196, .0028, 'brass', 'z', 14, 6)
    s.limb([(0, -.02, .055), (0, -.042, .057), (0, -.062, .06)], .0068, .0056, 'steel', 8, 3, 0)


@model
def f_reel(s):
    """The body of the reel, its axle at the origin along +X: what stands still while the spool turns."""
    for x in (-.021, .021):
        s.lathe((x, 0, 0), [(0, -.0035), (.031, -.0035), (.034, -.001), (.034, .002), (.031, .0035), (0, .0035)] if x > 0 else [(0, -.0035), (.031, -.0035), (.034, -.002), (.034, .001), (.031, .0035), (0, .0035)], 't_teal', 22, 0, (0, 0, -PI / 2))
    for a in around(4, .5):
        s.rod((-.021, math.sin(a) * .0305, math.cos(a) * .0305), (.021, math.sin(a) * .0305, math.cos(a) * .0305), .0028, 'brass', 7)
    s.lathe((-.0245, 0, 0), [(.013, 0), (.0115, -.005), (.006, -.0075), (0, -.0075)], 'brass', 14, 0, (0, 0, -PI / 2))
    if not s.speck:
        for a in around(6):
            s.lathe((-.0245, math.sin(a) * .024, math.cos(a) * .024), [(.0032, 0), (.0022, -.0018), (0, -.002)], 'brass', 6, 0, (0, 0, -PI / 2))


@model
def f_spool(s):
    """What turns: line in even layers, and the crank with its two knobs."""
    prof = [(.0265, -.0165), (.0265, -.0145)]
    for i in range(9 if not s.speck else 2):
        k = .0285 / (9 if not s.speck else 2)
        x = -.0143 + i * k
        prof += [(.0205, x), (.022, x + k / 2)]
    prof += [(.0265, .0145), (.0265, .0165)]
    s.lathe((0, 0, 0), prof, 't_line', 18, 0, (0, 0, -PI / 2))
    s.rod((.02, 0, 0), (.036, 0, 0), .0042, 'brass', 8)
    s.box((.0335, 0, 0), (.003, .0085, .064), 'steel', .0012)
    for z in (-.028, .028):
        s.lathe((.0345, 0, z), [(.0026, 0), (.0026, .004), (.0062, .005), (.0078, .011), (.007, .019), (.004, .022), (0, .022)], 't_cork2', 10, 0, (0, 0, -PI / 2))
    s.ball((.036, 0, 0), .0052, 'brass', (1, 1, 1), 8)


@model
def f_cane(s):
    """A piece of the rod, one metre long along +Z and 1 cm thick at its foot, a joint of bamboo at both ends."""
    s.lathe((0, 0, 0), [(.0101, 0), (.0112, .006), (.0101, .014), (.0095, .06), (.0092, .5), (.0092, .94), (.0097, .985), (.0106, .994), (.0098, 1)], 'bamboo', 10, 0, (PI / 2, 0, 0))
    s.lathe((0, 0, 0), [(.0116, .016), (.0119, .022), (.0119, .052), (.0112, .058)], 't_silk', 10, 0, (PI / 2, 0, 0))
    s.lathe((0, 0, 0), [(.0122, .024), (.0122, .03)], 'gold', 10, 0, (PI / 2, 0, 0))


@model
def f_fork(s):
    """A forked branch to lean a rod on: its crotch at the origin, open across X, and a metre of it below, for the ground to swallow what is too much."""
    s.limb([(.01, -1.05, .012), (.016, -.7, 0), (-.012, -.36, -.01), (0, -.03, 0)], .0135, .0185, 'wood2', 8, 4, .14)
    for m, up in ((1, .1), (-1, .125)):
        s.limb([(0, -.05, 0), (m * .027, -.012, .004), (m * .046, .04, -.004), (m * .05, up, .003)], .0145, .0098, 'wood2', 7, 3, .12)
        s.cyl((m * .05, up + .001, .003), .0078, .004, 'wood', 'y', 8, 0)
    # A twig cut off short, and red twine so that the crotch does not split.
    s.limb([(.004, -.3, -.012), (.026, -.27, -.03)], .008, .0068, 'wood2', 6, 1, .1)
    s.cyl((.0268, -.2685, -.0308), .0056, .003, 'wood', 'y', 7, 0, rot=(-.6, 0, -.7))
    for i in range(4):
        s.torus((0, -.062 - i * .0062, 0), .0188, .0032, 't_silk', 'y', 12, 5, 1.0, (.05 * (-1) ** i, 0, .04))


@model
def f_eyelet(s):
    """A ring the line runs through; it stands under the rod."""
    s.torus((0, -.0135, 0), .0078, .0013, 'steel', 'z', 14, 6)
    s.limb([(0, -.0005, .009), (0, -.004, .003), (0, -.0062, 0)], .0013, .0012, 'steel', 5, 2, 0)
    s.limb([(0, -.0005, -.009), (0, -.004, -.003), (0, -.0062, 0)], .0013, .0012, 'steel', 5, 2, 0)


@model
def f_hook(s):
    """A hook, larger than life so that one sees what hangs on it. Its eye is at the origin."""
    s.torus((0, -.006, 0), .0065, .0018, 'steel', 'z', 10, 6)
    way = [(0, -.012, 0), (0, -.05, 0), (0, -.075, .006), (0, -.09, .022), (0, -.084, .04), (0, -.064, .046), (0, -.05, .044)]
    s.limb(way, .0032, .0026, 'steel', 7, 4, 0)
    s.limb([(0, -.052, .0445), (0, -.036, .043)], .0028, .0004, 'steel', 6, 1, 0)
    s.limb([(0, -.05, .044), (0, -.056, .034)], .0018, .0004, 'steel', 5, 1, 0)
    s.ball((0, .04, 0), .0105, 'iron2', (1, 1.15, 1), 10)


@model
def f_bait_rice(s):
    """A pinch of cooked rice, pressed together."""
    rnd = random.Random(1)
    s.ball((0, -.078, .026), .0155, 't_rice', (1, 1, 1), 10)
    if not s.speck:
        for i in range(26):
            y = 1 - 2 * (i + .5) / 26
            t = i * 2.4
            r = math.sqrt(1 - y * y)
            d = Vector((math.cos(t) * r, y, math.sin(t) * r))
            s.ball(Vector((0, -.078, .026)) + d * .0155, .0072, 't_rice', (.55, 1.25, .55), 6, (rnd.uniform(0, 6), rnd.uniform(0, 6), rnd.uniform(0, 6)))


@model
def f_bait_egg(s):
    """A bit of yolk."""
    s.ball((0, -.078, .026), .021, 't_yolk', (1, .92, 1), 12)
    s.ball((.008, -.07, .036), .0085, 't_yolk', (1, .8, 1), 8)


@model
def f_bait_chili(s):
    """Hot. Hardly any fish minds: they do not feel it as we do."""
    s.limb([(0, -.052, .03), (.004, -.078, .034), (.012, -.1, .028), (.026, -.114, .02)], .0095, .0016, 'chilli', 8, 4, 0)
    s.lathe((0, -.054, .03), [(.0095, 0), (.0085, .004), (.0022, .007), (.0018, .017), (0, .017)], 'green', 8)


@model
def f_bait_spark(s):
    """A grain that glows: what shines on a hook at night brings those that carry a light themselves."""
    s.rock((0, -.078, .026), .017, 'spark', 2, 1.1, 1, .08)
    for i in range(3):
        a = i * 2.1
        s.rock((math.cos(a) * .017, -.078 + .009 * (i - 1), .026 + math.sin(a) * .017), .0075, 'spark', i, 1, 1, .1)


def pole(s, a, b, r0, r1, surf='wood', seg=14):
    """A trunk with the bark off, a little crooked, its grain along it."""
    a, b = Vector(a), Vector(b)
    s.limb([a, a.lerp(b, .33) + Vector((.012, 0, -.008)), a.lerp(b, .68) + Vector((-.008, 0, .01)), b], r0, r1, surf, seg, 4, .02)


def lash(s, at, r, w, to='y', turns=5, surf='rope'):
    """Rope wound round a beam."""
    with on(s, at, to):
        k = w / turns
        for i in range(turns if not s.speck else 1):
            s.torus((0, -w / 2 + (i + .5) * k, 0), r + (.002 if i % 2 else 0), k * .56, surf, 'y', 14, 6)


@model
def t_scale(s):
    """The place where a catch is weighed: a post with an arm and a small roof of tiles over it, a slate with the kinds that were
    brought today, and a tub. The arm reaches out along +X; the dial hangs from it at .8 m."""
    # Foot: stones and a square block.
    rnd = random.Random(12)
    for i, a in enumerate(around(7, .3)):
        r = rnd.uniform(.075, .11)
        s.rock((math.cos(a) * .21, r * .35, math.sin(a) * .21), r, 'stone' if i % 2 else 'stone2', i * 3, .72, 2, .06)
    s.box((0, .13, 0), (.3, .3, .3), 'wood2', .03, (0, .04, 0))
    pole(s, (0, 0, 0), (0, 2.98, 0), .098, .082)
    for y in (.34, 1.9):
        lash(s, (0, y, 0), .092, .1, 'y', 6)
    # The arm, a strut below it, and its end cut like a fish's tail.
    pole(s, (-.42, 2.7, 0), (1.12, 2.74, 0), .066, .056, 'wood', 12)
    pole(s, (.03, 2.1, 0), (.56, 2.68, 0), .04, .036, 'wood2', 10)
    lash(s, (0, 2.71, 0), .083, .13, 'x', 6)
    lash(s, (.8, 2.735, 0), .06, .085, 'x', 5)
    s.prism([(1.1, 2.69), (1.25, 2.62), (1.21, 2.735), (1.25, 2.86), (1.1, 2.79)], -.022, .022, 't_red', .008)
    # A roof of five rows of tiles keeps the dial dry.
    for d in (1, -1):
        s.box((.42, 3.075, d * .19), (1.72, .024, .5), 'wood2', .006, (d * .52, 0, 0))
        for k in range(4 if not s.speck else 1):
            for i in range(11 if not s.speck else 1):
                w = 1.76 / (11 if not s.speck else 1)
                x = -.46 + w * (i + .5) + (.03 if k % 2 else 0)
                v = .05 + k * .115
                s.tone = rnd.uniform(.86, 1.14)
                s.box((x, 3.19 - v * .497 + .02, d * (v * .868 + .02)), (w * .94, .017, .145), 'tile', .004, (d * .57, 0, 0))
        s.tone = 1
    s.rod((-.47, 3.215, 0), (1.31, 3.215, 0), .034, 'tile2', 10)
    for x in (-.47, 1.31):
        s.ball((x, 3.215, 0), .045, 'tile2', (1, 1, 1), 10)
    for x in (-.3, 1.08):
        s.rod((x, 2.72, 0), (x, 3.12, 0), .026, 'wood2', 8)
    # The slate: two fish drawn in chalk, and strokes for how many.
    for d in (1, -1):
        with on(s, (0, 1.38, d * .1), 'z' if d > 0 else '-z'):
            s.box((0, .012, 0), (.5, .024, .64), 'wood', .008)
            s.box((0, .025, 0), (.42, .006, .56), 'slate', 0)
            for row, (z, k) in enumerate(((-.17, 1.0), (.0, .72), (.15, 1.2))):
                y = .0292
                body = [(math.cos(t) * .068 * k, y, z + math.sin(t) * .028 * k) for t in around(12)]
                ring = [body[i] for i in range(12)]
                for i in range(12):
                    a, b = Vector(ring[i - 1]), Vector(ring[i])
                    o = (b - a).cross(Vector((0, 1, 0))).normalized() * .0032
                    decal(s, [[a - o - Vector((.08, 0, 0)), b - o - Vector((.08, 0, 0)), b + o - Vector((.08, 0, 0)), a + o - Vector((.08, 0, 0))]], 'chalk')
                x = -.08 - .068 * k
                decal(s, [[(x + .008, y, z), (x - .035 * k, y, z - .026 * k), (x - .024 * k, y, z), (x - .035 * k, y, z + .026 * k)]], 'chalk')
                decal(s, [[(-.08 + .04 * k + math.cos(t) * .004, y, z - .006 + math.sin(t) * .004) for t in around(6)]], 'chalk')
                for i in range((4, 2, 5)[row]):
                    x = .045 + i * .026
                    decal(s, [[(x, y, z - .03), (x + .006, y, z - .03), (x + .002, y, z + .03), (x - .004, y, z + .03)]], 'chalk')
                if row == 2:
                    decal(s, [[(.032, y, z + .02), (.036, y, z + .026), (.166, y, z - .02), (.162, y, z - .026)]], 'chalk')
            for x in (-.215, .215):
                for z in (-.29, .29):
                    bolt(s, (x, .024, z), 'y', .009, 'm_zinc', False)
    # A lantern hook on the landward side, and a coil of rope over a peg.
    s.limb([(-.36, 2.66, 0), (-.36, 2.58, 0), (-.345, 2.55, 0), (-.33, 2.57, 0)], .008, .006, 'nail', 6, 3, 0)
    s.rod((-.06, .98, 0), (-.17, 1.01, 0), .016, 'wood2', 7)
    for i in range(4):
        s.torus((-.135 - i * .004, .83 - .012 * i, .006 * i), .13 + .008 * i, .0105, 'rope', 'x', 20, 6, 1, (.05 * i, .1 * i - .1, 0))


@model
def f_scale(s):
    """The dial that hangs from the arm, a face to each side, its ring at the origin. The hands are `f_hand`."""
    s.torus((0, -.028, 0), .028, .0065, 'steel', 'z', 16, 7)
    s.lathe((0, -.075, 0), [(.012, .022), (.02, .014), (.02, -.01)], 'steel', 10)
    y = -.32
    for d in (1, -1):
        with on(s, (0, y, 0), 'z' if d > 0 else '-z'):
            s.lathe((0, 0, 0), [(.232, 0), (.24, .035), (.24, .06), (.228, .072), (.214, .072), (.21, .058)], 't_teal', 40)
            s.lathe((0, 0, 0), [(.212, .056), (0, .056)], 't_dial', 40)
            way = lambda u: PI / 2 - TAU * u  # noqa: E731
            q = lambda a, r, h=.0572: (math.cos(a) * r, h, -math.sin(a) * r)  # noqa: E731
            n = 40 if not s.speck else 8
            for i in range(n):
                big = i % (n // 8) == 0
                a, w = way(i / n), .011 if big else .0045
                r0, r1 = (.158, .198) if big else (.18, .198)
                e = w / 2
                decal(s, [[(math.cos(a) * r0 + math.sin(a) * e, .0572, -math.sin(a) * r0 + math.cos(a) * e), (math.cos(a) * r1 + math.sin(a) * e, .0572, -math.sin(a) * r1 + math.cos(a) * e), (math.cos(a) * r1 - math.sin(a) * e, .0572, -math.sin(a) * r1 - math.cos(a) * e), (math.cos(a) * r0 - math.sin(a) * e, .0572, -math.sin(a) * r0 - math.cos(a) * e)]], 'ink')
            for i in range(8):
                x, _, z = q(way(i / 8), .128)
                s.text((x, .0576, z), str(i * 10), .034, 'ink' if i < 7 else 'inkred', FLAT)
            s.text((0, .0576, .062), 'kg', .036, 'ink', FLAT)
            # A little fish and the name of the harbour's own trade.
            body = [(math.cos(t) * .038, .0576, -.056 + math.sin(t) * .017) for t in around(12)]
            decal(s, [body], 't_teal2')
            decal(s, [[(-.032, .0576, -.056), (-.062, .0576, -.074), (-.054, .0576, -.056), (-.062, .0576, -.038)]], 't_teal2')
            decal(s, [[(.02 + math.cos(t) * .0035, .0582, -.06 + math.sin(t) * .0035) for t in around(6)]], 't_dial')
    for a in (PI * .25, PI * .75, PI * 1.25, PI * 1.75):
        bolt(s, (math.cos(a) * .238, y + math.sin(a) * .238, 0), (0, 0, a - PI / 2), .01, 'brass', False)
    s.lathe((0, y - .235, 0), [(.026, .01), (.03, -.012), (.02, -.03), (.0085, -.034), (.0085, -.12)], 'steel', 14)


@model
def f_hand(s):
    """The hand of the dial, pointing up from the origin, seen from +Z."""
    s.prism([(-.0065, -.05), (.0065, -.05), (.0045, .135), (0, .172), (-.0045, .135)], 0, .003, 't_red', .0008)
    s.lathe((0, 0, 0), [(.018, 0), (.018, .006), (.011, .011), (0, .011)], 'brass', 14, 0, (PI / 2, 0, 0))


@model
def f_gaffpole(s):
    """A long pole with a steel hook that takes a heavy fish out of the water. What it holds is at the origin, the pole goes off from there along -Z."""
    rnd = random.Random(8)
    up = .05
    # The hook: a shank that runs on past the fish, round, and back towards whoever pulls, with a ground point.
    s.limb([(0, up, -.24), (0, up, -.06), (0, up - .004, .012), (0, up - .026, .05), (0, up - .062, .058), (0, up - .092, .036), (0, up - .1, .002)], .0066, .0056, 'steel', 9, 5, 0)
    s.limb([(0, up - .1, .003), (0, up - .099, -.03), (0, up - .094, -.052)], .0056, .0005, 'steel', 9, 1, 0)
    s.limb([(0, up - .098, -.022), (0, up - .088, -.004)], .0026, .0004, 'steel', 6, 1, 0)
    # Bamboo, thicker towards the hands, with a joint every foot and a little crooked.
    long, joints = 3.56, 11
    at = lambda k: (.006 * math.sin(k * 1.7), up + .008 * math.sin(k * 2.3 + 1), -.13 - long * k / joints)
    for k in range(joints):
        a, b = at(k), at(k + 1)
        r = .0145 + .0055 * k / joints
        s.tone = rnd.uniform(.92, 1.07)
        s.rod(a, b, r, 'bamboo', 11 if not s.speck else 6)
        if not s.speck:
            s.torus(b, r + .0008, .0024, 'bamboo2', 'z', 12, 5)
    s.tone = 1
    end = at(joints)
    s.lathe(end, [(0, -.012), (.017, -.01), (.021, -.004), (.021, .012)], 'wood2', 12, 0, (PI / 2, 0, 0))
    if s.speck:
        return
    # A steel collar, and red twine in two bindings over the shank.
    s.lathe((0, up, -.125), [(.0085, .02), (.0158, .012), (.0166, -.03), (.0152, -.034)], 'iron2', 12, 0, (PI / 2, 0, 0))
    for z in (-.176, -.228):
        for i in range(6):
            s.torus((0, up + .002, z - i * .0052), .0172, .0029, 't_silk', 'z', 12, 5, 1, (0, .05 * (-1) ** i, 0))
    # Cord where the hands go, and a loop to hang it up by.
    for z, n in ((-1.36, 17), (-2.9, 15)):
        k = min(joints - 1, int((-z - .13) / long * joints))
        x, y, _ = at(k)
        for i in range(n):
            s.torus((x, y, z - i * .0125), .0198 + .0012 * (i % 2), .0066, 'rope', 'z', 10, 4, 1, (0, .04 * (-1) ** i, 0))
    x, y, z = end
    s.limb([(x, y + .02, z + .05), (x + .01, y - .03, z - .03), (x + .004, y - .085, z - .05), (x - .012, y - .1, z - .02), (x - .012, y - .05, z + .02), (x, y - .018, z + .05)], .0042, .0042, 'rope', 6, 5, 0)


@model
def f_gaff(s):
    """The hook a catch hangs on, its shank going up from the origin into the dial."""
    s.rod((0, .02, 0), (0, .2, 0), .0085, 'steel', 9)
    s.lathe((0, .03, 0), [(.0085, -.012), (.02, -.004), (.02, .012), (.0085, .018)], 'brass', 12)
    s.limb([(0, .02, 0), (0, -.02, .004), (0, -.062, .02), (0, -.082, .056), (0, -.064, .092), (0, -.03, .1), (0, -.008, .096)], .0085, .0035, 'steel', 9, 5, 0)
