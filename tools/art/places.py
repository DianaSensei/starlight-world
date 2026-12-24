"""What marks the places goods are brought to: a painted rim laid into the ground, a sedge mat, and a workbench."""
import math

PI = math.pi
TAU = math.tau
PLACES = {}


def model(fn):
    PLACES[fn.__name__] = fn
    return fn


@model
def t_curb(s):
    """One plank of the rim, .8 m long along X, with a painted cap at each joint."""
    s.box((0, .022, 0), (.7, .05, .15), 'wood', .012)
    s.box((0, .046, 0), (.62, .012, .05), 'paint', .004)
    s.cyl((.4, .028, 0), .085, .062, 'wood2', 'y', 18, .014)
    s.cyl((.4, .06, 0), .05, .014, 'brass', 'y', 16, .005)


@model
def t_mat(s):
    """A round sedge mat: rings of woven straw, a red border, and a lantern flower in the middle."""
    s.cyl((0, .012, 0), 1.3, .024, 'thatch', 'y', 48, .008)
    for i in range(13):
        r = .1 + i * .092
        surf = 'red' if i in (11, 12) else 'cloth' if i in (6, 7) else 'thatch'
        s.torus((0, .022, 0), r, .043 if i < 12 else .034, surf, 'y', 20 + int(i * 2.4), 5, 1)
    for i in range(8):
        a = i / 8 * TAU
        s.ball((math.cos(a) * .33, .058, math.sin(a) * .33), .15, 'cloth', (1, .1, .5), 10, (0, -a, 0))
    s.cyl((0, .062, 0), .14, .03, 'gold', 'y', 24, .01)


@model
def t_workbench(s):
    """Old Mộc's bench: a thick top on trestles, a vice, a plane, and a crate of odds and ends."""
    s.box((0, .8, 0), (2.1, .1, .78), 'wood', .02)
    s.box((0, .72, 0), (1.9, .08, .6), 'wood2', .012)
    for x in (-.82, .82):
        for z in (-.27, .27):
            s.rod((x * .94, .7, z * .8), (x * 1.06, .02, z * 1.2), .048, 'wood2', 8)
        s.box((x, .3, 0), (.07, .08, .62), 'wood', .012)
    s.box((0, .3, 0), (1.66, .06, .09), 'wood', .012)
    s.box((0, .335, .03), (1.5, .03, .5), 'bamboo', .008)
    # Vice.
    s.box((-.86, .8, .46), (.3, .2, .08), 'iron2', .014)
    s.cyl((-.86, .8, .56), .026, .16, 'iron', 'z', 12, .004)
    s.rod((-.98, .8, .63), (-.74, .8, .63), .013, 'iron', 8)
    # Plane, mallet and shavings.
    s.box((-.2, .89, .1), (.34, .075, .09), 'wood2', .016, (0, .4, 0))
    s.box((-.16, .95, .085), (.05, .09, .06), 'red', .012, (0, .4, .3))
    s.rod((.1, .872, -.18), (.42, .872, -.06), .017, 'bamboo', 8)
    s.cyl((.45, .885, -.05), .055, .15, 'wood2', 'x', 14, .012, None, (0, -.36, 0))
    for i in range(6):
        a = i * 1.7
        s.torus((-.05 + math.cos(a) * .16 - i * .03, .868, .22 + math.sin(a) * .08), .026, .006, 'woodpaint', 'x', 10, 4, .8, (0, a, 0))
    # Crate of parts below, lamp on top.
    s.box((.42, .46, .02), (.44, .24, .34), 'wood', .014)
    s.torus((.32, .6, .02), .075, .03, 'rubber', 'y', 16, 6)
    s.cyl((.52, .6, .06), .05, .09, 'copper', 'y', 14, .01)
    s.cyl((-.42, .4, 0), .11, .13, 'blue', 'y', 18, .014, .12)
    s.cyl((.84, .87, -.2), .07, .03, 'brass', 'y', 18, .008)
    s.ball((.84, .985, -.2), .095, 'glow', (1, 1.06, 1), 18)
    s.cyl((.84, 1.095, -.2), .062, .03, 'brass', 'y', 18, .008)
    s.torus((.84, 1.15, -.2), .045, .008, 'brass', 'z', 16, 5)


@model
def fx_mark(s):
    """A thin flat ring of light, radius 1: where something in hand is about to land."""
    s.torus((0, 0, 0), 1, .055, 'spark', 'y', 56, 6)


