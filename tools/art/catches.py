"""What a catch turns into: the small goods that lie on a counter, the pictures in the bag, and the scenes in the book of discoveries."""
import math
import random

from mathutils import Euler, Vector

import finds
from fishes import FISHES, dye, hue, mix
from fittings import around
from goods import GOODS, bottle, bowl
from kit import SURF
from tackle import TACKLE

PI, TAU = math.pi, math.tau
CATCHES = {}
finds.ALL.update({**FISHES, **TACKLE})
SURF.update({
    'x_fat': ('fff0e6', .42, 0, .04, 0), 'x_leafbright': ('4f9b46', .5, 0, 0, 0), 'x_leafrib': ('a9d07c', .5, 0, 0, 0), 'x_sour': ('e07a3a', .14, 0, 0, 0), 'x_tomato': ('e5412f', .3, 0, 0, 0), 'x_pine': ('ffd34a', .45, 0, 0, 0),
    'x_nuocmam': ('9a4a1c', .12, 0, .05, 0), 'x_herb': ('3f9447', .6, 0, 0, 0), 'x_ring': ('fff6f0', .3, 0, .03, 0), 'x_okra': ('7fb65a', .5, 0, 0, 0),
})


def model(fn):
    CATCHES[fn.__name__] = fn
    return fn


def good(fn):
    GOODS['m_' + fn.__name__.rstrip('_')] = fn
    return fn


def find(fn):
    finds.FINDS['j_' + fn.__name__] = fn
    return fn


def fish(s, what, at, k, rot, light=0.0, cook=None):
    """One of the fishes, `k` metres long. `light`: no detail smaller than that. `cook(place)` changes its colour, place as on the fish itself."""
    was, s.speck = s.speck, max(s.speck, light)
    n = len(s.bm.verts)
    with s.place(at, rot, k):
        {**FISHES, **TACKLE}[what](s)
        if cook:
            s.bm.verts.ensure_lookup_table()
            for v in s.bm.verts[n:]:
                c = cook(v.co)
                v[s.dyes] = Vector([(1 + d) * q - 1 for d, q in zip(v[s.dyes], c)])
    s.speck = was


def grill(p):
    """Brown from the fire, black where the bars were."""
    c = mix(hue('d9923f'), hue('8a4a1c'), .5 + .5 * math.sin(p.z * 23 + p.y * 9))
    return c * (.28 if math.sin((p.z + p.y * .55) * 44) > .55 else 1)


def leaf(s, at, l, w, turn=0.0, surf='x_leafbright', rib='x_leafrib'):
    """A piece of banana leaf to serve on, its rim a little wavy."""
    n = 14
    with s.place(at, (0, turn, 0)):
        rows = []
        for i in range(n + 1):
            u = i / n * 2 - 1
            k = (1 - abs(u) ** 3.2) ** .5
            rows.append([(x * w / 2 * k, .006 + .012 * abs(x) ** 2 * math.sin(i * 1.7 + x * 2) + .02 * x * x, u * l / 2) for x in (-1, -.5, 0, .5, 1)])
        polys = [[rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]] for i in range(n) for j in range(4)]
        s.faces(polys, surf)
        s.faces([[(x, y - .004, z) for x, y, z in q[::-1]] for q in polys], surf)
        s.limb([(0, .008, -l * .5), (0, .011, 0), (0, .008, l * .5)], w * .018, w * .01, rib, 6, 3, 0)
        if not s.speck:
            for i in range(2, n - 1):
                for d in (1, -1):
                    a, b = Vector(rows[i][2]) + Vector((0, .003, 0)), Vector(rows[i + 1][2 + 2 * d]) + Vector((-d * w * .05, .003, 0))
                    s.rod(a, b, w * .004, rib, 3)


# On a counter.

@model
def g_fish(s):
    """Two small ones on a leaf."""
    leaf(s, (0, 0, 0), .17, .105, .3)
    fish(s, 'c_fish_nuc', (-.02, .02, .0), .135, (0, .45, PI / 2), .0028)
    fish(s, 'c_fish_nuc', (.022, .022, .004), .13, (0, .2, PI / 2), .0028)


