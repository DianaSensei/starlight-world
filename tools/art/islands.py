"""What makes the outer islands places of their own: fire bowls and black glass, snow beans and ice, nets and parasols,
and the garden of the island in the clouds with its cranes, pools and rills."""
import math
import random

import kit
from mathutils import Vector

PI = math.pi
TAU = math.tau
ISLANDS = {}
for k, v in {'x_pool': ('1c6076', .05, 0, 0, 0), 'x_obsid': ('2b2436', .14, .1, 0, 0), 'x_obsid2': ('453a58', .18, .1, 0, 0), 'x_lava': ('ff6a22', .5, 0, 1, 0), 'x_icedeep': ('86c8ee', .1, 0, .12, 0),
             'x_coal': ('26242a', .8, 0, 0, 0), 'x_beak': ('5b6147', .5, 0, 0, 0), 'x_feather': ('fbf8f0', .7, 0, .02, 0), 'x_ink': ('23222b', .6, 0, 0, 0)}.items():
    kit.SURF.setdefault(k, v)


def model(fn):
    ISLANDS[fn.__name__] = fn
    return fn


# ----------------------------------------------------------------- island of fire
@model
def t_brazier(s):
    """A bowl of coals on a stone foot; the flames are drawn by the game."""
    s.lathe((0, 0, 0), [(.42, 0), (.42, .1), (.3, .17), (.22, .3), (.2, .62), (.28, .74), (0, .74)], 'basalt', 8)
    s.torus((0, .33, 0), .215, .025, 'brass', 'y', 24, 6)
    s.lathe((0, .72, 0), [(.1, 0), (.34, .06), (.5, .22), (.53, .34), (.485, .34), (.44, .24), (0, .2)], 'iron2', 28)
    s.torus((0, 1.05, 0), .51, .028, 'brass', 'y', 32, 6)
    for i in range(4):
        a = i / 4 * TAU + PI / 4
        s.torus((math.cos(a) * .54, .96, math.sin(a) * .54), .07, .015, 'brass', 'z', 14, 5, 1, (0, PI / 2 - a, 0))
    rnd = random.Random(2)
    for i in range(17):
        a, r = i * 2.4, .4 * math.sqrt((i + .5) / 17)
        s.rock((math.cos(a) * r, .97 + .05 * (1 - r * 2), math.sin(a) * r), rnd.uniform(.07, .105), 'x_lava' if i % 3 else 'x_coal', i, .8, 1)


def shards(s, spec, foot, seed, glow=None):
    """Six-sided crystals leaning out of one root. spec: (turn, lean, radius, length, surface)."""
    rnd = random.Random(seed)
    for turn, lean, r, l, surf in spec:
        d = (math.sin(turn) * math.sin(lean), math.cos(lean), math.cos(turn) * math.sin(lean))
        base = (d[0] * .12, -.08, d[2] * .12)
        rot = (lean * math.cos(turn), rnd.uniform(0, 1), -lean * math.sin(turn))
        mid = [base[i] + d[i] * l * .4 for i in range(3)]
        s.cyl(tuple(mid), r, l * .8, surf, 'y', 6, .012, r * .86, rot)
        tip = [base[i] + d[i] * l * .9 for i in range(3)]
        s.cyl(tuple(tip), r * .86, l * .2, surf, 'y', 6, .008, r * .1, rot)
    for i in range(7):
        a = i / 7 * TAU + rnd.uniform(-.3, .3)
        s.rock((math.cos(a) * rnd.uniform(.3, .5), .02, math.sin(a) * rnd.uniform(.3, .5)), rnd.uniform(.1, .2), foot, seed + i, .7, 1)
    if glow:
        for i in range(9):
            a = i / 9 * TAU + rnd.uniform(-.2, .2)
            r = rnd.uniform(.16, .4)
            s.rod((math.cos(a) * r * .4, .05, math.sin(a) * r * .4), (math.cos(a) * r * 1.5, .012, math.sin(a) * r * 1.5), .02, glow, 5)


