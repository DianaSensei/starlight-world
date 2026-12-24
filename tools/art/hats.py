"""Hats to buy or to earn, the falling star and the race rings. A bean's body ends at y = .43 and is .2 wide at y = .3."""
import math

from mathutils import Vector

from beans import on, ribbon
from wear import bow, disc, facing, loop

PI = math.pi
TAU = math.tau
HATS = {}


def model(fn):
    HATS[fn.__name__] = fn
    return fn


def ring(n, r, y=0.0, off=0.0):
    return [(math.cos(i / n * TAU + off) * r, y, math.sin(i / n * TAU + off) * r) for i in range(n)]


# ------------------------------------------------- those everybody has from the start
@model
def h_cone(s):
    """Strips of palm leaf sewn onto hoops of split bamboo, and a ribbon of silk under the chin."""
    n, hoops, r0, y0, high = 28, 9, .368, .3, .272
    at = lambda a, u, lift: (math.sin(a) * (r0 * (1 - u) + lift * .6), y0 + high * u + lift * .8, math.cos(a) * (r0 * (1 - u) + lift * .6))  # noqa: E731
    cuts = [0]
    for k in range(1, hoops):
        cuts += [k / hoops - .009, k / hoops + .009]
    cuts.append(.985)
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        # No two strips dried to the same colour. Each lies on the edge of the one before.
        s.tone = 1 + .1 * math.sin(i * 2.7) + .06 * math.sin(i * 5.3)
        by = {'thatch': [], 'thatch2': []}
        for j, (u0, u1) in enumerate(zip(cuts, cuts[1:])):
            d = -.0016 if j % 2 else 0
            by['thatch2' if j % 2 else 'thatch'].append([at(a0, u0, d), at(a1, u0, d + .0036), at(a1, u1, d + .0036), at(a0, u1, d)])
            by['thatch2'].append([at(a1, u1, d + .0036), at(a1, u0, d + .0036), at(a1, u0, -.004), at(a1, u1, -.004)])
        for surf, polys in by.items():
            s.faces(polys, surf)
    s.tone = 1
    s.faces([[at(i / n * TAU, .97, .004) for i in range(n)]], 'thatch2')
    s.lathe((0, y0 + high * .955, 0), [(.021, 0), (.018, .012), (.009, .021), (0, .026)], 'cord', 12, .1)
    # The inner side, seen when the head goes back.
    m = 28
    inner = lambda i, u: (math.sin(i / m * TAU) * (r0 * (1 - u) - .004), y0 + (high - .05) * u, math.cos(i / m * TAU) * (r0 * (1 - u) - .004))  # noqa: E731
    s.faces([[inner(i + 1, u0), inner(i, u0), inner(i, u1), inner(i + 1, u1)] for i in range(m) for u0, u1 in ((0, .2), (.2, .5))], 'thatch')
    for u in (.12, .26, .4):
        s.torus((0, y0 + (high - .05) * u - .003, 0), r0 * (1 - u) - .008, .0032, 'bamboo2', 'y', 28, 4)
    s.torus((0, y0, 0), r0 - .001, .0078, 'cane', 'y', 40, 6)
    for i in range(26):
        a = i / 26 * TAU
        s.rod((math.sin(a) * r0, y0, math.cos(a) * r0), (math.sin(a + .075) * r0, y0, math.cos(a + .075) * r0), .0096, 'cord', 5)
    for x in (-1, 1):
        ribbon(s, x, [(x * .205, .318, .075)], [(1.1, .262), (.99, .19), (.885, .11), (.76, .03), (.55, -.036), (.27, -.066), (0, -.075)], [], .0105, .0032, 'silkred')
    bow(s, on(.88, .098, .006), .62, 'silkred', 'silkred')


