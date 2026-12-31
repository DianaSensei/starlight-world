"""What stands about in a workshop, a kitchen and a market: cool box, stall, stoves, kiln, cold machine, drill, table, and what is there for fun.
Written like drives.py: +Y is the way a part points, +Z its front, its foot at y -.25."""
import math
import random

from mathutils import Vector

from fittings import FLAT, aim, around, band, bolt, cable, coil, decal, feet, fins, gauge, girdle, gland, hose, knob, label, led, louvre, on, outward, panel, rivet, screw, spark, stripes, wrap
from kit import SURF

PI, TAU = math.pi, math.tau
WORKSHOP = {}
SURF.update({
    'm_foam': ('f7f5ee', .62, 0, 0, 0), 'm_frost': ('d9f1fb', .3, 0, .08, 0), 'm_sky': ('57aee0', .45, 0, 0, 0),
    'm_brick': ('c4603f', .95, 0, 0, 0), 'm_brick2': ('a84d33', .95, 0, 0, 0), 'm_brick3': ('d57b55', .95, 0, 0, 0), 'm_clay': ('cf7f58', .94, 0, 0, 0), 'm_clay2': ('a85f41', .94, 0, 0, 0),
    'm_hot': ('ff6a35', .5, 0, .85, 0), 'm_hotter': ('ffb45a', .5, 0, 1, 0), 'm_ash': ('8d8783', .95, 0, 0, 0), 'm_runner': ('ffffff', .9, 0, 0, 1), 'm_trim': ('ffe7ae', .9, 0, 0, 0),
    'm_rib': ('8a5a2c', .55, 0, .12, 0), 'm_bark': ('6f4a30', .95, 0, 0, 0), 'm_endgrain': ('dcb784', .95, 0, 0, 0),
})


def model(fn):
    WORKSHOP[fn.__name__.rstrip('_').replace('__', '.')] = fn
    return fn


def boards(s, x0, x1, y0, y1, z, n, surf='wood', other='wood2', t=.02, up=True, bevel=.004):
    """A wall of `n` planks in the XY plane, in two tones, each a hair out of line."""
    for i in range(n):
        d = .0025 * math.sin(i * 2.7 + x0 * 9)
        a = x1 - x0 if up else y1 - y0
        k = a / n
        if up:
            s.box((x0 + (i + .5) * k, (y0 + y1) / 2 + d, z + d), (k - .003, y1 - y0, t), surf if i % 2 else other, bevel)
        else:
            s.box(((x0 + x1) / 2 + d, y0 + (i + .5) * k, z + d), (x1 - x0, k - .003, t), surf if i % 2 else other, bevel)


def flake(s, at, to, r, surf='m_sky'):
    """A flake of snow."""
    with on(s, at, to):
        w = r * .075
        for a in around(6, PI / 2):
            c, d = math.cos(a), math.sin(a)
            p = lambda u, v: (c * u - d * v, .001, d * u + c * v)  # noqa: B023, E731
            decal(s, [[p(0, -w), p(r, -w), p(r, w), p(0, w)]], surf)
            for k in (.42, .7):
                for e in (1, -1):
                    l = r * .3 * (1.2 - k)
                    decal(s, [[p(r * k - w, 0), p(r * k + w, 0), p(r * k + l + w, e * l), p(r * k + l - w, e * l)]], surf)


# ------------------------------------------------------------------ goods
@model
def icebox(s):
    for x in (-.17, .17):
        for z in (-.17, .17):
            s.cyl((x, -.239, z), .03, .022, 'm_tyre', 'y', 12, .004)
    s.box((0, -.05, 0), (.47, .36, .45), 'm_foam', .03)
    # Ribs and a belt keep the foam in shape.
    s.box((0, -.17, 0), (.482, .05, .462), 'm_sky', .012)
    for x in (-.241, .241):
        for z in (-.12, 0, .12):
            s.box((x * .982, -.03, z), (.012, .19, .03), 'm_foam', .004)
    for x in (-1, 1):
        for z in (-1, 1):
            # Corner irons.
            s.box((x * .222, .06, z * .2125), (.036, .11, .034), 'm_zinc', .006)
            rivet(s, (x * .222, .09, z * .2295), 'z' if z > 0 else '-z', .007)
            rivet(s, (x * .222, .035, z * .2295), 'z' if z > 0 else '-z', .007)
    s.box((0, .133, 0), (.455, .016, .435), 'm_black', .004)
    # The lid: a soft shell with a tray on top, hinged behind and pulled shut in front.
    s.box((0, .183, 0), (.488, .09, .468), 'm_enamel', .034)
    s.box((0, .2245, 0), (.38, .02, .35), 'm_enamel', .009)
    for z in (-.1, -.05, 0, .05, .1):
        s.box((0, .2345, z), (.3, .007, .016), 'm_seam', .003)
    for x in (-.13, .13):
        s.cyl((x, .137, -.236), .013, .08, 'm_zinc', 'x', 10, .002)
        s.box((x, .1, -.2285), (.07, .06, .008), 'm_zinc', .002)
    s.box((0, .165, .236), (.09, .055, .012), 'm_zinc', .004)
    s.box((0, .118, .2345), (.06, .07, .016), 'm_zinc', .005)
    s.rod((-.03, .152, .246), (.03, .152, .246), .006, 'm_chrome', 8)
    flake(s, (-.12, -.02, .2262), 'z', .075)
    label(s, (.09, -.04, .2255), 'z', .19, .06, 'GIỮ NHIỆT', 'm_sky', 'white', .026, False)
    # Rope handles through iron eyes, and the plug that lets the melt water out.
    for x in (-1, 1):
        for z in (-.075, .075):
            s.torus((x * .243, .03, z), .014, .005, 'm_zinc', 'x', 10, 5)
        s.limb([(x * .243, .025, -.075), (x * .262, -.03, -.045), (x * .266, -.045, 0), (x * .262, -.03, .045), (x * .243, .025, .075)], .009, .009, 'rope', 6, 3, .06)
    s.lathe((.16, -.17, .23), [(.02, 0), (.02, .012), (.014, .018), (0, .018)], 'm_red', 10, 0, (PI / 2, 0, 0))