@model
def g_squid(s):
    leaf(s, (0, 0, 0), .17, .105, -.3)
    fish(s, 'c_fish_muc', (-.018, .021, -.004), .14, (.03, .5, 0), .0032)
    fish(s, 'c_fish_muc', (.024, .021, .006), .125, (.03, .1, 0), .0032)


@model
def g_grill(s):
    """Grilled over charcoal, on its stick."""
    leaf(s, (0, 0, 0), .17, .1, .15)
    fish(s, 'c_fish_hong', (0, .027, .0), .15, (0, .15, PI / 2), .003, grill)
    s.rod((-.012, .028, -.105), (.017, .03, .09), .0026, 'bamboo', 5)


@model
def g_sauce(s):
    """A bottle of fish sauce with a red cap."""
    s.lathe((0, 0, 0), [(0, 0), (.02, 0), (.0225, .003), (.0225, .058), (.018, .07), (.0088, .082), (.008, .1), (0, .1)], 'x_nuocmam', 12)
    s.lathe((0, 0, 0), [(.0102, .094), (.0102, .11), (.008, .112), (0, .112)], 'red', 10)
    s.lathe((0, 0, 0), [(.0229, .014), (.0232, .016), (.0232, .046), (.0229, .048)], 'cream', 12)
    decal_fish(s, (0, .032, .0236), .013, 'glazeblue')


def decal_fish(s, at, r, surf):
    """The sign of a fish, looking at +Z."""
    x, y, z = at
    s.faces([[(x + r * .25 + math.cos(t) * r, y + math.sin(t) * r * .5, z) for t in around(10)], [(x - r * .6, y, z), (x - r * 1.45, y + r * .5, z), (x - r * 1.2, y, z), (x - r * 1.45, y - r * .5, z)]], surf)


# In the bag. Pictures are taken from one side, half from above: to the right in them, and towards who looks at them.
RIGHT, NEAR = Vector((.812, 0, -.584)), Vector((.584, 0, .812))
SIDE = -.95


def at(r, y, d=0.0):
    """A place in the picture: how far right, how high, how near."""
    return RIGHT * r + NEAR * d + Vector((0, y, 0))


@good
def fish_(s):
    """Two fillets on a leaf, the fish they are like behind them."""
    leaf(s, (0, -.2, 0), 1.0, .66, SIDE)
    fish(s, 'c_fish_nuc', at(0, -.03, -.17), 1.02, (0, SIDE, .1))

    def fillet(where, turn):
        with s.place(where, (.04, turn, 0)):
            n = 12
            rows = []
            for i in range(n + 1):
                u = i / n
                w = .112 * math.sin(PI * (.09 + .85 * u ** .8)) + .006
                h = .062 * math.sin(PI * (.12 + .8 * u)) + .012
                rows.append([Vector((math.cos(a) * w, max(0, math.sin(a)) * h + (0 if math.sin(a) > 0 else -.006), (u - .5) * .52)) for a in (j / 14 * TAU for j in range(14))])
            pts = [p for r in rows for p in r]
            with s.dyed(dye(pts, [mix(hue('ffb9a0'), hue('ff8f78'), .5 + .5 * math.sin(p.z * 9)) if p.y > .004 else hue('b9c9d0') for p in pts])):
                s.loft(rows, 'f_fin')
            for i in range(7):
                z = -.19 + i * .058
                for m in (1, -1):
                    way = []
                    for k in range(5):
                        x = m * .085 * k / 4
                        q = (z - .05 * k / 4) / .52 + .5
                        w = .112 * math.sin(PI * (.09 + .85 * max(0, q) ** .8)) + .006
                        h = .062 * math.sin(PI * (.12 + .8 * q)) + .012
                        way.append(Vector((x * w / .118, math.sqrt(max(0, 1 - (x / .118) ** 2)) * h + .0015, z - .05 * k / 4)))
                    s.limb(way, .0042, .0016, 'x_fat', 4, 1, 0)
    fillet(at(-.17, -.17, .13), SIDE + .25)
    fillet(at(.2, -.17, .16), SIDE - .2)
    for i in range(5):
        s.ball(at(.42 - i * .035, -.17, -.03 - .05 * (i % 2)), .024, 'x_herb', (1.6, .35, 1), 7, (0, i, .3))