@model
def h_cap(s):
    """A leather cap of eight pieces with goggles pushed up on it."""
    prof = [(.213, 0), (.219, .022), (.216, .056), (.194, .102), (.143, .143), (.07, .166), (0, .171)]
    s.lathe((0, .3, 0), prof, 'leather', 32)
    for i in range(8):
        a = i / 8 * TAU + PI / 8
        s.limb([(math.sin(a) * (r + .001), .3 + y + .001, math.cos(a) * (r + .001)) for r, y in prof[1:]], .0042, .003, 'leather2', 5, 2, 0)
    s.lathe((0, .296, 0), [(.206, -.002), (.2205, .001), (.2235, .012), (.2225, .027), (.214, .033)], 'leather2', 36)
    s.faces([[(math.sin(a + dx) * .2246, .3085 + dy, math.cos(a + dx) * .2246) for dx, dy in ((-.028, -.0018), (.028, -.0018), (.028, .0018), (-.028, .0018))] for a in (i / 44 * TAU for i in range(44))], 'welt')
    s.cyl((0, .4745, 0), .017, .014, 'leather2', 'y', 12, .004)
    # The peak.
    rows = []
    for i in range(15):
        a = (i / 14 - .5) * 2.3
        k = max(.02, math.cos(a * 1.18)) ** .7
        p = lambda t, y: (math.sin(a) * (.205 + .115 * k * t), .305 + y - .026 * k * t * t, math.cos(a) * (.205 + .115 * k * t))  # noqa: E731, B023
        rows.append([p(0, .008), p(.5, .009), p(.93, .0075), p(1, .002), p(.93, -.0045), p(0, -.005)])
    s.loft(rows, 'leather', (True, True))
    s.limb([(r[2][0], r[2][1] + .0005, r[2][2]) for r in rows], .0032, .0032, 'welt', 4, 1, 0)
    # Goggles on a strap.
    s.torus((0, .362, 0), .2125, .0085, 'leather2', 'y', 34, 5)
    s.box((-.2, .362, -.085), (.012, .027, .034), 'brass', .003, (0, -1.17, 0))
    for x in (-1, 1):
        with facing(s, (x * .064, .371, .213), (x * .17, .36, 1)):
            s.cyl((0, 0, -.004), .046, .034, 'leather2', 'z', 18, .006, .041)
            s.torus((0, 0, .0135), .0365, .0078, 'brass', 'z', 20, 6)
            s.ball((0, 0, .0085), .033, 'goggle', (1, 1, .32), 14)
            s.faces([[(-.02 + k, -.004, .0202 - abs(k) * .1), (-.02 + k + w, -.007, .0202), (-.004 + k + w, .019, .0172), (-.004 + k, .021, .0165)] for k, w in ((0, .0065), (.0115, .003))], 'glint')
    with facing(s, (0, .368, .222), (0, .3, 1)):
        s.box((0, 0, 0), (.036, .012, .01), 'brass', .003)


@model
def h_chef(s):
    """A cook's tall hat: a pleated band and a cloud of starched linen."""
    s.lathe((0, .322, 0), [(.176, 0), (.1865, .003), (.188, .05), (.186, .104), (.176, .112)], 'linen', 56, .022)
    s.lathe((0, .328, 0), [(.187, 0), (.1915, .002), (.1915, .024), (.187, .026)], 'silkred', 40)

    def draw(t):
        for i in range(8):
            a = i / 8 * TAU + .2
            k = 1 + .07 * math.sin(i * 2.3)
            t.ball((math.sin(a) * .122 * k, .502 + .008 * math.sin(i * 3.1), math.cos(a) * .122 * k), .094, 'linen', (1, .98, 1), 16)
        t.ball((.012, .565, -.01), .122, 'linen', (1.05, .72, 1), 16)
        t.cyl((0, .455, 0), .165, .08, 'linen', seg=24)
    s.melt(draw, 'linen', 1300, .0085, 2)
    # Folds run up from the band between the puffs.
    for i in range(16):
        a = i / 16 * TAU + .1
        s.limb([(math.sin(a) * .1855, .432, math.cos(a) * .1855), (math.sin(a + .02) * .191, .444, math.cos(a + .02) * .191), (math.sin(a + .03) * .194, .46, math.cos(a + .03) * .194)], .0052, .0022, 'linen', 5, 2, 0)
    with facing(s, (0, .392, .187)):
        s.faces([[(x, y, .0035) for x, y in disc(.03, 18, .82)]], 'silkgold')
        for x in (-1, 1):
            s.faces([[(x * .0095 + px, .003 + py, .0046) for px, py in disc(.0042, 8, 1.4)]], 'eye')
        s.limb([(-.0065, -.0065, .005), (0, -.0098, .005), (.0065, -.0065, .005)], .0014, .0014, 'eye', 4, 2, 0)