@model
def t_zoetrope(s):
    """Đèn kéo quân: a tall paper drum in a carved frame; the shadows that run round it are a model of their own."""
    s.cyl((0, .1, 0), .92, .2, 'stone2', 'y', 6, .04)
    s.cyl((0, .26, 0), .78, .14, 'red', 'y', 6, .03)
    s.lathe((0, 0, 0), [(.6, .4), (.615, .9), (.62, 1.35), (.615, 1.8), (.6, 2.3)], 'paper', 44)
    for y, r in ((.38, .66), (2.32, .66), (1.0, .632), (1.72, .632)):
        s.torus((0, y, 0), r, .03 if r > .65 else .012, 'red' if r > .65 else 'brass', 'y', 44, 6)
    for i in range(6):
        a = i / 6 * TAU
        x, z = math.cos(a) * .76, math.sin(a) * .76
        s.cyl((x, 1.36, z), .036, 2.1, 'wood2', 'y', 10, .006)
        s.ball((x, 2.44, z), .055, 'gold', seg=10)
        b = (i + .5) / 6 * TAU
        s.box((math.cos(b) * .68, 2.36, math.sin(b) * .68), (.05, .09, .74), 'wood2', .012, (0, -b, 0))
        s.box((math.cos(b) * .68, .4, math.sin(b) * .68), (.05, .12, .74), 'wood2', .012, (0, -b, 0))
        # Eaves that turn up at the corners.
        s.rod((x * .5, 2.86, z * .5), (x * 1.34, 2.6, z * 1.34), .03, 'red', 8)
        s.rod((x * 1.34, 2.6, z * 1.34), (x * 1.52, 2.7, z * 1.52), .028, 'gold', 8)
        s.ball((x * 1.5, 2.44, z * 1.5), .062, 'redglow', (1, 1.15, 1), 12)
        s.cyl((x * 1.5, 2.3, z * 1.5), .012, .16, 'gold', 'y', 6, .002)
    s.lathe((0, 0, 0), [(1.0, 2.58), (.72, 2.72), (.42, 2.92), (.16, 3.16), (0, 3.2)], 'tile2', 6)
    s.lathe((0, 0, 0), [(0, 3.1), (.1, 3.14), (.12, 3.26), (.05, 3.36), (.075, 3.46), (0, 3.62)], 'gold', 18)


@model
def t_shadows(s):
    """What runs round the lantern: a bean with a pole, a horse, a fish, a boat, a buffalo with a rider."""
    def plate(a, y, parts):
        for kind, u, v, p in parts:
            b = a + u / .63
            at = (math.cos(b) * .632, y + v, math.sin(b) * .632)
            if kind == 'o':
                s.ball(at, p[0], 'eye', (.12, p[1], 1), 12, (0, -b, 0))
            else:
                s.box(at, (.01, p[1], p[0]), 'eye', .003, (p[2] if len(p) > 2 else 0, -b, 0))

    bean = [('o', 0, 0, (.1, 1.4)), ('b', 0, .14, (.15, .025)), ('b', -.03, -.15, (.03, .07)), ('b', .04, -.15, (.03, .07))]
    walker = bean + [('b', .0, .06, (.42, .018)), ('o', -.2, -.04, (.055, 1.1)), ('o', .2, -.04, (.055, 1.1))]
    horse = [('b', 0, 0, (.3, .11)), ('b', .17, .11, (.06, .2, .5)), ('o', .235, .2, (.055, .7)), ('b', -.12, -.12, (.032, .17, .25)), ('b', -.07, -.12, (.032, .17, -.2)), ('b', .09, -.12, (.032, .17, .3)), ('b', .14, -.12, (.032, .17, -.25)), ('b', -.19, .02, (.09, .03, .7)), ('o', .02, .17, (.075, 1.3))]
    fish = [('o', 0, 0, (.15, .55)), ('b', -.17, .03, (.1, .1, .78)), ('b', .02, .09, (.09, .05, .3))]
    boat = [('b', 0, -.06, (.4, .07)), ('b', -.2, -.03, (.08, .05, .5)), ('b', .2, -.03, (.08, .05, -.5)), ('b', 0, .12, (.018, .32)), ('b', .075, .13, (.13, .22))]
    buffalo = [('o', 0, 0, (.17, .62)), ('o', .19, .05, (.07, .9)), ('b', .2, .15, (.15, .022, .3)), ('b', -.1, -.14, (.04, .13)), ('b', .09, -.14, (.04, .13)), ('o', -.03, .19, (.07, 1.35)), ('b', -.03, .29, (.15, .03))]
    for i, (what, y) in enumerate(((walker, .72), (horse, .73), (bean, .72), (buffalo, .72), (walker, .72))):
        plate(i / 5 * TAU, y, what)
    for i, (what, y) in enumerate(((horse, 1.36), (buffalo, 1.35), (horse, 1.36), (walker, 1.35))):
        plate(i / 4 * TAU + .5, y, what)
    for i, (what, y) in enumerate(((fish, 2.0), (boat, 1.98), (fish, 2.04), (fish, 1.96), (boat, 1.98))):
        plate(i / 5 * TAU + .2, y, what)