@model
def stall(s):
    # Frame and planks of the counter; the top lies at the height goods are put down.
    for x in (-.22, .22):
        for z in (-.19, .19):
            s.box((x, -.03, z), (.04, .43, .04), 'wood2', .006)
    boards(s, -.2, .2, -.2, .15, .196, 6)
    for x in (-.222, .222):
        with s.place((x, 0, 0), (0, PI / 2, 0)):
            boards(s, -.17, .17, -.2, .15, 0, 5, t=.018)
    boards(s, -.2, .2, -.12, .15, -.19, 5, 'wood2', 'wood', .018)
    s.box((0, -.215, 0), (.42, .02, .36), 'wood2', .004)
    s.box((0, -.215, .2), (.46, .03, .03), 'wood2', .006)
    for i in range(4):
        z = -.185 + i * .1295
        s.box((0, .185 + .001 * (i % 2), z), (.56 - .008 * (i % 2), .046, .127), 'wood' if i % 2 else 'wood2', .008)
        for x in (-.25, .25):
            screw(s, (x, .208, z), 'y', .009, 'nail')
    # A painted cloth hangs over the front, with the name of the shop.
    s.box((0, .005, .213), (.36, .25, .012), 'm_runner', .004)
    s.box((0, .135, .216), (.37, .016, .02), 'm_trim', .004)
    for i in range(9):
        s.lathe((-.16 + i * .04, -.12, .213), [(.02, 0), (0, .001)], 'm_trim', 8, 0, (PI / 2, 0, 0))
    s.lathe((0, .012, .2195), [(.09, 0), (.088, .004), (0, .004)], 'm_trim', 24, 0, (PI / 2, 0, 0))
    s.text((0, .03, .2245), 'QUÁN', .042, 'inkred')
    s.text((0, -.028, .2245), 'ĐẬU', .058, 'inkred')
    # Poles, tied to the counter with cord.
    for x in (-.235, .235):
        for z, top in ((-.2, .876), (.215, .776)):
            s.rod((x, -.02, z), (x, top, z), .0165, 'bamboo', 10)
            for y in (.36, .58, .76):
                s.torus((x, y, z), .0162, .0032, 'bamboo2', 'y', 10, 4)
            for k in range(3):
                s.torus((x, .235 + k * .009, z), .0185, .0052, 'rope', 'y', 10, 4)
        s.rod((x, .878, -.25), (x, .748, .36), .0115, 'bamboo', 8)
    for y, z in ((.853, -.2), (.76, .215)):
        s.rod((-.3, y, z), (.3, y, z), .0115, 'bamboo2', 8)
    # The awning sags between its poles, in stripes, with a scalloped edge.
    n, m = 8, 5
    x0, x1 = -.33, .33
    k = (x1 - x0) / n
    top = lambda u, v: .915 - .135 * v - .02 * math.sin(PI * v) - .012 * math.sin(PI * (u - x0) / (x1 - x0)) * math.sin(PI * v)  # noqa: E731
    z_ = lambda v: -.27 + .7 * v  # noqa: E731
    for i in range(n):
        surf = 'cloth' if i % 2 == 0 else 'linen'
        a, b = x0 + i * k, x0 + (i + 1) * k
        up = [[(u, top(u, j / m), z_(j / m)) for j in range(m + 1)] for u in (a, b)]
        lo = [[(u, y - .006, z) for u, y, z in row] for row in up]
        polys = [[up[0][j], up[0][j + 1], up[1][j + 1], up[1][j]] for j in range(m)]
        s.faces(outward(polys, (0, -9, 0)), surf)
        s.faces(outward([[lo[0][j], lo[0][j + 1], lo[1][j + 1], lo[1][j]] for j in range(m)], (0, 9, 0)), surf)
        for v, z, d in ((1, z_(1), 1), (0, z_(0), -1)):
            y = top((a + b) / 2, v)
            half = [(a, y), *[((a + b) / 2 + math.cos(PI + PI * t / 6) * k / 2, y - .05 + math.sin(PI + PI * t / 6) * k * .42) for t in range(7)], (b, y)]
            s.faces([[(u, w, z) for u, w in half][:: 1 if d > 0 else -1]], surf)
            s.faces([[(u, w, z - d * .005) for u, w in half][:: -1 if d > 0 else 1]], surf)
    # A cash box, a chalk board with the price, and a little lantern.
    s.box((.2, .234, .13), (.1, .055, .075), 'm_green', .008)
    s.box((.2, .263, .13), (.05, .004, .009), 'm_hollow', 0)
    s.box((.2, .235, .1685), (.03, .02, .004), 'brass', .001)
    s.box((-.29, .06, .2), (.012, .2, .13), 'slate', .003)
    s.box((-.29, .165, .2), (.02, .014, .14), 'wood', .003)
    s.box((-.29, -.045, .2), (.02, .014, .14), 'wood', .003)
    s.text((-.297, .095, .2), '15', .06, 'chalk', (0, -PI / 2, 0))
    s.text((-.297, .03, .2), 'xu', .04, 'chalk', (0, -PI / 2, 0))
    s.rod((.28, .765, .235), (.28, .72, .235), .003, 'ink', 5)
    s.lathe((.28, .675, .235), [(.018, -.042), (.036, -.028), (.044, 0), (.036, .028), (.018, .042)], 'm_quick', 14, .06)
    for y in (.631, .719):
        s.cyl((.28, y, .235), .02, .012, 'brass', 'y', 12, .002)
    s.rod((.28, .627, .235), (.28, .575, .235), .005, 'inkred', 6)