KNIT = ['oooooooo', 'oooooooo', 'wowowowo', 'oooooooo', 'dodooodo', 'wdwwwwdw', 'dodwwdod', 'wdwwwwdw', 'dodooodo', 'oooooooo', 'wowowowo', 'oooooooo', 'dodododo', 'oooooooo']


@model
def h_wool(s):
    """Knitted, with stars of snow, a rolled brim and a pompom."""
    n, m = 56, len(KNIT)

    def at(i, j):
        t = j / m * PI / 2 * .97
        r = .236 * math.cos(t) ** .8 * (1 + (.013 if i % 2 else 0))
        return math.sin(i / n * TAU) * r, .265 + .232 * math.sin(t), math.cos(i / n * TAU) * r
    by = {}
    for j in range(m):
        for i in range(n):
            by.setdefault({'o': 'woolred', 'd': 'woolred2', 'w': 'woolwhite'}[KNIT[j][i % 8]], []).append([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)])
    for surf, polys in by.items():
        s.faces(polys, surf)
    s.lathe((0, .262, 0), [(.222, -.012), (.246, -.009), (.262, .008), (.264, .032), (.252, .052), (.232, .056)], 'woolwhite', 64, .035)

    def draw(t):
        for i in range(34):
            y = 1 - 2 * (i + .5) / 34
            a, q = i * 2.399963, math.sqrt(1 - y * y)
            k = .05 * (1 + .1 * math.sin(i * 3.7))
            t.ball((math.cos(a) * q * k, .53 + y * k, math.sin(a) * q * k), .0205, 'woolwhite', seg=7)
        t.ball((0, .53, 0), .046, 'woolwhite', seg=10)
    s.melt(draw, 'woolwhite', 560, .0062, 0)


@model
def h_band(s):
    """A band of twisted cloth with a sun on it, knotted behind."""
    for k, (d, r) in enumerate(((0, .0225), (.017, .016))):
        loop(s, lambda a, d=d, k=k: .277 + d + .003 * math.sin(a * 5 + k * 2), r, 'silkred', 44, 7, -.004 + .004 * k, .8, .22)
    with facing(s, on(0, .287, .0215), (0, .22, 1)):
        s.faces([[(x, y, .006) for x, y in disc(.0335, 20)]], 'linen')
        s.limb([(x, y, .006) for x, y in [*disc(.0335, 16), disc(.0335, 16)[0]]], .0026, .0026, 'silkgold', 4, 1, 0)
        s.faces([[(x, y, .0072) for x, y in disc(.0125, 12)]], 'silkgold')
        for i in range(8):
            a = i / 8 * TAU
            c, d = math.cos(a), math.sin(a)
            s.faces([[(c * .0155 + d * .0035, d * .0155 - c * .0035, .0072), (c * .0255, d * .0255, .0072), (c * .0155 - d * .0035, d * .0155 + c * .0035, .0072)]], 'silkgold')
    back = Vector(on(PI, .284, .016))
    s.melt(lambda t: [t.ball(back, .027, 'silkred', (1, .95, .8), 12), t.ball(back + Vector((.02, .006, 0)), .018, 'silkred', seg=8), t.ball(back - Vector((.02, -.004, 0)), .018, 'silkred', seg=8)], 'silkred', 150, .006, 2)
    for x, long, out in ((-1, .19, .045), (1, .155, .06)):
        rows = []
        for j in range(8):
            u = j / 7
            c = back + Vector((x * (.012 + .055 * u), -long * u + .012 * math.sin(u * 7), -.012 - out * math.sin(u * 2.4) - .008 * math.sin(u * 9)))
            w = .013 + .013 * u ** .7
            tilt = .35 * math.sin(u * 5 + x)
            side = Vector((math.cos(tilt) * w, math.sin(tilt) * w * .4, math.sin(tilt) * w))
            notch = Vector((0, .017 if j == 7 else 0, 0))
            rows.append([c - side, c + notch + Vector((0, 0, .002)), c + side, c + side - Vector((0, 0, .004)), c + notch - Vector((0, 0, .002)), c - side - Vector((0, 0, .004))])
        s.loft(rows, 'silkred')