@model
def t_obsidian(s):
    shards(s, [(.2, .08, .2, 1.5, 'x_obsid'), (1.5, .42, .15, 1.15, 'x_obsid2'), (2.9, .5, .13, .95, 'x_obsid'), (4.1, .38, .16, 1.25, 'x_obsid2'), (5.3, .55, .12, .8, 'x_obsid'), (.9, .8, .09, .6, 'x_obsid2')], 'basalt', 3, 'x_lava')


@model
def t_anvil(s):
    s.lathe((0, 0, 0), [(.31, 0), (.29, .1), (.27, .46), (.28, .5), (0, .5)], 'wood2', 20)
    for y in (.1, .4):
        s.torus((0, y, 0), .288, .016, 'iron2', 'y', 24, 6)
    s.box((0, .55, 0), (.44, .1, .26), 'iron2', .02)
    s.box((0, .64, 0), (.22, .12, .16), 'iron2', .02)
    s.box((0, .76, 0), (.62, .14, .24), 'iron', .022)
    s.cyl((.42, .775, 0), .085, .28, 'iron', 'x', 14, .01, .015)
    s.box((-.08, .845, .02), (.42, .03, .06), 'x_lava', .008, (0, .25, 0))
    s.rod((.05, .9, -.3), (.2, .86, .12), .018, 'wood', 8)
    s.box((.21, .87, .14), (.1, .1, .2), 'iron2', .014, (.1, .35, 0))
    # Tongs and a pail of water beside it.
    s.lathe((-.55, 0, .2), [(.15, 0), (.19, .3), (.175, .3), (.17, .24), (0, .24)], 'wood', 18)
    s.cyl((-.55, .235, .2), .168, .012, 'x_pool', 'y', 18, 0)
    s.torus((-.55, .24, .2), .187, .011, 'iron2', 'y', 20, 5)


@model
def t_minecart(s):
    """A tub of ore on a short piece of track."""
    for i in range(6):
        s.box((-1.25 + i * .5, .03, 0), (.16, .07, 1.0), 'wood2', .012, (0, .03 * math.sin(i * 2.1), 0))
    for z in (-.32, .32):
        s.box((0, .1, z), (2.9, .07, .05), 'iron2', .008)
        for x in (-.32, .32):
            s.cyl((x, .24, z), .14, .06, 'iron', 'z', 18, .012)
            s.torus((x, .24, z * 1.09), .13, .018, 'iron2', 'z', 18, 5)
    s.box((0, .33, 0), (.96, .08, .56), 'iron2', .015)
    for z, a in ((-.3, -.2), (.3, .2)):
        s.box((0, .6, z * 1.18), (1.06, .5, .045), 'iron2', .01, (a, 0, 0))
    for x, a in ((-.5, .16), (.5, -.16)):
        s.box((x * 1.06, .6, 0), (.045, .5, .74), 'iron2', .01, (0, 0, a))
    for z in (-.44, .44):
        s.rod((-.58, .86, z), (.58, .86, z), .026, 'iron', 8)
    for x in (-.58, .58):
        s.rod((x, .86, -.44), (x, .86, .44), .026, 'iron', 8)
    rnd = random.Random(8)
    for i in range(20):
        a, r = i * 2.4, math.sqrt((i + .5) / 20)
        s.rock((math.cos(a) * r * .44, .78 + .16 * (1 - r), math.sin(a) * r * .3), rnd.uniform(.1, .15), ('x_coal', 'x_coal', 'ironore', 'x_lava')[i % 4], i, .85, 1)


# ----------------------------------------------------------------- island of ice
@model
def t_icecrystal(s):
    shards(s, [(0, .05, .24, 1.9, 'ice'), (1.2, .36, .17, 1.35, 'x_icedeep'), (2.4, .45, .15, 1.05, 'ice'), (3.7, .33, .19, 1.5, 'x_icedeep'), (5.0, .5, .13, .95, 'ice'), (5.8, .75, .09, .6, 'x_icedeep')], 'snow', 5)


