"""What tells of the work done at the three places that the great orders lead to: the yard where goods wait, the quay below the
smithy, the top of the windy hill. d_* lie where they are and nobody can touch them, so all of it is flat, or stands against a wall."""
import math
import random

from mathutils import Vector

from fittings import FLAT, around, band, coil, decal, on, rivet, stripes
from isles import hammer, tongs

PI, TAU = math.pi, math.tau
SPOTS = {}


def model(fn):
    SPOTS[fn.__name__] = fn
    return fn


def blot(s, x, z, r, y, surf, seed=0, n=14, kz=1.0):
    """A flat stain with a ragged edge."""
    rnd = random.Random(seed)
    decal(s, [[(x + math.cos(a) * r * k, y, z + math.sin(a) * r * k * kz) for a, k in ((a, rnd.uniform(.72, 1.08)) for a in around(n))]], surf)


def soles(s, x, z, yaw, y, surf, wide=.13):
    """Where somebody is to stand: the soles of two shoes in worn paint, their toes towards -Z before the turn."""
    with s.place((x, y, z), (0, yaw, 0)):
        for k in (-1, 1):
            with s.place((k * wide, 0, 0), (0, -k * .14, 0)):
                decal(s, [[(math.cos(a) * .072, 0, -.08 + math.sin(a) * .105) for a in around(12)]], surf)
                decal(s, [[(math.cos(a) * .055, 0, .105 + math.sin(a) * .055) for a in around(10)]], surf)


def words(s, x, z, y, body, h, surf, yaw=0.0, wide=None):
    s.text((x, y, z), body, h, surf, (FLAT[0], yaw, 0), wide)


def chain(s, pts, r=.034, thick=.0095, surf='iron2'):
    """Links that lie one in the other along a line on the ground."""
    p = [Vector(q) for q in pts]
    step = r * 1.55
    way, k = 0.0, 0
    for a, b in zip(p, p[1:]):
        d = b - a
        while way < d.length:
            at = a + d * (way / d.length)
            s.torus(at, r, thick, surf, 'y', 9, 4, 1, (.62 if k % 2 else -.62, math.atan2(-d.z, d.x), 0))
            way += step
            k += 1
        way -= d.length


def shovel(s, l=1.0):
    """Its blade at the origin, pointing down; the handle goes up."""
    s.rod((0, .16, 0), (0, l, 0), .016, 'wood', 8)
    s.rod((0, .12, 0), (0, .3, 0), .021, 'iron2', 8)
    s.loft([[(-.1, .15, .012), (0, .16, -.012), (.1, .15, .012), (.1, .15, .02), (0, .16, -.002), (-.1, .15, .02)],
            [(-.105, .0, .014), (0, .0, -.012), (.105, .0, .014), (.105, .0, .02), (0, .0, -.004), (-.105, .0, .02)],
            [(-.05, -.12, .004), (0, -.15, .0), (.05, -.12, .004), (.05, -.12, .01), (0, -.15, .006), (-.05, -.12, .01)]], 'steel')
    for x in (-.045, .045):
        s.rod((x * .3, l - .01, 0), (x, l + .08, 0), .011, 'wood', 6)
    s.rod((-.062, l + .085, 0), (.062, l + .085, 0), .014, 'wood2', 7)


def ingot(s, at, yaw, surf, l=.3):
    x, y, z = at
    with s.place((x, y, z), (0, yaw, 0)):
        s.box((0, .035, 0), (l, .07, .12), surf, .012, taper=.78)


