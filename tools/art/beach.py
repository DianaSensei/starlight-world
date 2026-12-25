"""What people have laid out between the huts of the fishing village: the walk of old boards, trays where the catch dries in the sun,
a net spread on the sand, floats, coconuts, jars for octopus, and a castle some child has built. All of it is low, like the litter."""
import math
import random

import kit
from dress import jar
from landmarks import on
from mathutils import Vector
from shore import coil, creel, weave
from things import scallop

PI, TAU = math.pi, math.tau
BEACH = {}
for k, v in {'x_board': ('a88b69', .72, 0, 0, 0), 'x_board2': ('8c755b', .72, 0, 0, 0), 'x_board3': ('b79d7c', .72, 0, 0, 0), 'x_split': ('b57c50', .55, 0, 0, 0), 'x_flesh': ('e9b08a', .5, 0, 0, 0), 'x_shrimp': ('f08152', .5, 0, 0, 0),
             'x_squid': ('ecd6c6', .5, 0, 0, 0), 'x_squid2': ('c98f86', .5, 0, 0, 0), 'x_damp': ('c6a472', .95, 0, 0, 0), 'x_damp2': ('a98757', .95, 0, 0, 0), 'x_coir': ('8a6236', .92, 0, 0, 0), 'x_young': ('86a548', .8, 0, 0, 0), 'x_mesh': ('4f8f86', .85, 0, 0, 0)}.items():
    kit.SURF.setdefault(k, v)


def model(n):
    """The same thing made `n` times over: d_name0, d_name1."""
    def put(fn):
        for i in range(n):
            BEACH[f'{fn.__name__}{i}'] = lambda s, i=i: fn(s, random.Random(53 + i * 19), i)
        return fn
    return put


@model(3)
def d_walk(s, rnd, no):
    """One metre of the walk, along Z: four boards across, no two alike, half sunk at one end or the other."""
    for x in (-.4, .42):
        s.box((x, .004, 0), (.09, .03, 1.0), 'x_board2', .006)
    for i in range(4):
        w, l = rnd.uniform(.195, .228), rnd.uniform(1.18, 1.4)
        x, z = rnd.uniform(-.06, .06), -.375 + i * .25
        if no == 2 and i == 1:
            # One has broken, and its other half is long gone.
            l, x = .74, -.3
        turn = (rnd.uniform(-.02, .02), rnd.uniform(-.045, .045), rnd.uniform(-.03, .03))
        s.tone = rnd.uniform(.84, 1.12)
        s.box((x, .032, z), (l, .034, w), ('x_board', 'x_board2', 'x_board3', 'x_board')[(i + no) % 4], .008, turn)
        s.tone = 1
        for d in (-1, 1):
            for e in (-1, 1):
                px = -.4 if d < 0 else .42
                if abs(px - x) < l / 2 - .03:
                    s.ball((px + rnd.uniform(-.012, .012), .05 + (px - x) * math.sin(turn[2]), z + e * w * .27), .011, 'nail', (1, .45, 1), 6)


def tray(s, y=.115, r=.5):
    """A flat round tray of split bamboo, the kind rice is winnowed in."""
    s.lathe((0, y, 0), [(0, -.012), (r, -.012), (r + .03, .034), (r + .012, .036), (r - .012, .0), (0, 0)], 'cane', 36)
    weave(s, lambda u, v: Vector((math.cos(u * TAU) * r * .98 * (1 - v), y + .004, math.sin(u * TAU) * r * .98 * (1 - v))), 30, 6, lambda _: Vector((0, 1, 0)), ('rope', 'cane', 'thatch'), .005)
    s.torus((0, y + .034, 0), r + .022, .015, 'bamboo', 'y', 40, 6)
    for i in range(14):
        a = i / 14 * TAU
        s.torus((math.cos(a) * (r + .02), y + .03, math.sin(a) * (r + .02)), .025, .006, 'rope', 'z', 7, 4, 1, (0, -a, 0))