@model
def t_snowbean(s):
    """Somebody rolled a bean out of snow and lent it a scarf."""
    s.lathe((0, 0, 0), [(.62, -.04), (.56, .07), (.4, .13), (0, .15)], 'snow', 24)
    s.ball((0, .78, 0), .52, 'snow', (1, 1.3, 1), 28)
    for x in (-.17, .17):
        s.ball((x, 1.0, .455), .055, 'x_coal', (1, 1.25, .6), 12)
    s.cyl((0, .87, .6), .055, .3, 'foam', 'z', 12, .005, .008)
    for i in range(5):
        a = -.55 + i * .275
        s.ball((math.sin(a) * .3, .72 - math.cos(a) * .06 + .05, .5 - abs(a) * .1), .024, 'x_coal', seg=8)
    s.torus((0, .56, 0), .5, .07, 'cloth', 'y', 30, 8)
    s.box((.24, .4, .5), (.15, .36, .05), 'cloth', .02, (-.12, .3, .1))
    for k in range(3):
        s.box((.24 + (k - 1) * .045, .2, .535), (.028, .08, .03), 'white', .004, (-.12, .3, .1))
    for d in (-1, 1):
        s.rod((d * .45, .75, 0), (d * .92, 1.02, .08), .024, 'wood2', 7)
        s.rod((d * .78, .94, .05), (d * .86, 1.12, .0), .015, 'wood2', 6)
        s.rod((d * .8, .95, .06), (d * .98, .94, .16), .015, 'wood2', 6)
    s.lathe((0, 1.4, 0), [(.2, 0), (.24, .02), (.18, .3), (0, .3)], 'iron2', 20, 0, (.08, 0, .14))
    s.torus((0, 1.42, 0), .215, .018, 'iron', 'y', 22, 5, 1, (.08, 0, .14))


@model
def t_campfire(s):
    """A ring of stones, logs burnt through in the middle, and a kettle on three poles. Flames are drawn by the game."""
    rnd = random.Random(6)
    for i in range(11):
        a = i / 11 * TAU
        s.rock((math.cos(a) * .58, .06, math.sin(a) * .58), rnd.uniform(.12, .17), ('stone', 'stone2')[i % 2], i, .8, 2)
    s.cyl((0, .03, 0), .5, .05, 'x_coal', 'y', 24, .02)
    for i in range(5):
        a = i / 5 * TAU + .3
        s.rod((math.cos(a) * .46, .09, math.sin(a) * .46), (math.cos(a + PI) * .08, .27, math.sin(a + PI) * .08), .062, 'wood2', 10)
    for i in range(9):
        a, r = i * 2.4, .28 * math.sqrt((i + .5) / 9)
        s.rock((math.cos(a) * r, .1, math.sin(a) * r), .065, 'x_lava', i, .8, 1)
    for i in range(3):
        a = i / 3 * TAU + .8
        s.rod((math.cos(a) * .82, 0, math.sin(a) * .82), (-math.cos(a) * .06, 1.62, -math.sin(a) * .06), .032, 'bamboo2', 9)
    s.torus((0, 1.5, 0), .06, .018, 'cream', 'y', 14, 5)
    s.rod((0, 1.48, 0), (0, 1.06, 0), .01, 'iron2', 6)
    s.lathe((0, .72, 0), [(0, 0), (.13, .01), (.2, .1), (.19, .22), (.12, .28), (0, .29)], 'iron2', 22)
    s.torus((0, .97, 0), .15, .012, 'iron', 'z', 18, 5, .5)
    s.ball((0, 1.02, 0), .028, 'brass', seg=10)
    s.rod((.18, .86, 0), (.29, .95, 0), .022, 'iron2', 8)
    # Two logs to sit on.
    for a in (.2, 2.5):
        x, z = math.cos(a) * 1.35, math.sin(a) * 1.35
        s.cyl((x, .19, z), .19, 1.1, 'wood2', 'x', 16, .02, None, (0, PI / 2 - a, 0))
        s.box((x, .35, z), (.8, .05, .24), 'cloth', .02, (0, PI / 2 - a, 0))


