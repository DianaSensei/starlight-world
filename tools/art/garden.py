"""What tells of the last three orders: the garden in the clouds before and after the great lantern burns, and the field on the windy hill
that machines take off from. Nobody can touch any of it, so it is flat, small, or stands on what is solid anyway."""
import math
import random

from mathutils import Vector

from fittings import FLAT, around, band, coil, decal
from landmarks import lotus
from spots import blot, words

PI, TAU = math.pi, math.tau
GARDEN = {}


def model(fn):
    GARDEN[fn.__name__] = fn
    return fn


def slabstone(s, x, z, r, seed, surf='stone', top=.034, n=9, kz=.86):
    """A flagstone broken by hand, its face a little above the lawn."""
    rnd = random.Random(seed)
    turn = rnd.uniform(0, TAU)
    ring = [(x + math.cos(a + turn) * r * k, z + math.sin(a + turn) * r * k * kz) for a, k in ((a + rnd.uniform(-.13, .13), rnd.uniform(.86, 1.06)) for a in around(n))]
    s.tone = rnd.uniform(.86, 1.1)
    s.prism_y(ring, -.05, top + rnd.uniform(-.006, .006), surf, .02)
    s.tone = 1


def tufts(s, x, z, n, seed, r=.08, h=.1):
    rnd = random.Random(seed)
    for i in range(n):
        a, k = rnd.uniform(0, TAU), rnd.uniform(.2, 1) * r
        p = (x + math.cos(a) * k, 0, z + math.sin(a) * k)
        t = rnd.uniform(.6, 1.1) * h
        s.blade(p, (p[0] + math.cos(a) * t * .5, t, p[2] + math.sin(a) * t * .5), .018, .003, 'leaf2' if i % 3 else 'leaf', .002)


def petals(s, x, z, n, seed, r, y=.006, surfs=('silkpink', 'pink', 'white')):
    """Blossom that the wind has left on the ground."""
    rnd = random.Random(seed)
    for i in range(n):
        a, k = rnd.uniform(0, TAU), math.sqrt(rnd.random()) * r
        px, pz, t, w = x + math.cos(a) * k, z + math.sin(a) * k, rnd.uniform(0, TAU), rnd.uniform(.02, .032)
        c, d = math.cos(t) * w, math.sin(t) * w
        decal(s, [[(px - c, y, pz - d), (px + d * .6, y + .004, pz - c * .6), (px + c, y + .008, pz + d), (px - d * .6, y + .004, pz + c * .6)]], surfs[i % len(surfs)])


def inlay(s, z, k):
    """A round stone in the middle of the way, a flower of brass let into it: a bud, a flower half open, one that is open."""
    s.cyl((0, -.012, z), .62, .1, 'stone2', 'y', 28, .02)
    s.cyl((0, .034, z), .5, .012, 'slate', 'y', 28, 0)
    s.torus((0, .04, z), .5, .014, 'brass', 'y', 32, 5)
    s.torus((0, .041, z), .56, .005, 'brass', 'y', 32, 4)
    y = .0415
    for ring, (n, r0, r1, w) in enumerate(((6, .065, .185, .042), (9, .2, .325, .046), (13, .34, .465, .046))[:k + 1]):
        for a in around(n, ring * .35):
            e = lambda u, o: (math.cos(a) * (r0 + (r1 - r0) * u) - math.sin(a) * o * w, y, z + math.sin(a) * (r0 + (r1 - r0) * u) + math.cos(a) * o * w)  # noqa: E731, B023
            decal(s, [[e(0, 0), e(.16, -.62), e(.45, -1), e(.74, -.7), e(1, 0), e(.74, .7), e(.45, 1), e(.16, .62)][::-1]], 'gold' if ring % 2 else 'brass')
    s.cyl((0, y, z), .055, .008, 'gold', 'y', 14, .003)


