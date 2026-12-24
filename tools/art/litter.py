"""What lies on the ground of each island: beach vines, driftwood and the line of weed the tide left; cinders, vents and first ferns on
the lava; ridges the wind blew out of the snow. All of it is low, nobody bumps into it, and it comes with the second file."""
import math
import random

import kit
from landmarks import on
from mathutils import Vector
from nature import gem
from stone import block
from things import scallop
from wood import log

PI, TAU = math.pi, math.tau
LITTER = {}
for k, v in {'x_weed': ('4c4a1e', .7, 0, 0, 0), 'x_weed2': ('77632b', .7, 0, 0, 0), 'x_weed3': ('7d3328', .65, 0, 0, 0), 'x_dune': ('8f9a52', .85, 0, 0, 0), 'x_dune2': ('c6bb78', .85, 0, 0, 0), 'x_bleach': ('b7a68d', .92, 0, 0, 0),
             'x_bleach2': ('93826c', .95, 0, 0, 0), 'x_peb': ('c39f80', .8, 0, 0, 0), 'x_dry': ('b48b50', .88, 0, 0, 0), 'x_dry2': ('94683a', .9, 0, 0, 0), 'x_husk': ('76552f', .92, 0, 0, 0), 'x_cinder': ('3a3035', .95, 0, 0, 0),
             'x_cinder2': ('5b4346', .95, 0, 0, 0), 'x_runner': ('8a5a3e', .8, 0, 0, 0), 'x_bell': ('b56fd0', .7, 0, 0, 0), 'x_bell2': ('e3b4ee', .7, 0, 0, 0), 'x_drift': ('e4ebf6', .8, 0, 0, 0), 'x_sulf': ('c9a02f', .8, 0, 0, 0), 'x_sulf2': ('e2c862', .8, 0, 0, 0)}.items():
    kit.SURF.setdefault(k, v)


def model(*seeds):
    """The same thing grown `seeds` times over: d_name0, d_name1."""
    def put(fn):
        for i in range(seeds[0]):
            LITTER[f'{fn.__name__}{i}'] = lambda s, i=i: fn(s, random.Random(31 + i * 17), i)
        return fn
    return put


def flat(s, cards, back=False):
    """Leaves close to the ground look up and take their light from above, like the grass. `back`: they have an underside as well."""
    up = lambda q: q if (q[1] - q[0]).cross(q[2] - q[0]).y > 0 else q[::-1]  # noqa: E731
    s._cards([(up(pts), c) for pts, c in cards] + [([v - Vector((0, .003, 0)) for v in up(pts)[::-1]], c) for pts, c in cards if back], lambda p: Vector((p.x * .25, 1, p.z * .25)))


# ----------------------------------------------------------------- the beach
@model(2)
def d_creep(s, rnd, no):
    """Beach morning glory: runners over the sand, leaves in two lobes, violet bells that open towards the sky."""
    cards = []
    for i in range(8):
        a = i / 8 * TAU + rnd.uniform(-.25, .25)
        p, pts, l = Vector((0, .012, 0)), [], rnd.uniform(.75, 1.35)
        for k in range(7):
            pts.append(p)
            a += rnd.uniform(-.32, .32)
            p = p + on(a, l / 6, 0)
            p.y = .012 + .012 * (k % 2)
        s.limb([tuple(q) for q in pts], .0085, .0045, 'x_runner', 5, 2, 0)
        n = int(l * 13)
        for j in range(n):
            t = (j + .6) / n * 5.9
            q = pts[int(t)].lerp(pts[int(t) + 1], t % 1)
            d = on(a + (1.1 if j % 2 else -1.1) + rnd.uniform(-.4, .4), 1, 0)
            side = Vector((-d.z, 0, d.x))
            r, up = rnd.uniform(.062, .092) * (1.1 - .35 * j / n), rnd.uniform(.02, .06)
            o = q + d * .03 + Vector((0, up, 0))
            at = lambda u, v: o + d * u * r * 2 + side * v * r * 2 + Vector((0, abs(v) * r * .7 - u * u * r * .3, 0))  # noqa: E731, B023
            c = ('leaf', 'leafdeep', 'leaf', 'leaf2')[rnd.randrange(4)]
            cards.append(([at(0, 0), at(.86, 0), at(1, .34), at(.62, .56), at(.2, .42)], c))
            cards.append(([at(0, 0), at(.2, -.42), at(.62, -.56), at(1, -.34), at(.86, 0)], c))
        if i % 4 != 3:
            for t in (rnd.uniform(1.6, 2.8), rnd.uniform(3.4, 5.2))[:1 + i % 2]:
                q = pts[int(t)].lerp(pts[int(t) + 1], t % 1)
                with s.place((q.x, .05, q.z), (rnd.uniform(-.5, .5), rnd.uniform(0, 6), rnd.uniform(-.5, .5)), rnd.uniform(.9, 1.2)):
                    s.lathe((0, 0, 0), [(.007, -.04), (.011, 0), (.022, .035), (.05, .058), (.066, .06), (.045, .054), (.012, .024), (0, .012)], 'x_bell', 15)
                    for k in range(5):
                        b = k / 5 * TAU
                        s.box(tuple(on(b, .038, .0585)), (.05, .004, .012), 'x_bell2', 0, (0, -b, .18))
                    s.ball((0, .026, 0), .009, 'white', seg=6)
    flat(s, cards, True)