@model
def t_sledge(s):
    """A sledge loaded with firewood."""
    for z in (-.34, .34):
        s.rod((-.9, .05, z), (.75, .05, z), .036, 'wood2', 8)
        for i in range(5):
            a0, a1 = i / 5 * 1.7, (i + 1) / 5 * 1.7
            s.rod((.75 + math.sin(a0) * .26, .31 - math.cos(a0) * .26, z), (.75 + math.sin(a1) * .26, .31 - math.cos(a1) * .26, z), .036, 'wood2', 8)
        for x in (-.7, 0, .6):
            s.rod((x, .05, z), (x, .28, z), .028, 'wood', 7)
    for i in range(6):
        s.box((-.72 + i * .27, .31, 0), (.22, .045, .86), 'wood', .01)
    for row, n in ((0, 4), (1, 3), (2, 2)):
        for i in range(n):
            z = (i - (n - 1) / 2) * .2
            s.cyl((-.08, .43 + row * .17, z), .095, 1.15 - row * .06, 'wood2', 'x', 12, .012)
            for d in (-1, 1):
                s.cyl((-.08 + d * (.577 - row * .03), .43 + row * .17, z), .072, .012, 'woodpaint', 'x', 12, 0)
    for x in (-.42, .26):
        s.rod((x, .3, -.44), (x, .9, 0), .015, 'cream', 6)
        s.rod((x, .3, .44), (x, .9, 0), .015, 'cream', 6)
    s.box((-.08, .89, 0), (.92, .06, .3), 'snow', .025)
    s.torus((1.05, .3, 0), .2, .014, 'cream', 'x', 18, 5, .55)


# ----------------------------------------------------------------- fishing village
def fish(s, at, c, k=1.0):
    x, y, z = at
    s.ball((x, y, z), .1 * k, c, (.42, 1.65, .85), 14)
    s.box((x, y - .2 * k, z), (.014, .1 * k, .13 * k), c, .004, (0, 0, 0), .6)
    s.box((x, y + .02 * k, z + .09 * k), (.012, .1 * k, .06 * k), c, .003)
    for d in (-1, 1):
        s.ball((x + d * .034 * k, y + .095 * k, z), .014 * k, 'eye', seg=8)


@model
def t_rack(s):
    """Fish drying in the wind."""
    for x in (-1.15, 1.15):
        for z in (-.42, .42):
            s.rod((x, 0, z), (x, 1.75, -z * .12), .036, 'bamboo', 9)
        s.torus((x, 1.6, 0), .06, .018, 'cream', 'x', 14, 5)
    for y, z in ((1.6, 0), (1.05, .17), (1.05, -.17)):
        s.rod((-1.32, y, z), (1.32, y, z), .026, 'bamboo2', 8)
    kinds = ('red', 'steel', 'yellow', 'steel', 'foam', 'blue', 'steel', 'pink')
    for i in range(8):
        x = -.95 + i * .27
        s.rod((x, 1.6, 0), (x, 1.5, 0), .006, 'cream', 4)
        fish(s, (x, 1.33, 0), kinds[i], 1.0 + .12 * math.sin(i * 2.2))
    for i in range(6):
        x = -.8 + i * .32
        fish(s, (x, .82, (.17, -.17)[i % 2]), kinds[(i * 3 + 1) % 8], .86)
    s.lathe((.55, 0, .75), [(.2, 0), (.27, .16), (.25, .3), (.21, .3), (.2, .24), (0, .22)], 'thatch', 20)
    for i in range(5):
        a = i * 2.4
        s.ball((.55 + math.cos(a) * .09, .3, .75 + math.sin(a) * .09), .07, ('steel', 'red', 'steel')[i % 3], (.5, .5, 1.5), 10, (0, a, 0))


