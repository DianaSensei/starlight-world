"""Small still lifes for the bag: one per material. They exist only as icons and never go into kit.bin."""
import math

from kit import SURF

GOODS = {}
TONE = {
    'charcoal': '2b2a30', 'salt': 'fbfbff', 'silicon': '5a6c98', 'quicklime': 'f7f2e6', 'latex': 'f7f1df', 'water': '58b8ee', 'seawater': '2f86b8', 'soda': 'e9f1f7', 'vinegar': 'd99a3c', 'rice': 'fbf6e6',
    'bean': '7fb04a', 'tea': '4f8a45', 'teacup': 'b9783a', 'icetea': 'c9742f', 'chili': 'e23c32', 'stem': '5b9a3f', 'husk': '7a5234', 'nori': '24402f', 'broth': 'e0813c', 'candy': 'f2a93b', 'pop': '6fdcae',
    'oil': 'f5d968', 'lye': 'c9b7f0', 'soap': 'ffb3cf', 'glue': 'fbf0cf', 'heat': 'f0643f', 'cold': '4f9be8', 'gasgreen': '58a86a', 'gasred': 'e5564c', 'gaspurple': 'a274e0', 'slag': '6b6470', 'chop': 'b5793c',
}
for k, v in TONE.items():
    SURF.setdefault('x_' + k, (v, .5, 0, 0, 0))


def good(fn):
    GOODS['m_' + fn.__name__.rstrip('_')] = fn
    return fn


def lumps(s, surf, spec=None, r=.17):
    for i, (x, y, z, k) in enumerate([(-.17, 0, .04, 1), (.16, -.01, .1, .92), (.02, .01, -.17, .95), (.01, .2, .01, .82)]):
        s.rock((x, y, z), r * k, surf, 3 + i * 7, .85)
        if spec:
            for j in range(3):
                a = i * 1.7 + j * 2.1
                s.rock((x + math.cos(a) * r * k * .74, y + .07 + .03 * j, z + math.sin(a) * r * k * .74), r * .36, spec, i + j, .9, 1)


def heap(s, surf, bowl='wood'):
    s.lathe((0, 0, 0), [(0, -.17), (.17, -.17), (.31, .02), (.33, .03), (.33, .055), (0, .055)], bowl, 28)
    s.lathe((0, .05, 0), [(.3, 0), (.24, .09), (.14, .17), (.05, .205), (0, .21)], surf, 26)


def bars(s, surf):
    for x, y, z, t in [(-.15, 0, 0, 0), (.15, 0, 0, 0), (0, .145, 0, 0)]:
        s.box((x, y, z), (.25, .14, .52), surf, .022, taper=.78)


def bottle(s, liquid, cap='x_husk', label='white'):
    s.lathe((0, 0, 0), [(0, -.3), (.15, -.3), (.17, -.27), (.17, .06), (.13, .16), (.062, .22), (.058, .33), (0, .33)], liquid, 26)
    s.cyl((0, .36, 0), .072, .08, cap, seg=18)
    s.lathe((0, 0, 0), [(.171, -.18), (.177, -.175), (.177, .0), (.171, .005)], label, 26)


def jar(s, inside, cap='wood'):
    s.lathe((0, 0, 0), [(0, -.24), (.2, -.24), (.23, -.2), (.23, .1), (.19, .16), (.19, .19), (0, .19)], inside, 28)
    s.cyl((0, .225, 0), .205, .09, cap, seg=26, bevel=.02)
    s.lathe((0, 0, 0), [(.231, -.12), (.237, -.115), (.237, .03), (.231, .035)], 'white', 28)


def tank(s, surf):
    s.lathe((0, 0, 0), [(0, -.32), (.14, -.32), (.17, -.28), (.17, .14), (.13, .23), (.05, .27), (0, .27)], surf, 26)
    s.cyl((0, .3, 0), .045, .09, 'brass', seg=14)
    s.torus((0, .36, 0), .075, .018, 'dark', 'y', 18, 6)
    s.lathe((0, 0, 0), [(.171, -.12), (.177, -.115), (.177, -.02), (.171, -.015)], 'white', 26)


def cup(s, drink, ice=False):
    s.lathe((0, 0, 0), [(0, -.24), (.15, -.24), (.2, .16), (.215, .17), (.215, .185), (.185, .185), (.18, .13), (0, .13)], 'white', 28)
    s.lathe((0, 0, 0), [(0, .135), (.182, .135), (0, .136)], drink, 26)
    s.lathe((0, 0, 0), [(.171, -.1), (.186, -.095), (.196, .02), (.183, .025)], drink, 26)
    if ice:
        for x, z, r in [(-.06, .04, .3), (.07, -.02, 1), (.0, -.09, .6)]:
            s.box((x, .17, z), (.11, .11, .11), 'ice', .02, (r, r * 2, .3))
        s.rod((.05, .0, .05), (.17, .44, .1), .017, 'red')