@model
def h_turban(s):
    """The folded band of scholars: layer upon layer that meet in a point at the front."""
    for k in range(7):
        loop(s, lambda a, k=k: .268 + k * .0135 + (.018 - .0035 * k) * math.exp(-((((a + PI) % TAU) - PI) / .34) ** 2), .0118, 'silkink', 44, 6, 0, 1.05, 0, .2265 - .0052 * abs(k - 2.2))
    s.lathe((0, .262, 0), [(.216, .004), (.206, .05), (.196, .098)], 'silkink', 36)
    with facing(s, (0, .315, .2275)):
        s.ball((0, 0, .004), .0125, 'celadon', (1, 1.25, .6), 12)
        s.torus((0, 0, .003), .0138, .0026, 'gold', 'z', 14, 5)


# ---------------------------------------------------------- those to buy or to earn
@model
def h_leaf(s):
    # A lotus leaf worn upside down: a wide dish with a wavy edge and ribs.
    s.lathe((0, .36, 0), [(.4, -.075), (.38, -.045), (.3, .01), (.19, .055), (.08, .075), (0, .078)], 'leaf', 44, .06, (.1, 0, .06))
    s.lathe((0, .36, 0), [(.395, -.08), (.3, 0), (.19, .042), (0, .06)], 'leaf2', 44, .06, (.1, 0, .06))
    for x, _, z in ring(9, .34, off=.2):
        s.rod((0, .437, 0), (x, .372 + x * .06 - z * .1, z), .0065, 'leaf2', 5)
    s.rod((0, .43, 0), (.03, .53, -.02), .014, 'green', 8)
    s.ball((.2, .4, .16), .02, 'glass', (1, .7, 1), 10)
    s.ball((-.1, .435, .17), .014, 'glass', (1, .7, 1), 8)


@model
def h_party(s):
    s.lathe((0, .34, 0), [(.15, 0), (.1, .13), (.05, .26), (0, .38)], 'blue', 30)
    for i, y in enumerate((.07, .17, .27)):
        s.torus((0, .34 + y, 0), .15 * (1 - y / .385) + .003, .012, 'yellow' if i % 2 else 'pink', 'y', 28, 6)
    s.torus((0, .345, 0), .15, .016, 'yellow', 'y', 30, 7)
    for i in range(9):
        a = i / 9 * TAU
        s.blade((0, .71, 0), (math.cos(a) * .085, .745 + (i % 3) * .018, math.sin(a) * .085), .03, .012, ('yellow', 'pink', 'white')[i % 3], .006)