@model
def heater(s):
    for x in (-.17, .17):
        for z in (-.17, .17):
            s.cyl((x, -.237, z), .032, .026, 'm_tyre', 'y', 12, .004)
    s.box((0, -.09, 0), (.48, .27, .46), 'm_enamel', .035)
    girdle(s, -.2, .48, .46, .018, .035, 'm_cast2')
    # A slanting desk with two knobs, a scale round each and a lamp.
    s.box((0, -.095, .222), (.42, .15, .03), 'm_cast2', .008)
    for x, t in ((-.12, .9), (.12, -.4)):
        with on(s, (x, -.095, .2372), 'z'):
            for i in range(9):
                a = -2.3 + i * .575
                s.box((math.sin(a) * .049, .0005, -math.cos(a) * .049), (.004, .001, .011), 'm_ivory' if i < 7 else 'm_red', 0, (0, -a, 0))
        knob(s, (x, -.095, .2372), 'z', .028, turn=t)
    led(s, (0, -.075, .237), 'z', 'redglow', .012)
    label(s, (0, -.13, .237), 'z', .085, .03, '600 W', size=.017, rivets=False)
    # A tray of steel, and on it the glowing coil: one long spiral.
    s.lathe((0, 0, 0), [(.222, .045), (.222, .058), (.206, .066), (.196, .058), (.186, .05), (0, .046)], 'm_chrome', 32)
    turns = 3.6
    pts = []
    for i in range(int(turns * 14) + 1):
        a = i / 14 * TAU
        r = .038 + .138 * a / (turns * TAU)
        pts.append((math.cos(a) * r, .072, math.sin(a) * r))
    s.limb(pts, .0125, .0125, 'm_coil', 6, 1, 0)
    for a in around(3, .5):
        c, d = math.cos(a), math.sin(a)
        s.box((c * .11, .056, d * .11), (.17, .012, .012), 'm_cast2', .002, (0, -a, 0))
        # Pan supports.
        s.box((c * .2, .085, d * .2), (.07, .02, .014), 'm_cast', .004, (0, -a, 0))
    s.lathe((0, 0, 0), [(.022, .06), (.022, .074), (.018, .078), (0, .078)], 'm_chrome', 14)
    for x in (-1, 1):
        s.limb([(x * .24, -.04, -.08), (x * .262, -.04, -.07), (x * .266, -.04, 0), (x * .262, -.04, .07), (x * .24, -.04, .08)], .009, .009, 'm_black', 7, 2, 0)
        louvre(s, (x * .241, -.14, 0), 'x' if x > 0 else '-x', .15, .05, 3)
    louvre(s, (0, -.08, -.2305), '-z', .24, .1, 5)
    cable(s, [(.17, -.17, -.232), (.18, -.18, -.27), (.19, -.22, -.26), (.2, -.243, -.23)], .009)


@model
def cooler(s):
    for x in (-.17, .17):
        s.box((x, -.235, 0), (.05, .03, .4), 'm_cast2', .006)
    s.box((0, .0, 0), (.478, .446, .4), 'm_ivory', .03)
    girdle(s, 0, .478, .4, .009, .03, 'm_cast2')
    # Fan behind its guard: rings and spokes of wire.
    s.lathe((-.06, .035, .2), [(.168, 0), (.17, .012), (.158, .018), (.148, .006), (.146, -.012)], 'm_enamel', 32, 0, (PI / 2, 0, 0))
    s.lathe((-.06, .035, .19), [(.148, 0), (0, 0)], 'm_hollow', 28, 0, (PI / 2, 0, 0))
    for r in (.05, .085, .118):
        s.torus((-.06, .035, .222), r, .0028, 'm_zinc', 'z', 24, 4)
    for a in around(6):
        s.rod((-.06 + math.cos(a) * .03, .035 + math.sin(a) * .03, .224), (-.06 + math.cos(a) * .152, .035 + math.sin(a) * .152, .216), .0028, 'm_zinc', 4)
    s.lathe((-.06, .035, .22), [(.03, 0), (.03, .006), (.022, .01), (0, .01)], 'm_enamel', 16, 0, (PI / 2, 0, 0))
    # Panel at the right: how cold, two buttons, one lamp.
    s.box((.172, .1, .2), (.09, .16, .01), 'm_black', .004)
    s.box((.172, .14, .206), (.074, .05, .003), 'm_hollow', 0)
    s.text((.172, .14, .2082), '-25', .032, 'cyan')
    for y in (.09, .055):
        s.box((.155, y, .207), (.024, .02, .008), 'm_ivory', .003)
    led(s, (.192, .073, .205), 'z', 'cyan', .009)
    flake(s, (.172, -.04, .2003), 'z', .038)
    # Cold air falls out of a slot below; hoar frost grows at its lips.
    louvre(s, (0, -.165, .2), 'z', .4, .07, 3, 'm_ivory')
    for i in range(9):
        x = -.18 + i * .045
        s.ball((x, -.133 + .003 * (i % 3), .212), .011 + .004 * (i % 2), 'm_frost', (1.5, .7, .8), 6)
        if i % 2:
            s.lathe((x, -.14, .215), [(0, -.03 - .008 * (i % 3)), (.005, -.002), (.0, .0)], 'm_frost', 5)
    # Copper pipes with black insulation run up the side.
    for z, y in ((-.05, .1), (.03, .04)):
        s.limb([(.24, y, z), (.262, y, z), (.27, y - .03, z), (.27, -.1, z), (.262, -.13, z), (.24, -.13, z)], .0105, .0105, 'copper', 7, 3, 0)
        s.rod((.27, y - .05, z), (.27, -.09, z), .017, 'm_black', 8)
        s.cyl((.246, y, z), .017, .018, 'brass', 'x', 6, .002)
    louvre(s, (0, .02, -.2), '-z', .38, .28, 9, 'm_ivory')
    louvre(s, (-.239, .03, 0), '-x', .26, .2, 7, 'm_ivory')
    for x in (-.2, .2):
        for z in (-.16, .16):
            screw(s, (x, .223, z), 'y', .012)
    s.box((0, .2235, 0), (.3, .006, .24), 'm_enamel', .002)


@model
def cooler__spin(s):
    """Turns about the front axis; the origin is its hub."""
    s.lathe((0, 0, 0), [(.03, -.008), (.03, .01), (.02, .018), (0, .02)], 'm_cast2', 14, 0, (PI / 2, 0, 0))
    for i in range(5):
        a = i / 5 * TAU
        with s.place((0, 0, 0), (0, 0, a)):
            rows = []
            for r, w, p in ((.024, .05, .7), (.08, .085, .5), (.138, .095, .36)):
                rows.append([(r, math.cos(p) * u * w - math.sin(p) * v, math.sin(p) * u * w + math.cos(p) * v) for u, v in ((-.5, 0), (0, .004), (.5, 0), (0, -.002))])
            s.loft(rows, 'm_sky' if i else 'm_ivory', (False, True))