@model(2)
def d_dune(s, rnd, no):
    """Dune grass: a tuft that has caught a heap of sand, with a few ears of seed."""
    s.tuft(34 - no * 8, .5, .3, 'x_dune', 'x_dune2', 5 + no, .013)
    s.tuft(14, .3, .55, 'leaf', 'x_dune', 9 + no, .012)
    for i in range(5):
        a = rnd.uniform(0, TAU)
        h = rnd.uniform(.5, .66)
        top = on(a, .13, h)
        s.limb([(0, .05, 0), tuple(on(a, .05, h * .6)), tuple(top)], .005, .003, 'x_dune2', 4, 2, 0)
        s.limb([tuple(top), tuple(on(a, .18, h + .06)), tuple(on(a, .24, h + .07))], .013, .004, 'x_dry', 5, 2, .3)


@model(2)
def d_wood(s, rnd, no):
    """Driftwood, bleached and worn smooth, half sunk in the sand."""
    if no:
        s.limb([(-.85, .05, .1), (-.4, .1, 0), (.1, .07, -.06), (.55, .13, .05), (.9, .3, .16)], .085, .03, 'x_bleach', 10, 5, .22)
        s.limb([(-.1, .09, -.04), (.1, .2, -.22), (.16, .3, -.44)], .045, .014, 'x_bleach', 8, 3, .2)
        s.limb([(-.45, .1, 0), (-.55, .2, .2), (-.5, .24, .36)], .035, .012, 'x_bleach2', 7, 3, .2)
    else:
        s.limb([(-1.05, .02, -.16), (-.5, .1, 0), (.2, .12, .06), (.8, .07, 0), (1.05, .02, -.05)], .13, .1, 'x_bleach', 12, 5, .16)
        for i in range(6):
            a = i / 6 * TAU
            s.limb([(-.95, .06, -.14), (-1.15, .1 + .16 * math.sin(a), -.18 + .16 * math.cos(a)), (-1.32, .1 + .26 * max(-.2, math.sin(a)), -.2 + .3 * math.cos(a))], .05, .012, 'x_bleach2', 7, 3, .2)
        s.limb([(.3, .16, .05), (.42, .34, .13), (.4, .44, .2)], .035, .02, 'x_bleach', 7, 2, .15)
        s.ball((.41, .445, .205), .019, 'x_bleach2', seg=6)
    # Weed that caught on it, barnacles.
    for i in range(7):
        x = rnd.uniform(-.2, .35)
        y = .115 if no else .185
        s.limb([(x, y, -.03), (x, y + .012, .05), (x + rnd.uniform(-.04, .04), y * .55, .14), (x + rnd.uniform(-.1, .1), .012, .19 + rnd.uniform(0, .12))], .014, .006, ('x_weed', 'x_weed2')[i % 2], 4, 2, 0)
    for i in range(9):
        s.lathe((rnd.uniform(-.8, -.3), .12 + rnd.uniform(-.02, .05), .1 + rnd.uniform(-.02, .02)), [(.018, -.01), (.012, .014), (.006, .012), (0, .006)], 'garlic', 6)


