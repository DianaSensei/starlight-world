"""Hats to buy or to earn, the falling star and the race rings. A bean's body ends at y = .43 and is .2 wide at y = .3."""
import math

PI = math.pi
TAU = math.tau
HATS = {}


def model(fn):
    HATS[fn.__name__] = fn
    return fn


def ring(n, r, y=0.0, off=0.0):
    return [(math.cos(i / n * TAU + off) * r, y, math.sin(i / n * TAU + off) * r) for i in range(n)]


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