@model
def d_skyway(s):
    """The way from the ring to the lantern, the middle of the island at the origin: three stones with a flower that opens, broken flagstones between them, moss and grass in the joints."""
    rnd = random.Random(21)
    spots = [2.15, -.45, -3.05]
    for k, z in enumerate(spots):
        inlay(s, z, k)
        for a in around(9, .3 * k):
            if rnd.random() < .7:
                tufts(s, math.cos(a) * .69, z + math.sin(a) * .69, 3, rnd.random(), .06, .09)
    for i, z0 in enumerate((.85, -1.75)):
        for j, (dx, dz, r) in enumerate(((-.5, .42, .34), (.12, .46, .27), (.62, .4, .25), (-.68, -.06, .22), (-.16, -.04, .33), (.46, -.1, .32), (-.52, -.48, .3), (.06, -.52, .26), (.6, -.56, .24))):
            slabstone(s, dx * (1 if i else -1), z0 + dz, r, 40 + i * 9 + j, ('stone', 'stone2', 'stone')[(i + j) % 3])
        for j in range(9):
            tufts(s, rnd.uniform(-.85, .85), z0 + rnd.uniform(-.7, .7), 3, 60 + i * 20 + j, .05, .085)
    # Small stones on both sides hold it together.
    for side in (-1, 1):
        z = 2.75
        while z > -3.6:
            off = max((.7 if abs(z - m) < .4 else .0) for m in spots) or .96
            r = rnd.uniform(.05, .085)
            s.rock((side * (off + rnd.uniform(0, .08)), .012, z), r, ('stone', 'stone2')[rnd.random() < .4], round(z * 100) + side, .6, 1, .06)
            z -= r * 2 + rnd.uniform(.0, .06)
    # Moss creeps over the edges.
    for i in range(11):
        x, z = rnd.choice((-1, 1)) * rnd.uniform(.35, .8), rnd.uniform(-3.4, 2.5)
        blot(s, x, z, rnd.uniform(.07, .14), .037, 'moss', 80 + i, 11, .8)


@model
def d_lampstand(s):
    """Where the three hearts of the great lantern are kept, on the stones round its foot: a lotus of bronze for each, its number, and a copper wire that leads up to the bowl."""
    for k, a in enumerate((-.72, 0, .72)):
        x, z = math.sin(a), math.cos(a)
        with s.place((x * 1.6, .5, z * 1.6), (0, a, 0)):
            s.lathe((0, 0, 0), [(.0, 0), (.165, 0), (.17, .016), (.12, .034), (.07, .05), (.064, .078), (.1, .1), (.15, .112), (.158, .124), (.14, .128), (.09, .118), (0, .114)], 'brass', 22)
            s.torus((0, .018, 0), .168, .008, 'copper', 'y', 22, 5)
            lotus(s, .1, .07, .1, 10, 'copper', .055)
            lotus(s, .1, .09, .085, 10, 'brass', .035, .5)
            # What the wire is held by.
            s.lathe((0, .06, -.15), [(.02, 0), (.026, .01), (.026, .045), (.014, .06), (0, .062)], 'm_ivory', 10)
        # A plate of enamel on the face of the stones.
        with s.place((x * 1.838, .335, z * 1.838), (0, a, 0)):
            s.box((0, 0, 0), (.24, .17, .016), 'brass', .006)
            s.box((0, 0, .007), (.212, .142, .012), 'lacquer', .003)
            s.text((0, .012, .0142), 'I' * (k + 1), .085, 'letters')
            for i in (-1, 1):
                for j in (-1, 1):
                    s.stud((i * .105, j * .07, .008), .006, .005, 'gold', 6)
        e = lambda r, y, o=0.0: (math.sin(a + o) * r, y, math.cos(a + o) * r)  # noqa: E731, B023
        s.limb([e(1.45, .61), e(1.36, .78, .03), e(1.27, .98, -.02), e(1.12, 1.17, .02), e(.86, 1.27), e(.66, 1.32)], .0075, .0075, 'm_wire', 6, 4, 0)
        for r, y in ((1.3, .93), (.98, 1.235)):
            s.torus(e(r, y), .013, .005, 'brass', 'y', 9, 4)