def ring_of_bricks(s, y0, y1, r0, r1, n, start, rnd, skip=lambda a: False, gap=.012, deep=.03, low=None):
    """One course of a round wall. low: radius at the foot, if the wall leans in."""
    low = low or r1
    for i in range(n):
        a0, a1 = start + i / n * TAU + gap, start + (i + 1) / n * TAU - gap
        if skip((a0 + a1) / 2):
            continue
        out = rnd.uniform(-.003, .003)
        p = lambda a, r, y: (math.cos(a) * r, y, math.sin(a) * r)  # noqa: E731
        am = (a0 + a1) / 2
        c = .006
        rl, rt = low + out, r1 + out
        surf = rnd.choice(('m_brick', 'm_brick', 'm_brick2', 'm_brick3'))
        if s.speck > c:
            s.faces(outward([[p(a, rl, y0), p(b, rl, y0), p(b, rt, y1), p(a, rt, y1)] for a, b in ((a0, am), (am, a1))], (0, y0, 0)), surf)
            continue
        # Its face is bent round the drum, and its edges are worn.
        turns = (a0, a0 + .02, am, a1 - .02, a1)
        face = [[p(a, r - (c if j in (0, 4) else 0), y) for j, a in enumerate(turns)] for r, y in ((rl, y0 + c), (rt, y1 - c))]
        polys = [[face[0][j], face[0][j + 1], face[1][j + 1], face[1][j]] for j in range(4)]
        polys.append([p(a0 + .02, rt, y1 - c), p(am, rt, y1 - c), p(a1 - .02, rt, y1 - c), p(a1, r1 - deep, y1), p(a0, r1 - deep, y1)])
        polys.append([p(a0 + .02, rl, y0 + c), p(am, rl, y0 + c), p(a1 - .02, rl, y0 + c), p(a1, low - deep, y0), p(a0, low - deep, y0)])
        for a, j in ((a0, 0), (a1, 4)):
            polys.append([face[0][j], face[1][j], p(a, r1 - deep, y1 - c), p(a, low - deep, y0 + c)])
        s.faces(outward(polys, p(am, (low + r1) / 2 - deep, (y0 + y1) / 2)), surf)


def embers(s, at, wide, tall, n, k=1.0):
    """A heap of coals against a dark wall that faces the front, and the glow behind it. at: the middle of its foot."""
    rnd = random.Random(n)
    x0, y0, z0 = at
    for surf, w, h, z in (('m_hot', wide, tall, .0012), ('m_hotter', wide * .62, tall * .62, .0024)):
        tops = [(x0 + w * (1 - i / 4), y0 + h * (.55 + .45 * (i % 2)) * (1 - abs(1 - i / 4) ** 3 * .5)) for i in range(9)]
        s.prism([(x0 + w, y0), *tops, (x0 - w, y0)], z0, z0 + z, surf, 0)
    for i in range(n):
        x = x0 + wide * (-.92 + 1.84 * (i + .5) / n)
        s.ball((x, y0 + rnd.uniform(.004, .016) * k, z0 + rnd.uniform(.007, .013)), rnd.uniform(.011, .016) * k, ('m_hot', 'm_soot', 'm_hotter', 'm_soot')[i % 4], (1.15, .85, .8), 6)


@model
def furnace(s):
    rnd = random.Random(5)
    # A kiln: seven courses of brick that lean in towards the neck, held by hoops of iron.
    s.lathe((0, 0, 0), [(.246, -.25), (.25, -.24), (.25, -.215), (.24, -.207), (.2, -.206)], 'stone2', 26)
    mouth = lambda y: (lambda a: abs((a - PI / 2 + PI) % TAU - PI) < (.47 if y < -.03 else .34))  # noqa: E731
    rows = [(-.208, .232), (-.158, .234), (-.108, .234), (-.058, .23), (-.008, .22), (.042, .2), (.092, .17), (.142, .132)]
    s.lathe((0, 0, 0), [(r - .009, y) for y, r in rows], 'mortar', 24)
    for i, ((y0, r0), (y1, r1)) in enumerate(zip(rows, rows[1:])):
        ring_of_bricks(s, y0 + .003, y1 - .003, 0, r1, 13 if i < 5 else 10, i * .24, rnd, mouth(y0) if y0 < .03 else (lambda a: False), low=r0)
    for y, r in ((-.108, .234), (.042, .2)):
        band(s, (0, y, 0), 'y', r, .019, 'm_cast2', 30, False, .006, .014)
    s.cyl((-.13, -.108, .205), .012, .03, 'm_zinc', 'x', 8, .002)
    # Mouth: an arch of wedge bricks, an iron door ajar, embers and the light behind.
    # The kiln bulges and wears a hoop: the dark of the mouth lies in front of both.
    s.prism([(.083, -.2)] + [(math.cos(i / 8 * PI) * .083, -.1 + math.sin(i / 8 * PI) * .07) for i in range(9)] + [(-.083, -.2)], .19, .2415, 'm_hollow', 0)
    embers(s, (0, -.2, .2415), .076, .05, 11)
    for i in range(7):
        a = i / 6 * PI
        s.box((math.cos(a) * .1, -.1 + math.sin(a) * .085, .228), (.034, .042, .054), 'm_brick3' if i % 2 else 'm_brick2', .005, (0, 0, a))
    for x in (-.1, .1):
        for y in (-.185, -.14):
            s.box((x, y, .228), (.038, .04, .054), 'm_brick2' if y < -.15 else 'm_brick3', .005)
    s.box((0, -.206, .24), (.25, .018, .054), 'm_cast2', .004)
    # The door hangs open at the left, with its hinges and a grip.
    with s.place((-.112, -.135, .256), (0, -1.15, 0)):
        s.prism([(-.0, -.062), (.0, .02), (-.02, .05), (-.05, .066), (-.08, .05), (-.1, .02), (-.1, -.062)], -.008, .008, 'm_cast', .004)
        for y in (-.035, .02):
            s.box((-.045, y, .011), (.09, .012, .006), 'm_cast2', .002)
            rivet(s, (-.085, y, .014), 'z', .006)
        s.torus((-.082, -.01, .016), .013, .004, 'm_zinc', 'z', 10, 5)
    # The neck, with a crucible in it, and copper that carries off the vapours.
    s.lathe((0, 0, 0), [(.128, .14), (.136, .15), (.136, .172), (.122, .18), (.112, .178)], 'stone2', 24)
    s.lathe((0, 0, 0), [(.1, .15), (.108, .2), (.118, .236), (.114, .246), (.1, .244), (.094, .222), (0, .216)], 'm_cast2', 24)
    s.lathe((0, 0, 0), [(.0945, .224), (0, .223)], 'm_hot', 20)
    s.lathe((0, 0, 0), [(.066, .2245), (.03, .2265), (0, .2265)], 'm_hotter', 14)
    for a in around(3, PI / 6):
        s.box((math.cos(a) * .125, .2, math.sin(a) * .125), (.03, .05, .026), 'm_cast', .005, (0, -a, 0))
    s.limb([(-.12, .13, -.1), (-.17, .15, -.135), (-.2, .1, -.155), (-.205, .0, -.16), (-.2, -.1, -.16), (-.18, -.17, -.17)], .017, .013, 'copper', 9, 4, 0)
    for p in ((-.2, .1, -.155), (-.2, -.1, -.16)):
        s.torus(p, .017, .006, 'brass', 'y', 12, 5)
    gauge(s, (.105, .092, .147), (1.2, .62, 0), .03, .78)