@model(3)
def d_wrack(s, rnd, no):
    """A piece of the line the last tide left, along X: ribbons of weed, froth, small shells, a cork."""
    cards = []
    for i in range(44):
        x = rnd.uniform(-1, 1)
        z = .07 * math.sin(x * 4 + no) + rnd.gauss(0, .055)
        a, w, l = rnd.gauss(0, .55) + (PI if i % 2 else 0), rnd.uniform(.012, .032), rnd.uniform(.07, .16)
        p, c = Vector((x, .014 + .0009 * i, z)), ('x_weed', 'x_weed2', 'x_weed', 'x_weed3', 'x_weed2')[rnd.randrange(5)]
        for k in range(3):
            d = on(a, 1, 0)
            side = Vector((-d.z, 0, d.x)) * w * (1 - .25 * k)
            q = p + d * l
            q.y = max(.006, p.y + rnd.uniform(-.012, .016))
            cards.append(([p + side, q + side * .75, q - side * .75, p - side], c))
            p, a = q, a + rnd.uniform(-.7, .7)
    flat(s, cards)
    for i in range(9):
        x = -.85 + i * .21 + rnd.uniform(-.06, .06)
        s.rock((x, .006, .07 * math.sin(x * 4 + no) + rnd.uniform(-.03, .03)), rnd.uniform(.05, .085), ('x_weed', 'x_weed2', 'x_weed')[i % 3], i, .3, 2, .2)
    for i in range(12):
        x = rnd.uniform(-.95, .95)
        s.ball((x, .008, .07 * math.sin(x * 4 + no) + rnd.uniform(-.12, .05)), rnd.uniform(.008, .02), ('garlic', 'x_weed2', 'x_weed', 'white')[i % 4], (1, .6, 1), 6)
    for i in range(3):
        x = -.7 + i * .6 + rnd.uniform(-.15, .15)
        scallop(s, x, .07 * math.sin(x * 4 + no) + (.13 if i % 2 else -.1), rnd.uniform(.035, .05), rnd.uniform(0, 6), ('garlic', 'pink', 'x_peb')[(i + no) % 3], ('x_peb', 'garlic', 'x_dry')[(i + no) % 3])
    if no == 1:
        s.lathe((.3, .03, -.16), [(.03, -.035), (.034, 0), (.03, .035), (0, .035)], 'x_peb', 9, 0, (PI / 2, .4, 0))
    if no == 2:
        s.limb([(-.5, .015, .16), (-.2, .03, .2), (.15, .012, .15)], .014, .008, 'x_bleach', 6, 3, .2)


@model(2)
def d_pebble(s, rnd, no):
    """Stones the water has rounded."""
    for i in range(17):
        a, r = rnd.uniform(0, TAU), abs(rnd.gauss(0, .17))
        k = rnd.uniform(.012, .034) * (1.5 if i < 3 else 1)
        s.ball(tuple(on(a, r, k * .28)), k, ('stone', 'x_peb', 'stone2', 'garlic', 'stone')[rnd.randrange(5)], (rnd.uniform(1, 1.4), .55, 1), 10, (0, rnd.uniform(0, 3), rnd.uniform(-.1, .1)))


@model(1)
def d_frond(s, rnd, no):
    """A dry palm leaf and the coconuts that came down with it, one of them split."""
    s.plume((-.7, .05, 0), .1, 1.45, .06, .05, 'x_dry', 'x_dry2', 14, .045, .3, rnd)
    for x, z, r in ((.1, .42, .105), (-.32, -.4, .098)):
        s.ball((x, r * .8, z), r, 'x_husk', (1.12, .95, 1), 14, (0, x * 4, .2))
        for k in range(3):
            s.ball((x + r * 1.05, r * .85 + .025 * math.cos(k * 2.1), z + .025 * math.sin(k * 2.1)), .009, 'x_coal', seg=5)
    with s.place((.5, .06, -.34), (-.5, .7, .1)):
        s.lathe((0, 0, 0), [(0, -.09), (.06, -.075), (.095, -.03), (.1, .02), (.09, .022), (.084, .02), (.07, -.02), (.04, -.045), (0, -.05)], 'x_husk', 16)
        s.lathe((0, .002, 0), [(.0835, .021), (.07, .02), (.062, -.012), (.036, -.036), (0, -.04)], 'garlic', 16)


