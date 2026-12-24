"""Things that stand about in the town: crates, barrels, benches, tables, carts, pots. t_* are the things, d_cart* what each cart sells."""
import math
import random

from mathutils import Vector

import wares
from dress import greens
from wares import bowl, flower, leaf

PI = math.pi
YARD = {}


def model(fn):
    YARD[fn.__name__] = fn
    return fn


def nail(s, at, r=.011, axis='z'):
    s.cyl(at, r, .008, 'iron2', axis, 6, 0)


def slatted(s, w, h, d, n, surf='wood', gap=.02, core='dark'):
    """A box of boards, its middle at the origin: dark shows between them, nails hold them to four posts."""
    s.box((0, 0, 0), (w - .06, h - .04, d - .06), core, 0)
    t = h / n
    for i in range(n):
        y = -h / 2 + (i + .5) * t
        for k in (-1, 1):
            s.box((0, y, k * (d / 2 - .015)), (w, t - gap, .03), surf if (i + k) % 3 else 'wood2', .007)
            s.box((k * (w / 2 - .015), y, 0), (.03, t - gap, d - .062), surf if (i * 2 + k) % 3 else 'cane', .007)
            for e in (-1, 1):
                nail(s, (e * (w / 2 - .05), y, k * (d / 2 + .002)))
                nail(s, (k * (w / 2 + .002), y, e * (d / 2 - .06)), axis='x')


@model
def t_crates(s):
    rnd = random.Random(2)
    for no, (x, y, z, r) in enumerate(((-.45, .3, 0, .1), (.35, .3, .1, -.15), (-.05, .89, .05, .3))):
        with s.place((x, y, z), (0, r, 0)):
            slatted(s, .58, .56, .58, 4)
            for a in (-1, 1):
                for b in (-1, 1):
                    s.box((a * .278, 0, b * .278), (.07, .59, .07), 'wood2', .01)
            for k in (-1, 1):
                # A board across each side keeps the crate square.
                s.box((0, 0, k * .304), (.045, .66, .02), 'cane', .005, (0, 0, k * .78))
            if no < 2:
                s.box((.02, .06, .317), (.3, .15, .006), 'cream', .002, (0, 0, .03))
                s.text((.02, .085, .3215), 'PHỐ ĐẬU', .045, 'ink', (0, 0, .03), .26)
                s.text((.02, .025, .3215), ('NHẸ TAY', 'HÀNG KHÔ')[no], .032, 'inkred', (0, 0, .03), .24)
                s.box((0, .292, 0), (.6, .02, .6), 'wood2', .006)
                for i in range(4):
                    s.box((-.218 + i * .146, .305, 0), (.136, .022, .6), 'wood' if i % 2 else 'cane', .006)
            else:
                # The one on top is open: cabbages and carrots on straw.
                s.box((0, .2, 0), (.5, .02, .5), 'thatch', 0)
                for i in range(40):
                    a = rnd.uniform(0, 6)
                    p = Vector((rnd.uniform(-.24, .24), .23 + rnd.uniform(0, .05), rnd.uniform(-.24, .24)))
                    s.rod(p, p + Vector((math.cos(a) * .12, rnd.uniform(-.02, .05), math.sin(a) * .12)), .005, 'thatch', 3)
                for px, pz in ((-.13, .1), (.12, .13), (-.02, -.12)):
                    s.ball((px, .29, pz), .095, 'culm2', seg=10)
                    for i in range(9):
                        a = i * 2.4
                        leaf(s, (px + math.cos(a) * .05, .24 + i * .006, pz + math.sin(a) * .05), (math.cos(a) * .7, 1, math.sin(a) * .7), .17, .13, 'culm' if i % 2 else 'leaf2', (math.cos(a), .2, math.sin(a)))
                for i in range(5):
                    with s.place((.17, .3 + .01 * i, -.16 + i * .045), (0, .2 * (i % 3), -.25)):
                        s.cyl((0, 0, 0), .022, .19, 'orange', 'x', 8, .003, .007)
                        for k in range(3):
                            leaf(s, (-.095, 0, 0), (-1, .3 * k, .3 * (k - 1)), .1, .022, 'leaf2')


