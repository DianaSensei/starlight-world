"""The lantern boat on the bed of the sea, and what belongs to it.
The shape of the hull is that of `ribs` and `railAt` in packages/sim/src/wreck.ts: change both or neither."""
import math
import random

import bmesh
import kit
from mathutils import Vector

PI = math.pi
TAU = math.tau
WRECK = {}
LONG, WIDE, DECK, MAST = 6.6, 2.1, 2.2, 15.8
HOLE = (-.16, .12)
for k, v in {
    # name: colour, roughness, metalness, glow, takes paint
    'w_hull': ('86694a', .72, 0, 0, 0), 'w_hull2': ('6c5540', .72, 0, 0, 0), 'w_hull3': ('9a7f5c', .72, 0, 0, 0), 'w_deck': ('8f7a5a', .72, 0, 0, 0), 'w_red': ('a8463a', .8, 0, 0, 0), 'w_teal': ('3f7f80', .8, 0, 0, 0),
    'w_slime': ('5f7a3a', .95, 0, 0, 0), 'w_lime': ('b9b3a2', .95, 0, 0, 0), 'w_eye': ('f2ead8', .7, 0, .04, 0), 'w_ink': ('1d1a22', .7, 0, 0, 0), 'w_bronze': ('9c8a4a', .4, .75, 0, 0), 'w_patina': ('5fa08a', .7, .2, 0, 0),
}.items():
    kit.SURF.setdefault(k, v)


def model(fn):
    WRECK[fn.__name__] = fn
    return fn


def ribs(u, t):
    return WIDE * (1 - u ** 2.4 if u > 0 else 1 - .42 * u ** 4) * max(0, t) ** .42


def rail(u):
    return DECK + (1.15 * u ** 2.2 if u > 0 else .55 * u * u)


def at(u, t, side, inn=0.):
    return Vector((side * max(0, ribs(u, t) - inn), t * rail(u), u * LONG))


def strake(s, side, t0, t1, u0, u1, surf, rnd, thick=.09):
    """One plank bent along the hull, its ends broken off unevenly."""
    n = max(2, round((u1 - u0) / .07))
    b = bmesh.new()
    rows = []
    for i in range(n + 1):
        u = u0 + (u1 - u0) * i / n
        e = .02 if i in (0, n) else 0
        lo, hi = t0 + .006 + rnd.uniform(0, e), t1 - .006 - rnd.uniform(0, e)
        rows.append([b.verts.new(at(u, lo, side, thick)), b.verts.new(at(u, lo, side)), b.verts.new(at(u, hi, side)), b.verts.new(at(u, hi, side, thick))])
    for p, q in zip(rows, rows[1:]):
        for k in range(4):
            m = (k + 1) % 4
            b.faces.new([p[k], p[m], q[m], q[k]])
    b.faces.new(rows[0])
    b.faces.new(rows[-1][::-1])
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    s._add(b, surf, (0, 0, 0), (0, 0, 0), 0)