def bowl(s, soup):
    s.lathe((0, 0, 0), [(0, -.17), (.12, -.17), (.13, -.13), (.27, .03), (.31, .1), (.31, .12), (.28, .11), (.25, .07), (0, .07)], 'white', 30)
    s.lathe((0, 0, 0), [(0, .08), (.262, .08), (0, .081)], soup, 28)
    s.lathe((0, 0, 0), [(.281, .035), (.297, .07), (.302, .068), (.286, .03)], 'red', 30)


@good
def bamboo(s):
    for x, z, h in [(-.13, .05, .62), (.12, .08, .56), (.0, -.12, .7)]:
        s.cyl((x, 0, z), .085, h, 'bamboo', seg=16)
        for y in (-.16, .02, .2):
            s.torus((x, y, z), .086, .014, 'bamboo2', 'y', 16, 6)
        s.cyl((x, h / 2 + .001, z), .055, .012, 'cream', seg=14, bevel=0)
    s.torus((0, -.02, 0), .23, .022, 'red', 'y', 24, 6)


@good
def wood(s):
    for x, y in [(-.15, 0), (.15, 0), (0, .25)]:
        s.cyl((x, y, 0), .145, .58, 'wood2', 'z', 18, .02)
        s.cyl((x, y, .292), .115, .012, 'wood', 'z', 18, 0)
        s.torus((x, y, .299), .06, .008, 'wood2', 'z', 16, 5)


@good
def stone(s):
    lumps(s, 'stone2', None, .2)


@good
def ironore(s):
    lumps(s, 'stone2', 'ironore')


@good
def copperore(s):
    lumps(s, 'stone2', 'copperore')


@good
def sand(s):
    heap(s, 'sand')


@good
def latex(s):
    s.lathe((0, 0, 0), [(0, -.2), (.2, -.2), (.25, .12), (.27, .13), (.27, .15), (.235, .15), (.23, .1), (0, .1)], 'steel', 26)
    s.lathe((0, 0, 0), [(0, .11), (.232, .11), (0, .112)], 'x_latex', 26)
    s.torus((0, .14, 0), .25, .013, 'dark', 'x', 22, 6, .5)
    s.ball((.12, .13, .1), .05, 'x_latex', (1, .5, 1), 14)


@good
def sulfur(s):
    lumps(s, 'sulfur', None, .19)


@good
def limestone(s):
    lumps(s, 'lime', None, .2)


@good
def ice(s):
    s.box((-.12, 0, .06), (.3, .3, .3), 'ice', .035, (0, .3, 0))
    s.box((.18, -.03, -.06), (.24, .24, .24), 'ice', .03, (0, -.4, 0))
    s.box((-.02, .24, -.02), (.2, .2, .2), 'ice', .03, (.2, .8, .1))


@good
def seawater(s):
    s.lathe((0, 0, 0), [(0, -.24), (.19, -.24), (.26, .14), (.28, .15), (.28, .17), (.24, .17), (.235, .1), (0, .1)], 'wood', 26)
    for y, r in ((-.14, .213), (.06, .25)):
        s.torus((0, y, 0), r, .016, 'iron2', 'y', 26, 6)
    s.lathe((0, 0, 0), [(0, .115), (.24, .115), (0, .117)], 'x_seawater', 26)
    s.torus((0, .16, 0), .26, .014, 'iron2', 'x', 24, 6, .5)


@good
def soda(s):
    jar(s, 'x_soda', 'blue')


@good
def vinegar(s):
    bottle(s, 'x_vinegar')


@good
def sugar(s):
    for x, y, z, r in [(-.13, 0, .08, .1), (.14, 0, .05, -.2), (0, 0, -.16, .5), (.0, .2, .0, .35)]:
        s.box((x, y, z), (.2, .2, .2), 'x_salt', .028, (0, r, 0))


@good
def rice(s):
    heap(s, 'x_rice')


@good
def beans(s):
    s.lathe((0, 0, 0), [(0, -.17), (.17, -.17), (.31, .02), (.33, .03), (.33, .055), (0, .055)], 'wood', 28)
    for ring, n, r in ((0, 1, 0), (1, 6, .11), (2, 11, .215)):
        for i in range(n):
            a = i / n * math.tau + ring
            s.ball((math.cos(a) * r, .19 - ring * .055, math.sin(a) * r), .062, 'x_bean', (1.15, .9, .95), 10, (0, a, 0))