@model
def t_bench(s):
    s.box((0, .455, 0), (1.8, .1, .55), 'stone', .03)
    s.box((0, .385, 0), (1.62, .06, .43), 'stone2', .015)
    for x in (-.62, .62):
        s.prism([(x - .1, 0), (x + .1, 0), (x + .12, .06), (x + .07, .12), (x + .06, .24), (x + .13, .36), (x - .13, .36), (x - .06, .24), (x - .07, .12), (x - .12, .06)], -.2, .2, 'stone2', .012)
        s.torus((x, .2, .2), .045, .014, 'stone', 'z', 14, 5)
    # Whoever gave it is written along its edge.
    s.text((0, .455, .2765), 'ĐẬU ĐỎ KÍNH TẶNG', .055, 'ink')
    # Somebody left a book and a cushion.
    s.box((-.6, .53, .02), (.42, .07, .4), 'silkred', .028, (0, .08, 0))
    for a in (-1, 1):
        for b in (-1, 1):
            s.ball((-.6 + a * .2, .53, .02 + b * .19), .022, 'gold', seg=6)
    s.box((.42, .522, .06), (.2, .03, .15), 'silkblue', .006, (0, .5, 0))
    s.box((.42, .522, .062), (.19, .018, .152), 'garlic', 0, (0, .5, 0))


@model
def t_fence(s):
    for x in (-1, 0, 1):
        s.cyl((x, .45, 0), .055, 1.0, 'wood2', 'y', 12, .02)
        s.lathe((x, .94, 0), [(.07, 0), (.075, .025), (.05, .06), (.02, .09), (0, .1)], 'wood', 10)
        s.lathe((x, 0, 0), [(.12, 0), (.11, .05), (.06, .09), (0, .09)], 'stone', 8)
    for y in (.38, .7):
        s.rod((-1.02, y, 0), (1.02, y, 0), .032, 'bamboo', 10)
        for i in range(5):
            s.torus((-.8 + i * .4, y, 0), .032, .007, 'bamboo2', 'x', 10, 4)
        for x in (-1, 0, 1):
            for k in range(3):
                s.torus((x + (k - 1) * .016, y, 0), .06, .009, 'rope', 'y', 12, 4, 1, (.25 * (k - 1), 0, .5))
    for i in range(9):
        x = -.88 + i * .22
        if abs(x) > .1:
            s.cyl((x, .46, .0), .017, .74, 'bamboo', 'y', 7, .004)


@model
def t_planter(s):
    rnd = random.Random(7)
    with s.place((0, .22, 0)):
        slatted(s, 1.5, .4, .5, 3, core='wood2')
    for x in (-.72, .72):
        for z in (-.22, .22):
            s.box((x, .23, z), (.09, .48, .09), 'wood2', .014)
            s.box((x, .02, z), (.12, .05, .12), 'stone2', .01)
    for z in (-.25, .25):
        s.box((0, .425, z), (1.58, .045, .08), 'wood2', .012)
    for x in (-.75, .75):
        s.box((x, .425, 0), (.08, .045, .54), 'wood2', .012)
    s.box((0, .4, 0), (1.42, .04, .44), 'pepper', 0)
    for i, (x, z, r) in enumerate(((-.5, .02, .21), (-.12, -.03, .25), (.3, .02, .23), (.58, -.02, .18))):
        s.leafy((x, .5, z), r, 'leaf', 'leaf2', i * 1.7, .8, 100, .26)
    greens(s, 0, .46, .1, 1.36, rnd)
    for i in range(16):
        x = -.64 + i * .085
        flower(s, (x, .64 + .07 * math.sin(i * 2.3), .05 + .13 * math.cos(i * 1.9)), (rnd.uniform(-.3, .3), 1, .5), ('rose', 'daisy', 'lily', 'iris')[i % 4], .06, rnd)