@model
def h_flower(s):
    s.torus((0, .31, 0), .205, .02, 'leaf', 'y', 40, 8)
    for i, (x, y, z) in enumerate(ring(9, .212, .325)):
        c = ('pink', 'white', 'yellow')[i % 3]
        up = math.atan2(z, x)
        for k in range(5):
            a = k / 5 * TAU
            # Petals stand around a middle that looks outward and up.
            t = (-math.sin(up) * math.cos(a), .8 * math.sin(a), math.cos(up) * math.cos(a))
            s.ball((x + t[0] * .036 + math.cos(up) * .012, y + t[1] * .036, z + t[2] * .036 + math.sin(up) * .012), .027, c, (1, .9, 1), 9)
        s.ball((x + math.cos(up) * .026, y + .008, z + math.sin(up) * .026), .018, 'foam' if c == 'yellow' else 'yellow', seg=9)
    for i, (x, y, z) in enumerate(ring(9, .2, .3, .35)):
        s.blade((x, y, z), (x * 1.32, y - .035 + (i % 2) * .07, z * 1.32), .05, .012, 'leaf2', .008)


@model
def h_cat(s):
    s.torus((0, .25, 0), .228, .014, 'dark', 'z', 40, 8, .5)
    for x in (-1, 1):
        r = (0, 0, -x * .42)
        s.lathe((x * .135, .4, 0), [(.082, 0), (.062, .06), (.03, .13), (0, .165)], 'dark', 22, 0, r)
        s.lathe((x * .139, .407, .036), [(.05, 0), (.036, .05), (.014, .1), (0, .118)], 'pink', 18, 0, r)
    for k in (-1, 1):
        s.ball((.19 + k * .028, .392 - k * .024, .018), .034, 'red', (1, .72, .6), 12, (0, 0, -.7))
    s.ball((.19, .392, .028), .018, 'yellow', seg=10)


@model
def h_propel(s):
    n = 6
    s.lathe((0, .27, 0), [(.226 * math.cos(i / 10 * PI / 2) ** .8, .2 * math.sin(i / 10 * PI / 2)) for i in range(10)] + [(0, .201)], 'yellow', 36)
    for i in range(n):
        a = i / n * TAU
        for k in range(7):
            u = (k + .5) / 7 * PI / 2
            v = (k + 1.5) / 7 * PI / 2
            r0, r1 = .229 * math.cos(u) ** .8, .229 * max(0, math.cos(min(v, PI / 2))) ** .8
            s.rod((math.cos(a) * r0, .271 + .2 * math.sin(u), math.sin(a) * r0), (math.cos(a) * r1, .271 + .2 * math.sin(min(v, PI / 2)), math.sin(a) * r1), .009, 'blue' if i % 2 else 'red', 6)
    s.torus((0, .275, 0), .225, .016, 'red', 'y', 36, 8)
    s.lathe((0, .275, .16), [(0, 0), (.15, 0), (.152, .012), (0, .02)], 'red', 26, 0, (.12, 0, 0))
    s.rod((0, .46, 0), (0, .55, 0), .011, 'steel', 8)
    s.ball((0, .555, 0), .026, 'red', seg=12)
    for x in (-1, 1):
        s.box((x * .12, .555, 0), (.21, .01, .062), 'green' if x > 0 else 'blue', .004, (x * .4, 0, 0))


@model
def h_frog(s):
    s.lathe((0, .255, 0), [(.238 * math.cos(i / 10 * PI / 2) ** .75, .225 * math.sin(i / 10 * PI / 2)) for i in range(10)] + [(0, .226)], 'green', 38)
    s.torus((0, .262, 0), .234, .018, 'leaf2', 'y', 38, 8)
    for x in (-1, 1):
        s.ball((x * .118, .455, .075), .075, 'green', seg=20)
        s.ball((x * .12, .463, .105), .058, 'white', seg=18)
        s.ball((x * .122, .467, .144), .028, 'eye', (1, 1.15, .7), 14)
        s.ball((x * .122 - .01, .48, .16), .009, 'white', seg=8)
        s.ball((x * .165, .352, .165), .022, 'pink', (1, .7, .6), 10)
    s.torus((0, .392, .165), .055, .007, 'melon2', 'z', 22, 6, .5, (-.75, 0, PI))