# ----------------------------------------------------------------- island of fire
@model(2)
def d_cinder(s, rnd, no):
    """Cinders the mountain has thrown out, full of holes; one or two still glow inside."""
    for i in range(15):
        a, r = i * 2.4 + no, .55 * math.sqrt((i + .2) / 15)
        k = rnd.uniform(.025, .07) * (1.9 if i < 2 + no else 1)
        p = on(a, r + rnd.uniform(-.06, .06), k * .4)
        s.tone = rnd.uniform(.72, 1.15)
        block(s, tuple(p), (k * 1.15, k * .85, k), 'rockdark', rnd.randrange(999), 110 if k > .06 else 40, 10, beds=.03, cracks=0, worn=.07, sub=4 if k > .06 else 3)
        s.tone = 1
        if k > .06:
            for j in range(6):
                b = rnd.uniform(0, TAU)
                s.ball((p.x + math.cos(b) * k * .55, p.y + k * rnd.uniform(.2, .55), p.z + math.sin(b) * k * .55), k * .14, 'x_coal' if j else 'x_ember', (1, .6, 1), 6)


@model(1)
def d_vent(s, rnd, no):
    """A vent: a crust of broken lava, needles of sulphur round its mouth, a glow far down. Its breath is drawn by the game."""
    s.lathe((0, 0, 0), [(.56, -.03), (.42, .05), (.27, .15), (.2, .19), (.15, .17), (.13, .06), (.12, -.02)], 'x_cinder', 13, .05)
    s.lathe((0, 0, 0), [(.15, .09), (.08, .1), (0, .105)], 'x_ember', 10)
    for i in range(12):
        a = i / 12 * TAU + rnd.uniform(-.12, .12)
        k = rnd.uniform(.06, .13)
        block(s, tuple(on(a, .36 + rnd.uniform(-.08, .1), .05 + k * .2)), (k, k * .7, k), 'rockdark', i, 80, 10, beds=.03, cracks=0, worn=.06, sub=4)
    for i in range(26):
        a = i * 2.4
        p = on(a, .19 + rnd.uniform(-.03, .06), .17 + rnd.uniform(-.03, .01))
        gem(s, tuple(p), on(a, rnd.uniform(-.4, .9), 1), rnd.uniform(.009, .018), rnd.uniform(.04, .1), 'x_sulf2' if i % 4 else 'garlic', rnd, 5, .4)
    # Yellow crust, thick on the lip and thinner the farther out.
    for i in range(46):
        a, q = i * 2.4, .175 + abs(rnd.gauss(0, .06))
        k = rnd.uniform(.022, .045) * (1.15 - min(.6, (q - .175) * 3))
        s.crag(tuple(on(a, q, .192 - max(0, q - .2) * .62)), (k * 1.3, k * .5, k), ('x_sulf', 'x_sulf2', 'x_sulf', 'x_cinder2')[rnd.randrange(4)], i, 8, 1)


@model(2)
def d_sprout(s, rnd, no):
    """The first green on the lava: a fern in a crack, its youngest leaves still rolled up."""
    n = 8 - no * 2
    with s.place((0, .01, 0), (0, 0, 0), .3):
        for i in range(n):
            s.plume((0, 0, 0), i / n * TAU + rnd.uniform(-.2, .2), rnd.uniform(.9, 1.35), rnd.uniform(.75, 1.05), rnd.uniform(.75, .95), 'leaf' if i % 3 else 'leafdeep', 'leaf2', 10, .055, .32, rnd)
    for i in range(3):
        a, h = i * 2.1 + .5, rnd.uniform(.13, .2)
        s.limb([(0, 0, 0), tuple(on(a, .02, h * .6)), tuple(on(a, .035, h))], .009, .007, 'silkred', 5, 3, 0)
        s.torus(tuple(on(a, .058, h)), .024, .008, 'silkred', 'z', 10, 5, .85, (0, -a, 0))
    for i in range(6):
        p = on(i * 1.3, rnd.uniform(.08, .2), .012)
        s.rock(tuple(p), rnd.uniform(.018, .035), 'x_cinder', i, .8, 1)


@model(2)
def d_slab(s, rnd, no):
    """Plates of old lava that cracked and tilted, wrinkled like cooled porridge."""
    for i in range(4 - no):
        a = i * 1.7 + no
        with s.place(tuple(on(a, .34, .04 + .025 * i)), (rnd.uniform(-.28, .28), rnd.uniform(0, 6), rnd.uniform(-.3, .3))):
            k = rnd.uniform(.3, .46)
            block(s, (0, 0, 0), (k, .055, k * .78), 'rockdark', i * 7 + no, 150, 13, beds=0, cracks=1, worn=.06, sub=4)
            for j in range(4):
                s.limb([(math.sin(-.7 + .35 * u) * (.1 + j * .075), .052 - .0016 * u * u, -.12 + math.cos(-.7 + .35 * u) * (.1 + j * .075) - .06) for u in range(5)], .013, .008, 'x_cinder', 5, 2, .1)