@model
def t_barrel(s):
    # Staves with grooves between them.
    prof = [(.25, 0), (.292, .16), (.31, .36), (.292, .56), (.25, .72), (.215, .72), (.215, .62), (0, .62)]
    s.lathe((0, 0, 0), prof[:6], 'wood', 36, .022)
    s.lathe((0, 0, 0), [(.218, .72), (.214, .6)], 'wood2', 24)
    s.cyl((0, .62, 0), .216, .01, 'water', 'y', 24, 0)
    for y, r in ((.1, .284), (.25, .306), (.47, .306), (.62, .28)):
        s.lathe((0, y - .02, 0), [(r - .012, 0), (r + .006, .0), (r + .006, .04), (r - .012, .04)], 'iron2', 28)
        for a in (.4, .55):
            s.ball((math.cos(a) * (r + .007), y, math.sin(a) * (r + .007)), .009, 'iron', seg=5)
    # A leaf floats on the rain water; a ladle hangs over the rim.
    leaf(s, (.02, .632, .05), (1, 0, .4), .09, .05, 'mango')
    s.rod((-.1, .68, -.05), (-.33, .8, -.12), .01, 'bamboo', 6)
    s.lathe((-.07, .63, -.04), [(0, 0), (.04, .005), (.05, .05), (.045, .05), (0, .012)], 'cane', 12)


def cup(s, x, y, z, surf='glaze'):
    bowl(s, (x, y, z), .045, .055, surf, 'glazeblue', 12)
    s.cyl((x, y + .04, z), .036, .006, 'turmeric', 'y', 10, 0)