@model
def d_storeyard(s):
    """The yard where goods wait: sleepers sunk into the lawn, a steel plate for each of nine crates, and in paint where two beans take hold of a heavy one. It is read from +Z."""
    rnd = random.Random(8)
    w, d, top = 5.0, 4.7, .02
    s.box((0, .004, 0), (w - .1, .008, d - .1), 'dark', 0)
    n = 19
    k = d / n
    for i in range(n):
        z = -d / 2 + (i + .5) * k
        # Where something is written there is no joint below it.
        cut = rnd.choice((-.55, 0, .5, 0)) if z < 1.4 else rnd.choice((-1.8, 1.8))
        for a, b in ((-w / 2, cut), (cut, w / 2)):
            l = b - a - .014
            s.tone = rnd.uniform(.74, 1.08)
            s.box(((a + b) / 2 + rnd.uniform(-.012, .012), top - .045 + rnd.uniform(-.003, .002), z), (l, .09, k - .026), rnd.choice(('wood2', 'wood2', 'wood')), .014)
            s.tone = 1
            # Dogs of iron hold the ends of the sleepers down.
            for x in (a + .09, b - .09):
                s.box((x, top - .001, z), (.045, .008, .1), 'iron2', 0)
                with s.place((x, top + .003, z), FLAT):
                    for e in (-.03, .03):
                        s.stud((0, e, 0), .012, .007, 'nail', 6)
    # Kerbstones round it, level with the ground.
    for side in (-1, 1):
        for long, off, turn in ((w + .3, d / 2 + .09, 0), (d, w / 2 + .09, PI / 2)):
            at = -long / 2
            while at < long / 2 - .05:
                l = min(rnd.uniform(.38, .66), long / 2 - at)
                m = at + l / 2
                p = (m, -.02, side * off) if not turn else (side * off, -.02, m)
                s.tone = rnd.uniform(.86, 1.1)
                s.box(p, ((l - .02, .1, .16) if not turn else (.16, .1, l - .02)), rnd.choice(('stone', 'stone2')), .022, (0, rnd.uniform(-.02, .02), 0))
                s.tone = 1
                at += l
    # Nine plates of tread steel, just where the rules put the goods, and in that order.
    y = top + .008
    for i in range(9):
        cx, cz = (i % 3 - 1) * .75, (i // 3 - 1) * .75
        s.tone = (1, .93, .95, 1.04, .97)[i * 2 % 5]
        s.box((cx, top + .002, cz), (.735, .012, .735), 'm_cast', .004)
        lozenge = []
        for a in range(7):
            for b in range(7):
                x, z = cx + (a - 3) * .1, cz + (b - 3) * .1
                if abs(x - cx) < .16 and abs(z - cz) < .21:
                    continue
                e, f = (.034, .011) if (a + b) % 2 else (.011, .034)
                q = [Vector((x - e, y, z)), Vector((x, y, z + f)), Vector((x + e, y, z)), Vector((x, y, z - f))]
                tip = Vector((x, y + .004, z))
                lozenge += [[q[j], q[(j + 1) % 4], tip] for j in range(4)]
        s.faces(lozenge, 'iron')
        s.tone = 1
        with s.place((cx, y, cz), FLAT):
            for a in (-1, 1):
                for b in (-1, 1):
                    s.stud((a * .335, b * .335, 0), .016, .008, 'm_zinc', 7)
        # Its number, and the corners of what belongs there.
        words(s, cx, cz, y + .0015, str(i + 1), .26, 'm_yellow')
        for a in (-1, 1):
            for b in (-1, 1):
                for u, v in ((.09, .02), (.02, .09)):
                    x, z = cx + a * (.3 - u / 2), cz + b * (.3 - v / 2)
                    decal(s, [[(x - u / 2, y + .005, z + v / 2), (x + u / 2, y + .005, z + v / 2), (x + u / 2, y + .005, z - v / 2), (x - u / 2, y + .005, z - v / 2)]], 'm_yellow')
        # Rust where iron has stood in the rain.
        for j in range(1 + i % 2):
            a, r = rnd.uniform(0, TAU), rnd.uniform(.035, .06)
            x, z = cx + math.cos(a) * .23, cz + math.sin(a) * .23
            s.tone = (rnd.uniform(1.2, 1.5), .9, .66)
            blot(s, x, z, r, y + .0045 + j * .0002, 'm_cast', i * 7 + j, 11)
            blot(s, x + r * .1, z, r * .72, y + .0051 + j * .0002, 'm_cast2', i * 7 + j + 40, 11)
            s.tone = 1
    # Mind your toes.
    for side in (-1, 1):
        stripes(s, (0, top, side * 1.205), 'y', 2.54, .13, 13)
        stripes(s, (side * 1.205, top, 0), (0, PI / 2, 0), 2.28, .13, 12)
    words(s, 0, 1.62, top + .003, 'KHO HÀNG', .34, 'chalk')
    words(s, 0, 2.02, top + .003, 'NẶNG THÌ HAI ĐẬU CÙNG KHIÊNG', .12, 'm_yellow')
    # Two carriers to a crate, face to face.
    for z in (-.75, 0, .75):
        for side in (-1, 1):
            soles(s, side * 1.62, z, side * PI / 2, top + .003, 'chalk', .115)
    # What is left lying about: a chain in rings with its hook, a crowbar, wedges, an oil can.
    ring = [(1.95 + math.cos(i * .42) * (.27 - i * .0035), top + .02 + .026 * (i // 15), -1.92 + math.sin(i * .42) * (.27 - i * .0035)) for i in range(44)]
    chain(s, [*ring, (1.62, top + .02, -1.72), (1.38, top + .02, -1.86)])
    s.limb([(1.36, top + .02, -1.87), (1.27, top + .02, -1.88), (1.19, top + .02, -1.93), (1.2, top + .02, -2.01), (1.27, top + .02, -2.03)], .02, .009, 'm_red', 7, 4, 0)
    with s.place((-.5, top + .013, -1.8), (0, .22, 0)):
        s.rod((-.4, 0, 0), (.36, 0, 0), .013, 'm_blue', 7)
        s.limb([(.36, 0, 0), (.42, .01, 0), (.455, .045, 0), (.45, .08, 0)], .013, .008, 'steel', 7, 3, 0)
        s.box((-.42, 0, 0), (.09, .008, .028), 'steel', .002)
    for i, (x, z, a) in enumerate(((-1.5, -1.9, .3), (-1.68, -1.75, 1.4), (-1.56, -1.67, -.5))):
        with s.place((x, top, z), (0, a, 0)):
            s.loft([[(-.1, 0, -.045), (-.1, 0, .045), (-.1, .075, .045), (-.1, .075, -.045)], [(.11, 0, -.045), (.11, 0, .045), (.11, .008, .045), (.11, .008, -.045)]], ('wood', 'cane', 'wood')[i])
    with s.place((2.2, top, 1.86), (0, 2.4, 0)):
        s.lathe((0, 0, 0), [(.07, 0), (.072, .01), (.072, .1), (.05, .125), (.016, .17), (.016, .185), (0, .186)], 'm_green', 18)
        s.limb([(0, .17, 0), (.02, .215, 0), (.09, .25, 0), (.17, .26, 0)], .012, .005, 'brass', 6, 3, 0)
        s.torus((-.07, .07, 0), .035, .006, 'm_green', 'z', 12, 5)
        band(s, (0, .055, 0), 'y', .073, .02, 'm_ivory', 18, False)
    blot(s, 2.1, 1.74, .1, top + .0035, 'm_soot', 4)
    # Grass comes up between the stones.
    for i in range(26):
        side = rnd.randrange(4)
        m = rnd.uniform(-2.3, 2.3)
        x, z = ((m, d / 2 + .01), (m, -d / 2 - .01), (w / 2 + .01, m), (-w / 2 - .01, m))[side]
        for j in range(3):
            a = rnd.uniform(0, TAU)
            h = rnd.uniform(.05, .11)
            s.blade((x, 0, z), (x + math.cos(a) * h * .5, h, z + math.sin(a) * h * .5), .016, .003, 'leaf2' if j else 'leaf', .002)


@model
def d_quayforge(s):
    """The quay of the island of fire, its middle at (97.5, -53) of the map: coal for the smithy against one wall, iron and a barrow against the other, and what becomes of ice cream that lands here."""
    rnd = random.Random(3)
    # A bay of old planks that keeps the coal together.
    with s.place((-.02, 0, -5.5), (0, .04, 0), .92):
        for x in (-.95, .95):
            for i in range(3):
                s.tone = rnd.uniform(.8, 1.1)
                s.box((x, .1 + i * .17, -.12), (.045, .16, .95 - i * .12), 'wood2', .01, (0, 0, rnd.uniform(-.02, .02)))
            s.tone = 1
            s.box((x + .035 * (1 if x > 0 else -1), .28, .3), (.05, .6, .06), 'wood', .01)
        s.box((0, .07, .34), (1.86, .14, .045), 'wood2', .01)
        s.ball((0, .02, -.12), 1, 'm_soot', (.86, .4, .44), 18)
        for i in range(170):
            a, r = i * 2.4, math.sqrt((i + .5) / 170)
            x, z = math.cos(a) * r * .88, -.12 + math.sin(a) * r * .43
            s.rock((x, .03 + .4 * math.sqrt(max(0, 1 - r * r)), z), rnd.uniform(.045, .085), 'x_coal' if i % 5 else 'chip', i, .82, 1, .12)
        for i, (x, z, r) in enumerate(((.42, .52, .05), (.2, .6, .035), (-.5, .55, .06), (.72, .62, .03), (-.15, .72, .04), (-.72, .7, .028))):
            s.rock((x, r * .55, z), r, 'x_coal', i + 90, .8, 1, .1)
        for i, (x, z, r) in enumerate(((.25, .6, .3), (-.4, .62, .24), (.75, .55, .16))):
            blot(s, x, z, r, .004 + i * .001, 'm_soot', i + 3, 13, .55)
        with s.place((.3, .42, .02), (.42, .3, -.12)):
            shovel(s, .92)
        s.box((-.5, .36, .368), (.62, .2, .02), 'wood', .006, (0, 0, .03))
        s.text((-.5, .36, .379), 'THAN LÒ RÈN', .085, 'chalk', (0, 0, .03), .56)
    # Iron on a pallet by the other wall; the last bar is still hot.
    with s.place((-.2, 0, 5.52), (0, PI + .08, 0)):
        for z in (-.24, 0, .24):
            s.box((0, .035, z), (.86, .07, .08), 'wood2', .008)
        for i in range(6):
            s.tone = rnd.uniform(.85, 1.1)
            s.box((-.375 + i * .15, .082, 0), (.125, .024, .62), 'wood', .006, (0, rnd.uniform(-.02, .02), 0))
        s.tone = 1
        for row, (m, turned) in enumerate(((4, 0), (3, 1), (2, 0))):
            for i in range(m):
                o = (i - (m - 1) / 2) * .16
                for e in ((-.17, .17) if row < 2 else (0,)):
                    p = (e, .095 + row * .071, o) if not turned else (o, .095 + row * .071, e * .9)
                    ingot(s, p, (PI / 2 if turned else 0) + rnd.uniform(-.05, .05), 'copper' if (row, i) == (1, 0) else 'iron')
        ingot(s, (.02, .308, .01), .5, 'k_ember')
    # The tub it is quenched in, with tongs across it.
    with s.place((.72, 0, 5.42)):
        s.lathe((0, 0, 0), [(.21, 0), (.24, .02), (.262, .34), (.268, .36), (.236, .36), (.23, .3), (0, .3)], 'wood2', 20)
        s.cyl((0, .303, 0), .23, .006, 'water', 'y', 20, 0)
        for y in (.07, .27):
            band(s, (0, y, 0), 'y', .243 + y * .06, .032, 'iron2', 20)
        with s.place((-.1, .378, .02), (0, .3, PI / 2)):
            tongs(s, .82)
    with s.place((1.15, .02, 5.2), (PI / 2, 0, 1.1)):
        hammer(s, .4, .13)
    # A barrow full of black glass from the lava.
    with s.place((1.98, 0, 5.3), (0, .42, 0)):
        rows = []
        for x, y0, wide, hi in ((-.42, .3, .2, .52), (.36, .26, .16, .5)):
            rows.append([(x, y0, -wide), (x, y0, wide), (x - .07 if x < 0 else x + .12, hi, wide + .12), (x - .07 if x < 0 else x + .12, hi, -wide - .12)])
        s.loft(rows, 'm_red', (True, True))
        s.box((-.0, .513, 0), (.84, .006, .54), 'm_soot', 0, (0, 0, -.022))
        for i in range(34):
            x, z = rnd.uniform(-.36, .38), rnd.uniform(-.21, .21)
            s.rock((x, .5 + .13 * (1 - (x / .5) ** 2) * (1 - (z / .3) ** 2), z), rnd.uniform(.05, .095), ('x_obsid', 'x_obsid2')[i % 2], i, .8, 1, .16)
        s.torus((.6, .17, 0), .14, .034, 'm_tyre', 'z', 20, 8)
        s.cyl((.6, .17, 0), .11, .045, 'iron2', 'z', 16, .008)
        s.cyl((.6, .17, 0), .025, .22, 'm_zinc', 'z', 10, .004)
        for side in (-1, 1):
            s.limb([(.62, .17, side * .1), (.2, .24, side * .17), (-.45, .33, side * .23), (-1.0, .44, side * .27)], .02, .019, 'wood', 8, 3, 0)
            s.cyl((-.98, .435, side * .268), .025, .16, 'rubber', 'x', 10, .006, None, (0, 0, -.18))
            s.limb([(-.25, .3, side * .2), (-.33, .12, side * .23), (-.36, .015, side * .24)], .016, .016, 'iron2', 7, 2, 0)
    # A slate against the wall for whoever brings ice cream.
    with s.place((-.72, 0, 5.78), (.0, PI - .1, 0)):
        with s.place((0, .02, 0), (-.24, 0, 0)):
            for x in (-.3, .3):
                s.box((x, .42, 0), (.05, .88, .035), 'wood', .008)
            s.box((0, .84, 0), (.64, .05, .04), 'wood', .008)
            s.box((0, .5, 0), (.56, .64, .02), 'slate', .003)
            s.box((0, .16, 0), (.6, .045, .05), 'wood2', .008)
            s.text((0, .735, .012), 'KEM LẠNH', .085, 'chalk', (0, 0, 0), .48)
            s.text((0, .245, .012), 'CHẬM LÀ CHẢY!', .052, 'k_pink', (0, 0, 0), .5)
            # A cone in chalk, and the way up to the smithy.
            f = lambda pts, surf, z=.0125: s.faces([[(x, y, z) for x, y in pts]], surf)  # noqa: E731
            f([(.15, .31), (.205, .47), (.095, .47)], 'k_cone')
            f([(.15 + math.cos(a) * .068, .505 + math.sin(a) * .06) for a in around(14)], 'k_pink', .013)
            f([(.15 + math.cos(a) * .052, .575 + math.sin(a) * .05) for a in around(14)], 'k_cream', .0135)
            f([(.1, .47), (.11, .425), (.125, .47)], 'k_pink', .0134)
            f([(-.0, .455), (-.0, .5), (-.12, .5), (-.12, .536), (-.215, .478), (-.12, .42), (-.12, .455)], 'chalk')
    # Somebody was too slow.
    blot(s, 1.55, -3.2, .27, .005, 'k_pink', 11, 20, .8)
    blot(s, 1.42, -3.12, .15, .0065, 'k_cream', 12, 16, .8)
    for i, (x, z, r) in enumerate(((1.95, -3.05, .05), (2.18, -2.9, .035), (2.36, -2.86, .024), (1.16, -3.42, .04))):
        blot(s, x, z, r, .005, 'k_pink' if i % 2 else 'k_cream', i + 20, 10)
    s.ball((1.5, .035, -3.18), .075, 'k_pink', (1, .62, 1), 14)
    with s.place((1.56, .075, -3.2), (0, .5, 1.95)):
        s.lathe((0, 0, 0), [(.006, -.02), (.05, .15), (.054, .165), (.044, .166), (0, .15)], 'k_cone', 14)
        for y in (.05, .1):
            s.torus((0, y, 0), .012 + y * .27, .0025, 'k_cone2', 'y', 14, 4)
    # Ropes and a mooring ring by the kerb, clinker trodden into the floor.
    s.torus((-.55, .012, 1.4), .07, .012, 'iron2', 'y', 16, 6)
    s.box((-.55, .012, 1.33), (.06, .024, .05), 'iron2', .006)
    for i in range(3):
        s.torus((-.4 + i * .012, .022 + i * .034, 2.35), .2 - i * .012, .02, 'rope', 'y', 22, 6, 1, (.03 * (i % 2), 0, .02))
    s.limb([(-.22, .02, 2.3), (-.05, .018, 2.1), (.08, .018, 2.18), (.13, .018, 2.4)], .018, .015, 'rope', 6, 4, 0)


# From the middle of the court: where each wind comes from, what it is called, and its letter.
WINDS = ((0, 'B', 'GIÓ BẤC'), (-PI / 2, 'Đ', 'GIÓ CHƯỚNG'), (PI, 'N', 'GIÓ NỒM'), (PI / 2, 'T', 'GIÓ LÀO'))


@model
def d_hillwind(s):
    """The top of the windy hill, its middle that of the court: a rose of the four winds inlaid round it."""
    for a, letter, name in WINDS:
        with s.place((0, 0, 0), (0, a, 0)):
            # An inlaid stone with a brass rim, a dart that points out of it.
            s.cyl((0, .002, -4.95), .37, .012, 'slate', 'y', 32, 0)
            s.torus((0, .006, -4.95), .37, .013, 'brass', 'y', 32, 5)
            s.torus((0, .008, -4.95), .3, .005, 'brass', 'y', 32, 4)
            words(s, 0, -4.95, .0095, letter, .33, 'letters')
            decal(s, [[(-.1, .008, -5.4), (.1, .008, -5.4), (0, .008, -5.72)], [(-.19, .0085, -5.36), (-.14, .0085, -5.36), (-.02, .0085, -5.72)], [(.14, .0085, -5.36), (.19, .0085, -5.36), (.02, .0085, -5.72)]], 'brass')
            words(s, 0, -6.0, .009, name, .19, 'lacquer2')
            for x in (-1, 1):
                decal(s, [[(x * .42 - .0, .008, -4.9), (x * .42, .008, -5.0), (x * .9, .008, -4.95)][::1 if x < 0 else -1]], 'brass')
    # Darts for the winds in between.
    for i in range(4):
        with s.place((0, 0, 0), (0, PI / 4 + i * PI / 2, 0)):
            decal(s, [[(-.055, .008, -4.72), (.055, .008, -4.72), (0, .008, -5.2)]], 'brass')
            s.cyl((0, .004, -4.62), .045, .01, 'brass', 'y', 14, 0)


@model
def d_hilltools(s):
    """What whoever mends windmills has left on the hill, by the foot of the lantern pole a toolbox, copper wire, weights, a blade that waits for its mill."""
    with s.place((-.52, 0, -.12), (0, 2.5, 0)):
        s.box((0, .085, 0), (.46, .17, .2), 'm_red', .012)
        s.box((0, .165, 0), (.42, .02, .16), 'm_soot', 0)
        s.box((0, .22, -.13), (.46, .11, .018), 'm_red', .006, (-.35, 0, 0))
        for x in (-.15, .15):
            s.box((x, .15, .102), (.04, .05, .008), 'm_zinc', .002)
        s.limb([(-.17, .18, .0), (-.17, .29, 0), (.17, .29, 0), (.17, .18, 0)], .01, .01, 'm_zinc', 7, 4, 0)
        for x, z, surf, l in ((-.12, .03, 'm_yellow', .13), (-.03, .045, 'm_blue', .1), (.08, .02, 'm_green', .12)):
            s.cyl((x, .2, z), .014, l, surf, 'x', 8, .004, None, (0, .2, .12))
        s.box((.02, .185, -.03), (.26, .012, .03), 'steel', .003, (0, -.12, .04))
    with s.place((.1, .012, .22), (0, .5, 0)):
        s.box((0, 0, 0), (.24, .01, .026), 'steel', .003)
        for x in (-.13, .13):
            s.torus((x, 0, 0), .026, .009, 'steel', 'y', 12, 5, .78, (0, 0 if x > 0 else PI, 0))
    with s.place((-.88, 0, -.48)):
        coil(s, (0, .03, 0), 'y', .14, .15, 9)
        for y in (.015, .195):
            s.cyl((0, y, 0), .19, .026, 'wood', 'y', 22, .006)
        s.cyl((0, .21, 0), .04, .008, 'dark', 'y', 12, 0)
        s.limb([(.14, .08, .02), (.24, .02, .1), (.34, .008, .06), (.44, .008, .16), (.4, .008, .27)], .005, .005, 'm_wire', 5, 4, 0)
    # Weights of stone with a rope through them.
    for i, (x, z, r) in enumerate(((.48, .42, .16), (.86, .6, .13))):
        s.lathe((x, 0, z), [(r * .9, 0), (r, .03), (r * .96, .16), (r * .8, .2), (0, .205)], 'stone2', 16)
        s.torus((x, .2, z), .07, .013, 'rope', 'z', 16, 6, .5, (0, i * .8 + .3, 0))
        words(s, x, z + r * .5, .2065, '10', .05, 'ink')
    with s.place((.68, .02, .04), (0, .28, 0)):
        rows = []
        for x, c, t in ((-.6, .05, .032), (-.5, .07, .022), (-.3, .09, .018), (.1, .07, .012), (.45, .045, .008), (.62, .018, .004)):
            rows.append([(x, 0, -c), (x, t, -c * .35), (x, t * .7, c * .5), (x, .0, c)])
        s.loft(rows, 'white')
        s.box((-.66, .014, 0), (.14, .028, .07), 'iron2', .006)
        for x in (-.7, -.63):
            rivet(s, (x, .028, 0), 'y', .011, 'm_zinc')
        decal(s, [[(.47, .0095, .03), (.56, .008, .022), (.56, .008, -.022), (.47, .0095, -.03)]], 'm_red')


@model
def t_whirlpole(s):
    """A bamboo stick in a small cairn; `t_whirl` turns on its tip, 1 m above the ground."""
    s.rod((0, 0, 0), (0, 1, 0), .012, 'bamboo', 7)
    for y in (.3, .62, .9):
        s.torus((0, y, 0), .0125, .0035, 'bamboo2', 'y', 8, 4)
    s.ball((0, 1, 0), .018, 'red', seg=8)
    s.rod((0, 1, 0), (0, 1, .05), .006, 'brass', 6)
    for i in range(6):
        a, r = i * TAU / 6 + .3, .052 + .014 * math.sin(i * 2.3)
        s.rock((math.cos(a) * .074, r * .5, math.sin(a) * .074), r, ('stone', 'stone2')[i % 2], i, .72, 1, .08)
    for i in range(3):
        a = i * TAU / 3
        s.rock((math.cos(a) * .036, .095, math.sin(a) * .036), .042, ('stone2', 'stone')[i % 2], i + 9, .72, 1, .08)


@model
def t_whirl(s):
    """The wheel of a pinwheel, of folded paper, its axle along Z: every other sail takes the paint."""
    n, r = 6, .27
    for k in range(n):
        t = k * TAU / n
        u, v = Vector((math.cos(t), math.sin(t), 0)), Vector((math.cos(t + TAU / n), math.sin(t + TAU / n), 0))
        o = Vector((0, 0, 0))
        # One half of the paper lies flat, the other is bent over to the middle and catches the wind.
        tip, bend, over = o + u * r, o + (u * .55 + v * .5) * r + Vector((0, 0, .018)), o + (u * .3 + v * .32) * r + Vector((0, 0, .062))
        hub = Vector((0, 0, .046))
        surf = 'cloth' if k % 2 else 'linen'
        for pts in ([o, tip, bend], [tip, over, bend], [hub, over, tip]):
            s._cards([(pts, surf), ([p.copy() for p in pts[::-1]], surf)], lambda p, u=u: Vector((p.x * 2, p.y * 2, .5)))
    s.ball((0, 0, .056), .022, 'gold', (1, 1, .6), 10)