# ----------------------------------------------------------------- island of ice
@model(2)
def d_ridge(s, rnd, no):
    """A ridge the wind has carved out of the snow: gentle on one side, undercut on the other."""
    n, m, l = 15, 10, 1.25 - no * .35
    rows = []
    for i in range(n + 1):
        u = i / n
        k = math.sin(PI * u) ** 1.15
        bend = .16 * math.sin(u * 3.1 + no) + .05 * math.sin(u * 9 + no * 2)
        row = []
        for j in range(m + 1):
            v = j / m
            z = (-.62 + .84 * v) * (.2 + .8 * k)
            y = -.03 + (.2 - no * .05) * k * (math.sin(min(1, v / .74) * PI / 2) ** 1.6 if v < .74 else math.cos((v - .74) / .26 * PI / 2) ** .7)
            row.append(Vector((-l + 2 * l * u, y + .008 * math.sin(i * 2.3 + j * 1.1), z + bend)))
        rows.append(row)
    s.faces([[rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]] for i in range(n) for j in range(m)], 'x_drift')
    for i in range(5):
        s.rock((rnd.uniform(-.8, .8) * l, .015, .34 + rnd.uniform(-.05, .15)), rnd.uniform(.02, .04), 'x_drift', i, .8, 1, .12)


@model(2)
def d_tussock(s, rnd, no):
    """Last summer's grass sticks out of the snow, some of it still wearing a cap."""
    s.tuft(20 - no * 5, .36, .22, 'x_dry', 'x_dune2', 3 + no, .011)
    s.ball((0, -.045, 0), .17, 'snow', (1.2, .36, 1), 14)
    for i in range(6):
        a, h = i * 1.05 + no, rnd.uniform(.3, .46)
        s.limb([(0, 0, 0), tuple(on(a, .06, h * .6)), tuple(on(a, .15, h))], .006, .004, 'x_dry2', 4, 2, 0)
        for k in range(3):
            s.ball(tuple(on(a + k * .25, .15 + k * .012, h + .012 * (k - 1))), .012, 'red' if no else 'x_dry', seg=6)
        if i % 2:
            s.ball(tuple(on(a, .15, h + .026)), .026, 'snow', (1.2, .7, 1), 8)


@model(1)
def d_balls(s, rnd, no):
    """Somebody has laid in a store of snowballs."""
    k = 0
    for y, ring in ((.075, ((0, 0), (.15, 0), (-.15, 0), (.075, .13), (-.075, .13), (.075, -.13), (-.075, -.13))), (.2, ((0, .085), (.075, -.045), (-.075, -.045))), (.315, ((0, 0),))):
        for x, z in ring:
            s.rock((x, y, z), .078, 'snow', k, 1, 2, .012)
            k += 1
    for x, z in ((.38, .16), (-.33, .28)):
        s.rock((x, .06, z), .072, 'snow', k + int(x * 9), 1, 2, .012)
    s.ball((.36, .035, -.2), .06, 'silkred', (1.5, .5, 1), 10, (0, .6, 0))
    s.ball((.32, .04, -.25), .026, 'silkred', (1.6, .6, .8), 7, (0, -.5, 0))
    s.torus((.44, .035, -.16), .036, .014, 'cream', 'x', 10, 5, 1, (0, .6, 0))


@model(1)
def d_block(s, rnd, no):
    """Blocks sawn out of the ice for the next snow house, the saw still in the last one."""
    for x, y, z, a in ((0, .14, 0, .1), (.62, .14, .08, -.12), (.28, .4, .03, .3)):
        s.box((x, y, z), (.54, .25, .34), 'ice', .025, (0, a, 0))
        s.box((x, y + .128, z), (.5, .012, .3), 'snow', .005, (0, a, 0))
        for k in range(3):
            s.box((x + math.sin(a) * .172 + (k - 1) * .15, y, z + math.cos(a) * .172), (.006, .2, .004), 'icedeep' if 'icedeep' in kit.SURF else 'x_icedeep', 0, (0, a, .3))
    with s.place((.3, .55, .04), (0, .3, -.35)):
        s.prism([(-.06, -.02), (.46, .03), (.46, .06), (-.06, .11)], -.004, .004, 'steel', 0)
        for k in range(17):
            s.prism([(-.05 + k * .03, -.018 + k * .0029), (-.035 + k * .03, -.036 + k * .0029), (-.02 + k * .03, -.015 + k * .0029)], -.003, .003, 'steel', 0)
        s.torus((-.12, .045, 0), .052, .015, 'wood2', 'z', 14, 6)
    for i in range(9):
        s.rock((rnd.uniform(-.45, .9), .015, rnd.choice((-1, 1)) * rnd.uniform(.26, .42)), rnd.uniform(.015, .035), 'ice', i, .8, 1, .1)


