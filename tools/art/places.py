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