@model
def t_parasol(s):
    """Shade on the beach: a striped parasol, a mat, a coconut with a straw."""
    s.cyl((0, 1.15, 0), .032, 2.35, 'woodpaint', 'y', 12, .005)
    s.lathe((0, 0, 0), [(.26, -.03), (.2, .07), (.08, .13), (0, .14)], 'sand', 18)
    n = 10
    prof = ((.02, 2.37), (.45, 2.29), (.85, 2.13), (1.18, 1.9), (1.2, 1.78))
    cards = []
    for i in range(n):
        c = 'cloth' if i % 2 else 'white'
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        for k, ((r0, y0), (r1, y1)) in enumerate(zip(prof, prof[1:])):
            c1 = c if k < 3 else ('white' if i % 2 else 'cloth')
            for j in range(3):
                b0, b1 = a0 + (a1 - a0) * j / 3, a0 + (a1 - a0) * (j + 1) / 3
                # The cloth hangs a little between its ribs.
                d0, d1 = [(.03 * math.sin(PI * q / 3) * (k > 0)) for q in (j, j + 1)]
                p = lambda r, y, b, d: Vector((math.cos(b) * r, y - d, math.sin(b) * r))  # noqa: E731
                quad = [p(r0, y0, b0, d0 * (k > 1)), p(r1, y1, b0, d0), p(r1, y1, b1, d1), p(r0, y0, b1, d1 * (k > 1))]
                cards.append((quad, c1))
                cards.append(([Vector((v.x * .985, v.y - .012, v.z * .985)) for v in reversed(quad)], c1))
        s.rod((0, 1.8, 0), (math.cos(a0) * .85, 2.1, math.sin(a0) * .85), .008, 'iron', 5)
    s._cards(cards, lambda v: Vector((v.x * .75, .85, v.z * .75)))
    s.ball((0, 2.42, 0), .05, 'brass', seg=12)
    for i in range(9):
        s.box((.95, .02, -.75 + i * .19), (.95, .025, .185), 'cloth' if i % 2 else 'cream', .006)
    s.cyl((.95, .09, -.72), .1, .8, 'cloth', 'x', 14, .03)
    s.lathe((.3, 0, .55), [(0, 0), (.11, .01), (.15, .1), (.12, .2), (.09, .2), (.09, .17), (0, .17)], 'wood2', 18)
    s.cyl((.3, .175, .55), .09, .01, 'white', 'y', 16, 0)
    s.rod((.32, .16, .55), (.4, .36, .53), .011, 'red', 6)


@model
def t_net(s):
    """A net hung up to be mended, with its floats."""
    for x in (-1.3, 0, 1.3):
        s.cyl((x, .85, 0), .05, 1.75, 'wood2', 'y', 12, .015, .04)
        s.torus((x, 1.6, 0), .055, .016, 'cream', 'y', 14, 5)
    def at(u, v):
        """u along, v down; the net sags between the posts."""
        x = -1.3 + 2.6 * u
        sag = abs(math.sin(u * TAU)) * .22
        return (x, 1.6 - sag - v * (1.12 - sag * .4), .05 * math.sin(u * 9 + v * 4) * v)
    nu, nv = 26, 11
    for i in range(nu):
        for j in range(nv):
            u0, v0 = i / nu, j / nv
            u1, v1 = (i + 1) / nu, (j + 1) / nv
            s.rod(at(u0, v0), at(u1, v1), .0075, 'cream', 3)
            s.rod(at(u1, v0), at(u0, v1), .0075, 'cream', 3)
        s.rod(at(i / nu, 0), at((i + 1) / nu, 0), .017, 'thatch', 6)
    for i in range(9):
        x, y, z = at((i + .5) / 9, 0)
        s.ball((x, y, z), .072, ('foam', 'white', 'blue')[i % 3], (1.2, 1, 1), 12)


@model
def t_shells(s):
    """Treasures the tide left: a spiral shell, two scallops and a starfish."""
    for i in range(9):
        k = .78 ** i
        a = i * .75
        s.ball((math.cos(a) * .1 * k - .24, .1 + i * .035 * k, math.sin(a) * .1 * k), .13 * k, ('cream', 'foam')[i % 2], (1, .85, 1), 12)
    for x, z, r, c in ((.22, .16, .17, 'pink'), (.05, -.27, .13, 'cream')):
        for i in range(7):
            a = -1.05 + i * .35
            s.ball((x + math.sin(a) * r * .55, .03, z + math.cos(a) * r * .55), r * .3, c, (.55, .5, 1.5), 8, (0, a, 0))
    for i in range(5):
        a = i / 5 * TAU
        s.cyl((.42 + math.cos(a) * .1, .035, -.2 + math.sin(a) * .1), .05, .2, 'red', 'x', 8, .008, .012, (0, -a, 0))
    s.ball((.42, .04, -.2), .055, 'red', (1, .6, 1), 10)