@model
def stove(s):
    # A stove of clay, thrown on the wheel, with three horns that carry the pot.
    s.lathe((0, 0, 0), [(.2, -.25), (.214, -.244), (.222, -.2), (.216, -.13), (.206, -.075), (.216, -.05), (.23, -.036), (.23, -.02), (.21, -.014), (.18, -.018), (.166, -.05), (.158, -.1), (0, -.11)], 'm_clay', 30)
    for y, r in ((-.226, .2195), (-.066, .2085)):
        s.torus((0, y, 0), r, .007, 'm_clay2', 'y', 30, 5)
    for i, a in enumerate(around(18)):
        # A row of thumb marks.
        if abs((a - PI / 2 + PI) % TAU - PI) > .5:
            rivet(s, (math.cos(a) * .2165, -.145, math.sin(a) * .2165), aim(a), .013, 'm_clay2')
    s.lathe((0, 0, 0), [(.15, -.095), (.08, -.075), (0, -.07)], 'm_ash', 18)
    for i, a in enumerate(around(9, .3)):
        s.ball((math.cos(a) * (.06 + .05 * (i % 2)), -.072, math.sin(a) * (.06 + .05 * (i % 2))), .022, ('m_hot', 'm_soot', 'm_hotter')[i % 3], (1.2, .8, 1), 6)
    # The hole where wood goes in: a rim of clay, embers, two billets and what fell out.
    s.cyl((0, -.182, .2), .069, .048, 'm_hollow', 'z', 18, 0)
    s.torus((0, -.182, .216), .07, .013, 'm_clay2', 'z', 20, 6)
    embers(s, (0, -.24, .224), .05, .046, 8, .7)
    for x, z, t in ((-.022, .27, .12), (.028, .262, -.2)):
        with s.place((x, -.222, z), (PI / 2 - .06, 0, t)):
            s.cyl((0, 0, 0), .0185, .13, 'm_bark', 'y', 9, .003)
            s.cyl((0, .0655, 0), .0155, .002, 'm_endgrain', 'y', 9, 0)
    for a in around(3, .5):
        c, d = math.cos(a), math.sin(a)
        s.lathe((c * .188, 0, d * .188), [(.034, -.03), (.03, .0), (.023, .02), (.012, .03), (0, .032)], 'm_clay', 10)
    # An iron pot, black from below, with a bail of wire, water just off the boil, scallions and a ladle.
    s.lathe((0, 0, 0), [(0, .004), (.09, .008), (.138, .026), (.166, .062), (.176, .108), (.176, .14)], 'm_soot', 30)
    s.lathe((0, 0, 0), [(.176, .14), (.174, .162), (.188, .17), (.192, .178), (.184, .184), (.168, .178), (.162, .16)], 'm_cast', 30)
    s.lathe((0, 0, 0), [(.164, .158), (.1, .159), (0, .16)], 'broth', 26)
    rnd = random.Random(8)
    for i in range(13):
        a, r = rnd.uniform(0, TAU), .02 + .12 * math.sqrt(rnd.random())
        c, d = math.cos(a) * r, math.sin(a) * r
        ring = lambda q, y: [(c + math.cos(b) * q, y, d + math.sin(b) * q) for b in around(7)]  # noqa: B023, E731
        lo, hi = ring(.0105, .16), ring(.0055, .1625)
        decal(s, [[lo[j], lo[(j + 1) % 7], hi[(j + 1) % 7], hi[j]] for j in range(7)], 'green' if i % 3 else 'white')
    for i in range(5):
        a, r = rnd.uniform(0, TAU), .03 + .1 * math.sqrt(rnd.random())
        s.ball((math.cos(a) * r, .1595, math.sin(a) * r), .014, 'm_fat', (1, .3, 1), 8)
    for x in (-1, 1):
        s.box((x * .183, .135, 0), (.02, .04, .05), 'm_cast', .006)
        s.torus((x * .205, .128, 0), .026, .0065, 'm_zinc', 'z', 14, 6)
    s.limb([(.06, .15, -.03), (.09, .2, -.07), (.13, .27, -.12), (.155, .318, -.15)], .0075, .0085, 'bamboo', 7, 3, 0)
    s.torus((.158, .326, -.154), .009, .003, 'rope', 'z', 9, 4)


SURF['m_fat'] = ('f2c25a', .1, 0, 0, 0)