@good
def squid(s):
    leaf(s, (0, -.2, 0), 1.0, .66, SIDE)
    fish(s, 'c_fish_muc', at(-.02, -.05, -.1), 1.02, (-.12, SIDE + .2, .0))
    for r, y, d, t in ((.02, -.15, .19, .3), (.17, -.14, .24, 1.2), (.1, -.1, .17, 2)):
        s.torus(at(r, y, d), .072, .026, 'x_ring', 'y', 18, 8, 1, (.25 * math.sin(t), 0, .3 * math.cos(t)))
    s.lathe(at(-.3, -.19, .19), [(0, 0), (.075, 0), (.1, .06), (.092, .06), (.07, .02), (0, .022)], 'glaze', 18)
    s.lathe(at(-.3, -.19, .19), [(.088, .05), (0, .052)], 'x_nuocmam', 16)


@good
def grilled(s):
    leaf(s, (0, -.2, 0), 1.04, .64, SIDE)
    fish(s, 'c_fish_hong', at(0, .02, -.02), 1.0, (.0, SIDE, .12), 0, grill)
    s.rod(at(-.62, .0, -.02), at(.6, .06, -.02), .015, 'bamboo', 8)
    s.lathe(at(.3, -.19, .2), [(0, 0), (.075, 0), (.1, .06), (.092, .06), (.07, .02), (0, .022)], 'glaze', 18)
    s.lathe(at(.3, -.19, .2), [(.088, .05), (0, .052)], 'x_nuocmam', 16)
    s.limb([at(.26, -.135, .2), at(.3, -.13, .21), at(.34, -.132, .19)], .012, .004, 'chilli', 6, 3, 0)
    for r, d in ((-.33, .17), (-.26, .23), (-.4, .22)):
        s.ball(at(r, -.17, d), .03, 'x_herb', (1.6, .35, 1), 7, (0, r * 9, .3))


@good
def sour(s):
    """Sour soup: tomato, pineapple, okra, and a piece of the fish."""
    bowl(s, 'x_sour')
    rnd = random.Random(4)
    fish(s, 'c_fish_hong', (-.03, .11, -.02), .4, (0, 1.1, 1.0), .004)
    for x, z, t in ((.13, .1, .4), (-.15, .12, 2.1), (.02, -.17, 3.6)):
        with s.place((x, .1, z), (.35, t, .2)):
            s.lathe((0, 0, 0), [(0, 0), (.062, 0), (.058, .02), (.03, .04), (0, .045)], 'x_tomato', 14)
            s.lathe((0, .0, 0), [(.05, .0455), (0, .046)], 'x_tomato', 12)
    for x, z, t in ((.17, -.05, .3), (-.04, .19, 1.5)):
        with s.place((x, .115, z), (.2, t, .35)):
            s.prism_y([(0, 0), (.085, -.045), (.095, 0), (.085, .045)], 0, .024, 'x_pine', .004)
    for x, z in ((-.19, -.04), (.07, .2), (.2, .03), (-.09, -.17)):
        s.lathe((x, .095, z), [(.028, 0), (.028, .014), (.02, .017), (0, .017)], 'x_okra', 5, 0, (rnd.uniform(-.3, .3), rnd.uniform(0, 6), 0))
        s.lathe((x, .1125, z), [(.012, 0), (0, .001)], 'x_ring', 6)
    for i in range(9):
        a = rnd.uniform(0, 6)
        r = rnd.uniform(.03, .2)
        s.ball((math.cos(a) * r, .115, math.sin(a) * r), .02, 'x_herb', (1.5, .3, .8), 6, (0, a, .3))
    for i in range(3):
        s.limb([(.02 + i * .02, .12, .0), (.05 + i * .03, .2, .02), (.1 + i * .05, .24 + .02 * i, .05)], .007, .003, 'x_herb', 5, 3, 0)
        s.ball((.11 + i * .05, .245 + .02 * i, .05), .026, 'x_herb', (1.3, .35, .9), 7, (.3, i, .5))


