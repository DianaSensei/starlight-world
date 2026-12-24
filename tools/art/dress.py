"""Houses, gates and notice boards, and what the people of Phố Đậu have put on them.
t_* are the buildings themselves; d_* go into dress.bin: a set of belongings for each house, papers for the boards, names for the gates."""
import math
import random

from mathutils import Vector

import models
import wares
from wares import bowl, flower, leaf

PI = math.pi
DRESS = {}


def model(fn):
    DRESS[fn.__name__] = fn
    return fn


# ------------------------------------------------------------------- walls
FRONT, RIGHT, BACK, LEFT = 0, PI / 2, PI, -PI / 2


def wall(s, side, out=0):
    """Draws what follows on one wall of a house: x to the right, y up, z out of the plaster."""
    d = 1.8 if side in (FRONT, BACK) else 2.2
    return s.place((math.sin(side) * (d + out), 0, math.cos(side) * (d + out)), (0, side, 0))


def courses(s, w, y0, y1, d, rows, brick=.29, seed=0):
    """A wall of bricks round a house or a chimney: every row one long block, with the upright joints laid on it."""
    h = (y1 - y0) / rows
    s.box((0, (y0 + y1) / 2, 0), (w - .02, y1 - y0, d - .02), 'mortar', 0)
    for r in range(rows):
        s.box((0, y0 + h * (r + .5), 0), (w, h - .018, d), 'brick', .008)
    for side, (l, o) in enumerate(((w, d), (d, w), (w, d), (d, w))):
        a = side * PI / 2
        out, u = Vector((math.sin(a), 0, math.cos(a))), Vector((math.cos(a), 0, -math.sin(a)))
        cards = []
        for r in range(rows):
            y = y0 + h * r
            x = -l / 2 + brick * (.5 if (r + side) % 2 else 1)
            while x < l / 2 - .06:
                p = out * (o / 2 + .0025) + u * x
                cards.append(([p + u * k * .006 + Vector((0, y + e, 0)) for k, e in ((-1, .012), (1, .012), (1, h - .012), (-1, h - .012))], 'mortar'))
                x += brick
        s._cards(cards, lambda _: out)


def bare(s, x, y, w, h, seed):
    """A spot where the plaster has come off and the bricks show."""
    rnd = random.Random(seed)
    n = 9
    ring = []
    for i in range(n * 2):
        a = i * PI / n
        k = rnd.uniform(.78, 1.08)
        ring.append((x + math.cos(a) * w / 2 * k, y + math.sin(a) * h / 2 * k))
    s.prism(ring, -.02, .006, 'mortar', 0)
    b, t = .25, .085
    rows = int(h / t)
    for r in range(rows):
        v = -h / 2 + (r + .5) * h / rows
        half = w / 2 * math.sqrt(max(0, 1 - (v / (h / 2)) ** 2)) * .84
        u = -half + (0 if r % 2 else -b / 2)
        while u < half:
            a, c = max(u, -half), min(u + b, half)
            if c - a > .05:
                s.box((x + (a + c) / 2, y + v, .004), (c - a - .014, h / rows - .014, .022), 'brick', .005)
            u += b


def lattice(s, x, y, w, h, nx, ny, z, t=.034, surf='wood2'):
    for i in range(nx + 1):
        s.box((x + w * (i / nx - .5), y, z), (t, h, .035), surf, 0)
    for i in range(ny + 1):
        s.box((x, y + h * (i / ny - .5), z), (w, t, .034), surf, 0)


def curtains(s, x, y, w, h, z, surf='curtain'):
    """Two halves of a curtain, drawn aside and gathered by a cord."""
    for k in (-1, 1):
        n = 8
        cards = []
        f = lambda i, t: Vector((x + k * w / 2 - k * (i / n) * w * (.44 - .2 * math.sin(PI * min(1, t * 1.35)) * (1 if t < .74 else .7)), y + h / 2 - t * h, z + .008 * math.sin(i * 2.4)))  # noqa: E731, B023
        for i in range(n):
            for j in range(5):
                q = [f(i, (j + 1) / 5), f(i + 1, (j + 1) / 5), f(i + 1, j / 5), f(i, j / 5)]
                cards.append((q if k > 0 else q[::-1], surf))
        # The order of the corners tells which side is the front.
        out = [(q if (q[1] - q[0]).cross(q[3] - q[0]).z > 0 else q[::-1], c) for q, c in cards]
        s._cards(out, lambda p: Vector((.5 * math.cos((p.x - x) * 60), 0, 1)))


def window(s, x, y, w, h, nx=3, ny=2):
    """Lit from inside, with curtains, a frame that stands out and a deep sill."""
    s.box((x, y, .012), (w, h, .02), 'glow', 0)
    curtains(s, x, y, w - .04, h - .04, .034)
    for k in (-1, 1):
        s.box((x + k * (w / 2 + .03), y, .05), (.075, h + .13, .1), 'wood2', .014)
        s.box((x, y + k * (h / 2 + .03), .05), (w + .13, .075, .1), 'wood2', .014)
    lattice(s, x, y, w, h, nx, ny, .066, .03)
    s.box((x, y - h / 2 - .085, .1), (w + .26, .045, .22), 'wood2', .012)
    for k in (-1, 1):
        s.prism([(x + k * w * .36 - .025, y - h / 2 - .11), (x + k * w * .36 + .025, y - h / 2 - .11), (x + k * w * .36 + .025, y - h / 2 - .22), (x + k * w * .36 - .025, y - h / 2 - .2)], .0, .13, 'wood2', .006)


def greens(s, x, y, z, w, rnd, kinds=('rose', 'daisy', 'lily')):
    """What grows in a box under a window."""
    for i in range(26):
        a = rnd.uniform(0, PI)
        o = (x + (i / 25 - .5) * w, y - .02, z + rnd.uniform(-.05, .05))
        leaf(s, o, (math.cos(a) * .7, rnd.uniform(.5, 1.3), rnd.uniform(-.1, .9)), rnd.uniform(.12, .2), .07, rnd.choice(('leaf', 'leaf2', 'leafdeep')), (0, .7, .7))
    for i in range(7):
        flower(s, (x + (i / 6 - .5) * w * .92, y + .1 + .035 * (i % 2), z + .05 + rnd.uniform(-.03, .05)), (rnd.uniform(-.4, .4), .7, .8), kinds[i % len(kinds)], .052, rnd)


def shutter(s, x, y, w, h, z=.05):
    """Folded back against the wall, with slats."""
    for k in (-1, 1):
        s.box((x + k * (w / 2 - .025), y, z), (.05, h, .035), 'woodpaint', .008)
        s.box((x, y + k * (h / 2 - .03), z), (w, .06, .035), 'woodpaint', .008)
    s.box((x, y, z), (w, .05, .033), 'woodpaint', .008)
    n = 9
    for i in range(n):
        s.box((x, y - h / 2 + .06 + (i + .5) * (h - .12) / n, z), (w - .08, .05, .01), 'woodpaint', 0, (.6, 0, 0))


def rosette(s, x, y, z, r, a='gold', b='red'):
    s.cyl((x, y, z), r, .03, 'wood2', 'z', 20, .006)
    for i in range(8):
        t = i * PI / 4
        s.ball((x + math.cos(t) * r * .62, y + math.sin(t) * r * .62, z + .016), r * .26, a, (1, 1, .4), 6)
    s.ball((x, y, z + .02), r * .3, b, (1, 1, .5), 10)


