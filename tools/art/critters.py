"""Hens, ducks and pigs. The origin is the middle of the ball that stands for the animal in physics; it looks along +Z."""
import math

PI = math.pi
CRITTERS = {}


def model(fn):
    CRITTERS[fn.__name__] = fn
    return fn


def eyes(s, x, y, z, r):
    for k in (-1, 1):
        s.ball((k * x, y, z), r, 'eye', (.7, 1.15, 1), 12)
        s.ball((k * (x + r * .5), y + r * .4, z + r * .45), r * .34, 'white', (1, 1, 1), 6)


@model
def c_hen(s):
    # One plump paper lantern: chest, neck and head in a single line, folds all around.
    n = 26
    prof = []
    for i in range(n + 1):
        u = i / n
        r = .158 * (1 - abs(2 * min(1, u * 1.42) - 1) ** 2.3) ** .5 if u < .5 else 0
        neck = .078 + .072 * (1 - math.cos(PI * min(1, max(0, (1 - u) / .5)))) / 2
        cap = math.sqrt(max(0, 1 - max(0, (u - .82) / .18) ** 2))
        r = max(r, neck * cap if u >= .36 else 0)
        prof.append((r * (.975 + .025 * abs(math.sin(u * PI * 9))), -.135 + .4 * u))
    s.lathe((0, 0, 0), prof, 'paper', 28)
    s.ball((0, -.02, -.07), .125, 'paper', (.95, .82, 1.05), 20)
    s.torus((0, .095, 0), .096, .009, 'red', 'y', 22, 6)
    for k, (z, r) in enumerate([(.045, .026), (.008, .034), (-.034, .027)]):
        s.ball((0, .275 + (.012 if k == 1 else 0), z), r, 'red', (.55, 1.15, 1), 10)
    s.cyl((0, .185, .098), .024, .062, 'yellow', 'z', 10, .004, .003)
    for x in (-.014, .014):
        s.ball((x, .15, .088), .018, 'red', (.7, 1.35, .7), 8)
    eyes(s, .062, .212, .052, .0165)
    for a, h in ((-.42, .15), (0, .185), (.42, .15)):
        s.ball((math.sin(a) * .06, .06 + h * .35, -.165 - h * .12), .056, 'paper', (.42, 1.55, .7), 10, (-.62, 0, -a))


@model
def c_duck(s):
    s.ball((0, -.03, 0), .15, 'paper', (1.02, .78, 1.22), 24)
    s.ball((0, .015, -.155), .062, 'paper', (.9, .62, 1.3), 14, (.75, 0, 0))
    s.ball((0, .14, .085), .098, 'paper', (1, .98, 1), 22)
    s.ball((0, .122, .19), .052, 'foam', (1.05, .34, 1), 14)
    s.ball((0, .108, .18), .044, 'red', (1, .26, 1), 12)
    eyes(s, .066, .17, .145, .0165)
    s.torus((0, .066, .06), .074, .01, 'red', 'y', 22, 6, 1, (.25, 0, 0))
    s.ball((.05, .052, .125), .017, 'gold', (1, 1, 1), 10)


@model
def c_wing(s):
    # Hinged at the shoulder; hangs along the body, tip to the back.
    s.ball((.012, -.03, -.03), .078, 'paper', (.3, .72, 1.15), 14, (.25, 0, 0))
    for k in range(3):
        s.ball((.014, -.055 + k * .012, -.075 - k * .016), .04, 'paper', (.24, .4, 1.25), 8, (.3 - k * .16, 0, 0))


@model
def c_foot(s):
    s.rod((0, .07, 0), (0, .005, 0), .011, 'foam', 6)
    for a in (-.55, 0, .55):
        s.rod((0, .006, 0), (math.sin(a) * .058, .004, math.cos(a) * .058), .0095, 'foam', 6)


@model
def c_pig(s):
    # A clay money pig, glazed, with a slot in its back and painted flowers.
    s.ball((0, .005, -.01), .245, 'clay', (.96, .9, 1.1), 34)
    s.cyl((0, .012, .272), .083, .07, 'clay2', 'z', 22, .02, .074)
    for x in (-.03, .03):
        s.ball((x, .016, .308), .0145, 'eye', (.8, 1.3, .5), 8)
    eyes(s, .108, .098, .206, .023)
    for x in (-1, 1):
        s.ball((x * .125, .2, .1), .072, 'clay', (.95, 1.15, .4), 14, (-.55, 0, -x * .5))
        s.ball((x * .125, .2, .117), .045, 'clay2', (.9, 1.15, .34), 10, (-.55, 0, -x * .5))
        s.ball((x * .165, .02, .185), .03, 'pink', (.9, .62, .8), 12)
        # A flower on each side.
        for i in range(5):
            a = i / 5 * math.tau
            s.ball((x * .222, .02 + math.sin(a) * .042, -.06 + math.cos(a) * .042), .025, 'white', (.42, 1, 1), 10)
        s.ball((x * .232, .02, -.06), .02, 'gold', (.5, 1, 1), 10)
    s.box((0, .222, -.03), (.03, .02, .13), 'eye', .006)
    s.torus((0, .216, -.03), .062, .007, 'gold', 'y', 24, 6, 1)
    for i in range(9):
        a = i * .75
        b = a + .75
        s.rod((math.cos(a) * .026, .06 + math.sin(a) * .026, -.262 - i * .007), (math.cos(b) * .026, .06 + math.sin(b) * .026, -.269 - i * .007), .011, 'clay2', 6)


@model
def c_hoof(s):
    s.cyl((0, .035, 0), .047, .1, 'clay', 'y', 14, .012, .052)
    s.cyl((0, .0, 0), .05, .035, 'wood2', 'y', 14, .008)


@model
def fx_egg(s):
    s.lathe((0, 0, 0), [(.5 * math.sin(PI * i / 14) * (1 - .16 * (i / 14 - .4)), -.62 + 1.24 * (1 - math.cos(PI * i / 14)) / 2) for i in range(15)], 'egg', 18)


@model
def fx_jar(s):
    s.lathe((0, 0, 0), [(0, -.5), (.3, -.5), (.46, -.25), (.48, 0), (.36, .26), (.27, .34), (.33, .42), (.27, .44), (.2, .36), (0, .34)], 'clay2', 24)
    s.torus((0, .02, 0), .485, .03, 'gold', 'y', 28, 6)
    for i in range(7):
        a = i * 2.4
        s.cyl((math.cos(a) * .035 * (i % 4 + 1), .42 + .02 * i, math.sin(a) * .035 * (i % 4 + 1)), .1, .03, 'gold', 'y', 14, .006, None, (.3 * math.sin(a), 0, .3 * math.cos(a)))


@model
def fx_coin(s):
    # An old round coin with a square hole.
    s.cyl((0, 0, 0), .46, .1, 'gold', 'y', 26, .02)
    s.torus((0, 0, 0), .44, .075, 'gold', 'y', 28, 6)
    for y in (-1, 1):
        s.box((0, y * .052, 0), (.24, .012, .24), 'eye', .004)
        for x, z in ((.17, 0), (-.17, 0), (0, .17), (0, -.17)):
            s.box((x, y * .06, z), (.07 if x else .41, .04, .07 if z else .27), 'gold', .012)