@good
def sauce(s):
    """A bottle of fish sauce, the good one with the fish on its label, and a dish of it with chili."""
    bottle(s, 'x_nuocmam', 'red', 'cream')
    with s.place((0, 0, 0), (0, .62, 0)):
        decal_fish(s, (0, -.085, .1785), .075, 'glazeblue')
        s.faces([[(-.09, -.155, .176), (.09, -.155, .176), (.09, -.145, .176), (-.09, -.145, .176)]], 'red')
    s.lathe((.29, -.3, .12), [(0, 0), (.1, 0), (.15, .07), (.14, .072), (.1, .02), (0, .022)], 'glaze', 24)
    s.lathe((.29, -.3, .12), [(.132, .058), (0, .06)], 'x_nuocmam', 22)
    for i in range(6):
        a = i * 2.4
        r = .02 * (i + 1) * .8
        s.torus((.29 + math.cos(a) * r, -.238, .12 + math.sin(a) * r), .013, .005, 'chilli', 'y', 10, 5)


# In the book.

def rod(s, hand, tip, to, bend=.3, k=1.0):
    """A rod from a hand, bent towards what pulls on it, and its line down to `to`."""
    hand, tip, to = Vector(hand), Vector(tip), Vector(to)
    back = hand + (hand - tip).normalized() * .2 * k
    mid = hand.lerp(tip, .6) + (hand.lerp(tip, .6) - to).normalized() * bend * (tip - hand).length * .4
    s.limb([back, hand, mid, tip], .034 * k, .014 * k, 'bamboo', 8, 5, 0)
    s.limb([back, hand], .044 * k, .04 * k, 't_cork', 8, 1, 0)
    s.ball(hand.lerp(mid, .2) + Vector((0, -.07 * k, 0)), .075 * k, 't_teal', (1, 1, 1), 14)
    s.rod(tip, to, .011, 'white', 5)


def nose(where, k, rot):
    """Where the mouth of a fish is that stands there."""
    return Vector(where) + Euler(rot, 'XYZ').to_matrix() @ Vector((0, 0, .47 * k))


def splash(s, where, r, n=9, up=.12, dot=.05):
    for i in range(n):
        a = i * TAU / n + .3
        s.ball(Vector(where) + Vector((math.cos(a) * r, up * abs(math.sin(i * 1.7)), math.sin(a) * r)), dot * (1 - .35 * (i % 3) / 2), 'y_bubble', (1, 1.2, 1), 10)


@find
def fish_two(s):
    """Two rods and one tuna."""
    finds.sea(s, -.72, .9)
    way = (-1.0, SIDE, 0)
    fish(s, 'c_fish_ngu', at(.06, -.2, .3), 1.3, way)
    mouth = nose(at(.06, -.2, .3), 1.3, way)
    finds.bean(s, at(-.76, -.16, .1), 'sun', .9, (0, .62 + .5, .1), None, ((.0, .12, .3), (.26, .14, .18)))
    finds.bean(s, at(.78, -.16, .1), 'jade', .9, (0, .62 - .5, -.1), None, ((-.0, .12, .3), (-.26, .14, .18)))
    rod(s, at(-.62, .0, .36), at(-.42, .92, .3), mouth, .5)
    rod(s, at(.62, .0, .36), at(.3, .95, .3), mouth, .5)
    splash(s, at(.3, -.66, .3), .24)


@find
def fish_lamp(s):
    """A lamp over the night sea, and who comes to see it."""
    finds.sea(s, -.74, .9)
    with s.place(at(0, .98, 0), (0, 0, 0), 6.4):
        FISHES['c_fish_den.lamp'](s)
    s.rod(at(-.72, 1.02, 0), at(.1, 1.02, 0), .04, 'bamboo')
    fish(s, 'c_fish_muc', at(-.42, -.22, .2), 1.15, (-1.05, SIDE + PI, 0))
    fish(s, 'c_fish_muc', at(.44, -.26, .2), 1.05, (-1.0, SIDE, 0))
    splash(s, at(-.6, -.68, .3), .16, 6, .08, .04)
    splash(s, at(.62, -.68, .2), .16, 6, .08, .04)