@model
def t_house(s):
    rnd = random.Random(4)
    # Footing of cut stones, no two alike.
    s.box((0, .1, 0), (4.72, .2, 3.92), 'stone2', .03)
    for side in range(4):
        a = side * PI / 2
        l, o = (4.9, 2.05) if side % 2 == 0 else (4.1, 2.45)
        x = -l / 2
        while x < l / 2 - .05:
            w = min(rnd.uniform(.42, .72), l / 2 - x)
            if l / 2 - x - w < .25:
                w = l / 2 - x
            u = x + w / 2
            s.box((math.cos(a) * u + math.sin(a) * (o - .12), .115 + rnd.uniform(-.008, .012), -math.sin(a) * u + math.cos(a) * (o - .12)), (w - .014, .24, .26 + rnd.uniform(-.02, .02)), 'stone' if rnd.random() < .35 else 'stone2', .03, (0, a, 0))
            x += w
    s.box((0, 1.4, 0), (4.4, 2.5, 3.6), 'limewash', .04)
    courses(s, 4.47, .22, .83, 3.67, 6)
    s.box((0, .855, 0), (4.55, .06, 3.75), 'stone', .016)
    for x in (-2.2, -.75, .75, 2.2):
        for z in (-1.8, 1.8):
            s.box((x, 1.42, z), (.17, 2.46, .17), 'wood2', .025)
            s.box((x, .28, z), (.25, .16, .25), 'stone', .03)
            s.box((x, 2.44, z * 1.03), (.3, .09, .12), 'wood', .02)
    for z in (-1, 1):
        s.box((0, 2.6, z * 1.82), (4.7, .17, .15), 'wood2', .025)
        # Ends of the rafters under the eaves.
        for i in range(13):
            s.box((-2.4 + i * .4, 2.43, z * 2.07), (.075, .1, .4), 'wood', 0, (z * .6, 0, 0))
    for x in (-1, 1):
        s.box((x * 2.21, 2.6, 0), (.13, .17, 3.7), 'wood2', .02)
    # The door: two leaves with a carved foot and a grille of rice paper above.
    with wall(s, FRONT):
        s.box((0, 1.15, .04), (1.3, 1.98, .1), 'wood2', .02)
        s.box((0, .33, .12), (1.34, .12, .2), 'wood2', .025)
        for x in (-.3, .3):
            s.box((x, 1.18, .1), (.55, 1.74, .045), 'wood', .012)
            s.box((x, 1.56, .118), (.43, .82, .02), 'curtain', 0)
            lattice(s, x, 1.56, .43, .82, 4, 7, .13, .018)
            s.box((x, .74, .124), (.41, .56, .016), 'wood2', .006)
            s.box((x, .74, .134), (.25, .25, .016), 'wood', .006, (0, 0, PI / 4))
            s.ball((x, .74, .144), .04, 'brass', (1, 1, .4), 10)
            s.cyl((x * .22, 1.1, .13), .045, .014, 'brass', 'z', 14, .004)
            s.torus((x * .22, 1.07, .15), .042, .009, 'brass', 'z', 16, 6)
        for x in (-.32, .32):
            rosette(s, x, 2.27, .1, .1)
        s.box((0, .2, .4), (1.5, .16, .5), 'stone', .04)
        s.box((0, .09, .72), (1.24, .16, .34), 'stone2', .04)
        # A small roof keeps the rain off the step.
        s.box((0, 2.33, .45), (1.7, .05, .9), 'wood2', .015, (.28, 0, 0))
        for i in range(9):
            x = -.8 + i * .2
            s.rod((x, 2.49, .0), (x, 2.235, .9), .04, 'tile', 8)
            s.cyl((x, 2.23, .91), .05, .03, 'tile', 'z', 10, .006)
        for x in (-.86, .86):
            s.rod((x, 1.9, .02), (x, 2.24, .72), .03, 'wood2', 8)
        for x in (-1.48, 1.48):
            window(s, x, 1.63, .84, .8)
            s.box((x, 1.02, .2), (1.0, .17, .22), 'wood', .02)
            for k in (-.3, .3):
                s.box((x + k, .98, .1), (.05, .16, .16), 'wood2', .01)
            greens(s, x, 1.1, .2, .84, rnd)
    for side in (LEFT, RIGHT):
        with wall(s, side):
            window(s, .1, 1.66, .74, .74, 2, 2)
            for k in (-1, 1):
                shutter(s, .1 + k * .66, 1.66, .4, .84)
            s.box((0, 2.58, .02), (3.5, .1, .05), 'wood', .01)
    with wall(s, BACK):
        window(s, 1.45, 1.72, .7, .56, 2, 1)
        # Blocks that let the air through.
        for i in range(4):
            for j in range(2):
                s.torus((-1.7 + i * .19, 2.12 + j * .19, .01), .068, .02, 'brick', 'z', 10, 5)
                s.box((-1.7 + i * .19, 2.12 + j * .19, .0), (.18, .18, .012), 'dark', 0)
        s.box((0, 1.1, .05), (.86, 1.76, .06), 'wood', .015)
        for i in range(5):
            s.box((-.34 + i * .17, 1.1, .085), (.155, 1.7, .02), 'wood2' if i % 2 else 'wood', .006)
        for y in (.6, 1.6):
            s.box((0, y, .1), (.8, .07, .02), 'iron2', .005)
        s.ball((.32, 1.1, .12), .035, 'brass', seg=10)
    # The chimney.
    with s.place((1.35, 0, -.7)):
        courses(s, .42, 2.9, 4.44, .42, 14, .2)
        s.box((0, 4.47, 0), (.54, .1, .54), 'stone2', .02)
        s.lathe((0, 4.52, 0), [(.15, 0), (.13, .08), (.12, .24), (.145, .28), (.11, .28), (.1, .02)], 'brick', 14)
    models.roof(s, 4.6, 3.8, 2.65, 1.3, 'tile', .45)
    s.ball((0, 4.36, 0), .1, 'brass', seg=12)
    for i in range(7):
        a = i * PI / 6
        s.cyl((math.cos(a) * .16, 4.34 + math.sin(a) * .16, 0), .028, .13, 'red', 'y', 6, 0, .002, (0, 0, a - PI / 2))


# ------------------------------------------------------------------- belongings
def couplet(s, left, right):
    """Two strips of red paper with a wish, one on each post of the door."""
    for x, words in ((-.75, left), (.75, right)):
        n = len(words)
        s.box((x, 1.5, .096), (.165, 1.3, .008), 'inkred', .002)
        for k in (-1, 1):
            s.box((x, 1.5 + k * .63, .098), (.165, .02, .008), 'gold', .002)
        for i, w in enumerate(words):
            s.text((x, 1.5 + (.5 - (i + .5) / n) * 1.14, .1025), w, .066, 'letters', wide=.148)


def plate(s, no):
    """The number of the house on blue enamel."""
    s.box((1.48, 2.29, .02), (.3, .2, .012), 'white', .004)
    s.box((1.48, 2.29, .024), (.27, .17, .012), 'glazeblue', .004)
    s.text((1.48, 2.29, .0325), str(no), .1, 'white')


def mat(s, words):
    s.box((0, .292, .42), (.92, .018, .36), 'sack', .006)
    for k in (-1, 1):
        s.box((k * .43, .296, .42), (.03, .018, .36), 'inkred', .004)
    s.text((0, .303, .42), words, .1, 'ink', (-PI / 2, 0, 0), .74)


def clogs(s, x, z, a, surf='red'):
    for k in (-1, 1):
        with s.place((x + k * .07 * math.cos(a), .285, z - k * .07 * math.sin(a)), (0, a + k * .1, 0)):
            s.box((0, .035, 0), (.075, .022, .2), 'wood', .01)
            s.box((0, .014, -.055), (.07, .028, .05), 'wood', .006)
            s.box((0, .014, .05), (.07, .028, .04), 'wood', .006)
            s.torus((0, .04, .035), .036, .009, surf, 'z', 12, 5, .5)


def broom(s, x, z):
    s.rod((x, .55, z + .22), (x + .03, 1.62, z + .03), .016, 'bamboo', 7)
    for i in range(16):
        a = i * 2.4
        r = .012 * math.sqrt(i)
        s.rod((x + math.cos(a) * r * .5, .6, z + .21 + math.sin(a) * r * .5), (x + math.cos(a) * r * 2.3, .27, z + .25 + math.sin(a) * r * 1.6), .009, 'thatch', 5)
    s.torus((x, .56, z + .215), .035, .01, 'red', 'y', 12, 5)


def creeper(s, x0, x1, y0, y1, seed, vines=5, flowers=None):
    """A climbing plant on a wall."""
    rnd = random.Random(seed)
    cards = []
    for i in range(vines):
        p = Vector((x0 + (x1 - x0) * (i + .5) / vines + rnd.uniform(-.1, .1), y0, .02))
        a = PI / 2 + rnd.uniform(-.5, .5)
        pts = [p.copy()]
        top = rnd.uniform(.6, 1) * (y1 - y0) + y0
        while p.y < top and len(pts) < 16:
            a += rnd.uniform(-.55, .55)
            a = min(max(a, .35), PI - .35)
            p = p + Vector((math.cos(a), math.sin(a), 0)) * .17
            p.x = min(max(p.x, x0), x1)
            pts.append(p.copy())
        s.limb(pts, .016, .006, 'wood2', 5, 1, 0)
        for q in pts[1:]:
            for _ in range(5):
                o = q + Vector((rnd.uniform(-.13, .13), rnd.uniform(-.1, .1), rnd.uniform(.012, .06)))
                t = rnd.uniform(-2.6, -.5)
                d = Vector((math.cos(t), math.sin(t), rnd.uniform(.1, .5)))
                l = rnd.uniform(.09, .15)
                side = d.cross(Vector((0, 0, 1))).normalized() * l * .42
                pts2 = [o, o + d * l * .4 - side, o + d * l, o + d * l * .4 + side]
                if (pts2[1] - pts2[0]).cross(pts2[3] - pts2[0]).z < 0:
                    pts2 = pts2[::-1]
                cards.append((pts2, rnd.choice(('leaf', 'leaf', 'leaf2', 'leafdeep'))))
            if flowers and rnd.random() < .4:
                flower(s, q + Vector((rnd.uniform(-.1, .1), rnd.uniform(-.06, .06), .07)), (rnd.uniform(-.4, .4), .2, 1), flowers, .05, rnd)
    s._cards(cards, lambda p: Vector((0, .35, 1)))