@model
def drill(s):
    feet(s)
    # Gearbox like a bell, with ribs, and the hood that throws the chips aside.
    s.box((0, -.15, 0), (.38, .15, .38), 'm_enamel', .035)
    s.lathe((0, 0, 0), [(.19, -.08), (.186, -.06), (.15, -.03), (.142, .0), (.148, .012), (.13, .024), (.09, .026)], 'm_cast', 28)
    for a in around(8, PI / 8):
        with s.place((0, 0, 0), (0, -a, 0)):
            s.prism([(.14, -.075), (.196, -.075), (.19, -.055), (.15, -.008), (.14, -.008)], -.006, .006, 'm_cast', .002)
    for a in around(8):
        bolt(s, (math.cos(a) * .118, .0225, math.sin(a) * .118), 'y', .011, 'm_zinc', False)
    stripes(s, (0, -.18, .1905), 'z', .3, .042, 7)
    stripes(s, (0, -.15, -.1905), '-z', .3, .05, 7)
    louvre(s, (-.191, -.15, 0), '-x', .16, .07, 4)
    # Motor at the side, with the hose for water that cools the bit.
    fins(s, (.19, -.145, 0), 'x', .056, .068, .05, 3, 'm_cast2', 18)
    label(s, (0, -.128, .1905), 'z', .13, .044, '700 W', size=.025)
    hose(s, [(.13, -.08, .13), (.17, -.02, .17), (.15, .05, .15), (.098, .06, .1)], .013, 'm_blue')
    hose(s, [(-.13, -.08, -.13), (-.17, -.02, -.17), (-.15, .05, -.15), (-.098, .06, -.1)], .013, 'm_blue')
    for p, a in (((.09, .06, .092), -.8), ((-.09, .06, -.092), -.8 + PI)):
        s.box(p, (.04, .03, .03), 'brass', .005, (0, a, 0))


@model
def drill__spin(s):
    """The bit: a cone of steel with two threads that wind up to its point, set with teeth."""
    prof = [(.112, .024), (.118, .04), (.104, .12), (.082, .2), (.056, .29), (.03, .365), (.012, .405), (0, .424)]
    s.lathe((0, 0, 0), prof, 'm_cast', 18)

    def wide(y):
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            if y0 <= y <= y1:
                return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
        return 0
    n = 26
    for k in (0, PI):
        rows = []
        for i in range(n + 1):
            t = i / n
            y = .05 + .345 * t
            a = k + 8.4 * t
            r = wide(y)
            out = .05 * (1 - .75 * t)
            p = lambda d, h: (math.cos(a) * d, y + h, math.sin(a) * d)  # noqa: B023, E731
            rows.append([p(r - .006, .017), p(r + out, .005), p(r + out, -.005), p(r - .006, -.017)])
        s.loft(rows, 'm_zinc', (True, True))
        for i in range(2, n, 3):
            t = i / n
            y, a = .05 + .345 * t, k + 8.4 * t
            r = wide(y) + .05 * (1 - .75 * t)
            s.box((math.cos(a) * r, y + .004, math.sin(a) * r), (.018, .018, .024), 'm_yellow', .003, (0, -a, .35))


@model
def packer(s):
    # An iron portal over a bed of rollers. A crate stands half nailed under the press; it leaves to the front.
    feet(s, .48, .48, r=.015, inset=.034)
    for x in (-.222, .222):
        s.box((x, -.03, 0), (.034, .37, .4), 'm_runner', .008)
        for z in (-.186, .186):
            s.box((x, -.03, z), (.046, .39, .046), 'm_cast', .006)
        panel(s, (x + math.copysign(.017, x), -.05, 0), 'x' if x > 0 else '-x', .2, .22, 'm_enamel')
    # Rollers, a little prouder at the front where a crate rolls off.
    for i in range(6):
        z = -.17 + i * .078
        s.cyl((0, -.196, z), .021, .392, 'm_zinc', 'x', 14, .003)
        for x in (-.19, .19):
            s.cyl((x, -.196, z), .027, .008, 'm_black', 'x', 12, .002)
    s.box((0, -.215, .236), (.4, .02, .014), 'm_cast2', .003)
    stripes(s, (0, -.2045, .236), 'y', .38, .013, 14)
    # The crate: slats with gaps, corner posts and a lid that is not down yet.
    y0, h, w = -.172, .19, .29
    s.box((0, y0 + h / 2, -.012), (w - .03, h - .012, w - .03), 'm_hollow', 0)
    for k in range(3):
        y = y0 + .031 + k * .0635
        for d in (-1, 1):
            s.box((0, y, -.012 + d * w / 2), (w, .052, .014), 'wood' if k % 2 else 'wood2', .003)
            s.box((d * w / 2, y, -.012), (.014, .052, w), 'wood2' if k % 2 else 'wood', .003)
    for x in (-1, 1):
        for z in (-1, 1):
            s.box((x * (w / 2 - .006), y0 + h / 2, -.012 + z * (w / 2 + .009)), (.036, h, .01), 'wood', .003)
            for y in (y0 + .03, y0 + h - .03):
                rivet(s, (x * (w / 2 - .006), y, -.012 + z * (w / 2 + .014)), 'z' if z > 0 else '-z', .006, 'nail')
    for i in range(4):
        s.box((-.108 + i * .072, y0 + h + .013, -.012), (.066, .013, w + .02), 'wood' if i % 2 else 'wood2', .003)
    # The beam on top, with the hopper goods fall into.
    s.box((0, .17, 0), (.49, .05, .42), 'm_runner', .012)
    s.box((0, .197, 0), (.4, .008, .33), 'm_cast2', .003)
    for x in (-.222, .222):
        for z in (-.18, .18):
            bolt(s, (x, .195, z), 'y', .013)
    s.lathe((0, .198, -.01), [(.105, 0), (.112, .004), (.15, .05), (.157, .052), (.157, .047), (.146, .044), (.1, .002)], 'm_zinc', 4, 0, (0, PI / 4, 0))
    s.box((0, .2025, -.01), (.13, .002, .13), 'm_hollow', 0)
    # What it is, and which way things go.
    label(s, (-.045, .17, .211), 'z', .25, .036, 'ĐÓNG THÙNG', 'brass', 'ink')
    led(s, (.135, .17, .211), 'z', 'cyan', .011)
    led(s, (.175, .17, .211), 'z', 'm_yellow', .011)
    # Behind: the motor and its cable.
    s.cyl((0, .1, -.225), .062, .17, 'm_cast', 'x', 20, .006)
    louvre(s, (0, -.06, -.206), '-z', .24, .13, 5)
    gland(s, (.13, .1, -.215), 'x', .012)
    cable(s, [(.145, .1, -.215), (.19, .09, -.235), (.2, .0, -.238), (.19, -.12, -.236), (.2, -.23, -.225)], .008)