@model
def d_lampwork(s):
    """What whoever mends the great lantern works with, on the grass to the right of its foot, as long as it is dark: a mat, silk in folds, hoops of bamboo, glue, brushes, and a small lantern to try things on. The lantern's foot at the origin."""
    with s.place((2.62, 0, .95), (0, -.5, 0)):
        # The mat, woven, with a border of cloth.
        for i in range(20):
            s.tone = (.9, 1.06, 1, 1.1)[i % 4]
            s.box((-.57 + i * .06, .008, 0), (.058, .012 + .003 * (i % 2), .84), 'rope', 0)
        s.tone = 1
        for z in (-.43, .43):
            s.box((0, .009, z), (1.22, .016, .05), 'silkblue', .004)
        # Silk for the skin, folded, a length of it unrolled.
        for i, (c, w) in enumerate((('silkred', .34), ('linen', .33), ('silkgold', .31))):
            s.box((-.36, .036 + i * .038, -.16), (w, .034, .24), c, .013, (0, (.05, -.07, .1)[i], 0))
        s.cyl((.3, .062, -.24), .045, .46, 'linen', 'x', 14, .006)
        s.cyl((.3, .062, -.24), .014, .52, 'wood2', 'x', 8, .003)
        s.loft([[(.09, .017, -.2 + i * .1), (.51, .017, -.2 + i * .1), (.51, .021 + .008 * math.sin(i * 2), -.2 + i * .1), (.09, .021 + .008 * math.sin(i * 2), -.2 + i * .1)] for i in range(5)], 'linen')
        # A crane drawn on it, not yet painted out.
        decal(s, [[(.2, .031, -.02), (.3, .031, .06), (.44, .031, .02), (.33, .031, -.02)][::-1], [(.3, .0312, .04), (.27, .0312, .14), (.33, .0312, .05)][::-1]], 'inkred')
        for i, (x, z, a, tip) in enumerate(((.02, .1, .5, 'inkred'), (.06, .16, .8, 'ink'), (.55, .28, 1.9, 'mango'))):
            with s.place((x, .024, z), (0, a, 0)):
                s.rod((-.12, 0, 0), (.06, 0, 0), .007, 'bamboo2', 6)
                s.lathe((.06, 0, 0), [(.009, 0), (.013, .014), (.009, .035), (0, .052)], tip, 8, 0, (0, 0, -PI / 2))
        for x, z, c, r in ((-.05, .29, 'inkred', .05), (.09, .33, 'turmeric', .046), (-.18, .33, 'inkblue', .042)):
            s.lathe((x, .014, z), [(r * .6, 0), (r, .02), (r * 1.06, .045), (r * .94, .045), (r * .8, .03), (0, .03)], 'glaze', 14)
            s.cyl((x, .043, z), r * .86, .004, c, 'y', 14, 0)
    # Glue in a bucket, with its brush in it.
    with s.place((3.36, 0, .92)):
        s.lathe((0, 0, 0), [(.1, 0), (.125, .16), (.12, .165), (.108, .13), (0, .13)], 'wood', 16)
        for y in (.04, .125):
            band(s, (0, y, 0), 'y', .102 + y * .16, .016, 'iron2', 16, False)
        s.cyl((0, .134, 0), .106, .004, 'cream', 'y', 14, 0)
        s.limb([(-.122, .15, 0), (-.09, .27, .02), (0, .31, .03), (.09, .27, .02), (.122, .15, 0)], .006, .006, 'rope', 6, 3, 0)
        s.rod((.03, .1, 0), (.13, .36, -.05), .01, 'bamboo', 7)
    # Hoops for the ribs lean on the stones; split bamboo in a bundle.
    for i, (r, dx, lean) in enumerate(((.42, 0, .42), (.36, .09, .5), (.3, -.05, .56))):
        with s.place((1.98 + i * .045, 0, .34 + dx), (0, PI / 2 - .2, 0)):
            with s.place((0, 0, 0), (-lean, 0, 0)):
                s.torus((0, r, 0), r, .011, ('bamboo', 'bamboo2', 'bamboo')[i], 'z', 30, 5)
    with s.place((2.5, .035, 1.95), (0, .55, 0)):
        for i in range(9):
            s.rod((-.52 - .03 * (i % 3), .014 * (i % 3), (i - 4) * .013), (.5 + .035 * (i * 7 % 4), .014 * ((i + 1) % 3), (4 - i) * .012), .009, 'bamboo' if i % 2 else 'culm2', 5)
        for x in (-.28, .26):
            s.torus((x, .012, 0), .055, .008, 'cord', 'x', 10, 4)
    # The one to try things on: its ribs, half of its skin.
    with s.place((3.18, 0, .28), (0, .4, 0)):
        rib = [(.075, .03), (.15, .09), (.19, .18), (.19, .25), (.15, .34), (.075, .4)]
        for i, a in enumerate(around(12)):
            s.limb([(math.cos(a) * r, y, math.sin(a) * r) for r, y in rib], .0045, .0045, 'bamboo', 4, 2, 0)
        for y in (.025, .405):
            s.cyl((0, y, 0), .08, .022, 'wood2', 'y', 14, .004)
        skin = []
        for i in range(6):
            a, b = i / 12 * TAU, (i + 1) / 12 * TAU
            for (r0, y0), (r1, y1) in zip(rib, rib[1:]):
                q = [(math.cos(a) * r0 * 1.02, y0, math.sin(a) * r0 * 1.02), (math.cos(b) * r0 * 1.02, y0, math.sin(b) * r0 * 1.02), (math.cos(b) * r1 * 1.02, y1, math.sin(b) * r1 * 1.02), (math.cos(a) * r1 * 1.02, y1, math.sin(a) * r1 * 1.02)]
                skin += [q[::-1], [tuple(v * (.985 if n != 1 else 1) for n, v in enumerate(p)) for p in q]]
        s.faces(skin, 'silkred')
    coil(s, (2.02, .03, -.35), 'y', .1, .05, 5)
    petals(s, 2.6, .6, 7, 5, .9)