def drying(s, x, y, kind, n=9):
    """Corn or chillies hung under the eaves."""
    s.rod((x, y, .24), (x, y - .62, .24), .006, 'rope', 5)
    for i in range(n):
        h = y - .06 - i * .6 / n
        for k in (-1, 1):
            if kind == 'corn':
                a = k * (.9 + .1 * (i % 2))
                s.ball((x + k * .055, h - .05, .24 + .02 * (i % 2)), .026, 'banana' if i % 3 else 'mango', (1, 3, 1), 7, (0, 0, a * .45))
                leaf(s, (x + k * .02, h, .24), (k * .4, .6, .3), .09, .03, 'thatch', (0, 0, 1))
            else:
                s.cyl((x + k * .03, h - .04, .24 + .015 * (i % 2)), .003, .1, 'chilli', 'y', 5, 0, .012, (0, 0, k * .5))


def birdcage(s, x, y, z):
    s.rod((x, y + .32, z), (x, 2.62, z), .005, 'dark', 5)
    s.cyl((x, y - .2, z), .17, .03, 'wood2', 'y', 18, .006)
    for k in range(14):
        a = k * math.tau / 14
        c, q = math.cos(a), math.sin(a)
        s.limb([(x + c * .16, y - .19, z + q * .16), (x + c * .16, y + .08, z + q * .16), (x + c * .1, y + .22, z + q * .1), (x, y + .29, z)], .0045, .0045, 'bamboo', 4, 2, 0)
    for h, r in ((-.05, .16), (.08, .16)):
        s.torus((x, y + h, z), r, .006, 'bamboo2', 'y', 18, 4)
    s.torus((x, y + .32, z), .025, .006, 'brass', 'z', 10, 5)
    s.rod((x - .12, y - .06, z), (x + .12, y - .06, z), .007, 'wood', 5)
    s.ball((x, y - .01, z), .045, 'banana', (.9, 1.1, 1.2), 10)
    s.ball((x, y + .045, z + .025), .032, 'banana', seg=10)
    s.cyl((x, y + .042, z + .065), .009, .025, 'orange', 'z', 6, 0, .002)
    for k in (-1, 1):
        s.ball((x + k * .015, y + .052, z + .05), .006, 'black', seg=5)
    s.box((x, y - .005, z - .06), (.03, .012, .09), 'turmeric', .003, (.4, 0, 0))


def cat(s, surf='orange', dark='garlic'):
    """Curled up asleep; the tail lies round its paws."""
    s.ball((0, .075, 0), .13, surf, (1.35, .62, .95), 14)
    s.ball((.13, .085, .05), .07, surf, (1, .9, 1), 12)
    for k in (-1, 1):
        s.cyl((.13 + k * .035, .15, .035), .022, .045, surf, 'y', 5, 0, .002, (0, 0, -k * .2))
        s.torus((.13 + k * .026, .09, .112), .012, .0035, 'black', 'z', 8, 4, .5, (0, 0, PI))
    s.ball((.13, .076, .118), .008, 'pink', seg=5)
    s.ball((.13, .066, .1), .03, dark, (1, .7, .7), 8)
    s.limb([(-.15, .06, .02), (-.16, .05, .11), (-.05, .045, .15), (.05, .04, .145)], .026, .016, surf, 7, 3, 0)
    for i in range(3):
        s.torus((-.09 + i * .06, .078, 0), .078 - abs(i - 1) * .004, .008, 'foam' if surf == 'orange' else 'dark', 'x', 12, 4, .5, (PI, 0, 0))


def jar(s, x, z, r, h, y=0.0, surf='glazebrown', lid=True):
    s.lathe((x, y, z), [(0, 0), (r * .62, 0), (r * .95, h * .35), (r, h * .55), (r * .8, h * .86), (r * .66, h * .92), (r * .72, h), (r * .6, h), (0, h * .8)], surf, 20)
    for k in (.6, .68):
        s.torus((x, y + h * k, z), r * .985, .007, 'cane', 'y', 20, 4)
    if lid:
        s.lathe((x, y + h, z), [(r * .76, 0), (r * .74, .03), (r * .2, .06), (r * .16, .1), (0, .11)], 'wood', 16)


def logs(s, x0, x1, rows, z, r=.075):
    rnd = random.Random(int(x0 * 10))
    for k in range(rows):
        n = int((x1 - x0) / (r * 2.05)) - k % 2
        for i in range(n):
            x, y = x0 + r + (i + (k % 2) * .5) * r * 2.05, .05 + r + k * r * 1.8
            q = r * rnd.uniform(.86, 1.02)
            s.cyl((x, y, z), q, .34 * rnd.uniform(.92, 1.05), 'wood2', 'z', 9, .006)
            s.cyl((x, y, z + .175), q * .84, .012, 'cane', 'z', 9, 0)
            s.torus((x, y, z + .182), q * .45, .004, 'wood', 'z', 9, 3)


def ring(s, x, y, z, r):
    """A lifebuoy."""
    for i in range(8):
        s.torus((x, y, z), r, r * .24, 'red' if i % 2 else 'white', 'z', 32, 8, .1257, (0, 0, i * PI / 4))
    s.torus((x, y, z), r * 1.25, .008, 'rope', 'z', 24, 4)


def bicycle(s):
    """Stands along x, its front to the right."""
    for x in (-.5, .5):
        s.torus((x, .32, 0), .31, .022, 'rubber', 'z', 28, 7)
        s.torus((x, .32, 0), .285, .008, 'steel', 'z', 28, 5)
        s.cyl((x, .32, 0), .03, .07, 'steel', 'z', 10, .004)
        for i in range(12):
            a = i * PI / 6
            s.rod((x, .32, .02 * (-1) ** i), (x + math.cos(a) * .285, .32 + math.sin(a) * .285, 0), .0025, 'steel', 3)
        s.torus((x, .32, 0), .345, .012, 'silkgreen', 'z', 28, 5, .42, (0, 0, .4))
    c = 'silkgreen'
    pts = dict(crank=(-.06, .3, 0), seat=(-.2, .72, 0), head=(.32, .76, 0), low=(.35, .64, 0), rear=(-.5, .32, 0), fork=(.5, .32, 0))
    for a, b in (('crank', 'seat'), ('seat', 'head'), ('crank', 'low'), ('crank', 'rear'), ('seat', 'rear')):
        s.rod(pts[a], pts[b], .016, c, 8)
    s.limb([pts['head'], pts['low'], (.41, .5, 0), pts['fork']], .016, .012, c, 7, 2, 0)
    s.rod(pts['seat'], (-.22, .82, 0), .012, 'steel', 6)
    s.ball((-.24, .85, 0), .1, 'glazebrown', (1.25, .35, .75), 12)
    s.rod(pts['head'], (.3, .9, 0), .012, 'steel', 6)
    for k in (-1, 1):
        s.limb([(.3, .9, 0), (.33, .93, k * .12), (.24, .92, k * .24)], .01, .01, 'steel', 6, 2, 0)
        s.cyl((.2, .915, k * .245), .017, .1, 'glazebrown', 'x', 8, .004)
        s.box((-.06 + k * .1, .3 + k * .06, k * .1), (.09, .02, .06), 'rubber', .004)
    s.torus(pts['crank'], .075, .008, 'steel', 'z', 16, 4)
    s.box((-.28, .335, .02), (.44, .012, .008), 'dark', 0)
    s.box((-.28, .265, .02), (.44, .012, .008), 'dark', 0)
    # A rack behind and a basket of flowers in front.
    s.box((-.5, .7, 0), (.34, .015, .13), 'steel', .004)
    with s.place((.52, .78, 0)):
        wares.basket(s, (0, 0, 0), .13, .17)
        rnd = random.Random(3)
        for i in range(8):
            a = i * 2.4
            flower(s, (math.cos(a) * .07, .19 + .02 * (i % 3), math.sin(a) * .07), (math.cos(a) * .6, 1, math.sin(a) * .6), ('daisy', 'rose', 'lily')[i % 3], .045, rnd)