@model
def packer__press(s):
    # The press, up: a plate on two guides with a screw between them. It comes down three centimetres onto the lid.
    s.box((0, .084, -.012), (.27, .022, .24), 'm_cast2', .006)
    for x in (-.12, .12):
        s.cyl((x, .14, -.012), .0125, .1, 'm_zinc', 'y', 12, .002)
        s.cyl((x, .1, -.012), .022, .012, 'brass', 'y', 12, .002)
    s.cyl((0, .14, -.012), .021, .1, 'm_zinc', 'y', 14, 0)
    for i in range(4):
        s.torus((0, .1 + i * .013, -.012), .0212, .0034, 'm_cast2', 'y', 14, 4)


@model
def table(s):
    # Five boards on a frame, legs that taper, and a runner of cloth across the middle.
    for i in range(5):
        z = -.2 + i * .1
        s.box((0, .2245, z), (.5, .038, .097), 'wood' if i % 2 else 'wood2', .006)
        for x in (-.21, .21):
            rivet(s, (x, .2435, z + .02), 'y', .006, 'nail')
    for z in (-.19, .19):
        s.box((0, .18, z), (.4, .06, .024), 'wood2', .005)
    for x in (-1, 1):
        s.box((x * .2, .18, 0), (.024, .06, .37), 'wood2', .005)
        for z in (-1, 1):
            c, e = x * .2, z * .19
            rows = [[(c + u * w - x * o, y, e + v * w - z * o) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, w, o in ((-.25, .015, -.012), (-.24, .018, -.012), (.12, .026, 0), (.206, .027, 0))]
            s.loft(rows, 'wood', (True, False))
            screw(s, (c, .165, e + z * .0275), 'z' if z > 0 else '-z', .009, 'nail')
        s.box((x * .206, -.12, 0), (.022, .032, .36), 'wood2', .005)
    s.box((0, -.118, 0), (.4, .03, .034), 'wood', .006)
    for x in (-.222, .222):
        s.box((x, -.118, 0), (.03, .018, .02), 'wood2', .003)
    # The cloth falls down at both ends, with a hem and a fringe.
    s.box((0, .2448, 0), (.21, .004, .5), 'm_runner', 0)
    for z in (-1, 1):
        s.box((0, .165, z * .2535), (.21, .164, .006), 'm_runner', .002)
        s.box((0, .118, z * .2555), (.21, .014, .005), 'm_trim', .001)
        s.box((0, .1, z * .2555), (.21, .006, .005), 'm_trim', .001)
        for i in range(11):
            s.box((-.1 + i * .02, .073, z * .2535), (.006, .024, .004), 'm_trim', 0)
        for x in (-.05, 0, .05):
            # Little flowers printed on it.
            with s.place((x, .15 + (.018 if x == 0 else 0), z * .2568), (0, 0 if z > 0 else PI, 0)):
                for a in around(5, PI / 2):
                    s.faces([[(math.cos(a) * .0095 + math.cos(b) * .0062, math.sin(a) * .0095 + math.sin(b) * .0062, 0) for b in around(6)]], 'm_trim')


# -------------------------------------------------------------------- fun
@model
def lamp(s):
    # A foot of lacquered wood, or a hook when it hangs from a roof.
    s.lathe((0, 0, 0), [(.088, -.25), (.092, -.244), (.088, -.232), (.066, -.226), (.05, -.214), (.05, -.206), (.082, -.2)], 'lacquer', 22)
    s.lathe((0, 0, 0), [(.0505, -.214), (.0555, -.21), (.0505, -.206)], 'brass', 20)
    # Silk that swells between fourteen ribs of bamboo.
    n = 14
    prof = [(.082, -.2), (.128, -.168), (.164, -.118), (.185, -.06), (.192, 0), (.185, .06), (.164, .118), (.128, .168), (.082, .2)]
    rows = []
    for r, y in prof:
        row = []
        for i in range(n * 3):
            a = i / (n * 3) * TAU
            row.append((math.cos(a) * r * (1 if i % 3 == 0 else 1.045), y, math.sin(a) * r * (1 if i % 3 == 0 else 1.045)))
        rows.append([q for i, q in enumerate(row) if i % 3 == 0] if s.speck else row)
    s.loft(rows, 'paper', (False, False))
    for a in around(n):
        if s.speck:
            c, d = math.cos(a), math.sin(a)
            line = s.plain(prof)
            s._cards([([Vector((c * (r + .006) - d * w, y, d * (r + .006) + c * w)) for r, y, w in ((*p, -.0035), (*p, .0035), (*q, .0035), (*q, -.0035))][::-1], 'm_rib') for p, q in zip(line, line[1:])], lambda _, m=Vector((c, 0, d)): m)
            continue
        s.limb([(math.cos(a) * (r + .0035), y, math.sin(a) * (r + .0035)) for r, y in prof], .0032, .0032, 'm_rib', 3, 1, 0)
    for y, r in ((-.2, .083), (.2, .083)):
        s.torus((0, y, 0), r, .009, 'brass', 'y', 22, 6)
    s.lathe((0, 0, 0), [(.084, .2), (.09, .206), (.09, .218), (.066, .228), (.03, .232), (.026, .24), (0, .242)], 'lacquer', 22)
    s.torus((0, .252, 0), .018, .0052, 'brass', 'z', 14, 5)
    # Beads and short tassels round the rim.
    for a in around(4, PI / 4):
        c, d = math.cos(a) * .09, math.sin(a) * .09
        s.ball((c, .197, d), .011, 'm_yellow', seg=7)
        s.lathe((c * 1.02, .15, d * 1.02), [(.0125, 0), (.007, .036), (.004, .04)], 'm_quick', 6)


@model
def horn(s):
    # A box of wood with a crank of brass, like the gramophone at the tea house.
    feet(s, .42, t=.022, surf='wood2', r=.013, inset=.034)
    s.box((0, -.165, 0), (.32, .125, .32), 'wood', .014)
    s.box((0, -.105, 0), (.34, .018, .34), 'wood2', .006)
    panel(s, (0, -.165, .1605), 'z', .2, .085, 'm_enamel', .008)
    for i in range(4):
        s.box((-.055 + i * .022, -.165, .17), (.009, .05, .004), 'm_hollow', 0)
    # Two notes joined by a beam.
    for x in (.036, .07):
        s.lathe((x, -.184, .169), [(.011, 0), (0, .002)], 'ink', 10, 0, (PI / 2, 0, 0))
        s.box((x + .009, -.166, .17), (.003, .038, .001), 'ink', 0)
    s.box((.062, -.148, .17), (.037, .008, .001), 'ink', 0, (0, 0, .1))
    s.rod((.16, -.165, 0), (.196, -.165, 0), .009, 'brass', 8)
    s.box((.196, -.142, .0), (.01, .06, .016), 'brass', .003)
    s.rod((.19, -.115, 0), (.226, -.115, 0), .0095, 'lacquer', 8)
    s.lathe((0, 0, 0), [(.06, -.097), (.058, -.082), (.036, -.072), (.034, -.05), (.042, -.044)], 'brass', 20)
    cable(s, [(0, -.19, -.16), (0, -.2, -.2), (.01, -.23, -.22), (.01, -.243, -.24)], .008)


@model
def horn__cone(s):
    """The flower of brass that sings; it trembles about its throat, the origin."""
    prof = [(.03, 0), (.032, .05), (.04, .09), (.06, .13), (.095, .17), (.145, .205), (.19, .226)]
    n = 9
    rows = []
    for j, (r, y) in enumerate(prof):
        k = (j / (len(prof) - 1)) ** 2
        row = []
        for i in range(n * 4):
            a = i / (n * 4) * TAU
            # Petals: each one arches, and curls over at the rim.
            w = abs(math.sin(a * n / 2)) ** .6
            row.append((math.cos(a) * r * (1 - .12 * k * (1 - w)), y + .02 * k * w, math.sin(a) * r * (1 - .12 * k * (1 - w))))
        rows.append(row)
    s.loft(rows, 'm_enamel', (False, False), True)
    inner = [[(x * .94, y + .006, z * .94) for x, y, z in row] for row in rows]
    s.loft(inner[::-1], 'brass', (False, False), True)
    s.loft([rows[-1], [(x * 1.02, y + .006, z * 1.02) for x, y, z in rows[-1]], inner[-1]], 'brass', (False, False), True)
    s.lathe((0, 0, 0), [(.029, .052), (0, .05)], 'm_hollow', 14)
    s.torus((0, .004, 0), .033, .006, 'brass', 'y', 18, 6)
    s.torus((0, .088, 0), .0415, .004, 'brass', 'y', 20, 5)


FLARES = (('m_enamel', 'm_yellow', .02), ('m_red', 'm_ivory', -.03), ('m_blue', 'm_yellow', .0), ('m_enamel', 'm_ivory', -.015))
SPOTS = ((-.098, -.098), (.098, -.098), (-.098, .098), (.098, .098))


@model
def firework(s):
    # Four mortars of rolled paper in a crate, each with a wrapper of its own.
    s.box((0, -.235, 0), (.44, .03, .44), 'wood2', .008)
    for y in (-.17, .03):
        for k in (-1, 1):
            s.box((0, y, k * .196), (.42, .045, .018), 'wood', .005)
            s.box((k * .196, y, 0), (.018, .045, .374), 'wood', .005)
            for q in (-.18, .18):
                rivet(s, (q, y, k * .2055), 'z' if k > 0 else '-z', .007, 'nail')
    for x in (-.196, .196):
        for z in (-.196, .196):
            s.box((x, -.09, z), (.03, .29, .03), 'wood2', .005)
    for (x, z), (a, b, d) in zip(SPOTS, FLARES):
        top = .185 + d
        s.lathe((x, 0, z), [(.078, -.22), (.078, top), (.074, top + .005), (.064, top), (.064, top - .06)], a, 20)
        s.lathe((x, 0, z), [(.0645, top - .02), (0, top - .05)], 'm_soot', 14)
        for y in (.1 + d, .13 + d):
            s.torus((x, y, z), .078, .0045, b, 'y', 20, 4)
        # Stars on the wrapper that faces out.
        for t in (0, 1):
            n = Vector((0, 0, 1 if z > 0 else -1)) if t else Vector((1 if x > 0 else -1, 0, 0))
            with s.place((x + n.x * .0788, .078 + d, z + n.z * .0788), (0, math.atan2(n.x, n.z), 0)):
                s.faces([[(math.sin(i * PI / 5) * (.02 if i % 2 == 0 else .0085), math.cos(i * PI / 5) * (.02 if i % 2 == 0 else .0085), 0) for i in range(10)][::-1]], b)
        s.torus((x, -.05, z), .0785, .0055, 'rope', 'y', 18, 5)
    s.box((0, -.17, .2065), (.15, .036, .003), 'm_ivory', .001)
    s.text((0, -.17, .2083), 'PHÁO HOA', .019, 'inkred', (0, 0, 0), .13)


@model
def firework__cap(s):
    """Paper lids, pointed rockets and the fuses that join them: gone once they have been lit."""
    for (x, z), (a, b, d) in zip(SPOTS, FLARES):
        top = .19 + d
        s.lathe((x, 0, z), [(.074, top), (.07, top + .008), (.036, top + .02), (.03, top + .03)], 'm_trim', 16, .05)
        s.lathe((x, 0, z), [(.034, top + .02), (.034, top + .05), (.02, top + .085), (0, top + .11)], b, 10)
        s.limb([(x, top + .016, z), (x * .6, top + .03, z * .6), (x * .25, .235, z * .25), (0, .225, 0)], .0042, .0042, 'rope', 4, 3, 0)
    s.limb([(0, .225, 0), (.0, .26, .03), (.03, .28, .06), (.05, .275, .1)], .0055, .0045, 'rope', 5, 3, 0)
    s.ball((.052, .275, .105), .009, 'm_quick', seg=7)