@model(3)
def d_tray(s, rnd, no):
    """The catch dries on a tray over two poles: fish split open, shrimps, squid."""
    for x in (-.27, .27):
        s.rod((x + rnd.uniform(-.02, .02), .045, -.66), (x + rnd.uniform(-.02, .02), .045, .66), .042, ('bamboo', 'bamboo2')[x > 0], 9)
        for z in (-.36, .02, .4):
            s.torus((x, .045, z), .043, .006, 'bamboo2', 'z', 9, 4)
    with s.place((0, .012, 0), (.035, 0, .02)):
        tray(s)
        y = .122
        if no == 0:
            for q, n, l in ((.35, 11, .25), (.13, 5, .2)):
                for i in range(n):
                    a = i / n * TAU + rnd.uniform(-.07, .07) + q
                    with s.place((math.cos(a) * q, y + .008, math.sin(a) * q), (0, -a + PI, rnd.uniform(-.03, .05)), l):
                        s.ball((0, 0, 0), .5, 'x_split', (1, .09, .42), 11)
                        s.ball((.02, .018, 0), .42, 'x_flesh', (1, .1, .36), 10)
                        s.box((.0, .062, 0), (.72, .02, .018), 'garlic', 0)
                        s.faces([[(-.44, .0, .03), (-.44, .0, -.03), (-.68, .03, -.17), (-.61, .03, 0), (-.68, .03, .17)][::-1]], 'x_split')
                        s.ball((.41, .035, .09), .032, 'eye', seg=5)
        elif no == 1:
            for i in range(64):
                a, q = i * 2.4, .45 * math.sqrt((i + .5) / 64)
                b, l = rnd.uniform(0, TAU), rnd.uniform(.07, .1)
                p = Vector((math.cos(a) * q, y + .012, math.sin(a) * q))
                d, e = on(b, l * .5, 0), on(b + PI / 2, l * .34, 0)
                s.tone = rnd.uniform(.85, 1.12)
                s.limb([tuple(p - d), tuple(p + e * .9), tuple(p + d)], l * .15, l * .07, 'x_shrimp', 5, 3, 0)
                s.tone = 1
                if i % 3 == 0:
                    s.ball(tuple(p - d + Vector((0, l * .1, 0))), l * .05, 'eye', seg=4)
        else:
            for q, n, l in ((.33, 8, .26), (.1, 3, .2)):
                for i in range(n):
                    a = i / n * TAU + rnd.uniform(-.08, .08) + q * 3
                    with s.place((math.cos(a) * q, y + .008, math.sin(a) * q), (0, -a, 0), l):
                        s.loft([[(x, .055 * math.sin(b) * k + .02, w * k * math.cos(b)) for b in (j / 10 * TAU for j in range(10))] for x, w, k in ((.62, .02, .4), (.5, .13, 1), (.3, .2, 1), (0, .19, 1), (-.16, .15, 1), (-.2, .08, 1))], 'x_squid')
                        s.faces([[(.6, .03, 0), (.34, .025, -.36), (.18, .03, -.15), (.18, .03, .15), (.34, .025, .36)][::-1]], 'x_squid2')
                        s.ball((-.24, .03, 0), .1, 'x_squid', (1, .6, 1), 8)
                        for j in range(6):
                            z = (j - 2.5) * .035
                            s.limb([(-.28, .02, z), (-.46, .015, z * 2.6 + rnd.uniform(-.03, .03)), (-.66 - .05 * (j % 2), .012, z * 3.4 + rnd.uniform(-.05, .05))], .028, .01, 'x_squid2', 5, 3, 0)