def lute(s, x, y):
    """A moon lute, hung up by its neck."""
    s.cyl((x, y, .05), .19, .06, 'wood2', 'z', 26, .01)
    s.cyl((x, y, .084), .175, .008, 'cane', 'z', 26, .002)
    s.torus((x, y, .09), .08, .006, 'glazebrown', 'z', 20, 4)
    s.box((x, y + .43, .06), (.045, .56, .035), 'glazebrown', .008)
    s.box((x, y + .76, .055), (.07, .12, .03), 'glazebrown', .01)
    for i in range(7):
        s.box((x, y + .24 + i * .06, .083), (.05, .01, .014), 'garlic', .002)
    for k in (-1, 1):
        s.rod((x + k * .008, y - .1, .096), (x + k * .008, y + .72, .088), .0022, 'garlic', 3)
        for j in (0, 1):
            s.cyl((x + k * .055, y + .73 + j * .055, .055), .01, .06, 'wood', 'x', 6, .002)
    s.box((x, y - .11, .092), (.09, .02, .014), 'glazebrown', .003)
    s.rod((x, y + .82, .05), (x, y + .9, .02), .005, 'red', 5)


def sheet(s, x, w, y, l, surf, z, seed, stripe=None):
    """Washing on a line."""
    wares.drape(s, x, y, y - l, z, w, surf, seed, 2)
    for k in (-1, 1):
        s.box((x + k * w * .4, y + .015, z + .01), (.016, .06, .02), 'wood', .003)


def home(no, left, right, words, number):
    def wrap(fn):
        def draw(s):
            s.by = ('t_house',)
            with wall(s, FRONT):
                couplet(s, left, right)
                plate(s, number)
                mat(s, words)
            fn(s, random.Random(no))
        DRESS[f'd_home{no}'] = draw
        return draw
    return wrap


@home(0, ('THỢ', 'KHÉO', 'TAY'), ('MÁY', 'CHẠY', 'ÊM'), 'MỜI VÀO', 1)
def smith(s, rnd):
    with wall(s, FRONT):
        s.box((-1.48, 2.28, .04), (.96, .24, .035), 'wood2', .01)
        s.box((-1.48, 2.28, .054), (.9, .18, .03), 'slate', .005)
        s.text((-1.48, 2.28, .071), 'XƯỞNG ĐẬU', .09, 'chalk', wide=.8)
        # A cog wheel leans on the wall, a tool box stands by the step.
        with s.place((1.3, .52, .3), (-.2, 0, .2)):
            s.cyl((0, 0, 0), .2, .05, 'iron', 'z', 24, .008)
            s.cyl((0, 0, .02), .07, .05, 'iron2', 'z', 12, .006)
            for i in range(12):
                a = i * PI / 6
                s.box((math.cos(a) * .22, math.sin(a) * .22, 0), (.06, .06, .05), 'iron', .008, (0, 0, a))
        with s.place((-1.05, .27, .3), (0, .3, 0)):
            s.box((0, .09, 0), (.42, .16, .2), 'red', .012)
            s.box((0, .175, 0), (.44, .02, .22), 'iron', .005)
            s.torus((0, .2, 0), .09, .01, 'iron2', 'z', 14, 5, .5)
        clogs(s, .52, .5, .3, 'silkblue')
    with wall(s, RIGHT):
        # Tools on a board, each with its place.
        s.box((-1.2, 1.55, .03), (.86, .92, .03), 'cane', .006)
        with s.place((-1.38, 1.75, .06), (0, 0, .15)):
            s.prism([(-.2, -.02), (.2, -.05), (.2, .02), (-.2, .09)], 0, .008, 'steel', 0)
            for i in range(16):
                s.box((-.19 + i * .0253, -.028 - i * .002, .004), (.012, .016, .006), 'steel', 0, (0, 0, .78))
            s.torus((-.26, .03, .006), .05, .018, 'wood2', 'z', 12, 6)
        with s.place((-.98, 1.6, .06), (0, 0, -.12)):
            s.box((0, 0, .01), (.028, .42, .028), 'wood', .008)
            s.box((0, .2, .015), (.18, .065, .06), 'iron2', .01)
        with s.place((-1.38, 1.36, .06), (0, 0, .9)):
            s.box((0, 0, .008), (.035, .34, .016), 'steel', .005)
            s.torus((0, .2, .008), .045, .017, 'steel', 'z', 12, 6, .78, (0, 0, 2.3))
        for i in range(4):
            s.rod((-1.1 + i * .08, 1.18, .06), (-1.1 + i * .08, 1.34 + i * .02, .06), .008, 'steel', 6)
            s.cyl((-1.1 + i * .08, 1.38 + i * .02, .06), .017, .09, ('red', 'yellow', 'blue', 'green')[i], 'y', 8, .004)
        s.torus((1.2, 1.7, .06), .16, .022, 'rope', 'z', 20, 6)
        s.torus((1.2, 1.68, .085), .15, .022, 'rope', 'z', 20, 6)
        bare(s, .9, 1.02, .5, .26, 3)
        for i in range(6):
            s.box((1.0 + i * .13, .95, .14 - i * .004), (.12, 1.8 - i * .1, .035), 'wood' if i % 2 else 'cane', .006, (-.09, 0, .02 * (i % 3 - 1)))
    with wall(s, LEFT):
        bare(s, 1.25, 1.75, .7, .55, 5)
        logs(s, -1.7, .1, 4, .24)
    with wall(s, BACK):
        bare(s, -.95, 1.35, .6, .7, 9)


@home(1, ('BIỂN', 'LẶNG', 'SÓNG'), ('CÁ', 'ĐẦY', 'THUYỀN'), 'LAU CHÂN', 7)
def fisher(s, rnd):
    with wall(s, FRONT):
        ring(s, -1.48, 2.3, .06, .13)
        clogs(s, -.5, .52, -.2, 'silkgold')
        # Rods lean beside the door, a basket waits.
        for i in range(3):
            s.limb([(1.98 - i * .07, .26, .34), (2.02 - i * .07, 1.4, .16), (2.0 - i * .05, 2.5, .08)], .012, .004, 'bamboo', 5, 3, 0)
            s.cyl((1.985 - i * .07, .62, .29), .02, .16, 'glazebrown', 'y', 8, .004)
        wares.basket(s, (1.1, .24, .36), .2, .22)
        for i in range(3):
            wares.fish(s, (1.08 + i * .03, .42 + i * .025, .36), .32, i * 2.2, 'fish', 'stone2')
    with wall(s, RIGHT):
        # A net with floats hangs over a pole.
        s.cyl((.1, 2.44, .12), .025, 3.1, 'bamboo', 'x', 8, .004)
        n, m = 22, 9
        at = lambda i, j: Vector((-1.35 + i * .13 + .02 * math.sin(j * 1.3 + i), 2.44 - j * .085 * (1 + .4 * math.sin(i * .55 + .5)), .13 + .03 * math.sin(i * .9 + j * .4)))  # noqa: E731
        for i in range(n):
            for j in range(m):
                if i + 1 < n and (i + j) % 2 == 0:
                    s.rod(at(i, j), at(i + 1, j + 1), .0035, 'silkgreen', 3)
                elif i + 1 < n:
                    s.rod(at(i, j + 1), at(i + 1, j), .0035, 'silkgreen', 3)
        for i in range(0, n, 2):
            s.ball(at(i, m), .035, 'orange' if i % 4 else 'white', seg=8)
        for x in (1.5, 1.62):
            s.rod((x, .2, .24), (x + .05, 1.7, .06), .018, 'wood', 7)
            s.box((x + .06, 1.95, .05), (.13, .52, .022), 'wood', .01, (-.05, 0, -.03))
        for i, c in enumerate(('red', 'yellow', 'glazeblue')):
            s.ball((-1.5 + i * .17, 1.1 - i * .12, .1), .085, c, (1, 1.25, 1), 12)
            s.torus((-1.5 + i * .17, 1.1 - i * .12, .1), .084, .01, 'white', 'y', 14, 5)
            s.rod((-1.5 + i * .17, 1.2 - i * .12, .1), (-1.42, 1.6, .02), .005, 'rope', 4)
    with wall(s, LEFT):
        bare(s, -1.25, 1.35, .6, .8, 12)
        # Fish dry on lines.
        for y in (2.3, 1.95):
            s.rod((.75, y, .14), (1.75, y, .14), .005, 'rope', 4)
            for i in range(6):
                s.ball((.83 + i * .16, y - .11, .14), .1, 'cane', (.35, 1, .16), 8)
                s.prism([(.83 + i * .16, y - .2), (.8 + i * .16, y - .26), (.86 + i * .16, y - .26)], .135, .145, 'cane', 0)