@find
def fish_tow(s):
    """The fish is in front, the boat comes after."""
    finds.sea(s, -.62, 1.0)
    with s.place(at(.42, -.34, -.1), (0, .62, 0)):
        s.prism([(-.62, .16), (-.42, -.2), (.42, -.2), (.6, .12)], -.24, .24, 'wood', .03)
        s.box((0, .13, 0), (.98, .04, .4), 'wood2', .01)
        s.box((-.56, .15, 0), (.1, .1, .3), 'wood2', .01)
    finds.bean(s, at(.5, .2, -.1), 'rose', .86, (0, .62 - .9, -.2), 'h_cone', ((-.24, .1, .2), (-.02, .1, .3)), 'laugh')
    way = (-.12, SIDE, 0)
    rod(s, at(.3, .28, .12), at(-.08, .96, .1), nose(at(-.52, -.36, .22), 1.2, way), .55)
    fish(s, 'c_fish_ngu', at(-.52, -.36, .22), 1.2, way)
    splash(s, at(-.08, -.56, .42), .2, 8, .1, .05)
    splash(s, at(-1.02, -.54, .3), .12, 6, .1, .045)


@find
def fish_pal(s):
    """Hooked, but not a fish."""
    finds.bean(s, at(-.56, -.3, .1), 'sun', .92, (0, .62 + .45, -.06), None, ((.0, .14, .3), (.28, .18, .16)))
    top = at(.44, .92, .1)
    rod(s, at(-.36, -.08, .36), top, at(.44, .56, .1), .3)
    finds.bean(s, at(.44, .0, .1), 'plum', .92, (0, .62 - .2, .3), None, ((-.34, .36, .08), (.34, .4, .1)), 'laugh')
    with s.place(at(.4, .5, .12), (0, .62, 0), 5):
        TACKLE['f_hook'](s)


@find
def fish_bell(s):
    """The line is tied to a bell, and somebody is asleep beside it."""
    finds.sea(s, -.74, .9)
    finds.hung(s, at(.3, .3, -.2), 1.5, .5, rot=(0, .9, 0))
    way = (-.9, SIDE, 0)
    fish(s, 'c_fish_hong', at(-.16, -.42, .4), .95, way)
    s.limb([at(.3, .12, -.05), at(.05, .26, .15), nose(at(-.16, -.42, .4), .95, way)], .012, .012, 'white', 5, 5, 0)
    finds.bean(s, at(-.72, -.16, -.1), 'sky', .86, (-.25, .62 + .4, .2), 'h_cone')
    splash(s, at(.06, -.68, .46), .18, 7, .08, .045)


@find
def fish_free(s):
    """Back it goes."""
    finds.sea(s, -.66, .95)
    finds.bean(s, at(-.6, -.12, .0), 'jade', 1.0, (0, .62 + .55, -.05), None, ((.1, .3, .3), (.36, .3, .1)))
    fish(s, 'c_fish_hong', at(.34, .2, .1), 1.25, (.5, SIDE + PI, 0))
    splash(s, at(.72, -.58, .2), .24, 10, .16, .055)


@find
def fish_all(s):
    """The book of fishes, open in the middle, and some of them on their way out of it."""
    with s.place((0, -.42, 0), (0, .62, 0)):
        for d in (1, -1):
            with s.place((d * .02, 0, 0), (.35, 0, d * .14)):
                s.box((d * .44, -.05, 0), (.9, .035, 1.06), 't_teal', .015)
                for i in range(4):
                    s.box((d * (.425 - i * .004), -.02 + i * .016, 0), (.84, .014, .98), 'cream' if i % 2 else 'white', .004)
                for k in range(5):
                    s.box((d * .44, .0375, .1 + k * .07), (.56 - .12 * (k % 2), .002, .016), 'ink', 0)
                with s.place((d * .42, .038, -.2), (-PI / 2, 0, 0)):
                    decal_fish(s, (0, 0, .001), .2, 'glazeblue' if d > 0 else 'inkred')
    fish(s, 'c_fish_ngu', at(.04, .3, .1), 1.2, (-.3, SIDE, 0))
    fish(s, 'c_fish_noc', at(.62, .02, .3), .72, (-.1, SIDE + PI, 0))
    fish(s, 'c_fish_hong', at(-.6, .02, .3), .72, (-.2, SIDE, 0))
    fish(s, 'c_fish_muc', at(.46, .72, 0), .72, (-.3, SIDE + PI, 0))
    fish(s, 'c_fish_thu', at(-.44, .72, 0), .72, (-.2, SIDE, 0))