@model(1)
def d_seine(s, rnd, no):
    """A net spread out to dry, with its floats along one side and leads along the other."""
    n, m, w, l = 24, 16, 2.5, 1.7
    at = lambda i, k: Vector((w * (i / n - .5) + .1 * math.sin(k * .8 + 1) + .018 * math.sin(i * 1.3 + k * .6), .014 + .035 * max(0, math.sin(i * .56 + k * .8)) * max(0, math.sin(k * .43)), l * (k / m - .5) + .14 * math.sin(i * .34) + .02 * math.sin(i * 1.06)))  # noqa: E731
    for i in range(n + 1):
        for k in range(m):
            for j in (-1, 1):
                if 0 <= i + j <= n and (i + k) % 2 == 0:
                    s.rod(tuple(at(i, k)), tuple(at(i + j, k + 1)), .0048, 'x_mesh', 3)
                elif 0 <= i + j <= n:
                    s.rod(tuple(at(i + j, k)), tuple(at(i, k + 1)), .0048, 'x_mesh', 3)
    for k, r in ((0, .013), (m, .011)):
        s.limb([tuple(at(i, k)) for i in range(n + 1)], r, r, 'rope', 6, 2, 0)
    for i in range(1, n, 3):
        p = at(i + .5, 0)
        s.ball((p.x, .045, p.z), .05, ('foam', 'garlic', 'foam2')[i // 3 % 3], (1.35, .9, .9), 10)
    for i in range(2, n, 3):
        p = at(i, m)
        s.cyl((p.x, .018, p.z), .017, .06, 'iron2', 'x', 7, .004)


@model(1)
def d_floats(s, rnd, no):
    """Glass floats in their nets, a heap of net with corks, a coil of rope."""
    for i in range(34):
        a, q = i * 2.4, .36 * math.sqrt(i / 34)
        p = Vector((math.cos(a) * q, .03 + .17 * (1 - i / 34), math.sin(a) * q * .85))
        w = Vector((rnd.uniform(-1, 1), rnd.uniform(-.2, .2), rnd.uniform(-1, 1))).normalized() * .16
        s.limb([tuple(p - w), tuple(p + Vector((0, .05, 0))), tuple(p + w)], .026, .02, ('x_mesh', 'celadon', 'x_mesh')[i % 3], 5, 2, 0)
    for i in range(7):
        a = i * 1.05
        s.ball((math.cos(a) * .27, .16 + .03 * (i % 2), math.sin(a) * .22), .042, ('foam', 'garlic', 'foam2')[i % 3], (1.3, 1, 1), 9)
    for x, z, r, c in ((.52, .12, .12, 'glazeblue'), (.46, -.2, .1, 'celadon'), (.7, -.06, .105, 'celadon'), (.6, .02, .085, 'glazeblue')):
        y = r if r > .09 else .245
        s.ball((x, y, z), r, c, seg=18)
        for t in range(3):
            s.torus((x, y, z), r + .003, .007, 'rope', 'z', 18, 4, 1, (.15, t * PI / 3, .1))
        s.torus((x, y + r * .72, z), r * .7, .007, 'rope', 'y', 14, 4)
    coil(s, -.55, .02, .1, .17, 4, .02)


@model(1)
def d_coco(s, rnd, no):
    """Young coconuts in a heap, two old ones, and one with its top cut off and a straw in it."""
    for x, y, z, c in ((0, .11, 0, 'x_young'), (.22, .11, .04, 'x_young'), (.09, .11, .2, 'x_young'), (-.12, .11, .19, 'x_coir'), (.1, .285, .08, 'x_young'), (-.21, .11, -.03, 'x_young'), (.32, .105, .24, 'x_coir')):
        s.tone = rnd.uniform(.86, 1.1)
        with s.place((x, y, z), (rnd.uniform(-.7, .7), rnd.uniform(0, 6), rnd.uniform(-.7, .7))):
            s.ball((0, 0, 0), .115, c, (1, 1.14, 1), 14)
            for k in range(4):
                s.faces([[tuple(on(k / 4 * TAU - .5, .012, .131)), tuple(on(k / 4 * TAU, .05, .127)), tuple(on(k / 4 * TAU + .5, .012, .131))]], 'x_coir')
        s.tone = 1
    s.lathe((-.42, 0, .2), [(0, .0), (.06, .004), (.108, .05), (.118, .11), (.098, .17), (.07, .196), (.062, .196), (.05, .16), (0, .15)], 'x_young', 16)
    s.lathe((-.42, .172, .2), [(.092, .0), (.071, .0275), (.05, .027), (.046, -.01)], 'garlic', 16)
    s.rod((-.42, .16, .2), (-.36, .34, .23), .0085, 'red', 6)
    s.rod((-.36, .338, .23), (-.31, .36, .25), .0085, 'red', 6)
    # The part that was cut off.
    s.lathe((-.6, .012, .06), [(0, .03), (.05, .022), (.07, 0), (0, .004)], 'x_young', 12)


@model(1)
def d_catch(s, rnd, no):
    """Two baskets of fish, and jars on a line: an octopus takes one for a home."""
    creel(s, 0, 0, 0, .23, .26, True, 5)
    creel(s, .5, 0, .16, .18, .2, True, 9)
    for i, (x, z) in enumerate(((-.42, .28), (-.62, .02), (-.36, -.3))):
        if i == 1:
            with s.place((x, .1, z), (PI / 2 - .12, 0, .5)):
                jar(s, 0, 0, .1, .24, -.12, 'glazebrown', False)
        else:
            jar(s, x, z, .1, .24, 0, 'glazebrown', False)
    s.limb([(-.42, .21, .38), (-.52, .02, .3), (-.58, .02, .18), (-.7, .1, .06), (-.62, .02, -.16), (-.44, .2, -.24), (-.2, .02, -.4), (.12, .015, -.36)], .011, .011, 'rope', 6, 4, 0)


@model(1)
def d_castle(s, rnd, no):
    """A castle of wet sand: four towers from a bucket, a keep with a paper flag, shells along its wall; bucket and spade lie by it."""
    s.lathe((0, 0, 0), [(.52, -.01), (.47, .03), (.4, .05), (0, .055)], 'x_damp2', 26)
    def tower(x, z, r, h, y=.05):
        s.lathe((x, y, z), [(r * 1.12, -.01), (r * 1.1, .02), (r * .9, h), (r * .74, h), (r * .7, h - .02), (0, h - .02)], 'x_damp', 16)
        for i in range(7):
            a = i / 7 * TAU
            s.box((x + math.cos(a) * r * .82, y + h + .012, z + math.sin(a) * r * .82), (r * .3, .034, r * .42), 'x_damp', .006, (0, -a, 0))
    for x, z in ((-.25, -.25), (.25, -.25), (.25, .25), (-.25, .25)):
        tower(x, z, .1, .16)
    tower(0, -.02, .15, .27)
    s.lathe((0, .3, -.02), [(.1, 0), (.085, .09), (.07, .095), (0, .095)], 'x_damp', 14)
    for (x0, z0), (x1, z1) in (((-.25, -.25), (.25, -.25)), ((.25, -.25), (.25, .25)), ((-.25, .25), (-.25, -.25)), ((-.25, .25), (-.07, .25)), ((.07, .25), (.25, .25))):
        n = 5 if abs(x1 - x0) + abs(z1 - z0) > .3 else 1
        s.box(((x0 + x1) / 2, .1, (z0 + z1) / 2), (abs(x1 - x0) + .07, .11, abs(z1 - z0) + .07), 'x_damp', .012)
        for i in range(n):
            t = (i + 1) / (n + 1)
            s.box((x0 + (x1 - x0) * t, .165, z0 + (z1 - z0) * t), (.035, .03, .035), 'x_damp', .006)
    # A gate of two sticks and a bridge over the moat.
    s.box((0, .165, .25), (.2, .03, .06), 'x_board2', .005)
    s.box((0, .055, .4), (.1, .014, .2), 'x_board3', .004, (.12, 0, 0))
    s.torus((0, .004, 0), .59, .042, 'x_damp', 'y', 30, 6)
    s.rod((0, .38, -.02), (0, .64, -.02), .0055, 'cane', 5)
    s._cards([(q, 'red') for q in ([Vector((.004, .635, -.02)), Vector((.004, .53, -.02)), Vector((.17, .575, .0))], [Vector((.004, .635, -.02)), Vector((.17, .575, .0)), Vector((.004, .53, -.02))])], lambda _: Vector((0, .3, 1)))
    for i in range(12):
        a = i / 12 * TAU + .2
        scallop(s, math.cos(a) * .47, math.sin(a) * .47, .032, -a + PI / 2, ('garlic', 'pink', 'x_flesh')[i % 3], ('x_flesh', 'garlic', 'garlic')[i % 3])
    with s.place((.78, .1, .2), (0, .5, PI / 2 - .1)):
        s.lathe((0, -.1, 0), [(0, 0), (.075, 0), (.1, .19), (.108, .195), (.094, .19), (.07, .01), (0, .01)], 'blue', 20)
        s.torus((0, .09, 0), .1, .006, 'white', 'x', 18, 5, .5)
    s.rod((.55, .02, .6), (.76, .035, .74), .014, 'yellow', 7)
    s.box((.49, .018, .56), (.13, .012, .095), 'red', .004, (0, -.6, 0))