@home(2, ('HOA', 'NỞ', 'QUANH', 'NHÀ'), ('BẠN', 'VUI', 'TỚI', 'CỬA'), 'XIN CHÀO', 12)
def florist(s, rnd):
    with wall(s, FRONT):
        creeper(s, -2.35, -1.95, .3, 2.5, 5, 3, 'daisy')
        creeper(s, 1.75, 2.35, .3, 2.6, 8, 4, 'rose')
        birdcage(s, -1.02, 2.04, .42)
        with s.place((1.62, 1.12, .24), (0, .3, 0)):
            cat(s)
        clogs(s, .5, .5, .3, 'silkpink')
        # A watering can.
        s.cyl((1.0, .36, .36), .1, .2, 'silkblue', 'y', 14, .01)
        s.rod((1.08, .32, .36), (1.26, .5, .4), .016, 'silkblue', 7)
        s.cyl((1.275, .515, .403), .035, .02, 'silkblue', 'y', 10, 0, None, (0, 0, -.8))
        s.torus((.92, .4, .36), .07, .01, 'silkblue', 'z', 14, 5)
        for x in (-1.48, 1.48):
            for i in range(5):
                a = i * 1.7
                flower(s, (x - .36 + i * .17, 1.24 + .03 * (i % 2), .26), (math.cos(a) * .3, .7, .7), ('rose', 'lily', 'iris')[i % 3], .055, rnd)
    with wall(s, LEFT):
        creeper(s, -1.75, -.85, .25, 2.55, 3, 6, 'iris')
    with wall(s, RIGHT):
        # Washing day.
        for x in (-1.6, 1.6):
            s.rod((x, 2.2, .0), (x, 2.24, .3), .014, 'bamboo', 6)
        s.rod((-1.6, 2.24, .28), (1.6, 2.24, .28), .004, 'rope', 4)
        for i, (x, w, l, c) in enumerate(((-1.25, .44, .6, 'silkpink'), (-.8, .3, .42, 'garlic'), (-.36, .4, .7, 'silkblue'), (.75, .3, .4, 'silkgold'), (1.2, .46, .62, 'garlic'))):
            sheet(s, x, w, 2.23, l, c, .28, i * 2.1)
        for k in (0, 1):
            s.box((.32 + k * .11, 2.12, .28), (.07, .2, .03), 'chilli', .01)
            s.box((.335 + k * .11, 2.03, .29), (.1, .05, .035), 'chilli', .01)


@home(3, ('MÙA', 'VÀNG', 'NẮNG', 'ẤM'), ('BẾP', 'ĐỎ', 'CƠM', 'THƠM'), 'MỜI CƠM', 25)
def farmer(s, rnd):
    with wall(s, FRONT):
        for x, k in ((-2.02, 'corn'), (-.98, 'chilli'), (.98, 'corn'), (2.02, 'chilli')):
            drying(s, x, 2.5, k)
        broom(s, 1.02, .08)
        jar(s, -1.02, .38, .17, .38, .2)
        clogs(s, -.52, .5, -.2)
        s.lathe((-1.48, 2.3, .03), [(.16, 0), (.08, .07), (0, .14)], 'thatch', 18, 0, (PI / 2, 0, 0))
        for r in (.05, .1, .15):
            s.torus((-1.48, 2.3, .03 + (.16 - r) * .85), r, .004, 'bamboo', 'z', 18, 4)
    with wall(s, RIGHT):
        # Trays with rice paper and chillies lean in the sun.
        s.box((.1, .72, .38), (3.0, .05, .05), 'bamboo', .01)
        for x in (-1.3, .1, 1.5):
            s.rod((x, .02, .44), (x, .72, .38), .025, 'bamboo', 7)
        for i, x in enumerate((-1.2, -.35, .5, 1.35)):
            with s.place((x, .98, .3), (-.72, 0, 0)):
                s.cyl((0, 0, 0), .38, .02, 'cane', 'z', 24, .003)
                s.torus((0, 0, .015), .375, .02, 'bamboo2', 'z', 24, 6)
                if i % 2:
                    for k in range(40):
                        a, q = k * 2.4, .052 * math.sqrt(k)
                        s.cyl((math.cos(a) * q, math.sin(a) * q, .022), .003, .09, 'chilli', 'x', 5, 0, .012, (0, 0, k * 1.9))
                else:
                    for k in range(7):
                        a = k * math.tau / 6
                        q = .23 if k < 6 else 0
                        s.cyl((math.cos(a) * q, math.sin(a) * q, .014 + .002 * k), .115, .004, 'garlic', 'z', 16, 0)
        bare(s, 1.3, 1.9, .55, .4, 21)
    with wall(s, LEFT):
        jar(s, .95, .3, .24, .56)
        jar(s, 1.45, .32, .2, .44, 0, 'brick')
        bare(s, 1.3, 1.45, .5, .6, 14)
        logs(s, -1.7, -.3, 5, .2)


@home(4, ('PHÚ', 'QUÝ', 'AN', 'KHANG'), ('VẠN', 'SỰ', 'NHƯ', 'Ý'), 'MỜI VÀO', 38)
def scholar(s, rnd):
    with wall(s, FRONT):
        # Luck on the door, standing on its corner.
        for x, w in ((-.3, 'PHÚC'), (.3, 'LỘC')):
            s.box((x, 1.56, .155), (.24, .24, .008), 'inkred', .002, (0, 0, PI / 4))
            s.text((x, 1.56, .161), w, .085, 'letters', wide=.23)
        clogs(s, .5, .48, .2, 'silkviolet')
        # A pile of books and an inkwell on the sill.
        for i, (c, a) in enumerate((('silkred', .1), ('silkblue', -.15), ('silkgold', .05), ('silkgreen', .3))):
            s.box((-1.6, 1.135 + i * .036, .24), (.24, .03, .17), c, .006, (0, a, 0))
            s.box((-1.6, 1.135 + i * .036, .245), (.225, .02, .172), 'garlic', 0, (0, a, 0))
        s.lathe((1.05, 1.11, .24), [(0, 0), (.04, 0), (.045, .03), (.02, .05), (.02, .06), (0, .06)], 'glazeblue', 12)
        for k in range(3):
            s.limb([(1.05, 1.15, .24), (1.07 + k * .02, 1.27, .23), (1.1 + k * .04, 1.36, .22)], .004, .012, 'garlic', 5, 2, 0)
    with wall(s, RIGHT):
        with s.place((.1, 0, .2), (-.1, .04, 0)):
            bicycle(s)
        bare(s, -1.25, 1.9, .5, .5, 31)
    with wall(s, LEFT):
        creeper(s, .75, 1.7, .25, 2.5, 13, 6)
    with wall(s, BACK):
        bare(s, .75, 1.95, .45, .5, 7)