# ----------------------------------------------------------------- the meadows
@model(1)
def d_twig(s, rnd, no):
    """A bough the wind broke off: bark, moss on its back, and brown leaves that never let go."""
    s.limb([(-.75, .05, 0), (-.3, .09, .05), (.15, .06, -.02), (.6, .12, .08)], .055, .022, 'x_bark', 9, 4, .16)
    s.limb([(-.15, .08, .03), (.05, .17, .22), (.22, .15, .42)], .026, .009, 'x_bark', 7, 3, .15)
    s.limb([(.2, .07, 0), (.36, .13, -.2), (.4, .11, -.36)], .022, .008, 'x_bark', 7, 3, .15)
    s.lathe((-.755, .05, -.002), [(.05, -.004), (.036, .004), (0, .005)], 'x_rings', 9, 0, (0, 0, PI / 2))
    for i in range(15):
        x = -.7 + i * .062
        s.ball((x, .088 + .022 * math.sin((x + .75) * 2.6) + .004 * (i % 2), .022 * math.sin(i * 1.7) + .03 * math.sin((x + .75) * 3)), rnd.uniform(.03, .05), 'moss', (1.5, .5, 1), 8)
    cards = []
    for i in range(16):
        o = (Vector((.22, .15, .42)), Vector((.4, .11, -.36)), Vector((.6, .12, .08)))[i % 3] + Vector((rnd.uniform(-.1, .1), rnd.uniform(-.05, .04), rnd.uniform(-.1, .1)))
        a = rnd.uniform(0, TAU)
        d, w = on(a, .075, rnd.uniform(-.02, .03)), on(a + PI / 2, .026, 0)
        pts = [o, o + d * .5 + w, o + d, o + d * .5 - w]
        cards.append((pts, 'x_dry' if i % 3 else 'x_dry2'))
    flat(s, cards, True)


@model(1)
def d_stump(s, rnd, no):
    """What a woodcutter left: a mossy stump with a chip out of it, shavings, and mushrooms on its shady side."""
    log(s, (0, -.05, 0), (0, .24, 0), .23, rnd, True, 0)
    for i in range(6):
        a = i / 6 * TAU + .3
        s.limb([tuple(on(a, .17, .12)), tuple(on(a, .28, .035)), tuple(on(a, .42, -.02))], .065, .022, 'x_bark', 8, 3, .15)
    for i in range(9):
        a = 2.2 + i * .22
        s.ball(tuple(on(a, .205, .13 + .07 * math.sin(i * 2))), rnd.uniform(.045, .07), 'moss', (.8, 1, 1.2), 9, (0, -a, 0))
    for i, (a, y, k) in enumerate(((2.9, .06, 1), (3.15, .1, .75), (2.65, .03, .65), (3.4, .03, .85))):
        with s.place(tuple(on(a, .29, y - .03)), (0, 0, 0), k):
            s.lathe((0, 0, 0), [(.017, 0), (.012, .03), (.014, .06)], 'garlic', 8)
            s.lathe((0, .055, 0), [(.0, .0), (.042, -.004), (.046, .006), (.03, .028), (0, .037)], 'red', 12)
            for j in range(5):
                s.ball(tuple(on(j * 1.3, .024 if j else 0, .055 + (.031 if j else .037))), .005, 'white', seg=5)
    for i in range(12):
        p = on(rnd.uniform(-1.2, 1.4), rnd.uniform(.32, .6), .008)
        s.box(tuple(p), (.07, .008, .03), 'x_rings' if i % 3 else 'x_rings2', .002, (rnd.uniform(-.2, .2), i, rnd.uniform(-.2, .2)))