def candle(s, x, y, z, turn, k):
    """A flower of paper with a light in it."""
    with s.place((x, y, z), (0, turn, 0), k):
        s.cyl((0, .006, 0), .06, .012, 'leaf', 'y', 10, 0)
        lotus(s, .035, .012, .06, 8, ('silkpink', 'white', 'silkgold')[round(turn * 10) % 3], .045)
        lotus(s, .026, .016, .07, 7, 'petal', .018, .5)
        s.cyl((0, .035, 0), .016, .045, 'cream', 'y', 9, .003)
        s.ball((0, .079, 0), .0105, 'glow', (1, 2, 1), 7)


@model
def d_lampfeast(s):
    """The foot of the great lantern once it burns: flowers with a light in them all round, garlands, wishes on red thread between the pillars, blossom on the ground."""
    for i, a in enumerate(around(18, .17)):
        candle(s, math.sin(a) * 1.915, .2, math.cos(a) * 1.915, i * .7, 1 + .12 * math.sin(i * 2.1))
    c = 2.6 * math.cos(PI / 4)
    for side in range(4):
        with s.place((0, 0, 0), (0, side * PI / 2, 0)):
            # Marigolds on a string, from pillar to pillar.
            for i in range(25):
                u = i / 24
                x, y = (u * 2 - 1) * (c - .2), 2.62 - .5 * (1 - (u * 2 - 1) ** 2)
                s.ball((x, y, c), .05 if i % 2 else .043, ('orange', 'mango', 'silkred')[i % 3], (1, .8, 1), 6)
            for x in (-c + .2, c - .2):
                for j in range(5):
                    s.ball((x, 2.56 - j * .075, c + .02), .034 - j * .002, ('mango', 'orange')[j % 2], (1, .8, 1), 6)
                s.lathe((x, 2.12, c + .02), [(.012, 0), (.024, .02), (.008, .1), (0, .11)], 'silkred', 8)
            # Wishes, each on its own slip.
            s.limb([(-c + .16, 2.98, c), (0, 2.86, c), (c - .16, 2.98, c)], .004, .004, 'silkred', 4, 6, 0)
            for i in range(9):
                u = (i + .5) / 9
                x, y = (u * 2 - 1) * (c - .3), 2.98 - .12 * (1 - (u * 2 - 1) ** 2)
                h, w = .2 + .03 * (i * 5 % 3), .062
                with s.place((x, y, c), (.05 * math.sin(i * 2.3), .3 * math.sin(i * 1.7 + side), .06 * math.sin(i + side))):
                    s.rod((0, 0, 0), (0, -.05, 0), .0025, 'silkred', 4)
                    s.box((0, -.05 - h / 2, 0), (w, h, .004), ('cream', 'silkpink', 'silkgold', 'linen')[(i + side) % 4], 0)
                    for j in range(3):
                        for f in (-1, 1):
                            s.box(((j - 1) * .014 * f, -.075 - (h - .06) / 2, f * .0032), (.005, (h - .06) * (1 - j * .22), .001), 'ink', 0)
    for i, a in enumerate(around(7, .4)):
        petals(s, math.sin(a) * 2.5, math.cos(a) * 2.5, 9, 30 + i, .75)