@home(5, ('ĐÀN', 'CA', 'SỚM', 'TỐI'), ('TRÀ', 'BÁNH', 'QUANH', 'NĂM'), 'GÕ CỬA NHÉ', 46)
def player(s, rnd):
    with wall(s, FRONT):
        birdcage(s, 1.0, 2.04, .42)
        # Bells of glass that ring in the wind.
        for i in range(4):
            x = -1.85 + i * .24
            s.rod((x, 2.5, .3), (x, 2.36 - (i % 2) * .06, .3), .003, 'rope', 4)
            y = 2.3 - (i % 2) * .06
            s.lathe((x, y, .3), [(.045, 0), (.052, .03), (.03, .065), (0, .075)], ('silkblue', 'silkpink', 'celadon', 'silkgold')[i], 12)
            s.rod((x, y + .02, .3), (x, y - .1, .3), .002, 'rope', 3)
            s.box((x, y - .13, .3), (.035, .08, .003), 'white', 0)
        # Tea stands ready on a stool.
        s.cyl((-1.05, .46, .36), .17, .04, 'wood', 'y', 18, .008)
        for k in range(3):
            a = k * 2.09
            s.rod((-1.05 + math.cos(a) * .1, .45, .36 + math.sin(a) * .1), (-1.05 + math.cos(a) * .15, .2, .36 + math.sin(a) * .15), .016, 'wood2', 6)
        wares.teapot(s, -1.08, .48, .34, .065, 'glazebrown', 'brass', .6)
        bowl(s, (-.95, .48, .42), .03, .035, 'glaze', 'glazeblue', 10)
        clogs(s, .5, .5, .25, 'silkgreen')
    with wall(s, LEFT):
        lute(s, 1.3, 1.55)
        with s.place((-1.25, 1.75, .06), (0, 0, .5)):
            # A paper kite rests on its nail.
            for pts, c in (([(0, .34), (-.26, .05), (0, .05)], 'silkred'), ([(0, .34), (0, .05), (.26, .05)], 'silkgold'), ([(-.26, .05), (0, -.42), (0, .05)], 'silkgold'), ([(0, .05), (0, -.42), (.26, .05)], 'silkred')):
                s.prism(pts, 0, .008, c, 0)
            s.rod((0, .35, .012), (0, -.43, .012), .006, 'bamboo', 5)
            s.rod((-.27, .05, .012), (.27, .05, .012), .006, 'bamboo', 5)
            for i in range(5):
                s.box((.02 * math.sin(i * 2), -.5 - i * .08, .01), (.07, .03, .006), ('silkblue', 'silkpink')[i % 2], 0, (0, 0, .5 * (-1) ** i))
    with wall(s, RIGHT):
        creeper(s, -1.75, -.9, .25, 2.4, 17, 5, 'lily')
        logs(s, .3, 1.6, 3, .22)
        bare(s, 1.25, 1.95, .55, .45, 18)


# ------------------------------------------------------------------- boards
@model
def t_board(s):
    for x in (-1, 1):
        s.box((x * .95, 1.12, 0), (.14, 2.2, .14), 'wood2', .03)
        s.lathe((x * .95, 0, 0), [(.2, 0), (.2, .1), (.15, .16), (.13, .24), (0, .24)], 'stone', 8, 0, (0, PI / 8, 0))
        for y in (.72, 1.98):
            s.box((x * .95, y, 0), (.17, .05, .17), 'iron2', .008)
        # Braces under the roof.
        s.limb([(x * .95, 1.86, .06), (x * .95, 2.0, .2), (x * .95, 2.12, .34)], .028, .028, 'wood2', 6, 2, 0)
    # Boards with gaps between them, in a frame.
    for i in range(6):
        s.box((0, .84 + i * .204, 0), (1.86, .194, .06), 'wood', .01)
    for y in (.72, 1.98):
        s.box((0, y, .01), (2.0, .08, .12), 'wood2', .018)
    s.box((0, 2.08, .02), (1.5, .12, .04), 'wood2', .01)
    s.prism([(-.86, .7), (.86, .7), (.7, .6), (.2, .57), (0, .52), (-.2, .57), (-.7, .6)], -.03, .03, 'wood2', .012)
    models.roof(s, 2.1, .7, 2.1, .3, 'tile2', .12)


def paper(s, x, y, w, h, tilt, surf='garlic', pin='red', curl=1):
    """Opens a sheet of paper pinned to the board: draw on it at z = 0."""
    n = 8
    P = lambda i, j: Vector(((i / 2 - .5) * w, h / 2 - j / n * h, .035 * max(0, j / n - .87) * 7 * (.4 + .6 * (i / 2 if curl > 0 else 1 - i / 2))))  # noqa: E731
    group = s.place((x, y, .042), (0, 0, tilt))

    class Sheet:
        def __enter__(self):
            group.__enter__()
            cards = [([P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)], surf) for i in range(2) for j in range(n)]
            s._cards(cards, lambda p: Vector((0, .25 * max(0, -p.y / h), 1)))
            s._cards([([q - Vector((0, 0, .003)) for q in c[::-1]], surf) for c, _ in cards], lambda p: Vector((0, 0, -1)))
            s.ball((0, h / 2 - .035, .012), .018, pin, seg=8)

        def __exit__(self, *e):
            return group.__exit__(*e)
    return Sheet()


def scrawl(s, x, y, w, rows, step=.034, seed=0, surf='ink'):
    """Lines of small writing that only looks like writing."""
    rnd = random.Random(seed)
    cards = []
    for r in range(rows):
        u, end = -w / 2, w / 2 * (1 if r < rows - 1 else rnd.uniform(-.2, .5))
        while u < end - .02:
            l = min(rnd.uniform(.022, .06), end - u)
            o = Vector((x + u, y - r * step, .002))
            cards.append(([o, o + Vector((l, 0, 0)), o + Vector((l, .011, 0)), o + Vector((0, .011, 0))], surf))
            u += l + .013
    s._cards(cards, lambda _: Vector((0, 0, 1)))


def ink(s, pts, surf, z=.003):
    """A flat shape painted on paper."""
    cards = [([Vector((px, py, z)) for px, py in pts], surf)]
    q = cards[0][0]
    if sum(a.x * b.y - b.x * a.y for a, b in zip(q, q[1:] + q[:1])) < 0:
        cards = [(q[::-1], surf)]
    s._cards(cards, lambda _: Vector((0, 0, 1)))


def disc(s, x, y, r, surf, z=.003, sy=1, n=16):
    ink(s, [(x + math.cos(i * math.tau / n) * r, y + math.sin(i * math.tau / n) * r * sy) for i in range(n)], surf, z)


def lost_cat(s):
    disc(s, 0, -.02, .075, 'orange', sy=.86)
    for k in (-1, 1):
        ink(s, [(k * .07, .0), (k * .066, .085), (k * .02, .042)], 'orange')
        disc(s, k * .028, -.01, .014, 'white', .005)
        disc(s, k * .028, -.012, .008, 'black', .007)
        for j in (-1, 1):
            ink(s, [(k * .03, -.04 + j * .004), (k * .11, -.04 + j * .02), (k * .11, -.036 + j * .02)], 'ink', .006)
    disc(s, 0, -.034, .009, 'pink', .006)


def lamp_picture(s, x, y, k, surf):
    disc(s, x, y, .055 * k, surf, .003, .85)
    for j in (-1, 1):
        ink(s, [(x - .025 * k, y + j * .047 * k - .006), (x + .025 * k, y + j * .047 * k - .006), (x + .025 * k, y + j * .047 * k + .006), (x - .025 * k, y + j * .047 * k + .006)], 'gold', .005)
    ink(s, [(x - .003, y + .05 * k), (x + .003, y + .05 * k), (x + .003, y + .1 * k), (x - .003, y + .1 * k)], 'ink')
    ink(s, [(x - .012 * k, y - .1 * k), (x + .012 * k, y - .1 * k), (x + .005, y - .05 * k), (x - .005, y - .05 * k)], 'gold')


@model
def d_news0(s):
    s.by = ('t_board',)
    s.text((0, 2.08, .046), 'TIN PHỐ', .075, 'letters')
    with paper(s, -.6, 1.5, .52, .66, .03, 'silkgold', 'red'):
        s.text((0, .2, .004), 'HỘI ĐÈN', .085, 'inkred', wide=.44)
        for i, (x, k, c) in enumerate(((-.14, .9, 'chilli'), (.0, 1.25, 'inkred'), (.14, .9, 'chilli'))):
            lamp_picture(s, x, -.01, k, c)
        s.text((0, -.2, .006), 'TỐI NAY · SÂN HỘI', .036, 'ink', wide=.44)
    with paper(s, .02, 1.6, .4, .48, -.05, 'garlic', 'blue', -1):
        s.text((0, .15, .004), 'TÌM MÈO', .06, 'inkred', wide=.34)
        lost_cat(s)
        s.text((0, -.155, .008), 'TÊN: ĐẬU PHỤ', .03, 'ink', wide=.34)
    with paper(s, .62, 1.55, .44, .56, .04, 'cream', 'yellow'):
        s.text((0, .195, .004), 'GIÓ TO!', .07, 'glazeblue', wide=.36)
        for j in range(3):
            y = .09 - j * .06
            s.torus((.06 + .03 * (j % 2), y + .02, .004), .024, .004, 'glazeblue', 'z', 12, 3, .7, (0, 0, -PI / 2))
            ink(s, [(-.15, y - .007), (.06 + .03 * (j % 2), y - .007), (.06 + .03 * (j % 2), y + .001), (-.15, y + .001)], 'glazeblue')
        s.text((0, -.1, .005), 'BUỘC CHẶT DIỀU', .032, 'ink', wide=.38)
        scrawl(s, 0, -.15, .32, 2, seed=2)
    with paper(s, -.16, 1.0, .44, .36, .06, 'white', 'green'):
        # A child has drawn the town.
        disc(s, .15, .09, .035, 'yellow')
        for i in range(8):
            a = i * PI / 4
            ink(s, [(.15 + math.cos(a) * .042, .09 + math.sin(a) * .042), (.15 + math.cos(a + .1) * .065, .09 + math.sin(a + .1) * .065), (.15 + math.cos(a + .2) * .042, .09 + math.sin(a + .2) * .042)], 'orange')
        ink(s, [(-.15, -.1), (.0, -.1), (.0, .01), (-.15, .01)], 'silkpink')
        ink(s, [(-.18, .01), (.03, .01), (-.075, .09)], 'chilli', .004)
        ink(s, [(-.095, -.1), (-.055, -.1), (-.055, -.04), (-.095, -.04)], 'wood2', .005)
        for x, c in ((.07, 'orange'), (.13, 'glazeblue'), (.19, 'green')):
            disc(s, x, -.08, .024, c, .004, 1.25, 12)
            for k in (-1, 1):
                disc(s, x + k * .007, -.072, .004, 'black', .006, 1, 6)
        ink(s, [(-.2, -.115), (.21, -.115), (.21, -.103), (-.2, -.103)], 'green', .002)
    with paper(s, .42, 1.0, .5, .38, -.03, 'garlic', 'red'):
        s.text((0, .12, .004), 'VIỆC HÔM NAY', .044, 'inkred', wide=.42)
        for j in range(4):
            y = .05 - j * .05
            s.box((-.19, y + .006, .002), (.022, .022, .002), 'ink', 0)
            s.box((-.19, y + .006, .003), (.015, .015, .002), 'garlic', 0)
            scrawl(s, .03, y, .36, 1, seed=20 + j)
        ink(s, [(-.2, .058), (-.19, .046), (-.165, .078), (-.19, .056)], 'inkred', .006)
    tickets(s, -.66, .96, 'DẠY LÁI XE')