@model
def t_drum(s):
    """A festival drum on its stand."""
    s.lathe((0, 1.12, 0), [(.0, -.5), (.42, -.5), (.52, -.3), (.56, 0), (.52, .3), (.42, .5), (0, .5)], 'red', 34, 0, (PI / 2, 0, 0))
    for z in (-1, 1):
        s.cyl((0, 1.12, z * .505), .41, .03, 'cream', 'z', 34, .01)
        s.torus((0, 1.12, z * .49), .43, .03, 'gold', 'z', 36, 6)
        s.torus((0, 1.12, z * .524), .15, .016, 'red', 'z', 24, 5)
        for i in range(18):
            a = i / 18 * TAU
            s.ball((math.cos(a) * .47, 1.12 + math.sin(a) * .47, z * .4), .02, 'gold', seg=6)
    for x in (-1, 1):
        for z in (-1, 1):
            s.rod((x * .34, .86, z * .3), (x * .62, .02, z * .42), .045, 'wood2', 8)
        s.rod((x * .57, .22, -.4), (x * .57, .22, .4), .032, 'wood', 8)
        s.box((x * .33, .8, 0), (.09, .1, .84), 'wood2', .02)
        s.rod((x * .1, 1.66, -.32 * x), (x * .34, 1.7, .3 * x), .022, 'bamboo', 8)
        s.ball((x * .34, 1.7, .3 * x), .045, 'white', seg=10)


@model
def t_step(s):
    """A low box of planks for whoever is too small."""
    for i in range(4):
        s.box((0, .315, -.189 + i * .126), (.72, .05, .118), 'wood' if i % 2 else 'wood2', .012)
    for x in (-1, 1):
        s.box((x * .31, .145, 0), (.05, .29, .44), 'wood2', .012)
        s.box((x * .338, .2, 0), (.016, .045, .4), 'red', .006)
    for z in (-1, 1):
        s.box((0, .22, z * .2), (.6, .11, .035), 'wood', .01)
        for x in (-1, 1):
            s.ball((x * .25, .22, z * .22), .012, 'brass', seg=6)


@model
def t_kumquat(s):
    """A kumquat tree in a glazed pot, as they stand by every door before Tết."""
    s.lathe((0, 0, 0), [(0, 0), (.2, 0), (.24, .05), (.33, .3), (.34, .4), (.38, .42), (.38, .47), (.3, .47), (.28, .42), (0, .42)], 'blue', 28)
    s.torus((0, .2, 0), .296, .014, 'white', 'y', 28, 5)
    s.rod((0, .4, 0), (.02, .78, .01), .035, 'wood2', 8)
    s.leafy((0, 1.02, 0), .4, 'leafdeep', 'leaf2', 3, 1.15, 150, .24)
    for i in range(26):
        y = 1 - 2 * (i + .5) / 26
        a = i * 2.399963
        r = math.sqrt(1 - y * y)
        s.ball((math.cos(a) * r * .41, 1.02 + y * .47, math.sin(a) * r * .41), .042, 'foam', (1, 1.1, 1), 8)
    for i in range(3):
        a = i * 2.1 + .4
        s.box((math.cos(a) * .4, .8 + i * .1, math.sin(a) * .4), (.05, .12, .012), 'red', .004, (0, -a + PI / 2, .2))


@model
def t_sacks(s):
    """Rice sacks and two baskets of fruit."""
    for x, z, y, r, t in ((-.36, 0, .2, .3, 0), (.2, -.2, .2, .28, .3), (-.1, -.06, .52, .27, -.2)):
        s.ball((x, y, z), r, 'cream', (1.1, .74, .82), 18, (0, t, 0))
        for k in range(5):
            b = k / 5 * TAU
            s.ball((x + r * 1.12 * math.cos(t), y + .02 + math.sin(b) * .035, z - r * 1.12 * math.sin(t) + math.cos(b) * .035), .05, 'cream', (1.2, .8, .8), 8, (0, t, 0))
        s.torus((x, y, z), r * .84, .012, 'red', 'x', 24, 4, 1, (0, t, 0))
    for x, z, fruit, n in ((.5, .32, 'foam', 12), (-.18, .5, 'red', 14)):
        s.lathe((x, 0, z), [(0, .02), (.19, .02), (.26, .2), (.28, .24), (.25, .24), (.2, .12), (0, .12)], 'bamboo', 22, .04)
        for i in range(n):
            a = i * 2.4
            q = math.sqrt(i / n) * .19
            s.ball((x + math.cos(a) * q, .25 + (.09 if i < 5 else 0), z + math.sin(a) * q), .068, fruit, (1, .95, 1), 10)
        s.torus((x, .3, z), .24, .012, 'bamboo2', 'x', 20, 5, .5)