@model
def h_bowl(s):
    # A bowl of phở that landed on somebody.
    s.lathe((0, .5, 0), [(.255, -.185), (.262, -.17), (.245, -.1), (.19, -.03), (.11, .01), (.1, .012), (.1, .045), (.085, .045), (.082, .018), (0, .018)], 'white', 40, 0, (0, 0, .13))
    s.torus((.022, .34, 0), .257, .009, 'blue', 'y', 40, 6, 1, (0, 0, .13))
    s.torus((.016, .385, 0), .245, .006, 'blue', 'y', 40, 6, 1, (0, 0, .13))
    for i, (x, y, z) in enumerate(ring(13, .222, .325)):
        h = .05 + (i * 7 % 5) * .022
        s.rod((x, y, z), (x * 1.05, y - h, z * 1.05), .0095, 'cream', 7)
        s.ball((x * 1.05, y - h, z * 1.05), .0095, 'cream', seg=7)
    for a, c in ((1.1, 'leaf'), (2.0, 'red'), (.5, 'leaf2')):
        s.blade((math.cos(a) * .2, .33, math.sin(a) * .2), (math.cos(a) * .275, .29, math.sin(a) * .275), .05, .02, c, .008)
    for z in (-.02, .025):
        s.rod((-.12, .5, z), (.21, .64, z * 3), .009, 'wood2', 7)


@model
def h_viking(s):
    s.lathe((0, .265, 0), [(.232 * math.cos(i / 10 * PI / 2) ** .8, .21 * math.sin(i / 10 * PI / 2)) for i in range(10)] + [(0, .211)], 'iron', 36)
    s.torus((0, .278, 0), .23, .024, 'brass', 'y', 36, 8)
    for turn in (0, PI / 2):
        s.torus((0, .262, 0), .218, .016, 'brass', 'z', 40, 7, .5, (0, turn, 0))
    for x, _, z in ring(10, .25, off=.31):
        s.ball((x, .28, z), .012, 'steel', seg=8)
    s.box((0, .25, .238), (.032, .09, .018), 'brass', .006)
    for x in (-1, 1):
        s.cyl((x * .232, .335, 0), .05, .05, 'brass', 'x', 18, .008)
        p = [(.24, .335), (.315, .345), (.37, .39), (.398, .45), (.4, .515), (.385, .565)]
        r = [.043, .039, .033, .025, .016, .005]
        for i in range(5):
            (ax, ay), (bx, by) = p[i], p[i + 1]
            a = math.atan2(by - ay, bx - ax)
            s.cyl((x * (ax + bx) / 2, (ay + by) / 2, 0), r[i], math.hypot(bx - ax, by - ay) + .012, 'cream', 'y', 16, 0, r[i + 1], (0, 0, x * (a - PI / 2)))


@model
def h_octo(s):
    s.lathe((0, .31, 0), [(.19, 0), (.2, .04), (.19, .1), (.2, .17), (.185, .25), (.13, .32), (.05, .35), (0, .353)], 'pink', 36)
    for i, (x, _, z) in enumerate(ring(8, 1, off=PI / 8)):
        # The arms in front curl up early, or they would hang over the eyes.
        up = .085 if z > .5 else 0
        pts = [(.17, .32), (.235, .3 + up * .3), (.275, .25 + up * .7), (.29, .2 + up), (.325, .17 + up), (.36, .19 + up)]
        for (r0, y0), (r1, y1), w in zip(pts, pts[1:], (.045, .04, .034, .027, .02)):
            s.rod((x * r0, y0, z * r0), (x * r1, y1, z * r1), w, 'pink', 8)
            s.ball((x * r1, y1, z * r1), w * .98, 'pink', seg=8)
        s.ball((x * .312, .22 + up, z * .312), .012, 'white', seg=7)
        s.ball((x * .275, .29 + up * .7, z * .275), .012, 'white', seg=7)
    for x in (-1, 1):
        s.ball((x * .075, .47, .17), .037, 'white', (1, 1.1, .6), 14)
        s.ball((x * .075, .468, .189), .021, 'eye', (1, 1.2, .5), 12)
        s.ball((x * .125, .425, .162), .018, 'red', (1, .6, .5), 10)
    s.torus((0, .425, .19), .02, .009, 'red', 'z', 16, 7)