@good
def tea(s):
    for i in range(9):
        a = i * 2.4
        r = .06 + .025 * i
        s.blade((math.cos(a) * .03, -.14, math.sin(a) * .03), (math.cos(a) * r * 1.4, .3 - i * .045, math.sin(a) * r * 1.4), .05, .13, 'x_tea', .02)
    s.torus((0, -.09, 0), .05, .02, 'red', 'y', 14, 6)


@good
def chili(s):
    for x, z, t in [(-.12, 0, .5), (.05, .08, -.2), (.15, -.08, -.7)]:
        s.lathe((x, 0, z), [(0, -.3), (.025, -.24), (.06, -.05), (.075, .1), (.05, .17), (0, .18)], 'x_chili', 16, rot=(0, 0, t))
        s.rod((x - math.sin(t) * .17, math.cos(t) * .17, z), (x - math.sin(t) * .27, math.cos(t) * .28, z), .02, 'x_stem')


@good
def coconut(s):
    s.ball((-.07, .02, -.05), .25, 'x_husk', (1, .95, 1), 22)
    s.lathe((.17, -.1, .17), [(0, -.16), (.1, -.13), (.17, -.02), (.185, .05), (.15, .05), (.13, -.01), (0, -.06)], 'x_husk', 22, rot=(.5, 0, -.4))
    s.lathe((.17, -.1, .17), [(.165, .053), (.14, .054), (.115, -.0), (0, -.045)], 'white', 22, rot=(.5, 0, -.4))


@good
def charcoal(s):
    lumps(s, 'x_charcoal', None, .19)


@good
def iron(s):
    bars(s, 'steel')


@good
def copper(s):
    bars(s, 'copper')


@good
def glass(s):
    for i, x in enumerate((-.13, .0, .13)):
        s.box((x, 0, 0), (.035, .56, .5), 'glass', .01, (0, 0, .16))
    s.box((0, -.3, 0), (.5, .06, .3), 'wood', .015)


@good
def rubber(s):
    for y in (-.13, 0, .13):
        s.torus((0, y, 0), .2, .075, 'rubber', 'y', 26, 10)


@good
def salt(s):
    heap(s, 'x_salt', 'blue')


@good
def silicon(s):
    for y, r in ((-.06, .3), (.0, .28), (.06, .26)):
        s.cyl((0, y, 0), r, .035, 'x_silicon', seg=34)
    for i in range(-2, 3):
        s.box((i * .085, .081, 0), (.008, .008, .4), 'x_cold', 0)
        s.box((0, .081, i * .085), (.4, .008, .008), 'x_cold', 0)


@good
def chip(s):
    s.box((0, 0, 0), (.6, .05, .6), 'pcb', .015)
    s.box((0, .06, 0), (.3, .08, .3), 'chip', .015)
    for i in range(-2, 3):
        for a, b in ((i * .055, .19), (i * .055, -.19)):
            s.box((a, .035, b), (.025, .02, .1), 'brass', .004)
            s.box((b, .035, a), (.1, .02, .025), 'brass', .004)
    s.cyl((.22, .06, .22), .04, .08, 'red', seg=12)
    s.cyl((-.22, .05, -.22), .035, .06, 'yellow', seg=12)


@good
def quicklime(s):
    heap(s, 'x_quicklime', 'stone2')


def pouch(s, surf, mark):
    s.box((0, 0, 0), (.46, .56, .17), surf, .07)
    s.box((0, .27, 0), (.44, .06, .05), 'white', .015)
    s.box((0, -.27, 0), (.44, .06, .05), 'white', .015)
    s.cyl((0, 0, .09), .125, .02, 'white', 'z', 22, .006)
    if mark == 'hot':
        s.lathe((0, -.02, .1), [(0, -.07), (.055, -.03), (.045, .02), (0, .11)], surf, 14)
    else:
        for k in range(3):
            s.box((0, 0, .105), (.19, .028, .02), surf, .005, (0, 0, k * math.pi / 3))


@good
def heatpack(s):
    pouch(s, 'x_heat', 'hot')


@good
def coldpack(s):
    pouch(s, 'x_cold', 'cold')


@good
def co2(s):
    tank(s, 'x_gasgreen')


@good
def hydrogen(s):
    tank(s, 'x_gasred')


@good
def helium(s):
    tank(s, 'x_gaspurple')