@model
def w_wreck(s):
    rnd = random.Random(8)
    marks = [0, .13, .28, .42, .56, .7, .85, 1]
    for side in (-1, 1):
        for k, (t0, t1) in enumerate(zip(marks, marks[1:])):
            surf = 'w_red' if k == 6 else 'w_teal' if k == 5 else ('w_hull', 'w_hull2', 'w_hull3')[rnd.randrange(3)]
            cuts = [-1, rnd.uniform(-.62, -.45), rnd.uniform(.4, .6), .985]
            spans = list(zip(cuts, cuts[1:]))
            if side > 0 and 1 <= k <= 5:
                # Planks are gone here: it is how a bean gets into the hold.
                spans = [spans[0], (cuts[1], HOLE[0] + rnd.uniform(-.05, .02)), (HOLE[1] + rnd.uniform(-.02, .06), cuts[2]), spans[2]]
            elif rnd.random() < .3 and k < 6:
                spans[1] = (spans[1][0], spans[1][1] - .12)
            for u0, u1 in spans:
                strake(s, side, t0, t1, u0 + .003, u1 - .003, surf, rnd)
        # Rail and frames.
        s.limb([tuple(at(u, 1.02, side, .05)) for u in [x / 10 - 1 for x in range(0, 20)] + [.985]], .075, .06, 'w_hull2', 7, 2, .02)
        for i in range(13):
            u = -.9 + i * .148
            if side > 0 and HOLE[0] < u < HOLE[1]:
                s.limb([tuple(at(u, t, side, .16)) for t in (.0, .06, .14, .22)], .065, .05, 'w_hull2', 6, 2, .1)
                continue
            s.limb([tuple(at(u, t, side, .16)) for t in (0, .05, .2, .5, .97)], .065, .055, 'w_hull2', 6, 2, .05)
        # The eye that finds the way home, painted on every boat of this coast.
        e = at(.66, .77, side, -.035)
        nx = Vector((side, -.1, .62)).normalized()
        yaw = math.atan2(nx.x, nx.z)
        s.ball(tuple(e), .3, 'w_eye', (1.35, .85, .16), 20, (0, yaw, 0))
        s.ball(tuple(e + nx * .035), .15, 'w_ink', (1, 1, .16), 16, (0, yaw, 0))
        s.ball(tuple(e + nx * .06 + Vector((0, .05, 0))), .045, 'w_eye', (1, 1, .2), 10, (0, yaw, 0))
    # Keel, stem and stern.
    s.limb([(0, .02, -LONG * .98), (0, 0, 0), (0, .02, LONG * .9), (0, .5, LONG * .992), (0, rail(1), LONG * 1.0), (0, rail(1) + .8, LONG * 1.045)], .15, .12, 'w_hull2', 9, 6, .02)
    s.box((0, 1.35, -LONG), (2.3, 1.7, .1), 'w_hull', .02)
    s.box((0, 2.35, -LONG - .02), (2.45, .34, .12), 'w_red', .02)
    # Floor of the hold.
    for i in range(22):
        z = -LONG * .78 + i * LONG * 1.56 / 21
        if rnd.random() < .12:
            continue
        w = max(.4, 2 * ribs(z / LONG, .12) - .25)
        s.box((rnd.uniform(-.03, .03), .3 + rnd.uniform(-.015, .015), z), (w, .06, .4), ('w_deck', 'w_hull2')[rnd.randrange(2)], .01, (0, rnd.uniform(-.03, .03), 0))
    # Decks at both ends, some boards short or gone; the hatch between them is open.
    for a, b in ((-.97, -.37), (.36, .84)):
        z = a * LONG
        while z < b * LONG:
            u = z / LONG
            w = 2 * ribs(u, DECK / rail(u) * .97) - .22
            if rnd.random() > .08:
                cut = rnd.uniform(.5, .8) if rnd.random() < .14 else 1
                s.box((-(1 - cut) * w / 2 * rnd.choice((-1, 1)), DECK + rnd.uniform(-.012, .012), z + .11), (w * cut, .07, .2), ('w_deck', 'w_deck', 'w_hull3')[rnd.randrange(3)], .012, (0, rnd.uniform(-.02, .02), rnd.uniform(-.01, .01)))
            z += .225
    for z in (-.37 * LONG, .36 * LONG):
        s.box((0, DECK - .1, z), (2 * ribs(z / LONG, .95) - .1, .16, .16), 'w_hull2', .02)
    # Narrow walks along both sides of the hatch.
    for side in (-1, 1):
        for i in range(12):
            z = -.36 * LONG + (i + .5) * .72 * LONG / 12
            u = z / LONG
            if side > 0 and i in (4, 5, 9):
                continue
            s.box((side * (ribs(u, .98) - .24), DECK, z), (.42, .06, .37), 'w_deck', .01, (0, 0, rnd.uniform(-.04, .04)))
    # Hut with a barrel roof of split bamboo, one side fallen in.
    for x in (-1, 1):
        for y in range(4):
            s.box((x * 1.0, DECK + .2 + y * .3, -4.6), (.07, .285, 2.1), ('w_hull', 'w_hull3')[y % 2], .012)
    for y in range(4):
        s.box((0, DECK + .2 + y * .3, -5.65), (2.0, .285, .07), 'w_hull', .012)
        for x in (-1, 1):
            s.box((x * .72, DECK + .2 + y * .3, -3.55), (.6, .285, .07), 'w_hull3', .012)
    for i in range(15):
        a = PI * (i + .5) / 15
        l = 2.5 if i < 10 else rnd.uniform(1, 1.9)
        s.box((math.cos(a) * 1.12, DECK + 1.28 + math.sin(a) * .72, -4.6 - (2.5 - l) / 2), (.045, .27, l), 'thatch' if i % 4 else 'bamboo2', .008, (0, 0, a - 0))
    for z in (-5.75, -4.6):
        s.limb([(math.cos(PI * k / 8) * 1.16, DECK + 1.28 + math.sin(PI * k / 8) * .76, z) for k in range(9)], .035, .035, 'bamboo2', 6, 2, .05)
    s.box((0, DECK, 1.1), (.8, .14, .8), 'w_hull2', .02)
    # Gallows of the bell in front of the hut.
    for x in (-.42, .42):
        s.cyl((x, DECK + .85, -2.55), .05, 1.7, 'w_hull2', 'y', 8, .01)
    s.box((0, DECK + 1.72, -2.55), (1.1, .11, .12), 'w_hull2', .02)
    # Tiller and rudder.
    s.box((0, 1.1, -LONG - .32), (.1, 2.1, .55), 'w_hull2', .02)
    s.rod((0, 2.2, -LONG - .2), (.35, 3.1, -5.95), .045, 'w_hull3', 8)
    # Boxes of lanterns that never got to the market.
    for x, z, r, y in ((-.75, 2.3, .2, .62), (.6, 2.75, -.35, .6), (-.35, 3.2, .5, .62), (-.7, 2.45, .7, 1.2), (.75, -1.9, .3, .6)):
        s.box((x, y, z), (.62, .5, .62), 'w_hull3', .02, (0, r, 0))
        for d in (-.18, .18):
            s.box((x, y + d, z), (.65, .07, .65), 'w_hull2', .01, (0, r, 0))
    # Barnacles and slime, thickest low down and on the rail.
    for i in range(170):
        side = 1 if i % 2 else -1
        u, t = rnd.uniform(-.93, .9), rnd.choice((rnd.uniform(.05, .5), rnd.uniform(.05, .95)))
        if side > 0 and HOLE[0] - .06 < u < HOLE[1] + .06:
            continue
        p = at(u, t, side, -.005)
        r = rnd.uniform(.03, .09)
        s.rock(tuple(p), r, 'w_lime', i, .7, 1, .1)
    for i in range(46):
        side = 1 if i % 2 else -1
        u = rnd.uniform(-.92, .86)
        if side > 0 and HOLE[0] - .1 < u < HOLE[1] + .1:
            continue
        s.rock(tuple(at(u, 1.03, side, .05)), rnd.uniform(.09, .19), 'w_slime', i, .55, 2, .12)
    for i in range(26):
        z = rnd.choice((rnd.uniform(-6, -3.4), rnd.uniform(2.6, 5.2)))
        u = z / LONG
        s.rock((rnd.uniform(-.8, .8) * ribs(u, .95), DECK + .04, z), rnd.uniform(.12, .3), 'w_slime', i, .18, 2, .1)


