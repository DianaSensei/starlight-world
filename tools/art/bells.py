"""Bronze bells for Phố Đậu: the wooden cot a bell hangs in, its body, its clapper with a leaf for the wind, and the big one as goods.
The body has the lines of a Vietnamese temple bell: a loop of two dragons, straps that cross, lotus petals and a rim that opens."""
import math
import random

from kit import SURF

BELLS = {}
PI, TAU = math.pi, math.tau
SURF.update({'z_bronze': ('c08a42', .34, .85, 0, 0), 'z_bronze2': ('8f5c2b', .46, .8, 0, 0), 'z_worn': ('e6bd6c', .26, .9, 0, 0), 'z_green': ('5f9c84', .8, .15, 0, 0)})

# Radius and height of the outside, from the rim up. The axle is the origin.
OUT = [(.196, -.385), (.2, -.372), (.194, -.35), (.176, -.314), (.163, -.27), (.156, -.22), (.151, -.17), (.144, -.13), (.128, -.1), (.096, -.079), (.05, -.068), (0, -.066)]
IN = [(0, -.092), (.09, -.104), (.122, -.14), (.132, -.2), (.143, -.29), (.166, -.35), (.18, -.385)]


def bell(f):
    BELLS[f.__name__.replace('__', '.')] = f
    return f


def outside(y):
    for (r0, y0), (r1, y1) in zip(OUT, OUT[1:]):
        if y0 <= y <= y1:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
    return 0


def body(s, k=1, lift=0):
    """The bell `k` times as large, moved up by `lift`."""
    at = lambda r, y, a: (math.cos(a) * r * k, y * k + lift, math.sin(a) * r * k)  # noqa: E731
    s.lathe((0, lift, 0), [(r * k, y * k) for r, y in IN + OUT], 'z_bronze', 36)
    # Rings: one strong one over the rim, thin pairs further up.
    for y, t, m in ((-.336, .0065, 'z_bronze2'), (-.322, .004, 'z_worn'), (-.236, .004, 'z_worn'), (-.226, .004, 'z_worn'), (-.142, .004, 'z_worn'), (-.132, .004, 'z_worn')):
        s.torus((0, y * k + lift, 0), (outside(y) + t * .3) * k, t * k, m, 'y', 36, 4)
    for i in range(4):
        a = i / 4 * TAU + TAU / 8
        # Straps that cross the rings, and between them the round spots where the beam strikes.
        for d in (-.05, .05):
            s.limb([at(outside(y) + .001, y, a + d) for y in (-.315, -.27, -.22, -.17, -.142)], .0036 * k, .0036 * k, 'z_worn', 4, 1, 0)
        b = a + TAU / 8
        r = outside(-.28)
        s.ball(at(r, -.28, b), .021 * k, 'z_worn', (1, 1, 1), 10)
        for j in range(8):
            c = j / 8 * TAU
            y = -.28 + math.sin(c) * .031
            s.ball(at(outside(y) + .001, y, b + math.cos(c) * .031 / r), .0115 * k, 'z_bronze2', (1, 1, 1), 6)
    # What it is there for, cast between the straps; and rain has drawn green runs down from the rings.
    from fittings import outward, wrap
    with s.place((0, -.186 * k + lift, 0)):
        for i, word in enumerate(('PHỐ', 'ĐẬU', 'BÁO', 'BÃO')):
            wrap(s, word, .158 * k, 0, .05 * k, 'z_worn', i / 4 * TAU, .84)
    rnd = random.Random(11)
    for i in range(15):
        a, y = rnd.random() * TAU, (-.24, -.146, -.342)[i % 3]
        r, l, w = outside(y - .012) + .0008, rnd.uniform(.014, .034), rnd.uniform(.0025, .005)
        q = [at(r, y, a - w / r), at(r, y, a + w / r), at(outside(y - l) + .001, y - l, a)]
        s.faces(outward([q], (0, y * k + lift, 0)), 'z_green')
    # Lotus petals that lie round the shoulder, in two rows.
    for i in range(24):
        a = i / 24 * TAU
        y, m = (-.1185, 'z_worn') if i % 2 else (-.1125, 'z_bronze2')
        s.ball(at(outside(y) + .001, y, a), .023 * k, m, (.72, 1, .3), 8, (-.82, PI / 2 - a, 0))
    # Two dragons back to back hold it.
    s.torus((0, lift, 0), .032 * k, .0125 * k, 'z_bronze2', 'x', 20, 8)
    for d in (1, -1):
        s.limb([(0, (y * k) + lift, d * z * k) for z, y in ((.026, -.028), (.05, -.034), (.07, -.052), (.076, -.078))], .013 * k, .009 * k, 'z_bronze2', 7, 4, .1)
        s.ball((0, -.074 * k + lift, d * .08 * k), .0165 * k, 'z_bronze2', (.9, .8, 1.25), 9)
        for x in (1, -1):
            s.limb([(x * .008 * k, -.063 * k + lift, d * .078 * k), (x * .016 * k, -.045 * k + lift, d * .088 * k)], .004 * k, .0015 * k, 'z_worn', 4, 2, 0)