@model
def t_table(s):
    s.cyl((0, .4, 0), .06, .75, 'wood2', 'y', 12, .01)
    for i in range(4):
        a = i * PI / 2 + .4
        s.limb([(math.cos(a) * .05, .7, math.sin(a) * .05), (math.cos(a) * .2, .72, math.sin(a) * .2), (math.cos(a) * .4, .765, math.sin(a) * .4)], .03, .02, 'wood2', 6, 2, 0)
    # The top is made of boards held by a hoop.
    for i in range(7):
        x = -.522 + i * .174
        l = 2 * math.sqrt(max(.01, .605 ** 2 - (abs(x) + .084) ** 2))
        s.box((x, .815, 0), (.168, .035, l * .985), 'wood' if i % 2 else 'cane', .006)
    s.lathe((0, .775, 0), [(.6, 0), (.63, .01), (.63, .055), (.6, .062)], 'wood2', 36)
    s.cyl((0, .785, 0), .6, .02, 'wood2', 'y', 32, 0)
    s.cyl((0, .03, 0), .3, .06, 'stone2', 'y', 20, .02)
    s.lathe((0, .06, 0), [(.2, 0), (.14, .06), (.08, .1)], 'iron2', 16)
    s.cyl((0, 1.65, 0), .03, 1.7, 'bamboo', 'y', 10, .005)
    s.torus((0, .85, 0), .045, .015, 'brass', 'y', 14, 6)
    for i in range(3):
        a = i / 3 * math.tau + .5
        with s.place((math.cos(a) * 1.0, 0, math.sin(a) * 1.0), (0, i * 1.3, 0)):
            # Stools cut from a trunk, bark and all.
            s.lathe((0, 0, 0), [(.2, 0), (.175, .12), (.162, .3), (.17, .45), (0, .45)], 'wood2', 22, .035)
            s.torus((0, .2, 0), .172, .012, 'rope', 'y', 18, 5)
            s.lathe((0, .45, 0), [(.17, 0), (.195, .015), (.2, .04), (.17, .07), (.03, .078), (0, .07)], 'silkred', 20)
            s.torus((0, .487, 0), .197, .008, 'gold', 'y', 20, 5)
            s.ball((0, .522, 0), .018, 'gold', seg=7)
            for k in range(4):
                b = k * PI / 2
                s.lathe((math.cos(b) * .2, .39, math.sin(b) * .2), [(.016, 0), (.01, .05), (0, .09)], 'gold', 6)
    # Tea for whoever sits down, and seeds to nibble.
    wares.teapot(s, -.25, .833, .2, .085, 'glazebrown', 'brass', 2.4)
    for x, z in ((.3, .12), (-.02, .36), (-.4, -.1)):
        cup(s, x, .833, z)
    s.lathe((.12, .833, -.32), [(0, 0), (.07, 0), (.13, .022), (.12, .022), (0, .008)], 'glaze', 18)
    s.torus((.12, .855, -.32), .125, .004, 'glazeblue', 'y', 18, 4)
    for i in range(34):
        a, q = i * 2.4, .017 * math.sqrt(i)
        s.ball((.12 + math.cos(a) * q, .85 - q * .06, -.32 + math.sin(a) * q), .011, 'pepper' if i % 4 else 'garlic', (1.3, .4, .8), 5, (0, i, 0))
    s.box((-.2, .836, -.36), (.24, .006, .17), 'garlic', 0, (0, .5, 0))
    with s.place((-.2, .8395, -.36), (-PI / 2, 0, .5)):
        s.text((0, .055, 0), 'TIN PHỐ', .03, 'ink')
        for i in range(4):
            s.box((-.05 if i % 2 else .05, .02 - (i // 2) * .035, 0), (.085, .02, .001), 'stone2', 0)


def wheel(s, x, y, z, r):
    s.torus((x, y, z), r, .038, 'wood2', 'z', 30, 8)
    s.torus((x, y, z), r + .036, .012, 'iron2', 'z', 30, 5)
    s.cyl((x, y, z), .075, .13, 'wood2', 'z', 14, .012)
    s.cyl((x, y, z), .04, .16, 'iron2', 'z', 12, .006)
    for i in range(12):
        a = i * PI / 6
        s.rod((x + math.cos(a) * .07, y + math.sin(a) * .07, z), (x + math.cos(a) * r, y + math.sin(a) * r, z), .015, 'wood', 6)


@model
def t_cart(s):
    with s.place((0, .78, 0)):
        slatted(s, 1.9, .7, 1.0, 4, core='wood2')
    s.box((0, 1.16, 0), (2.05, .07, 1.15), 'wood2', .02)
    s.box((0, .8, .512), (1.72, .5, .03), 'paint', .01)
    for k in (-1, 1):
        s.box((0, .8 + k * .25, .53), (1.76, .035, .02), 'cream', .005)
        s.box((k * .87, .8, .53), (.035, .52, .02), 'cream', .005)
        wares.flat(s, (k * .62, .8, .532), .09, 'cream')
    for x in (-.93, .93):
        for z in (-.48, .48):
            s.box((x, .78, z), (.08, .76, .08), 'wood2', .012)
    for z in (-.58, .58):
        wheel(s, .45, .42, z, .36)
    s.rod((.45, .42, -.6), (.45, .42, .6), .03, 'iron2', 8)
    for z in (-.35, .35):
        s.limb([(-.95, .9, z), (-1.3, .93, z), (-1.6, 1.02, z)], .038, .03, 'wood2', 8, 3, .02)
        s.cyl((-1.55, 1.0, z), .04, .14, 'silkred', 'x', 10, .01, None, (0, 0, -.2))
    s.box((-.75, .3, 0), (.09, .6, .7), 'wood2', .02)
    s.box((-.75, .03, 0), (.16, .06, .8), 'wood2', .015)
    for x in (-.85, .85):
        for z in (-.45, .45):
            s.cyl((x, 1.75, z), .03, 1.2, 'bamboo', 'y', 10, .005)
            for y in (1.4, 1.75, 2.1):
                s.torus((x, y, z), .03, .007, 'bamboo2', 'y', 10, 4)
            s.torus((x, 2.3, z), .034, .012, 'rope', 'y', 10, 5)
    for i in range(6):
        x = -.8 + i * .32
        c = 'cloth' if i % 2 else 'white'
        s.box((x, 2.42, 0), (.322, .035, 1.4), c, .008)
        for z in (-1, 1):
            s.prism([(x - .161, 2.43), (x - .161, 2.32), *((x - math.cos(j * PI / 8) * .161, 2.32 - math.sin(j * PI / 8) * .15) for j in range(1, 8)), (x + .161, 2.32), (x + .161, 2.43)], z * .7 - .013, z * .7 + .013, c, .005)
    # A bell on the corner tells that it comes.
    s.lathe((-.98, 2.02, .45), [(.055, 0), (.05, .02), (.035, .07), (.02, .1), (0, .105)], 'brass', 14)
    s.ball((-.98, 2.01, .45), .014, 'dark', seg=6)
    s.rod((-.98, 2.12, .45), (-.98, 2.4, .45), .005, 'dark', 4)


def cart(no, name, lacquer):
    def wrap(fn):
        def draw(s):
            s.by = ('t_cart',)
            fn(s, random.Random(no))
            s.box((0, 2.62, .69), (1.3, .34, .04), 'wood2', .012, (.08, 0, 0))
            s.box((0, 2.62, .702), (1.22, .26, .035), lacquer, .006, (.08, 0, 0))
            s.text((0, 2.62, .7235), name, .15, 'letters', (.08, 0, 0), 1.06)
            for x in (-.5, .5):
                s.rod((x, 2.43, .66), (x, 2.76, .68), .016, 'bamboo', 6)
        YARD[f'd_cart{no}'] = draw
        return draw
    return wrap


Y = 1.196


def glass(s, x, z, layers, h=.17, r=.045):
    """A glass whose drink lies in layers of colour."""
    y = Y
    for i, c in enumerate(layers):
        t = h / len(layers)
        s.cyl((x, y + t * (i + .5), z), r * (.86 + .14 * (i + 1) / len(layers)), t, c, 'y', 12, 0)
    s.torus((x, y + h + .008, z), r, .004, 'glass', 'y', 12, 4)


@cart(0, 'CHÈ BA MÀU', 'lacquer')
def sweet(s, rnd):
    for i in range(6):
        x = -.72 + i * .13
        glass(s, x, .34 + .05 * (i % 2), (('silkred', 'banana', 'culm', 'snow'), ('purple', 'garlic', 'silkpink', 'snow'))[i % 2])
        s.rod((x + .01, Y + .1, .34 + .05 * (i % 2)), (x + .05, Y + .3, .33 + .05 * (i % 2)), .007, 'silkpink' if i % 2 else 'silkblue', 5)
        s.ball((x, Y + .185, .34 + .05 * (i % 2)), .02, 'chilli', seg=7)
    # Pans with beans, jelly and lotus seeds under a sheet of glass.
    for i, (c, d) in enumerate((('silkred', 'chilli'), ('culm', 'leaf2'), ('garlic', 'cream'), ('pepper', 'purple'), ('banana', 'mango'))):
        x = -.72 + i * .36
        s.lathe((x, Y, -.12), [(0, 0), (.15, 0), (.165, .1), (.175, .1), (.17, .115), (.155, .1), (0, .085)], 'steel', 20)
        for k in range(24):
            a, q = k * 2.4, .028 * math.sqrt(k)
            s.ball((x + math.cos(a) * q, Y + .1, -.12 + math.sin(a) * q), .022, c if k % 3 else d, (1, .7, 1), 6)
        s.rod((x + .08, Y + .11, -.12), (x + .14, Y + .26, -.24), .006, 'steel', 5)
    s.box((.62, Y + .13, .32), (.36, .26, .26), 'silkblue', .03)
    s.box((.62, Y + .27, .32), (.38, .03, .28), 'white', .01)
    s.text((.62, Y + .13, .4525), 'ĐÁ BÀO', .06, 'white')


@cart(1, 'BÁNH MÌ', 'lacquer2')
def bread(s, rnd):
    # Loaves lie in a case of glass, more in a basket.
    def loaf(p, a, l=.24):
        with s.place(p, (0, a, 0)):
            s.ball((0, 0, 0), .05, 'cane', (l / .1, .82, 1), 12)
            for k in range(4):
                s.ball(((k - 1.5) * l * .2, .032, 0), .02, 'garlic', (.55, .5, 1.5), 6, (0, .5, 0))
    for a in (-1, 1):
        for b in (-1, 1):
            s.box((-.3 + a * .55, Y + .24, b * .24), (.024, .48, .024), 'wood2', .004)
    for y in (.02, .24, .48):
        s.box((-.3, Y + y, 0), (1.12, .02, .5), 'wood' if y else 'wood2', .004)
    for k, y in enumerate((.075, .295)):
        for i in range(7):
            loaf((-.74 + i * .147, Y + y, .0), PI / 2 - .1 * (i % 3), .3)
        for i in range(6):
            loaf((-.67 + i * .147, Y + y + .07, .02), PI / 2 + .08 * (i % 2), .3)
    s.text((-.3, Y + .45, .2575), 'NÓNG GIÒN', .05, 'chilli')
    wares.basket(s, (.6, Y, .26), .24, .14)
    for i in range(8):
        loaf((.6 + math.cos(i * 2.4) * .08, Y + .13 + i * .014, .26 + math.sin(i * 2.4) * .08), i * 1.1, .28)
    # What goes into them.
    for i, c in enumerate(('chilli', 'glazebrown', 'garlic')):
        x = .42 + i * .16
        s.lathe((x, Y, -.24), [(0, 0), (.05, 0), (.055, .02), (.055, .12), (.045, .14), (0, .14)], c, 12)
        s.cyl((x, Y + .15, -.24), .05, .025, 'wood', 'y', 12, .005)
    s.lathe((.85, Y, .0), [(0, 0), (.09, 0), (.1, .07), (0, .06)], 'steel', 14)
    for i in range(16):
        leaf(s, (.85 + math.cos(i * 2.4) * .04, Y + .07, math.sin(i * 2.4) * .04), (math.cos(i * 2.4), .9, math.sin(i * 2.4)), .08, .04, 'leaf2' if i % 2 else 'leaf')


@cart(2, 'TRÀ ĐÁ', 'lacquer')
def tea(s, rnd):
    for x, c in ((-.62, 'glazebrown'), (-.1, 'copper')):
        s.lathe((x, Y, -.08), [(0, 0), (.2, 0), (.235, .1), (.235, .34), (.2, .4), (.1, .42), (0, .42)], c, 22)
        for k in (.12, .33):
            s.torus((x, Y + k, -.08), .237, .01, 'brass', 'y', 22, 5)
        s.ball((x, Y + .44, -.08), .03, 'brass', seg=9)
        s.rod((x, Y + .09, .15), (x, Y + .09, .24), .014, 'brass', 7)
        s.box((x, Y + .125, .215), (.05, .012, .014), 'brass', .003)
        s.lathe((x, Y, .3), [(0, 0), (.055, 0), (.065, .012), (0, .008)], 'glaze', 12)
    for i in range(8):
        glass(s, .22 + (i % 4) * .115, .3 + (i // 4) * .13, ('turmeric', 'orange', 'ice'), .13, .042)
    s.box((.55, Y + .12, -.2), (.5, .24, .34), 'snow', .02)
    s.box((.55, Y + .12, -.2), (.52, .05, .36), 'silkblue', .01)
    for i in range(26):
        s.box((.55 + rnd.uniform(-.2, .2), Y + .255 + rnd.uniform(0, .02), -.2 + rnd.uniform(-.13, .13)), (.05, .05, .05), 'ice', 0, [rnd.uniform(0, 3) for _ in range(3)])
    # Lemons, and peanut sweets in a jar.
    for i in range(5):
        s.ball((-.36 + (i % 3) * .07, Y + .035 + (.05 if i > 2 else 0), .42 - .04 * (i // 3)), .035, 'banana' if i % 2 else 'culm', (1.15, 1, 1), 9)


@cart(3, 'KẸO BÔNG', 'lacquer2')
def candy(s, rnd):
    # The pan it is spun in.
    s.lathe((-.42, Y, 0), [(0, 0), (.2, 0), (.24, .05), (.36, .12), (.38, .2), (.36, .2), (.33, .13), (.0, .1)], 'steel', 28)
    s.cyl((-.42, Y + .14, 0), .06, .09, 'brass', 'y', 14, .01)
    for i in range(3):
        s.torus((-.42, Y + .17 + i * .012, 0), .2 + i * .03, .02, 'silkpink', 'y', 24, 6, .8, (0, i * 2, .04))
    # Clouds of sugar on sticks stand in a rack.
    s.box((.52, Y + .06, .14), (.8, .12, .24), 'wood', .012)
    for i in range(5):
        x, c = .2 + i * .16, ('silkpink', 'snow', 'silkblue', 'banana', 'silkpink')[i]
        y = Y + .42 + .07 * (i % 2)
        s.rod((x, Y + .1, .14), (x, y, .14), .008, 'bamboo', 5)
        for k in range(7):
            a = k * 2.4
            q = .055 if k else 0
            s.ball((x + math.cos(a) * q, y + (k % 3) * .035, .14 + math.sin(a) * q), .075 - .004 * k, c, seg=9)
    # Sugar men and boiled sweets.
    for i in range(6):
        x = -.86 + i * .12
        s.rod((x, Y, .46), (x, Y + .16, .46), .005, 'bamboo', 4)
        s.cyl((x, Y + .2, .46), .05, .014, ('chilli', 'mango', 'culm', 'silkpink', 'silkblue', 'orange')[i], 'z', 14, .003)
        s.torus((x, Y + .2, .468), .028, .005, 'white', 'z', 12, 4, .8)
    for i, c in enumerate(('chilli', 'banana', 'culm')):
        x = .3 + i * .2
        s.lathe((x, Y, -.3), [(0, 0), (.065, 0), (.075, .02), (.075, .14), (.06, .17), (0, .17)], c, 14)
        s.lathe((x, Y + .17, -.3), [(.07, 0), (.065, .03), (.02, .045), (.02, .07), (0, .075)], 'glaze', 12)


@model
def t_kumquat(s):
    """A kumquat tree in a glazed pot, as they stand by every door before Tết."""
    rnd = random.Random(5)
    s.lathe((0, 0, 0), [(0, 0), (.2, 0), (.215, .03), (.24, .05), (.33, .3), (.34, .39), (.38, .41), (.385, .47), (.3, .47), (.28, .42)], 'blue', 30)
    for y, r in ((.07, .252), (.34, .337), (.44, .386)):
        s.torus((0, y, 0), r, .008, 'white', 'y', 30, 4)
    # Clouds and flowers in white glaze go round it.
    for i in range(6):
        a = i * PI / 3
        with s.place((math.cos(a) * .294, .2, math.sin(a) * .294), (0, PI / 2 - a, 0)):
            with s.place((0, 0, .004), (.36, 0, 0)):
                wares.flat(s, (0, 0, 0), .055, 'white')
    s.cyl((0, .425, 0), .29, .02, 'pepper', 'y', 20, 0)
    for i in range(12):
        a, q = i * 2.4, .07 * math.sqrt(i)
        s.ball((math.cos(a) * q, .436, math.sin(a) * q), .03, 'moss' if i % 3 else 'stone', (1.2, .5, 1), 6)
    s.limb([(0, .4, 0), (.03, .56, .01), (-.01, .7, 0), (.02, .85, 0)], .04, .03, 'wood2', 8, 3, .06)
    for i in range(6):
        a = i * 1.05
        s.limb([(.0, .64 + .02 * i, 0), (math.cos(a) * .12, .8, math.sin(a) * .12), (math.cos(a) * .26, .92 + .05 * (i % 3), math.sin(a) * .26)], .018, .008, 'wood2', 5, 2, 0)
    s.leafy((0, 1.04, 0), .36, 'leaf', 'leaf2', 3, 1.2, 560, .23, under=True)
    for i in range(34):
        y = 1 - 2 * (i + .5) / 34
        a = i * 2.399963 + rnd.uniform(-.2, .2)
        r = math.sqrt(1 - y * y)
        p = Vector((math.cos(a) * r * .385, 1.03 + y * .44, math.sin(a) * r * .385))
        q = rnd.uniform(.032, .043)
        s.ball(p, q, 'orange' if i % 7 else 'culm', (1, 1.12, 1), 9)
        s.cyl((p.x, p.y + q * 1.1, p.z), .006, .016, 'leafdeep', 'y', 5, 0)
    # Red envelopes with a gold coin for luck.
    for i in range(5):
        a = i * 1.26 + .4
        with s.place((math.cos(a) * .4, .78 + (i % 3) * .14, math.sin(a) * .4), (0, PI / 2 - a, .12 * (-1) ** i)):
            s.box((0, 0, 0), (.075, .12, .006), 'chilli', .001)
            s.cyl((0, .01, .005), .02, .004, 'gold', 'z', 12, 0)
            s.box((0, .045, .004), (.075, .008, .003), 'gold', 0)
            s.rod((0, .06, 0), (0, .12, -.02), .003, 'gold', 4)