# ----------------------------------------------------------------- island in the clouds
@model
def t_pool(s):
    """A round spring in a rim of stones."""
    rnd = random.Random(9)
    s.lathe((0, 0, 0), [(2.32, .06), (1.8, .08), (1.2, .08), (.6, .08), (0, .08)], 'x_pool', 40)
    n = 26
    for i in range(n):
        a = i / n * TAU
        if abs(math.sin(a)) < .2 and math.cos(a) > 0:
            continue
        r = 2.42 + rnd.uniform(-.04, .06)
        s.rock((math.cos(a) * r, .07, math.sin(a) * r), rnd.uniform(.27, .36), ('stone', 'stone', 'stone2', 'moss')[rnd.randrange(4)], i, .72, 2)
    for x, z, r in ((-1.1, .9, .34), (-1.55, .2, .26), (-.6, -1.35, .3), (.2, 1.5, .24), (-1.3, -.8, .22)):
        s.cyl((x, .092, z), r, .014, 'leaf', 'y', 20, 0)
        s.cyl((x + .02, .1, z), r * .8, .012, 'leaf2', 'y', 18, 0)
    for x, z, c in ((-1.05, .92, 'pink'), (-.58, -1.33, 'white')):
        for k in range(12):
            a, up = k * 2.4, (.35, .75, 1.1)[k // 4 % 3]
            s.ball((x + math.cos(a) * .1 * math.cos(up), .13 + .1 * math.sin(up), z + math.sin(a) * .1 * math.cos(up)), .06, c, (1.4, .35, .6), 8, (0, -a, up))
        s.ball((x, .17, z), .035, 'yellow', seg=8)
    # Reeds behind it.
    for i in range(16):
        a = 2.4 + i * .1
        r = 2.05 + .14 * math.sin(i * 3.1)
        h = .55 + .3 * math.sin(i * 1.7) ** 2
        s.rod((math.cos(a) * r, .04, math.sin(a) * r), (math.cos(a) * (r + .06), h + .05, math.sin(a) * (r + .06)), .012, 'leaf', 5)
        if i % 3 == 0:
            s.cyl((math.cos(a) * (r + .06), h + .1, math.sin(a) * (r + .06)), .024, .16, 'wood2', 'y', 8, .006)


@model
def t_rill(s):
    """Stones along the water on its way from the spring to the edge: 6.8 m along X."""
    rnd = random.Random(12)
    s.box((3.35, .035, 0), (6.9, .05, .92), 'x_pool', 0)
    for d in (-1, 1):
        x = .1
        while x < 6.6:
            r = rnd.uniform(.19, .31)
            s.rock((x + r * .8, .05, d * (.56 + rnd.uniform(-.04, .06))), r, ('stone', 'stone', 'stone2', 'moss')[rnd.randrange(4)], int(x * 10) + d, .72, 2)
            x += r * 1.55
    for x, z in ((1.7, .1), (3.6, -.16), (5.5, .12)):
        s.rock((x, .05, z), .15, 'stone2', int(x * 7), .6, 2)
    # Lip over the edge.
    for z in (-.62, .62):
        s.rock((6.75, -.05, z), .42, 'stone2', int(z * 9), .8, 2)


@model
def t_crane(s):
    """A white crane with a red cap, one foot drawn up. Looks towards +z."""
    s.rod((.05, .02, .02), (.045, .56, 0), .015, 'x_beak', 6)
    s.rod((-.05, .3, .14), (-.045, .56, 0), .015, 'x_beak', 6)
    s.rod((-.05, .3, .14), (-.05, .16, -.02), .013, 'x_beak', 6)
    for a in (-.5, 0, .5):
        s.rod((.05, .02, .02), (.05 + math.sin(a) * .1, .008, .02 + math.cos(a) * .1), .01, 'x_beak', 5)
    s.ball((0, .7, -.02), .2, 'x_feather', (.78, .8, 1.45), 20, (-.18, 0, 0))
    for d in (-1, 1):
        s.ball((d * .1, .73, -.1), .17, 'x_feather', (.42, .72, 1.6), 16, (-.12, d * .12, 0))
    for i in range(7):
        a = (i - 3) * .16
        s.rod((a * .1, .7, -.28), (math.sin(a) * .22, .58 - .03 * abs(i - 3), -.52 + .02 * abs(i - 3)), .026, 'x_ink', 6)
    neck = [(0, .8, .2), (0, .93, .3), (0, 1.07, .31), (0, 1.2, .25), (0, 1.32, .24), (0, 1.42, .29)]
    for i, (a, b) in enumerate(zip(neck, neck[1:])):
        r = .062 - i * .006
        s.rod(a, b, r, 'x_ink' if i in (1, 2, 3) else 'x_feather', 10)
        s.ball(b, r, 'x_ink' if i in (1, 2, 3) else 'x_feather', seg=10)
    s.ball((0, 1.45, .32), .062, 'x_feather', (.9, .9, 1.2), 14)
    s.ball((0, 1.495, .315), .04, 'red', (1, .55, 1.2), 12)
    s.cyl((0, 1.44, .48), .019, .22, 'x_beak', 'z', 8, 0, .004)
    for d in (-1, 1):
        s.ball((d * .05, 1.462, .35), .011, 'eye', seg=8)


@model
def t_pagoda(s):
    """A little lamp tower with three roofs."""
    s.lathe((0, 0, 0), [(1.0, 0), (1.0, .14), (.84, .22), (.84, .34), (0, .34)], 'stone', 8)
    y, w = .34, .62
    for k in range(3):
        h = .62 - k * .08
        s.lathe((0, y, 0), [(w * .8, 0), (w * .8, h), (0, h)], 'glow', 8)
        for i in range(8):
            a = i / 8 * TAU
            x, z = math.cos(a) * w * .84, math.sin(a) * w * .84
            s.rod((x, y, z), (x, y + h, z), .036, 'red', 8)
        for f in (.06, .5, .94):
            for i in range(8):
                a0, a1 = i / 8 * TAU, (i + 1) / 8 * TAU
                s.rod((math.cos(a0) * w * .83, y + h * f, math.sin(a0) * w * .83), (math.cos(a1) * w * .83, y + h * f, math.sin(a1) * w * .83), .017, 'wood2', 5)
        y += h
        s.lathe((0, y - .05, 0), [(w * 1.75, .0), (w * 1.78, .035), (w * 1.32, .12), (w * .92, .26), (w * .78, .34), (0, .34)], 'tile2', 8)
        for i in range(8):
            a = i / 8 * TAU
            p = (math.cos(a) * w * 1.72, y - .02, math.sin(a) * w * 1.72)
            s.rod((math.cos(a) * w * .8, y + .27, math.sin(a) * w * .8), p, .03, 'tile', 6)
            s.rod(p, (math.cos(a) * w * 1.9, y + .07, math.sin(a) * w * 1.9), .028, 'tile', 6)
            s.ball((p[0], y - .1, p[2]), .035, 'brass', seg=8)
        y += .27
        w *= .8
    s.lathe((0, y, 0), [(.16, 0), (.1, .08), (.13, .16), (.05, .26), (.07, .33), (.02, .62), (0, .72)], 'brass', 14)


# ----------------------------------------------------------------- drawn by the game
@model
def fx_fire(s):
    """One tongue of flame, its foot at the origin."""
    s.lathe((0, 0, 0), [(0, -.02), (.12, .03), (.185, .14), (.18, .28), (.12, .45), (.06, .62), (.02, .78), (0, .86)], 'spark', 14)