@good
def spark(s):
    s.lathe((0, 0, 0), [(0, -.22), (.17, -.22), (.17, .1), (0, .1)], 'red', 24)
    for y in (-.16, .04):
        s.torus((0, y, 0), .172, .016, 'yellow', 'y', 24, 6)
    s.lathe((0, .1, 0), [(.15, 0), (.09, .08), (0, .1)], 'x_gaspurple', 20)
    for i, c in enumerate(('yellow', 'cyan', 'pink', 'green', 'yellow', 'pink')):
        a = i / 6 * math.tau
        s.ball((math.cos(a) * .15, .24 + .05 * (i % 2), math.sin(a) * .15), .035, c, seg=10)


@good
def candy(s):
    s.prism([(math.cos(i / 6 * math.tau) * .3, math.sin(i / 6 * math.tau) * .3) for i in range(6)], -.06, .06, 'x_candy', .025)
    for q in range(-1, 2):
        for r in range(-1, 2):
            if abs(q + r) <= 1:
                s.cyl((q * .15 + r * .075, r * .13, .064), .052, .02, 'x_vinegar', 'z', 6, .006)


@good
def water(s):
    bottle(s, 'x_water', 'blue')


@good
def riceball(s):
    s.prism([(-.28, -.22), (.28, -.22), (.31, -.17), (.05, .28), (-.05, .28), (-.31, -.17)], -.1, .1, 'x_rice', .05)
    s.box((0, -.14, 0), (.2, .22, .215), 'x_nori', .012)


@good
def egg(s):
    s.lathe((0, 0, 0), [(.23 * math.sin(math.pi * i / 16) * (1 - .18 * (i / 16 - .4)), -.3 + .6 * (1 - math.cos(math.pi * i / 16)) / 2) for i in range(17)], 'egg', 26, 0, (0, 0, -.28))


@good
def friedrice(s):
    bowl(s, 'x_rice')
    for i in range(26):
        a = i * 2.4
        r = .045 * math.sqrt(i)
        s.ball((math.cos(a) * r, .105 + (.05 - r * .18), math.sin(a) * r), .028, ('x_rice', 'yellow', 'x_rice', 'green', 'x_candy')[i % 5], (1.3, .8, .9), 8)
    s.ball((0, .16, 0), .1, 'white', (1.15, .22, 1), 16)
    s.ball((0, .18, 0), .046, 'foam', (1, .6, 1), 14)


@good
def stew(s):
    bowl(s, 'x_vinegar')
    for i in range(8):
        a = i * 2.4
        s.ball((math.cos(a) * .024 * (i + 1), .1, math.sin(a) * .024 * (i + 1)), .042, 'x_bean', (1.1, .7, 1), 10)


@good
def hottea(s):
    cup(s, 'x_teacup')
    s.torus((.21, -.02, 0), .085, .024, 'white', 'z', 18, 8)


@good
def icetea(s):
    cup(s, 'x_icetea', True)


@good
def pop(s):
    bottle(s, 'x_pop', 'red', 'yellow')


@good
def noodles(s):
    bowl(s, 'x_broth')
    for i in range(5):
        s.torus((.02 * (i % 3) - .02, .085 + i * .008, .02 * (i % 2)), .06 + .035 * i, .016, 'yellow', 'y', 22, 6)
    s.ball((.1, .12, .09), .075, 'white', (1, .55, 1), 16)
    s.ball((.1, .15, .09), .036, 'x_candy', (1, .7, 1), 12)
    for z in (-.05, .0):
        s.rod((-.3, .3, z - .1), (.1, .1, z), .013, 'x_chop')


@good
def oil(s):
    bottle(s, 'x_oil', 'green')


@good
def lye(s):
    jar(s, 'x_lye', 'red')


@good
def soap(s):
    s.box((0, -.05, 0), (.52, .19, .34), 'x_soap', .06)
    s.box((0, .05, 0), (.3, .02, .16), 'white', .01)
    for x, y, z, r in [(.2, .12, .05, .07), (.12, .17, -.08, .05), (.27, .1, -.08, .045), (-.2, .09, .1, .04)]:
        s.ball((x, y, z), r, 'glass', seg=14)


@good
def glue(s):
    s.lathe((0, 0, 0), [(0, -.22), (.2, -.22), (.23, .1), (.25, .11), (.25, .13), (.21, .13), (.205, .08), (0, .08)], 'copper', 24)
    s.lathe((0, 0, 0), [(0, .09), (.208, .09), (0, .092)], 'x_glue', 24)
    s.rod((.0, .05, .0), (.2, .46, -.08), .024, 'wood')
    s.ball((-.18, .05, .17), .05, 'x_glue', (1, 1.5, .8), 12)


@good
def slag(s):
    lumps(s, 'x_slag', None, .19)