@model
def w_mast(s):
    """Its own model, for it is seen from the shore while the boat below is not."""
    # Mast: most of it still stands. The yard came down and leans on the rail.
    s.cyl((0, MAST / 2, 1.1), .15, MAST, 'w_hull3', 'y', 14, .02, .085)
    for y in (3.2, 6.4, 9.6, 12.8, 15.2):
        s.torus((0, y, 1.1), .15 - y * .005, .025, 'rope', 'y', 16, 6)
    s.rod((-1.7, 2.5, 3.4), (.9, 6.6, .7), .075, 'w_hull3', 9)
    # Stays, one of them torn.
    for a, b in (((0, 12.6, 1.1), (0, rail(1) + .55, LONG * 1.03)), ((0, 12.6, 1.1), (-1.95, DECK + .1, -1.2)), ((0, 12.6, 1.1), (1.95, DECK + .1, 2.0))):
        s.rod(a, b, .022, 'rope', 5)
    s.limb([(.1, 12.5, 1.05), (.7, 10.2, .4), (.75, 7.8, .1), (1.0, 6.4, .2)], .02, .016, 'rope', 5, 4, 0)


@model
def w_rag(s):
    """What the storm left of the pennant. The top edge sits at 3.5 m, where the wind of the shader holds a flag."""
    s.flag(.02, .5, 2.7, 3.5, 'flagred', 'flagred')
    s.flag(.5, .95, 2.95, 3.5, 'flagred', 'flagred')
    s.patch((.3, 3.12, .012), .17, 'flagcream', 24)