def tickets(s, x, y, words):
    """A notice with a fringe of strips to tear off; some are gone."""
    with paper(s, x, y, .44, .3, -.04, 'cream', 'blue', 0):
        s.text((0, .06, .004), words, .046, 'ink', wide=.36)
        scrawl(s, 0, .0, .34, 2, .036, 7)
        for i in range(8):
            if i in (2, 5):
                continue
            with s.place((-.189 + i * .054, -.15, .03), (.35 + .1 * (i % 3), 0, 0)):
                s.box((0, -.045, 0), (.046, .09, .002), 'cream', 0)
                scrawl(s, 0, -.05, .03, 2, .02, i)


@model
def d_news1(s):
    s.by = ('t_board',)
    s.text((0, 2.08, .046), 'BẢNG TIN', .075, 'letters')
    with paper(s, -.55, 1.46, .66, .74, -.03, 'cream', 'red'):
        # A map of the islands.
        s.text((0, .3, .004), 'BẢN ĐỒ', .05, 'inkred')
        ink(s, [(-.29, -.3), (.29, -.3), (.29, .24), (-.29, .24)], 'glazeblue', .002)
        for x, y, r, c in ((-.18, -.02, .075, 'green'), (.02, -.03, .1, 'leaf2'), (.08, .15, .06, 'cane'), (.22, -.08, .05, 'sand'), (-.19, .16, .05, 'garlic'), (.2, .12, .045, 'glazebrown'), (.04, -.21, .035, 'garlic')):
            disc(s, x, y, r, c, .004, .8, 12)
        for i in range(12):
            t = i / 11
            disc(s, -.18 + .2 * t, -.02 + .05 * math.sin(t * PI), .006, 'inkred', .006, 1, 6)
        for i in range(8):
            t = i / 7
            disc(s, .02 + .2 * t, -.03 - .05 * t + .06 * math.sin(t * PI), .006, 'inkred', .006, 1, 6)
        for a in (.4, -.4):
            ink(s, [(-.18 + math.cos(PI / 4 + a) * .0, -.02), (-.15, .01 + a * .02), (-.15 + a * .01, .012)], 'inkred', .007)
        s.torus((.23, -.24, .005), .03, .003, 'white', 'z', 12, 3)
        ink(s, [(.23, -.205), (.22, -.24), (.24, -.24)], 'inkred', .006)
    with paper(s, .13, 1.6, .42, .48, .05, 'silkgold', 'blue'):
        s.text((0, .15, .004), 'CẦN THỢ', .062, 'inkred', wide=.36)
        # A cog and a spanner.
        disc(s, 0, .0, .055, 'slate')
        for i in range(8):
            a = i * PI / 4
            with s.place((math.cos(a) * .06, math.sin(a) * .06, .003), (0, 0, a)):
                s.box((0, 0, 0), (.026, .022, .002), 'slate', 0)
        disc(s, 0, .0, .022, 'silkgold', .006)
        s.text((0, -.13, .004), 'BIẾT LẮP BÁNH XE', .032, 'ink', wide=.37)
        scrawl(s, 0, -.18, .3, 1, seed=5)
    with paper(s, .64, 1.54, .42, .56, -.04, 'garlic', 'yellow', -1):
        s.text((0, .2, .004), 'ĐUA VÒNG', .056, 'glazeblue', wide=.36)
        # Flags of the race.
        for i in range(4):
            for j in range(3):
                x, y = -.08 + i * .04, .04 + j * .04
                ink(s, [(x, y), (x + .04, y), (x + .04, y + .04), (x, y + .04)], 'black' if (i + j) % 2 else 'white', .004)
        ink(s, [(-.09, -.06), (-.08, -.06), (-.08, .165), (-.09, .165)], 'wood2', .005)
        s.text((0, -.12, .004), 'NHẤT: 50 XU', .04, 'inkred', wide=.36)
        scrawl(s, 0, -.18, .3, 2, seed=9)
    tickets(s, .1, 1.02, 'BÁN XE CŨ')
    with paper(s, .63, 1.03, .42, .34, .05, 'white', 'red'):
        s.text((0, .105, .004), 'NHẶT ĐƯỢC', .04, 'inkred', wide=.36)
        with s.place((0, .0, .004)):
            ink(s, [(-.09, -.03), (.05, -.03), (.09, -.012), (.08, .008), (-.06, .012), (-.1, .0)], 'cane')
            ink(s, [(-.0, .008), (.06, .004), (.045, .04), (.012, .042)], 'inkred', .003)
        s.text((0, -.11, .004), 'MỘT CHIẾC GUỐC', .03, 'ink', wide=.36)
    with paper(s, -.62, .9, .4, .22, .02, 'silkpink', 'green'):
        s.text((0, .02, .004), 'CHÚC MỪNG!', .042, 'ink', wide=.34)
        for i in range(12):
            disc(s, -.17 + i * .031, -.05 + .02 * (i % 3), .007, ('yellow', 'glazeblue', 'white', 'green')[i % 4], .004, 1, 6)