@model
def h_lantern(s):
    s.torus((0, .285, 0), .222, .02, 'wood2', 'y', 36, 8)
    s.rod((0, .3, -.215), (0, .62, -.16), .013, 'bamboo', 8)
    s.rod((0, .62, -.16), (0, .68, .16), .012, 'bamboo', 8)
    s.rod((0, .68, .16), (0, .62, .17), .004, 'dark', 5)
    s.lathe((0, .545, .17), [(.03, -.075), (.066, -.055), (.082, 0), (.066, .055), (.03, .075)], 'glow', 24, .05)
    for y in (-.077, .077):
        s.cyl((0, .545 + y, .17), .034, .014, 'red', 'y', 18, .004)
    s.rod((0, .465, .17), (0, .41, .17), .006, 'red', 6)
    s.ball((0, .405, .17), .012, 'red', (1, 1.5, 1), 8)


@model
def h_ace(s):
    s.lathe((0, .245, 0), [(.246 * math.cos(i / 10 * PI / 2) ** .78, .232 * math.sin(i / 10 * PI / 2)) for i in range(10)] + [(0, .233)], 'wood2', 38)
    s.torus((0, .25, 0), .235, .022, 'cream', 'y', 38, 8)
    s.torus((0, .245, 0), .236, .011, 'wood', 'z', 40, 6, .5, (0, PI / 2, 0))
    for x in (-1, 1):
        s.ball((x * .232, .215, .03), .062, 'wood2', (.45, 1.25, 1), 16)
        s.ball((x * .252, .2, .03), .032, 'cream', (.5, 1, 1), 12)
        s.torus((x * .072, .385, .192), .058, .015, 'brass', 'z', 26, 8, 1, (-.55, x * .2, 0))
        s.ball((x * .072, .385, .192), .053, 'cyan', (1, 1, .34), 16, (-.55, x * .2, 0))
    s.box((0, .385, .202), (.04, .018, .016), 'brass', .005)
    s.torus((0, .355, -.022), .215, .015, 'dark', 'y', 38, 7, 1, (-.2, 0, 0))


@model
def h_comet(s):
    s.torus((0, .3, 0), .213, .013, 'brass', 'y', 36, 8)
    star(s, (0, .53, .02), .125, .052, 'glow')
    s.rod((0, .3, -.21), (0, .5, -.02), .008, 'brass', 6)
    for i, (x, y) in enumerate(((-.05, .56), (0, .6), (.05, .55))):
        s.blade((x * .6, y - .03, -.02), (x * 2.6, y + .04 - i * .03, -.34), .05, .008, ('foam', 'yellow', 'redglow')[i], .01)
    for x, _, z in ring(6, .218, off=.5):
        star(s, (x, .315, z), .03, .013, 'yellow')


@model
def h_crown(s):
    s.torus((0, .315, 0), .19, .022, 'brass', 'y', 40, 8)
    s.lathe((0, .315, 0), [(.19, 0), (.195, .075), (.184, .075), (.178, 0)], 'brass', 40)
    for i, (x, _, z) in enumerate(ring(8, 1, off=PI / 8)):
        s.blade((x * .19, .37, z * .19), (x * .222, .475 + (.03 if i % 2 else 0), z * .222), .115, .012, 'brass', .012)
        s.ball((x * .224, .485 + (.03 if i % 2 else 0), z * .224), .019, 'glow', seg=12)
        s.ball((x * .208, .345, z * .208), .019, ('red', 'cyan', 'melon', 'yellow')[i % 4], seg=12)
    s.ball((0, .375, 0), .16, 'red', (1, .5, 1), 20)