@model
def w_bell(s):
    """Hangs from its own origin."""
    s.torus((0, -.04, 0), .05, .016, 'w_bronze', 'x', 14, 6)
    s.lathe((0, -.52, 0), [(.27, 0), (.262, .05), (.2, .16), (.17, .3), (.13, .4), (.05, .44), (0, .445)], 'w_bronze', 26)
    s.lathe((0, -.52, 0), [(0, .3), (.14, .28), (.18, .14), (.24, .01), (.27, 0)], 'w_patina', 26)
    s.torus((0, -.44, 0), .235, .014, 'w_patina', 'y', 26, 6)
    s.torus((0, -.2, 0), .162, .01, 'w_patina', 'y', 26, 6)
    s.rod((0, -.2, 0), (0, -.5, 0), .016, 'w_bronze', 6)
    s.ball((0, -.52, 0), .055, 'w_bronze', (1, 1, 1), 12)


@model
def w_lamp(s):
    """A round paper lantern, dented, lying where the storm left it."""
    s.lathe((0, .2, 0), [(.07, -.2), (.17, -.16), (.235, -.06), (.24, .04), (.18, .14), (.075, .19)], 'paper', 20, .05, (0, 0, .35))
    for y in (-.2, .19):
        s.cyl((-.35 * y, .2 + y, 0), .08, .03, 'w_hull2', 'y', 14, .005, None, (0, 0, .35))


@model
def c_chest(s):
    """An iron-bound sea chest, its lid a barrel. Inside a cube of 0.48 m."""
    s.box((0, -.07, 0), (.46, .32, .44), 'w_hull', .02)
    n = 9
    for i in range(n):
        a = PI * (i + .5) / n
        s.box((0, .085 + math.sin(a) * .135, math.cos(a) * .205), (.455, .032, .085), ('w_hull3', 'w_hull')[i % 2], .006, (PI / 2 - a, 0, 0))
    for x in (-.17, .17):
        s.limb([(x, .085 + math.sin(PI * k / 10) * .155, math.cos(PI * k / 10) * .226) for k in range(11)], .019, .019, 'w_bronze', 6, 2, 0)
        for z in (-1, 1):
            s.box((x, -.07, z * .224), (.05, .33, .016), 'w_bronze', .004)
            for y in (-.18, -.02):
                s.ball((x, y, z * .234), .014, 'w_patina', (1, 1, .6), 8)
    for x in (-1, 1):
        s.box((x * .232, -.07, 0), (.014, .05, .44), 'w_bronze', .004)
        s.torus((x * .245, -.05, 0), .055, .012, 'w_patina', 'x', 14, 6)
    s.box((0, .055, .23), (.11, .13, .03), 'w_bronze', .008)
    s.cyl((0, .05, .247), .017, .012, 'w_ink', 'z', 10, .002)
    s.box((0, .03, .248), (.014, .035, .01), 'w_ink', .002)
    rnd = random.Random(5)
    for i in range(13):
        a = rnd.uniform(0, TAU)
        s.rock((math.cos(a) * .2, rnd.uniform(-.22, .05), .225 * (1 if i % 2 else -1)), rnd.uniform(.014, .03), 'w_lime', i, .7, 1, .1)