@model
def d_news2(s):
    s.by = ('t_board',)
    s.text((0, 2.08, .046), 'TIN ĐẢO', .075, 'letters')
    with paper(s, -.58, 1.55, .54, .56, .04, 'garlic', 'blue'):
        s.text((0, .195, .004), 'THỜI TIẾT', .055, 'glazeblue', wide=.44)
        # Three days: sun, cloud, rain.
        for i, x in enumerate((-.17, 0, .17)):
            if i == 0:
                disc(s, x, .06, .036, 'yellow')
                for k in range(8):
                    a = k * PI / 4
                    ink(s, [(x + math.cos(a) * .045, .06 + math.sin(a) * .045), (x + math.cos(a + .15) * .066, .06 + math.sin(a + .15) * .066), (x + math.cos(a + .3) * .045, .06 + math.sin(a + .3) * .045)], 'orange')
            else:
                for dx, dy, r in ((-.03, 0, .026), (.0, .018, .034), (.034, 0, .026)):
                    disc(s, x + dx, .06 + dy, r, 'stone' if i == 2 else 'fish', .003 + r * .05)
                if i == 2:
                    for k in range(4):
                        ink(s, [(x - .04 + k * .025, .0), (x - .034 + k * .025, .0), (x - .028 + k * .025, .03), (x - .034 + k * .025, .03)], 'glazeblue')
            s.text((x, -.06, .004), ('NAY', 'MAI', 'KIA')[i], .032, 'ink')
        scrawl(s, 0, -.12, .44, 4, seed=3)
    with paper(s, .06, 1.46, .48, .74, -.03, 'silkgold', 'red'):
        s.text((0, .28, .004), 'DẠY NẤU PHỞ', .05, 'inkred', wide=.42)
        ink(s, [(-.13, .04), (.13, .04), (.08, -.07), (-.08, -.07)], 'glazeblue')
        disc(s, 0, .045, .13, 'white', .005, .28)
        disc(s, 0, .047, .11, 'broth', .006, .26)
        for i in range(5):
            disc(s, -.06 + i * .03, .05 + .008 * (i % 2), .012, 'green' if i % 2 else 'fishred', .008, .6, 8)
        for k in range(3):
            s.limb([(-.05 + k * .05, .1, .004), (-.035 + k * .05, .14, .004), (-.06 + k * .05, .17, .004), (-.045 + k * .05, .21, .004)], .004, .002, 'ink', 4, 2, 0)
        scrawl(s, 0, -.12, .36, 5, seed=11)
        s.text((0, -.31, .006), 'MANG THEO BÁT', .03, 'ink', wide=.38)
    with paper(s, .64, 1.6, .42, .46, .06, 'white', 'yellow'):
        s.text((0, .15, .004), 'COI CHỪNG', .044, 'inkred', wide=.36)
        # A triangle with a wave in it.
        ink(s, [(-.11, -.08), (.11, -.08), (0, .11)], 'inkred')
        ink(s, [(-.08, -.063), (.08, -.063), (0, .075)], 'yellow', .005)
        ink(s, [(-.008, -.02), (.008, -.02), (.012, .04), (-.012, .04)], 'black', .007)
        disc(s, 0, -.04, .01, 'black', .007, 1, 8)
        s.text((0, -.155, .005), 'ĐÁ TRƠN', .038, 'ink', wide=.34)
    tickets(s, -.6, 1.03, 'CHO THUÊ BÈ')
    with paper(s, .62, 1.02, .44, .4, -.05, 'cream', 'green', -1):
        s.text((0, .13, .004), 'AI THẤY RÙA?', .042, 'glazeblue', wide=.38)
        disc(s, 0, .01, .07, 'moss', .004, .75)
        for a in (.5, 2.6, 3.8, 5.6):
            disc(s, math.cos(a) * .075, .01 + math.sin(a) * .055, .02, 'culm', .003, 1, 8)
        disc(s, .095, .02, .024, 'culm', .003, 1, 10)
        for i in range(5):
            disc(s, -.03 + (i % 3) * .03, .025 - (i // 3) * .03, .012, 'culm2', .006, 1, 6)
        scrawl(s, 0, -.09, .34, 2, seed=15)


# ------------------------------------------------------------------- gates
@model
def t_gate(s):
    for x in (-1, 1):
        p = x * 2.3
        # A drum of stone, carved round its edge, carries each pillar.
        s.lathe((p, 0, 0), [(.4, 0), (.4, .1), (.33, .13), (.36, .22), (.36, .34), (.3, .42), (.24, .46), (0, .46)], 'stone', 20)
        for i in range(12):
            a = i * PI / 6
            s.ball((p + math.cos(a) * .36, .28, math.sin(a) * .36), .035, 'stone2', seg=6)
        s.cyl((p, 2.1, 0), .17, 3.4, 'red', 'y', 20, .02)
        for y in (.52, 1.02, 2.98):
            s.torus((p, y, 0), .172, .02, 'brass', 'y', 20, 6)
        s.cyl((p, .77, 0), .176, .44, 'lacquer', 'y', 20, .004)
        for z in (-1, 1):
            s.prism([(p - x * .17, 2.62), (p - x * .17, 3.1), (p - x * .72, 3.1), (p - x * .62, 3.0), (p - x * .46, 2.97), (p - x * .42, 2.84), (p - x * .28, 2.8)], z * .035 - .025, z * .035 + .025, 'lacquer2', .012)
        s.torus((p - x * .34, 2.95, 0), .055, .02, 'gold', 'z', 14, 6)
        # The ends of the beams turn up like clouds.
        s.limb([(x * 2.55, 3.85, 0), (x * 2.95, 3.88, 0), (x * 3.18, 4.02, 0)], .11, .07, 'red', 10, 3, 0)
        s.ball((x * 3.2, 4.04, 0), .085, 'gold', seg=12)
        s.box((x * 2.62, 3.2, 0), (.08, .26, .28), 'gold', .012)
    s.box((0, 3.2, 0), (5.2, .2, .22), 'red', .04)
    for z in (-1, 1):
        s.box((0, 3.2, z * .108), (3.6, .11, .012), 'lacquer2', .004)
        for i in range(9):
            wares.flat(s, (-1.6 + i * .4, 3.2, z * .118), .036, 'gold', (0, 0 if z > 0 else PI, 0))
        s.box((0, 3.52, z * .06), (1.86, .56, .04), 'wood2', .015)
        s.box((0, 3.52, z * .074), (1.72, .44, .03), 'lacquer', .006)
    for x in (-1.55, 1.55):
        s.box((x, 3.52, 0), (.14, .5, .14), 'red', .02)
        s.box((x * 1.24, 3.52, 0), (.46, .4, .03), 'lacquer2', .008)
        for i in range(3):
            s.box((x * 1.24 - .12 + i * .12, 3.52, 0), (.03, .38, .05), 'gold', .006)
    s.box((0, 3.85, 0), (5.3, .2, .34), 'red', .05)
    models.roof(s, 5.3, .96, 3.98, .34, 'tile2', .2)
    s.ball((0, 4.62, 0), .13, 'gold', seg=14)
    for i in range(9):
        a = i * PI / 8
        s.cyl((math.cos(a) * .2, 4.62 + math.sin(a) * .2, 0), .034, .16, 'red', 'y', 6, 0, .002, (0, 0, a - PI / 2))


def gate(no, front, back, left, right):
    def draw(s):
        s.by = ('t_gate',)
        for z, words in ((1, front), (-1, back)):
            with s.place((0, 0, 0), (0, 0 if z > 0 else PI, 0)):
                s.text((0, 3.52, .092), words, .25, 'letters', wide=1.5)
                # A saying on both pillars, a word above the other.
                for x, say in ((-2.3, left), (2.3, right)):
                    with s.place((x, 0, 0)):
                        s.box((0, 1.98, .19), (.27, 1.72, .035), 'wood2', .012)
                        s.box((0, 1.98, .2), (.22, 1.64, .03), 'lacquer', .005)
                        for i, w in enumerate(say):
                            s.text((0, 1.98 + (.5 - (i + .5) / len(say)) * 1.52, .2165), w, .12, 'letters', wide=.2)
                        for k in (-1, 1):
                            s.torus((0, 1.98 + k * .9, .19), .03, .01, 'brass', 'z', 12, 5)
        # A rope with tassels and paper flags sags between the pillars.
        at = lambda t: Vector((-2.14 + 4.28 * t, 2.92 - .3 * 4 * t * (1 - t), 0))  # noqa: E731
        n = 24
        s.limb([at(i / 8) for i in range(9)], .022, .022, 'rope', 6, 3, .08)
        for i in range(1, n):
            p = at(i / n)
            if i % 3 == 0:
                s.ball((p.x, p.y - .05, 0), .035, 'gold', seg=8)
                s.lathe((p.x, p.y - .27, 0), [(.045, 0), (.034, .1), (.018, .19), (0, .2)], 'silkred', 10, .2)
            else:
                c = ('silkgold', 'silkblue', 'silkpink', 'silkgreen')[i % 4]
                q = [p + Vector((-.06, -.01, .004)), p + Vector((.06, -.01, .004)), p + Vector((0, -.2, .02))]
                s._cards([(q[::-1], c), ([v - Vector((0, 0, .006)) for v in q], c)], lambda v: Vector((0, 0, 1 if v.z > 0 else -1)))
    DRESS[f'd_gate{no}'] = draw


# Whoever comes in reads where to; whoever leaves reads a good-bye.
gate(0, 'BẾN XƯỞNG', 'HẸN GẶP LẠI', ('TAY', 'KHÉO', 'DỰNG', 'NÊN', 'PHỐ'), ('LÒNG', 'VUI', 'THẮP', 'SÁNG', 'ĐÈN'))
gate(1, 'HẸN GẶP LẠI', 'CHỢ ĐÊM', ('ĐÈN', 'HOA', 'SÁNG', 'BỜ', 'BIỂN'), ('BÈ', 'BẠN', 'VUI', 'CHỢ', 'ĐÊM'))
gate(2, 'ĐỒI GIÓ', 'CHỢ ĐÊM', ('GIÓ', 'LÊN', 'DIỀU', 'NO', 'CÁNH'), ('TRỜI', 'RỘNG', 'TIẾNG', 'CHUÔNG', 'NGÂN'))