@bell
def bell_(s):
    """The cot, one cell large. The axle lies at .19 over the middle."""
    for x in (-.2235, .2235):
        s.box((x, .003, 0), (.034, .45, .05), 'wood', .008)
        s.box((x, -.235, 0), (.044, .03, .34), 'wood2', .008)
        for z in (1, -1):
            s.rod((x, -.215, z * .125), (x, -.09, z * .016), .0125, 'wood2', 7)
        s.cyl((x * 1.0, .19, 0), .024, .05, 'iron2', 'x', 14, .005)
        s.box((x, .1, 0), (.04, .022, .056), 'paint', .004)
    s.cyl((0, .19, 0), .0105, .44, 'steel', 'x', 12, 0)
    # A small roof that keeps the rain off.
    s.box((0, .225, 0), (.49, .018, .1), 'wood', .005)
    for z in (1, -1):
        s.box((0, .2325, z * .05), (.496, .013, .108), 'paint', .004, (z * .2, 0, 0))
    s.cyl((0, .2415, 0), .0085, .496, 'woodpaint', 'x', 10, .002)


BELLS['bell'] = BELLS.pop('bell_')


@bell
def bell__cup(s):
    """The body for the lowest note. It swings round the X axis at its origin."""
    body(s)


@bell
def bell__tongue(s):
    s.torus((0, -.104, 0), .012, .004, 'iron2', 'x', 12, 5)
    s.rod((0, -.112, 0), (0, -.33, 0), .0072, 'iron2', 8)
    s.ball((0, -.335, 0), .034, 'iron2', (1, 1.12, 1), 14)
    s.rod((0, -.36, 0), (0, -.392, 0), .0045, 'red', 5)
    # A leaf of the bodhi tree for the wind.
    leaf = [(0, -.386), (.02, -.383), (.036, -.391), (.04, -.404), (.028, -.419), (.01, -.43), (0, -.438), (-.01, -.43), (-.028, -.419), (-.04, -.404), (-.036, -.391), (-.02, -.383)]
    s.prism(leaf[::-1], -.003, .003, 'z_worn', .001)


@bell
def c_bell(s):
    """The bell of the lookout, 60 kg, standing on its rim."""
    k = 1.2
    body(s, k, .385 * k - .24)
    # Around the loop is what the storm left of its rope.
    c, d = math.cos(.62), math.sin(.62)
    lie = lambda r, y, t=0: (c * r - d * t, y, d * r + c * t)  # noqa: E731
    for i in range(3):
        s.torus((0, .243 + i * .011, 0), .021, .0075, 'rope', 'z', 10, 5, 1, (0, .5 * i, 0))
    s.limb([lie(.02, .25), lie(.075, .19), lie(.135, .13), lie(.186, .055, .004), lie(.2, -.05, .012), lie(.226, -.15, .012), lie(.265, -.218, .002), lie(.34, -.229, -.03)], .0088, .0085, 'rope', 6, 3, 0)
    for t, r in ((-.062, .39), (-.044, .41), (-.026, .4), (-.012, .385)):
        s.limb([lie(.337, -.229, -.029), lie((.337 + r) / 2, -.226, -.029 + (t + .029) * .7), lie(r, -.234, t)], .0045, .0012, 'rope', 4, 2, 0)