@model
def d_skyeggs(s):
    """The baskets that came with the order from the hill, at the foot of the stone lamp by the way: straw, eggs, a cloth, a feather."""
    for k, (x, z, turn, n) in enumerate(((0, 0, .3, 6), (.42, .2, -.5, 4))):
        with s.place((x, 0, z), (0, turn, 0)):
            prof = [(.13, 0), (.165, .05), (.18, .12), (.175, .145)]
            s.lathe((0, 0, 0), [*prof, (.158, .145), (.15, .1), (0, .085)], 'weave', 20)
            for i in range(4):
                s.torus((0, .02 + i * .034, 0), .147 + i * .011 - (i == 3) * .004, .0085, 'weave2' if i % 2 else 'cane', 'y', 20, 4)
            s.torus((0, .148, 0), .168, .014, 'cane', 'y', 22, 5)
            s.limb([(-.168, .14, 0), (-.15, .27, 0), (0, .335, 0), (.15, .27, 0), (.168, .14, 0)], .01, .01, 'cane', 6, 4, 0)
            rnd = random.Random(k + 3)
            for i in range(26):
                a, r = rnd.uniform(0, TAU), rnd.uniform(.05, .15)
                b = a + rnd.uniform(-1, 1)
                s.rod((math.cos(a) * r, .1 + rnd.uniform(0, .02), math.sin(a) * r), (math.cos(a) * r + math.cos(b) * .075, .118 + rnd.uniform(0, .025), math.sin(a) * r + math.sin(b) * .075), .0028, 'straw', 3)
            for i in range(n):
                a, r = i / max(1, n - 1) * TAU, .075 if i < n - 1 else 0
                s.ball((math.cos(a) * r, .142 + (.026 if r == 0 else 0), math.sin(a) * r), .04, 'egg', (1, 1.24, 1), 12, (.4 * math.sin(i * 2), 0, .5 * math.cos(i * 3)))
    with s.place((.12, 0, .36), (0, .35, 0)):
        s.box((0, .008, 0), (.24, .012, .2), 'check1', .005)
        s.box((-.03, .02, .012), (.17, .012, .165), 'check0', .005, (0, .06, 0))
        decal(s, [[(-.03 + x * .055, .0268, .012 + d * .07 - .004), (-.03 + x * .055, .0268, .012 + d * .07 + .004), (-.03 + (x + .7) * .055, .0268, .012 + d * .07 + .004), (-.03 + (x + .7) * .055, .0268, .012 + d * .07 - .004)] for x in (-1.3, -.35, .6) for d in (-1, 1)], 'inkred')
    with s.place((-.24, .008, .26), (0, 1.1, 0)):
        s.blade((-.09, 0, 0), (0, .012, 0), .012, .042, 'white', .002)
        s.blade((0, .012, 0), (.09, .004, 0), .042, .006, 'white', .002)


@model
def d_airyard(s):
    """Where aircraft are put together on the hill, in paint on the stone: the eight fans, the arms between them and the seat. The middle of the machine at the origin."""
    y, c = .006, .5
    for x, z in ((3, 1), (3, -1), (-3, 1), (-3, -1), (1, 3), (-1, 3), (1, -3), (-1, -3)):
        px, pz = x * c, z * c
        for r0, r1, surf in ((.206, .246, 'm_yellow'), (.046, .066, 'chalk')):
            n = 26
            gaps = range(n) if surf != 'm_yellow' else [i for i in range(n) if i % 13 > 1]
            for i in gaps:
                a, b = i / n * TAU, (i + 1) / n * TAU
                decal(s, [[(px + math.cos(a) * r0, y, pz + math.sin(a) * r0), (px + math.cos(b) * r0, y, pz + math.sin(b) * r0), (px + math.cos(b) * r1, y, pz + math.sin(b) * r1), (px + math.cos(a) * r1, y, pz + math.sin(a) * r1)][::-1]], surf)
        # Three blades, and the way they turn.
        for i in range(3):
            a = i / 3 * TAU + x + z * .5
            e = lambda r, o: (px + math.cos(a + o) * r, y, pz + math.sin(a + o) * r)  # noqa: E731, B023
            decal(s, [[e(.075, -.22), e(.19, -.16), e(.19, .16), e(.075, .3)][::-1]], 'chalk')
    # The arms between them, dashed, and a seat.
    for u in range(-6, 7):
        if abs(u) < 2:
            continue
        for a, b in ((u * .22, 0), (0, u * .22)):
            w, d = (.06, .022) if b == 0 else (.022, .06)
            decal(s, [[(a - w, y, b + d), (a + w, y, b + d), (a + w, y, b - d), (a - w, y, b - d)]], 'chalk')
    for r, surf in ((.3, 'm_yellow'), (.262, 'chalk')):
        q = [(math.cos(a) * r * 1.1, y, math.sin(a) * r * 1.1) for a in around(8, PI / 8)][::-1]
        i = [(k[0] * .92, y, k[2] * .92) for k in q]
        decal(s, [[q[j], q[(j + 1) % 8], i[(j + 1) % 8], i[j]] for j in range(8)], surf)
    words(s, 0, 0, y, 'GHẾ', .13, 'chalk')
    words(s, 0, 2.05, y, 'RÁP MÁY BAY Ở ĐÂY', .17, 'chalk')
    words(s, 0, 2.33, y, 'TRỜI BÃO THÌ ĐỪNG BAY', .1, 'm_yellow')
    # Oil that dripped, and rubber.
    for i, (x, z, r) in enumerate(((.7, -.62, .1), (.84, -.5, .05), (-.6, .8, .07))):
        blot(s, x, z, r, y - .003, 'm_soot', 90 + i)