def star(s, at, r, t, surf):
    """A fat five-pointed star that looks along Z."""
    x, y, z = at
    pts = []
    for i in range(10):
        a = PI / 2 + i / 10 * TAU
        k = r if i % 2 == 0 else r * .52
        pts.append((x + math.cos(a) * k, y + math.sin(a) * k))
    s.prism(pts, z - t, z + t, surf, min(.018, t * .6))


@model
def c_star(s):
    # A burnt crust with the light coming through the cracks.
    s.ball((0, 0, 0), .185, 'glow', seg=20)
    star(s, (0, 0, 0), .27, .085, 'glow')
    for i in range(16):
        y = 1 - 2 * (i + .5) / 16
        a = i * 2.399963
        r = math.sqrt(1 - y * y)
        s.rock((math.cos(a) * r * .175, y * .175, math.sin(a) * r * .175), .052 + (i % 3) * .008, 'stone2' if i % 3 else 'dark', i, .8, 1)


@model
def fx_ring(s):
    """A race ring of radius 1 that looks along Z: a bamboo hoop with a red ribbon and little lanterns."""
    s.torus((0, 0, 0), 1, .03, 'bamboo', 'z', 72, 9)
    for i in range(24):
        a = i / 24 * TAU
        s.torus((math.cos(a), math.sin(a), 0), .033, .011, 'red' if i % 2 else 'bamboo2', 'y', 10, 5, 1, (0, 0, a))
    for i in range(12):
        a = (i + .5) / 12 * TAU
        x, y = math.cos(a) * 1.085, math.sin(a) * 1.085
        s.ball((x, y, 0), .058, 'spark', (1, .92, 1), 14)
        for k in (-1, 1):
            s.cyl((x, y + k * .054, 0), .025, .014, 'wood2', 'y', 12, .003)


@model
def fx_arrow(s):
    """A chevron that points along Z, for the way to the next ring."""
    for x in (-1, 1):
        s.box((x * .19, 0, -.08), (.12, .1, .56), 'spark', .035, (0, -x * .82, 0))


@model
def fx_hoop(s):
    # The light inside the ring that has to be passed next.
    s.torus((0, 0, 0), .955, .013, 'spark', 'z', 64, 6)


@model
def h_beret(s):
    """For whoever has pictures of everything: a flat cap worn askew, with a stalk."""
    s.torus((0, .232, 0), .222, .024, 'dark', 'y', 36, 8)
    s.lathe((-.03, .235, 0), [(.225, 0), (.3, .045), (.335, .105), (.315, .165), (.235, .222), (.11, .25), (0, .254)], 'red', 36, 0, (0, 0, .13))
    s.rod((-.062, .48, 0), (-.085, .55, 0), .015, 'dark', 8)
    s.ball((-.085, .55, 0), .021, 'dark', seg=10)


@model
def b_camera(s):
    # Held in both hands in front of the face; the lens looks along +z.
    s.box((0, 0, 0), (.3, .19, .11), 'tile', .024)
    s.box((0, -.01, .002), (.306, .1, .113), 'dark', .01)
    s.box((-.01, .11, 0), (.12, .05, .085), 'tile', .015)
    s.cyl((0, -.005, .085), .08, .08, 'iron', 'z', 26, .008)
    s.cyl((0, -.005, .128), .064, .024, 'dark', 'z', 26, .005)
    s.ball((0, -.005, .126), .052, 'glass', (1, 1, .45), 18)
    s.cyl((-.105, .105, 0), .024, .024, 'red', 'y', 14, .005)
    s.box((.1, .06, .06), (.05, .034, .012), 'glow', .004)