@model
def d_hillnest(s):
    """Beside the store on the hill, where hens have been: straw, half a shell, feathers, a bowl with grain."""
    rnd = random.Random(12)
    # The nest itself, wound out of straw.
    for i in range(5):
        r, y = (.2, .17, .205, .18, .15)[i], (.02, .03, .052, .07, .012)[i]
        n, o = 16, i * 1.3
        s.limb([(.16 + math.cos(a + o) * r * (1 + .06 * math.sin(a * 5 + i)), y + .008 * math.sin(a * 4 + i * 2), .02 + math.sin(a + o) * r * (1 + .06 * math.cos(a * 4 + i))) for a in around(n + 1)], .022, .02, ('straw', 'thatch', 'straw2')[i % 3], 6, 2, .16)
    for i in range(46):
        a, r = rnd.uniform(0, TAU), rnd.uniform(.1, .24)
        b = a + PI / 2 + rnd.uniform(-.6, .6)
        l = rnd.uniform(.06, .13)
        p = (.16 + math.cos(a) * r, rnd.uniform(.02, .085), .02 + math.sin(a) * r)
        s.rod(p, (p[0] + math.cos(b) * l, p[1] + rnd.uniform(-.01, .02), p[2] + math.sin(b) * l), .0035, 'straw' if i % 3 else 'thatch', 3)
    s.ball((.15, .045, .03), .04, 'egg', (1, 1.24, 1), 12, (.9, .3, 1.2))
    for i in range(70):
        a, r = rnd.uniform(0, TAU), math.sqrt(rnd.random()) * .52
        b, l = rnd.uniform(0, TAU), rnd.uniform(.05, .13)
        p = Vector((math.cos(a) * r, .008 + rnd.uniform(0, .025) * (1 - r), math.sin(a) * r * .8))
        s.rod(tuple(p), (p.x + math.cos(b) * l, p.y + rnd.uniform(-.002, .012), p.z + math.sin(b) * l), .0032, 'straw' if i % 3 else 'straw2', 3)
    for x, z, t in ((.44, .16, .4), (-.2, -.17, 2.6)):
        with s.place((x, .03, z), (t * .5, t, .3)):
            s.lathe((0, 0, 0), [(0, -.045), (.026, -.036), (.038, -.01), (.037, .012), (.034, .012), (.034, -.008), (.022, -.032), (0, -.04)], 'egg', 14)
    for i, (x, z) in enumerate(((-.3, .24), (.4, .26), (-.12, -.36), (.5, -.12))):
        with s.place((x, .012, z), (0, i * 1.9, 0)):
            s.blade((-.07, 0, 0), (0, .014, 0), .008, .034, ('white', 'cream', 'cane', 'white')[i], .002)
            s.blade((0, .014, 0), (.07, .003, 0), .034, .004, ('white', 'cream', 'cane', 'white')[i], .002)
    with s.place((-.62, 0, .02)):
        s.lathe((0, 0, 0), [(.07, 0), (.13, .035), (.15, .07), (.14, .072), (.12, .045), (0, .04)], 'glazeblue', 18)
        for i in range(30):
            a, r = rnd.uniform(0, TAU), math.sqrt(rnd.random()) * .105
            s.ball((math.cos(a) * r, .047, math.sin(a) * r), .0085, 'mango' if i % 4 else 'garlic', seg=5)
    for i in range(16):
        a, r = rnd.uniform(0, TAU), rnd.uniform(.17, .4)
        s.ball((-.62 + math.cos(a) * r, .008, .02 + math.sin(a) * r), .0085, 'mango', seg=5)
