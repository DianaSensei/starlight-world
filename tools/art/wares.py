"""What the eight stalls of the night market sell: each has its own goods, its own sign and small price cards.
They stand on t_stall (counter top at 1.085, shelf at 1.645) and share its place."""
import math
import random

from mathutils import Vector

PI = math.pi
WARES = {}
TOP, SHELF = 1.085, 1.645


def wares(no, name, lacquer='lacquer'):
    def wrap(fn):
        def draw(s):
            s.by = ('t_stall',)
            fn(s, random.Random(no))
            sign(s, name, lacquer)
        WARES[f'd_wares{no}'] = draw
        return draw
    return wrap


def sign(s, name, lacquer):
    """A lacquered board with golden letters that stands on the edge of the roof."""
    y, z, lean = 2.76, 1.3, (.1, 0, 0)
    s.box((0, y, z), (1.72, .5, .05), 'wood2', .018, lean)
    s.box((0, y, z + .012), (1.6, .39, .05), lacquer, .01, lean)
    for k in (-1, 1):
        s.box((0, y + k * .212, z + .02 - k * .021), (1.66, .02, .05), 'brass', .006, lean)
        s.box((k * .815, y, z + .02), (.02, .42, .05), 'brass', .006, lean)
        s.rod((k * .6, 2.38, 1.24), (k * .6, 2.95, 1.25), .022, 'bamboo', 8)
        # A flower at either side of the name.
        flat(s, (k * .69, y, z + .045), .05, 'gold', lean)
    s.text((0, y, z + .043), name, .23, 'letters', lean, 1.14)


def flat(s, at, r, surf, rot=(0, 0, 0), n=5):
    """A small flower painted on something, facing the front of `rot`."""
    with s.place(at, rot):
        cards = []
        for i in range(n):
            a = i * math.tau / n + PI / 2
            c = Vector((math.cos(a) * r * .66, math.sin(a) * r * .66, 0))
            cards.append(([c + Vector((math.cos(k * PI / 4), math.sin(k * PI / 4), 0)) * r * .44 for k in range(8)], surf))
        cards.append(([Vector((math.cos(k * PI / 3) * r * .32, math.sin(k * PI / 3) * r * .32, r * .04)) for k in range(6)], 'red'))
        s._cards(cards, lambda _: Vector((0, 0, 1)))


def tilt(x, y, z, t):
    """Places in a tray that leans towards the customer: u to the right, v to the front, h up from its floor."""
    c, k = math.cos(t), math.sin(t)
    return lambda u, v, h=0: (x + u, y + h * c - v * k, z + h * k + v * c)


def tray(s, x, z, w=.6, d=.62, t=.2, lift=.1, h=.1, surf='wood'):
    y = TOP + lift
    at = tilt(x, y, z, t)
    s.box(at(0, 0, .008), (w, .016, d), 'wood2', .003, (t, 0, 0))
    for k in (-1, 1):
        s.box(at(k * (w / 2 - .01), 0, h / 2), (.02, h, d), surf, .005, (t, 0, 0))
        s.box(at(0, k * (d / 2 - .01), h / 2), (w, h, .02), surf, .005, (t, 0, 0))
    # It leans on a bar at the back.
    s.box((x, TOP + (lift + d / 2 * math.sin(t)) / 2, z - d / 2 * math.cos(t) + .03), (w * .8, lift + d / 2 * math.sin(t) - .01, .03), 'wood2', .005)
    return at


def heap(s, at, nx, nz, step, r, draw, floor=.016):
    """Round things in layers, each lying in the hollows of the one below."""
    k = 0
    while nx > 0 and nz > 0:
        for i in range(nx):
            for j in range(nz):
                # Nobody sees what lies in the middle under others.
                if 0 < i < nx - 1 and 0 < j < nz - 1:
                    continue
                draw(at((i - (nx - 1) / 2) * step, (j - (nz - 1) / 2) * step, floor + r + k * r * 1.36), i * 7 + j * 3 + k)
        nx, nz, k = nx - 1, nz - 1, k + 1


def price(s, x, z, much, y=TOP, lean=-.22, stick=.2):
    """A card on a thin stick."""
    s.rod((x, y, z), (x, y + stick, z), .006, 'bamboo2', 5)
    s.box((x, y + stick, z + .006), (.17, .11, .008), 'white', .002, (lean, 0, 0))
    s.text((x, y + stick, z + .012), str(much), .062, 'inkred', (lean, 0, 0), .14)


def cord(s, x, y0, y1, z, surf='rope', r=.007):
    s.rod((x, y0, z), (x, y1, z), r, surf, 5)


def leaf(s, p, d, l, w, surf, up=(0, 1, 0)):
    """One pointed leaf, seen from both sides."""
    p, d = Vector(p), Vector(d).normalized()
    side = d.cross(Vector(up)).normalized() * w / 2
    mid = p + d * l * .45 + Vector(up) * l * .05
    pts = [p, mid - side, p + d * l, mid + side]
    s._cards([(pts, surf), ([q.copy() for q in pts[::-1]], surf)], lambda _: Vector(up) + d * .3)


def bowl(s, at, r, h, surf='glaze', rim='glazeblue', seg=16):
    s.lathe(at, [(0, 0), (r * .45, 0), (r * .5, h * .1), (r * .86, h * .55), (r, h), (r * .93, h), (r * .8, h * .55), (0, h * .4)], surf, seg)
    s.torus((at[0], at[1] + h * .97, at[2]), r * .975, .005, rim, 'y', seg, 4)


def basket(s, at, r, h, surf='cane'):
    x, y, z = at
    s.lathe(at, [(0, 0), (r * .82, 0), (r, h), (r * .94, h), (r * .78, .015), (0, .015)], surf, 18, .035)
    for k in (.3, .62, 1):
        s.torus((x, y + h * k, z), r * (.82 + .18 * k) + .003, .009, 'bamboo2', 'y', 18, 5)


# ------------------------------------------------------------------- 0 fruit
def bananas(s, x, y, z, l=.2):
    cord(s, x, y + .05, 2.84, z)
    s.lathe((x, y - .02, z), [(0, 0), (.02, .01), (.014, .07), (0, .08)], 'culm', 8)
    for k, n in enumerate((8, 6)):
        for i in range(n):
            a = (i + k * .5) / n * math.tau
            c, q = math.cos(a), math.sin(a)
            w = .062 - k * .012
            o = y - .02 - k * .075
            # They bend upwards, thick in the middle, with a dark tip.
            pts = [(c * .012, o + .02), (c * w, o - .02), (c * (w + .035), o + l * .2), (c * (w + .03), o + l * .5)]
            pts = [Vector((x + (r / c if abs(c) > 1e-6 else 0) * c, h, z + (r / c if abs(c) > 1e-6 else 0) * q)) for r, h in pts]
            s.limb([pts[0], pts[1], pts[2]], .014, .024, 'banana', 6, 2, 0)
            s.limb([pts[2], (pts[2] + pts[3]) / 2, pts[3]], .024, .008, 'banana', 6, 1, 0)
            s.ball(pts[3], .009, 'glazebrown', seg=4)


@wares(0, 'TRÁI CÂY')
def fruit(s, rnd):
    at = tray(s, -1.06, .36)

    def orange(p, i):
        s.ball(p, .068, 'orange', (1, .94, 1), 10)
        if i % 3 == 0:
            leaf(s, (p[0], p[1] + .06, p[2]), (math.cos(i), .5, math.sin(i)), .07, .03, 'green')
    heap(s, at, 4, 4, .137, .068, orange)
    at = tray(s, -.36, .36)

    def pitaya(p, i):
        s.ball(p, .07, 'pitaya', (.92, 1, 1.25), 10)
        for k in range(5):
            a = k * 2.4 + i
            s.cyl((p[0] + math.cos(a) * .055, p[1] + .035, p[2] + math.sin(a) * .07), .016, .06, 'leaf2', 'y', 4, 0, .002, (math.sin(a) * .9, 0, -math.cos(a) * .9))
    heap(s, at, 3, 3, .165, .072, pitaya)
    at = tray(s, .34, .36)
    heap(s, at, 3, 4, .145, .06, lambda p, i: s.ball(p, .062, 'mango' if i % 4 else 'melon', (1.22, .92, .84), 10, (0, i * 1.3, .2)))
    # Melons, one of them cut open.
    for x, y, z, r in ((.98, TOP, .46, .17), (1.3, TOP, .3, .15), (1.1, TOP, .1, .165)):
        s.ball((x, y + r * .93, z), r, 'melon', (1, .95, 1), 18)
        for k in range(5):
            s.torus((x, y + r * .93, z), r * .995, .009, 'melon2', 'z', 18, 3, 1, (0, k * PI / 5 + r, 0))
    s.lathe((1.24, TOP + .02, .66), [(0, 0), (.09, .012), (.13, .05), (.15, .115), (.143, .118)], 'melon2', 18)
    s.lathe((1.24, TOP + .02, .66), [(.146, .116), (.128, .121)], 'white', 18)
    s.lathe((1.24, TOP + .02, .66), [(.13, .12), (.06, .128), (0, .13)], 'chilli', 18)
    for i in range(9):
        a = i * 2.4
        s.ball((1.24 + math.cos(a) * .03 * math.sqrt(i + 1), TOP + .152, .66 + math.sin(a) * .03 * math.sqrt(i + 1)), .008, 'black', (1, .6, 1.5), 5)
    # Behind them, higher up: pineapples and a basket of rambutans.
    for x in (-1.12, -.84):
        y = TOP + .3
        s.box((x, TOP + .07, -.24), (.24, .14, .26), 'wood', .01)
        s.lathe((x, TOP + .14, -.24), [(.03, 0), (.075, .02), (.092, .09), (.088, .17), (.05, .23), (0, .24)], 'turmeric', 12, .12)
        for i in range(11):
            a, e = i * 2.4, 1.35 - i * .07
            leaf(s, (x, y + .06, -.24), (math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)), .2 - i * .005, .04, 'green' if i % 2 else 'leafdeep', (math.cos(a), .4, math.sin(a)))
    basket(s, (-.36, TOP, -.24), .19, .16)
    for i in range(22):
        a, q = i * 2.4, .031 * math.sqrt(i)
        s.ball((-.36 + math.cos(a) * q, TOP + .19 - q * q * 2.4, -.24 + math.sin(a) * q), .036, 'chilli' if i % 4 else 'mango', (1, 1, 1), 6)
    for i, (x, z) in enumerate(((.12, -.24), (.42, -.2))):
        s.ball((x, TOP + .13, z), .125, 'culm', (1, 1.05, 1.2), 10, (0, i, 0))
        for k in range(46):
            y = 1 - 2 * (k + .5) / 46
            a, q = k * 2.4, math.sqrt(1 - y * y)
            d = Vector((math.cos(a) * q, y * 1.05, math.sin(a) * q * 1.2))
            u = d.normalized()
            s.cyl(Vector((x, TOP + .13, z)) + d * .13, .017, .036, 'culm2', 'y', 4, 0, .001, (math.asin(max(-1, min(1, u.z))), 0, math.atan2(-u.x, u.y)))
    for x, y in ((-.98, 1.98), (-.42, 2.1), (.96, 2.0)):
        bananas(s, x, y, .7)
    for i in range(3):
        price(s, (-1.06, -.36, .34)[i], .72, (5, 8, 6)[i], TOP)
    price(s, .98, .74, 12)


# -------------------------------------------------------------------- 1 fish
def fish(s, at, l, yaw, surf, fin):
    """Lies on its side; `yaw` turns the head."""
    p = Vector(at)
    f, r = Vector((math.cos(yaw), 0, -math.sin(yaw))), Vector((math.sin(yaw), 0, math.cos(yaw)))
    w = lambda u, v, h=0: p + f * u * l + r * v * l + Vector((0, h, 0))  # noqa: E731
    s.ball(p, l / 2, surf, (.82, .17, .34), 14, (0, yaw, 0))
    # Pale towards the belly.
    s.ball(w(.02, .075, -.008 * l), l / 2, 'garlic', (.66, .165, .24), 10, (0, yaw, 0))
    h = .03
    for pts in ([w(-.36, .02, h), w(-.36, -.02, h), w(-.58, -.15, h), w(-.52, 0, h), w(-.58, .15, h)], [w(.12, -.14, h), w(-.12, -.13, h), w(-.16, -.23, h), w(.04, -.22, h)], [w(.1, .02, .1 * l + .006), w(-.03, .09, .1 * l), w(-.07, .01, .1 * l)]):
        s._cards([(pts, fin), ([q.copy() for q in pts[::-1]], fin)], lambda _: Vector((0, 1, 0)))
    s.ball(w(.29, -.035, .055 * l), .028 * l, 'white', (1, .6, 1), 8)
    s.ball(w(.29, -.035, .064 * l), .017 * l, 'black', (1, .6, 1), 6)
    # The edge of the gill.
    s.torus(w(.19, 0, .035 * l), .085 * l, .006 * l / .3, fin, 'y', 14, 4, .45, (0, yaw - .7, 0))


def crab(s, x, y, z, a, r=.075):
    s.ball((x, y + r * .55, z), r, 'fishred', (1.2, .5, .9), 12, (0, a, 0))
    c, q = math.cos(a), math.sin(a)
    w = lambda u, v, h: (x + c * u + q * v, y + h, z - q * u + c * v)  # noqa: E731
    for k in (-1, 1):
        for i in range(3):
            v = -.03 + i * .03
            s.rod(w(k * r * .9, v, r * .5), w(k * r * 1.6, v * 1.6, r * .75), .008, 'fishred', 5)
            s.rod(w(k * r * 1.6, v * 1.6, r * .75), w(k * r * 1.95, v * 2, .004), .006, 'foam', 5)
        s.rod(w(k * r * .8, r * .5, r * .5), w(k * r * 1.2, r * 1.1, r * .5), .012, 'fishred', 6)
        s.ball(w(k * r * 1.05, r * 1.45, r * .5), r * .32, 'foam', (.8, .6, 1.3), 8, (0, a, 0))
        s.ball(w(k * r * .3, r * .8, r * .95), .009, 'black', seg=6)


@wares(1, 'HẢI SẢN', 'lacquer2')
def sea(s, rnd):
    # A long tray of ice in the middle.
    at = tilt(-.42, TOP + .09, .28, .16)
    s.box(at(0, 0, .03), (1.86, .06, .92), 'iron', .015, (.16, 0, 0))
    for k in (-1, 1):
        s.box(at(0, k * .46, .06), (1.9, .09, .02), 'steel', .006, (.16, 0, 0))
        s.box(at(k * .94, 0, .06), (.02, .09, .94), 'steel', .006, (.16, 0, 0))
    s.box((-.42, TOP + .085, -.13), (1.6, .17, .04), 'wood2', .006)
    s.box(at(0, 0, .068), (1.86, .03, .9), 'snow', .004, (.16, 0, 0))
    for i in range(170):
        u, v = rnd.uniform(-.9, .9), rnd.uniform(-.42, .42)
        s.box(at(u, v, .083), [rnd.uniform(.035, .07) for _ in range(3)], 'ice' if i % 3 else 'snow', 0, [rnd.uniform(0, 3) for _ in range(3)])
    for i, (u, v, l, a, c) in enumerate([(-.62, -.2, .4, .2, 'fish'), (-.6, .02, .38, .1, 'fish'), (-.64, .23, .36, .16, 'fish'), (-.12, -.18, .36, 2.9, 'fishred'), (-.1, .06, .36, 3.05, 'fishred'), (-.14, .27, .33, 3, 'fishred'), (.34, -.2, .46, .25, 'silkblue')]):
        fish(s, at(u, v, .125), l, a, c, {'fish': 'stone2', 'fishred': 'chilli'}.get(c, 'glazeblue'))
    # Shrimps curl up beside them.
    for i in range(13):
        u, v = .28 + (i % 5) * .12 + rnd.uniform(-.02, .02), .08 + (i // 5) * .12 + rnd.uniform(-.02, .02)
        a = rnd.uniform(0, 6)
        p = at(u, v, .122)
        s.torus(p, .036, .014, 'foam', 'y', 12, 6, .62, (0, a, 0))
        b = a + PI
        s.cyl((p[0] + math.cos(-a) * .036, p[1], p[2] + math.sin(-a) * .036), .012, .05, 'fishred', 'y', 5, 0, .002, (PI / 2, b, 0))
    # Crabs in a basket, clams in another.
    basket(s, (.86, TOP, .46), .23, .1)
    for i, (x, z) in enumerate(((.78, .4), (.95, .52), (.9, .33))):
        crab(s, x, TOP + .06 + i * .03, z, i * 2.1 + .3)
    basket(s, (1.24, TOP, .08), .21, .15)
    for i in range(26):
        a, q = i * 2.4, .035 * math.sqrt(i)
        s.ball((1.24 + math.cos(a) * q, TOP + .155 - q * q, .08 + math.sin(a) * q), .034, ('cream', 'stone', 'cane')[i % 3], (1.1, .55, .85), 8, (.3 * math.cos(a), a, .3))
    # Scales with a pan of brass.
    s.box((1.22, TOP + .07, .62), (.24, .14, .2), 'silkgreen', .02)
    s.cyl((1.22, TOP + .08, .723), .055, .01, 'white', 'z', 16, .002)
    s.rod((1.22, TOP + .08, .731), (1.245, TOP + .115, .731), .004, 'red', 5)
    s.lathe((1.22, TOP + .15, .62), [(.03, 0), (.02, .03), (.14, .05), (.15, .065), (.0, .055)], 'steel', 18)
    # Squids and small fish dry on a line over the counter.
    s.rod((-1.4, 2.42, .72), (1.4, 2.42, .72), .008, 'rope', 5)
    for i in range(7):
        x = -1.14 + i * .38
        if i % 2 == 0:
            s.prism([(x - .02, 2.4), (x + .02, 2.4), (x + .11, 2.27), (x + .085, 2.1), (x + .05, 2.02), (x - .05, 2.02), (x - .085, 2.1), (x - .11, 2.27)], .712, .726, 'sack', .004)
            for k in range(5):
                s.rod((x - .04 + k * .02, 2.03, .719), (x - .07 + k * .035, 1.9 + (k % 2) * .03, .719), .006, 'cane', 5)
        else:
            for k in range(3):
                y = 2.3 - k * .13
                s.ball((x, y, .72), .055, 'cane', (.45, 1, .2), 8)
                s.prism([(x, y + .045), (x - .03, y + .085), (x + .03, y + .085)], .715, .725, 'cane', .002)
    for x, m in ((-1.0, 9), (-.5, 7), (.12, 11)):
        price(s, x, .8, m, TOP, stick=.12)
    price(s, .86, .74, 14, TOP, stick=.13)


# -------------------------------------------------------------------- 2 silk
def drape(s, x, y1, y0, z, w, surf, seed=0, folds=3):
    """Cloth that hangs from a pole in soft folds."""
    n, m = folds * 6, 5
    f = lambda u, v: z + math.sin(u * folds * math.tau + seed) * .028 * (.5 + v) + .01 * math.sin(u * 23 + seed)  # noqa: E731
    P = lambda i, j: Vector((x + (i / n - .5) * w * (1 - .05 * math.sin(j / m * PI)), y1 + (y0 - y1) * j / m, f(i / n, j / m)))  # noqa: E731
    cards = []
    for i in range(n):
        for j in range(m):
            q = [P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)]
            cards += [(q, surf), ([p.copy() for p in q[::-1]], surf)]

    def normal(p):
        u = (p.x - x) / w + .5
        return Vector((-math.cos(u * folds * math.tau + seed) * .028 * folds * math.tau / w, 0, 1))
    s._cards(cards[::2], normal)
    # The two sides lie a little apart, or they would shade each other.
    s._cards([([p - Vector((0, 0, .004)) for p in q], c) for q, c in cards[1::2]], lambda p: -normal(p))


SILK = ('silkred', 'silkgold', 'silkblue', 'silkpink', 'silkgreen', 'silkviolet')


@wares(2, 'VẢI LỤA')
def silk(s, rnd):
    def bolt(x, y, z, l, c, rot=0, r=.075):
        s.cyl((x, y, z), r, l, SILK[c % 6], 'x', 18, .012, None, (0, rot, 0))
        for k in (-1, 1):
            e = (x + math.cos(rot) * k * l / 2, y, z - math.sin(rot) * k * l / 2)
            s.cyl(e, .02, .06, 'wood2', 'x', 8, .004, None, (0, rot, 0))
            for q in (.036, .054):
                s.torus((e[0] + math.cos(rot) * k * .001, y, e[2]), q, .0035, 'white', 'x', 16, 4, 1, (0, rot, 0))
    for i, (n, y) in enumerate(((4, 0), (3, 1), (2, 2), (1, 3))):
        for k in range(n):
            bolt(-1.06, TOP + .076 + y * .132, .34 + (k - (n - 1) / 2) * .155, .66, i * 2 + k + (k * n) % 3)
    # Folded lengths, ends to the front.
    for col, (x, n) in enumerate(((-.42, 6), (-.02, 4), (.38, 5))):
        for k in range(n):
            c = SILK[(k * 2 + col) % 6]
            y = TOP + .032 + k * .062
            s.box((x + rnd.uniform(-.01, .01), y, .42 + rnd.uniform(-.01, .01)), (.35, .056, .44), c, .022, (0, rnd.uniform(-.05, .05), 0))
            s.cyl((x, y, .642), .026, .34, c, 'x', 10, .004)
            if k % 2:
                s.box((x, y, .646), (.05, .06, .05), 'silkgold', .01)
    # A length spread out over the edge of the counter, with a woven border.
    for k, (z, y, a) in enumerate(((.55, TOP + .012, 0), (.8, TOP + .012, 0), (.935, TOP - .16, PI / 2))):
        s.box((1.02, y, z), (.44, .012, .27 if k < 2 else .33), 'silkviolet', .004, (a, 0, 0))
        for e in (-1, 1):
            s.box((1.02 + e * .185, y + (.004 if k < 2 else 0), z + (0 if k < 2 else .004)), (.035, .012, .27 if k < 2 else .33), 'silkgold', .003, (a, 0, 0))
    for k in range(5):
        flat(s, (.9 + k * .06, TOP - .24, .948), .022, 'silkpink')
    s.ball((1.02, TOP + .06, .5), .05, 'silkviolet', (4, .8, 1.4), 12)
    # Scissors and a yard stick.
    s.box((1.36, TOP + .01, .5), (.03, .012, .66), 'bamboo', .003, (0, .1, 0))
    for k in (-1, 1):
        s.rod((1.2 - k * .012, TOP + .02, .3), (1.2 + k * .03, TOP + .02, .16), .006, 'steel', 5)
        s.torus((1.2 + k * .035, TOP + .02, .115), .026, .007, 'red', 'y', 12, 5)
    # Hats of palm leaf: a pile and two that hang.
    def hat(p, rot=(0, 0, 0), r=.2):
        s.lathe(p, [(0, r * .8), (r * .48, r * .37), (r * .96, 0), (r, 0), (r * .5, r * .42), (0, r * .86)], 'thatch', 20, 0, rot)
        for k in (.3, .62, .94):
            s.torus((p[0], p[1] + (1 - k) * r * .84, p[2]), r * k, .004, 'bamboo', 'y', 20, 4) if rot == (0, 0, 0) else None
    for k in range(4):
        hat((.98, TOP + .02 + k * .05, -.16))
    for x in (-1.12, 1.12):
        cord(s, x, 2.24, 2.84, .72)
        hat((x, 2.1, .72))
        s.torus((x, 2.05, .72), .075, .006, 'silkpink', 'z', 14, 4, .5, (0, 0, PI))
    # Colours hang along the back.
    for i in range(6):
        drape(s, -1.15 + i * .46, 2.8, 1.78 + (i % 2) * .1, -.66, .4, SILK[(i * 5 + 1) % 6], i * 1.7)
        s.torus((-1.15 + i * .46, 2.86, -.7), .05, .008, 'brass', 'x', 12, 4)
    for x, m in ((-.42, 15), (.38, 18)):
        price(s, x, .72, m, TOP, stick=.12)


# -------------------------------------------------------------------- 3 toys
def pinwheel(s, x, y, z, r, a, cols, foot):
    s.rod((x, foot, z - .02), (x, y, z - .02), .006, 'bamboo', 5)
    for k in range(4):
        t = a + k * PI / 2
        u, v = Vector((math.cos(t), math.sin(t), 0)), Vector((-math.sin(t), math.cos(t), 0))
        o = Vector((x, y, z))
        pts = [o, o + u * r, o + u * r * .75 + v * r * .62 + Vector((0, 0, .02)), o + v * r * .1 + u * r * .1 + Vector((0, 0, .03))]
        s._cards([(pts, cols[k % 2]), ([p.copy() for p in pts[::-1]], cols[(k + 1) % 2])], lambda p: Vector((p.x - x, p.y - y, .12)))
    s.ball((x, y, z + .025), .012, 'gold', seg=8)


def star(s, x, y, z, r, surf, edge):
    """A star of red paper on a bamboo frame, for the night of the full moon."""
    pts = [(math.sin(k * PI / 5) * r * (1 if k % 2 == 0 else .42), math.cos(k * PI / 5) * r * (1 if k % 2 == 0 else .42)) for k in range(10)]
    for side in (1, -1):
        o = Vector((x, y, z + side * r * .24))
        cards = []
        for k in range(10):
            a, b = pts[k], pts[(k + 1) % 10]
            tri = [o, Vector((x + b[0], y + b[1], z)), Vector((x + a[0], y + a[1], z))]
            cards.append((tri if side > 0 else tri[::-1], surf))
        s._cards(cards, lambda p: Vector(((p.x - x) * .8, (p.y - y) * .8, side * .2)))
    for k in range(10):
        a, b = pts[k], pts[(k + 1) % 10]
        s.rod((x + a[0], y + a[1], z), (x + b[0], y + b[1], z), .006, edge, 5)
    for i, c in enumerate(('silkgold', 'silkred', 'silkgreen')):
        s.rod((x - .02 + i * .02, y - r * .4, z), (x - .035 + i * .035, y - r - .1, z), .006, c, 5)


def mask(s, x, y, z, kind):
    r = .125
    main = {'tiger': 'orange', 'hare': 'white', 'dia': 'silkpink', 'lion': 'chilli'}[kind]
    s.ball((x, y, z), r, main, (1, 1.08, .42), 16)
    o = z + r * .42
    if kind == 'dia':
        for k in (-1, 1):
            s.ball((x + k * .062, y - .018, o - .018), .036, 'pink', (1, .8, .5), 10)
            s.torus((x + k * .05, y + .03, o - .004), .022, .006, 'black', 'z', 10, 4, .5, (0, 0, 0))
        s.torus((x, y - .035, o - .002), .055, .01, 'red', 'z', 14, 5, .5, (0, 0, PI))
        s.ball((x, y + .13, z), .035, 'black', seg=8)
        return
    for k in (-1, 1):
        if kind == 'hare':
            s.ball((x + k * .05, y + .18, z), .036, 'white', (1, 2.6, .5), 10, (0, 0, -k * .16))
            s.ball((x + k * .05, y + .18, z + .012), .02, 'pink', (1, 3.2, .5), 8, (0, 0, -k * .16))
        else:
            s.ball((x + k * .095, y + .1, z), .042, main, (1, 1, .5), 10)
            s.ball((x + k * .095, y + .1, z + .014), .024, 'cream', (1, 1, .5), 8)
        s.ball((x + k * .046, y + .022, o - .006), .024, 'white', (1, 1.1, .5), 10)
        s.ball((x + k * .043, y + .02, o + .004), .013, 'black', (1, 1.1, .5), 8)
        if kind in ('tiger', 'lion'):
            for j in range(3):
                s.box((x + k * .1, y - .01 - j * .024, o - .034), (.045, .009, .012), 'black' if kind == 'tiger' else 'gold', .002, (0, k * .7, k * (.2 - j * .2)))
    s.ball((x, y - .03, o + .004), .02, 'pink' if kind != 'lion' else 'gold', (1.3, .8, .6), 8)
    s.torus((x, y - .05, o - .008), .03, .006, 'black', 'z', 10, 4, .5, (0, 0, PI))
    if kind == 'tiger':
        for j in (-1, 0, 1):
            s.box((x + j * .03, y + .095, o - .022), (.011, .05, .012), 'black', .002, (-.5, 0, -j * .25))


@wares(3, 'ĐỒ CHƠI', 'lacquer2')
def toys(s, rnd):
    # Masks on a board at the back.
    s.box((0, 2.24, -.66), (2.5, .74, .03), 'wood', .008)
    for i, k in enumerate(('tiger', 'hare', 'dia', 'lion', 'tiger', 'hare')):
        x = -1.0 + i * .4
        mask(s, x, 2.28 - (i % 2) * .1, -.6, k)
    # Pinwheels stuck in a bundle of straw.
    s.lathe((-1.08, TOP, .3), [(0, 0), (.1, 0), (.13, .1), (.12, .3), (.09, .4), (0, .42)], 'thatch', 14)
    for y in (.1, .3):
        s.torus((-1.08, TOP + y, .3), .128, .01, 'red', 'y', 14, 5)
    for i in range(6):
        a = i * 1.05 + .3
        x, z = -1.08 + math.cos(a) * .24, .32 + math.sin(a) * .16
        s.rod((-1.08 + math.cos(a) * .06, TOP + .34, .3 + math.sin(a) * .06), (x, TOP + .52 + (i % 3) * .12, z - .02), .006, 'bamboo', 5)
        pinwheel(s, x, TOP + .52 + (i % 3) * .12, z, .105, i * .5, (('red', 'yellow'), ('blue', 'white'), ('pink', 'green'))[i % 3], TOP + .5)
    # Small figures of dough on sticks, each a different animal.
    s.box((-.42, TOP + .045, .52), (.62, .09, .2), 'wood2', .012)
    for i in range(6):
        x, z = -.66 + i * .096, .5 + (i % 2) * .05
        c = ('pink', 'yellow', 'green', 'blue', 'red', 'white')[i]
        s.rod((x, TOP + .08, z), (x, TOP + .22, z), .005, 'bamboo', 5)
        y = TOP + .25
        s.ball((x, y, z), .034, c, (1, 1.15, 1), 10)
        s.ball((x, y + .052, z + .004), .027, c, seg=10)
        for k in (-1, 1):
            s.ball((x + k * .019, y + .078, z), .01, c, (1, (1, 2.4, 1, 1.8, 1, 2.6)[i], 1), 6)
            s.ball((x + k * .01, y + .056, z + .028), .005, 'black', seg=5)
            s.ball((x + k * .036, y + .005, z + .004), .012, 'cream', (1.4, .8, 1), 6)
    # A tray of rubber balls, tops in a row, a tin boat, two small drums.
    at = tray(s, .26, .4, .56, .56)
    heap(s, at, 3, 3, .155, .07, lambda p, i: (s.ball(p, .072, ('red', 'blue', 'yellow', 'green', 'pink')[i % 5], seg=12), s.torus(p, .0715, .006, 'white', 'y', 14, 4, 1, (i, 0, i * .7))))
    for i in range(5):
        x = .64 + i * .17
        c = ('chilli', 'mango', 'green', 'blue', 'purple')[i]
        s.lathe((x, TOP, .72), [(0, 0), (.012, .015), (.06, .06), (.055, .075), (.014, .085), (.01, .13), (0, .132)], c, 12)
        s.torus((x, TOP + .062, .72), .05, .006, 'white', 'y', 12, 4)
    s.prism([(.72, TOP + .1), (.78, TOP + .02), (1.08, TOP + .02), (1.18, TOP + .1)], .36, .5, 'red', .012)
    s.box((.94, TOP + .13, .43), (.2, .07, .09), 'white', .01)
    s.cyl((.9, TOP + .2, .43), .022, .1, 'yellow', 'y', 10, .004)
    s.cyl((.98, TOP + .19, .43), .018, .07, 'yellow', 'y', 10, .004)
    for x in (.7, 1.1):
        s.cyl((x, TOP + .1, .06), .13, .19, 'red', 'y', 16, .012)
        s.cyl((x, TOP + .198, .06), .122, .008, 'cream', 'y', 16, .002)
        for k in range(8):
            a = k * PI / 4
            s.ball((x + math.cos(a) * .13, TOP + .175, .06 + math.sin(a) * .13), .01, 'brass', seg=6)
    for x, r, c, e in ((-.95, .2, 'redglow', 'gold'), (-.3, .16, 'glow', 'red'), (.35, .16, 'redglow', 'gold'), (.98, .2, 'glow', 'red')):
        cord(s, x, 2.28 + r, 2.84, .72)
        star(s, x, 2.28, .72, r, c, e)
    for x, m in ((-.42, 3), (.26, 4), (.92, 9)):
        price(s, x, .8, m, TOP, stick=.12)


# --------------------------------------------------------------------- 4 phở
@wares(4, 'PHỞ NÓNG')
def pho(s, rnd):
    # The big pot simmers on its stove, a lid leans beside it.
    x, z = -1.02, .28
    s.cyl((x, TOP + .06, z), .3, .12, 'iron2', 'y', 20, .02)
    for i in range(7):
        a = i * math.tau / 7
        s.box((x + math.cos(a) * .3, TOP + .055, z + math.sin(a) * .3), (.05, .05, .05), 'redglow', .006, (0, -a, 0))
    s.lathe((x, TOP + .12, z), [(0, 0), (.27, 0), (.29, .02), (.29, .4), (.31, .415), (.31, .43), (.275, .43), (.27, .35), (0, .35)], 'steel', 26)
    s.cyl((x, TOP + .475, z), .272, .012, 'broth', 'y', 24, .002)
    for k in (.14, .3):
        s.torus((x, TOP + .12 + k, z), .291, .006, 'iron', 'y', 24, 5)
    for k in (-1, 1):
        s.torus((x + k * .31, TOP + .44, z), .05, .012, 'iron2', 'z', 12, 6)
    for i in range(16):
        a, q = i * 2.4, .06 * math.sqrt(i)
        s.box((x + math.cos(a) * q, TOP + .485, z + math.sin(a) * q), (.02, .006, .012), ('green', 'leafdeep', 'garlic')[i % 3], .001, (0, a, 0))
    s.rod((x + .06, TOP + .5, z + .05), (x + .2, TOP + .82, z + .16), .008, 'steel', 6)
    s.torus((x + .205, TOP + .84, z + .165), .02, .005, 'steel', 'z', 10, 4)
    # Bowls wait in piles, three are ready.
    for px, n in ((-.52, 6), (-.28, 5)):
        for k in range(n):
            bowl(s, (px, TOP + k * .034, .06), .1, .085)
    for i, (px, pz) in enumerate(((-.5, .5), (-.14, .56), (.22, .5))):
        bowl(s, (px, TOP, pz), .15, .12)
        s.cyl((px, TOP + .096, pz), .132, .01, 'broth', 'y', 18, .002)
        for k in range(4):
            s.torus((px + math.cos(k * 1.7 + i) * .035, TOP + .103, pz + math.sin(k * 1.7 + i) * .035), .055, .008, 'white', 'y', 14, 4, .8, (0, k + i, .05))
        for k in range(4):
            a = k * .5 + i * 2
            s.box((px + math.cos(a) * .075, TOP + .115, pz + math.sin(a) * .075), (.07, .012, .042), 'fishred' if k % 3 else 'glazebrown', .004, (.1, -a, .12))
        for k in range(8):
            a = k * 2.4 + i
            leaf(s, (px - .03 + math.cos(a) * .035, TOP + .12, pz - .02 + math.sin(a) * .035), (math.cos(a), .4, math.sin(a)), .045, .024, 'green' if k % 2 else 'leaf2')
        s.torus((px + .07, TOP + .118, pz + .05), .016, .004, 'chilli', 'y', 8, 4)
        for k in (0, 1):
            s.rod((px + .03 + k * .025, TOP + .13, pz - .17), (px + .06 + k * .015, TOP + .127, pz + .17), .0055, 'wood2', 5)
    # A jar of chopsticks, sauces, limes and herbs.
    s.lathe((.56, TOP, .3), [(0, 0), (.055, 0), (.06, .02), (.06, .15), (.05, .15), (.05, .03), (0, .03)], 'glazebrown', 14)
    for i in range(12):
        a = i * 2.4
        s.rod((.56 + math.cos(a) * .02, TOP + .04, .3 + math.sin(a) * .02), (.56 + math.cos(a) * .055, TOP + .31 + (i % 3) * .012, .3 + math.sin(a) * .055), .005, 'red' if i % 4 == 0 else 'wood', 5)
    for i, (c, cap) in enumerate((('chilli', 'green'), ('glazebrown', 'red'), ('chilli', 'green'))):
        px = .72 + i * .11
        s.lathe((px, TOP, .24 + (i % 2) * .05), [(0, 0), (.036, 0), (.038, .015), (.038, .13), (.014, .18), (.014, .21), (0, .21)], c, 12)
        s.cyl((px, TOP + .215, .24 + (i % 2) * .05), .016, .03, cap, 'y', 8, .004)
        s.cyl((px, TOP + .075, .24 + (i % 2) * .05), .039, .06, 'cream', 'y', 12, .001)
    bowl(s, (.66, TOP, .56), .12, .07, 'celadon', 'glaze')
    for i in range(8):
        a, q = i * 2.4, .034 * math.sqrt(i)
        s.ball((.66 + math.cos(a) * q, TOP + .09 - q * .25, .56 + math.sin(a) * q), .032, 'culm', seg=9)
    basket(s, (1.08, TOP, .5), .24, .1)
    for i in range(5):
        a = i * 1.256
        s.spray((1.08 + math.cos(a) * .09, TOP + .13, .5 + math.sin(a) * .09), a, 9, .19, 'leaf', 'leaf2', rnd)
    s.spray((1.08, TOP + .18, .5), 1, 12, .17, 'leaf2', 'culm2', rnd)
    for i in range(9):
        a = i * 2.4
        s.cyl((1.08 + math.cos(a) * .15, TOP + .15, .5 + math.sin(a) * .15), .011, .06, 'chilli', 'y', 6, 0, .002, (1.2, a, 0))
    # Meat and noodles behind glass.
    for a in (-1, 1):
        for b in (-1, 1):
            s.box((.93 + a * .4, TOP + .27, -.24 + b * .2), (.025, .54, .025), 'steel', .004)
    for y in (.02, .54):
        s.box((.93, TOP + y, -.24), (.84, .03, .44), 'steel', .006)
    s.box((.93, TOP + .28, -.24), (.8, .012, .38), 'steel', .003)
    for i in range(4):
        s.torus((.66 + i * .18, TOP + .08, -.2), .055, .026, 'white', 'y', 16, 6)
        s.torus((.66 + i * .18, TOP + .11, -.2), .04, .02, 'white', 'y', 14, 5, 1, (.2, i, 0))
    for i in range(4):
        s.ball((.68 + i * .17, TOP + .34, -.22), .075, 'glazebrown' if i % 2 else 'fishred', (1.0, .62, 1.3), 12, (0, i, 0))
    # What there is, in chalk.
    for px in (-.34, .34):
        cord(s, px, 2.5, 2.84, .72)
    s.box((0, 2.27, .72), (.96, .5, .03), 'wood2', .01)
    s.box((0, 2.27, .728), (.88, .42, .03), 'slate', .004)
    for i, (a, b) in enumerate((('PHỞ BÒ', '8'), ('BÚN RIÊU', '7'), ('CHÈ SEN', '5'))):
        y = 2.4 - i * .13
        s.text((-.13, y, .7455), a, .07, 'chalk', wide=.5)
        s.text((.32, y, .7455), b, .07, 'banana')


# ------------------------------------------------------------------ 5 spices
def string(s, x, y0, y1, z, kind):
    """Garlic, onions or chillies tied into a long string."""
    cord(s, x, y0, 2.84, z)
    n = {'garlic': 9, 'chilli': 26, 'onion': 10}[kind]
    for i in range(n):
        t = i / (n - 1)
        y, a = y0 + (y1 - y0) * t, i * 2.4
        if kind == 'chilli':
            c, q = math.cos(a), math.sin(a)
            s.limb([(x + c * .008, y, z + q * .008), (x + c * .05, y - .01, z + q * .05), (x + c * .062, y - .085, z + q * .062)], .012, .002, 'chilli', 5, 2, 0)
        else:
            r = .038
            p = (x + math.cos(a) * .032, y, z + math.sin(a) * .032)
            s.ball(p, r, 'garlic' if kind == 'garlic' else 'purple', (1, .92, 1), 9)
            s.cyl((p[0], y + r, p[2]), .012, .05, 'thatch', 'y', 6, 0, .004)


@wares(5, 'GIA VỊ')
def spices(s, rnd):
    kinds = [('turmeric', 0), ('paprika', 0), ('pepper', 1), ('moss', 1), ('sand', 0), ('cane', 2), ('brick', 0), ('purple', 1)]
    for i, (c, k) in enumerate(kinds):
        x, z, y = -1.1 + (i % 4) * .44, (.56, .1)[i // 4], TOP + (0, .12)[i // 4]
        if i // 4:
            s.box((x, TOP + .055, z), (.42, .11, .42), 'wood', .01)
        s.lathe((x, y, z), [(0, 0), (.14, 0), (.175, .05), (.18, .16), (.165, .2), (.185, .215), (.17, .235), (.15, .22), (.0, .2)], 'sack', 18, .02)
        if k == 0:
            # Powder, heaped to a point.
            s.lathe((x, y + .205, z), [(.158, 0), (.09, .075), (.03, .135), (0, .148)], c, 18)
        elif k == 1:
            s.lathe((x, y + .2, z), [(.158, 0), (.1, .05), (0, .075)], c, 14)
            for j in range(26):
                a, q = j * 2.4, .029 * math.sqrt(j)
                s.ball((x + math.cos(a) * q, y + .275 - q * .4, z + math.sin(a) * q), .016, c if j % 5 else 'stone2', seg=6)
        else:
            # Quills of cinnamon.
            for j in range(9):
                a = j * 2.4
                s.cyl((x + math.cos(a) * .07, y + .28, z + math.sin(a) * .07), .018, .24, 'glazebrown', 'y', 8, .003, None, (math.sin(a) * .25, 0, -math.cos(a) * .25))
        s.rod((x + .06, y + .27, z + .05), (x + .15, y + .4, z + .1), .008, 'wood2', 6) if k == 0 else None
        s.box((x, y + .1, z + .184), (.16, .08, .006), 'white', .002, (-.06, 0, 0))
        s.text((x, y + .1, z + .19), ('NGHỆ', 'ỚT', 'TIÊU', 'TRÀ', 'MẮM', 'QUẾ', 'ĐIỀU', 'SIM')[i], .04, 'ink', (-.06, 0, 0), .13)
    # Star anise in a dish.
    bowl(s, (.72, TOP, .7), .14, .05, 'wood', 'wood2')
    for i in range(7):
        a = i * 2.4
        px, pz = .72 + math.cos(a) * .028 * i ** .5 * 1.5, .7 + math.sin(a) * .028 * i ** .5 * 1.5
        for k in range(6):
            t = k * math.tau / 6 + i
            leaf(s, (px, TOP + .055, pz), (math.cos(t), .25, math.sin(t)), .034, .014, 'glazebrown')
    # Scales with two pans.
    x, z = 1.02, .3
    s.lathe((x, TOP, z), [(0, 0), (.09, 0), (.08, .02), (.02, .035), (.012, .4), (.02, .42), (0, .44)], 'brass', 14)
    s.rod((x - .24, TOP + .42, z), (x + .24, TOP + .38, z), .008, 'brass', 6)
    for k, y in ((-1, .17), (1, .13)):
        px = x + k * .24
        s.lathe((px, TOP + y, z), [(0, 0), (.07, .012), (.105, .04), (.1, .04), (0, .012)], 'brass', 16)
        for j in range(3):
            a = j * 2.09
            s.rod((px, TOP + (.42 if k < 0 else .38), z), (px + math.cos(a) * .1, TOP + y + .04, z + math.sin(a) * .1), .003, 'brass', 4)
    s.lathe((x - .24, TOP + .185, z), [(.07, 0), (.03, .05), (0, .06)], 'turmeric', 12)
    for i in range(3):
        s.cyl((x + .22 + i * .02, TOP + .16 + i * .024, z), .034 - i * .006, .024, 'iron2', 'y', 12, .004)
        s.cyl((x - .12 + i * .1, TOP + .03, z + .32), .04 - i * .008, .06 - i * .012, 'iron2', 'y', 12, .006)
    # Jars along the shelf.
    for i in range(7):
        px = -1.08 + i * .36
        c = ('turmeric', 'chilli', 'pepper', 'leafdeep', 'paprika', 'cane', 'purple')[i]
        s.lathe((px, SHELF, -.72), [(0, 0), (.075, 0), (.08, .02), (.08, .15), (.06, .19), (.06, .2), (0, .2)], c, 14)
        s.cyl((px, SHELF + .215, -.72), .066, .035, 'wood', 'y', 14, .006)
        s.box((px, SHELF + .09, -.638), (.08, .06, .006), 'cream', .001)
    for i, k in enumerate(('garlic', 'chilli', 'onion', 'garlic', 'chilli', 'garlic', 'chilli')):
        string(s, -1.14 + i * .38, 2.42 if i % 2 else 2.34, 1.92 if i % 2 else 2.0, .72, k)


# ----------------------------------------------------------------- 6 flowers
def bucket(s, x, z, y, r, h, surf):
    s.lathe((x, y, z), [(0, 0), (r * .74, 0), (r, h), (r * 1.05, h + .008), (r * .96, h), (r * .72, .02), (0, .02)], surf, 18)
    for k in (.3, .7):
        s.torus((x, y + h * k, z), r * (.74 + .26 * k) + .002, .006, surf, 'y', 18, 5)


def flower(s, p, d, kind, r, rnd):
    """One flower at `p` that looks along `d`."""
    p, d = Vector(p), Vector(d).normalized()
    u = d.cross(Vector((.31, .2, 1))).normalized()
    v = d.cross(u)
    ring = lambda a, q, h=0: p + (u * math.cos(a) + v * math.sin(a)) * r * q + d * r * h  # noqa: E731
    cards = []

    def petals(n, tip, wide, up, surf, turn=0.0, root=.12):
        for i in range(n):
            a, w = i * math.tau / n + turn, wide * math.pi / n
            pts = [ring(a, root, up * .1), ring(a - w, tip * .62, up * .62), ring(a, tip, up), ring(a + w, tip * .62, up * .62)]
            cards.append((pts, surf))
            cards.append(([q.copy() for q in pts[::-1]], surf))
    if kind == 'sun':
        petals(13, 1, 1, .1, 'yellow')
        petals(13, .8, .9, .22, 'turmeric', .24)
        s.ball(p + d * r * .1, r * .42, 'glazebrown', (1, 1, 1), 7)
    elif kind == 'rose':
        c = rnd.choice(('chilli', 'silkpink', 'chilli'))
        for n, tip, up in ((5, 1, .35), (5, .74, .6), (4, .46, .8)):
            petals(n, tip, 1.5, up, c, n * tip)
        s.ball(p + d * r * .45, r * .34, c, seg=5)
    elif kind == 'lotus':
        for n, tip, up in ((8, 1, .5), (7, .78, .95), (5, .5, 1.25)):
            petals(n, tip, 1.05, up, 'silkpink' if n != 7 else 'bloom', n)
        s.cyl(p + d * r * .4, r * .24, r * .3, 'yellow', 'y', 8, 0)
    elif kind == 'daisy':
        petals(9, 1, .9, .12, 'white')
        s.ball(p + d * r * .08, r * .3, 'yellow', (1, 1, 1), 5)
    else:
        petals(6, 1, .95, .62, {'lily': 'orange', 'iris': 'silkviolet'}[kind])
        for i in range(3):
            s.rod(p, ring(i * 2.1, .2, .75), r * .035, 'yellow', 4)
    c = p - d * r
    s._cards(cards, lambda q: (q - c))


def bunch(s, x, y, z, kind, n, wide, tall, r, rnd):
    for i in range(n):
        a, q = i * 2.4, math.sqrt((i + .4) / n)
        d = Vector((math.cos(a) * q * wide, tall * (1.08 - .22 * q) + rnd.uniform(-.03, .03), math.sin(a) * q * wide))
        o = Vector((x + math.cos(a) * .03, y, z + math.sin(a) * .03))
        s.rod(o, o + d, .006, 'leafdeep', 4)
        flower(s, o + d, (d.x * 1.6, .16 + .12 * (1 - q), d.z * 1.6 + .1), kind, r, rnd)
        if i % 2 == 0:
            leaf(s, o + d * .62, (math.cos(a + .6), .5, math.sin(a + .6)), .16, .055, 'leaf' if i % 4 else 'leaf2', (0, 1, .1))
            leaf(s, o + d * .76, (math.cos(a - .8), .4, math.sin(a - .8)), .13, .05, 'leafdeep', (0, 1, .1))


@wares(6, 'HOA TƯƠI', 'lacquer2')
def flowershop(s, rnd):
    for i, (k, c) in enumerate((('rose', 'iron'), ('daisy', 'silkblue'), ('sun', 'iron'), ('iris', 'chilli'), ('lily', 'iron'))):
        x = -1.14 + i * .57
        bucket(s, x, .5, TOP, .13, .24, c)
        bunch(s, x, TOP + .12, .5, k, 12 if k != 'sun' else 7, .2, .3, {'rose': .055, 'daisy': .05, 'sun': .095, 'iris': .06, 'lily': .07}[k], rnd)
    s.box((0, TOP + .13, -.12), (2.7, .26, .34), 'wood', .015)
    for i, (k, c) in enumerate((('lotus', 'glaze'), ('sun', 'celadon'), ('lotus', 'glaze'), ('rose', 'celadon'))):
        x = -.99 + i * .66
        s.lathe((x, TOP + .26, -.12), [(0, 0), (.08, 0), (.13, .08), (.14, .18), (.1, .25), (.12, .28), (.1, .28), (0, .2)], c, 18)
        bunch(s, x, TOP + .4, -.12, k, {'lotus': 6, 'sun': 6, 'rose': 14}[k], .24, .34, {'lotus': .1, 'sun': .1, 'rose': .06}[k], rnd)
    # Bunches wrapped in paper lie ready at the front.
    for x, c, k in ((-.86, 'cream', 'rose'), (.0, 'silkgold', 'daisy'), (.86, 'cream', 'lily')):
        s.cyl((x, TOP + .07, .78), .03, .3, c, 'x', 12, .003, .1)
        for i in range(6):
            a = i * 1.05
            flower(s, (x + .16, TOP + .07 + math.sin(a) * .055, .78 + math.cos(a) * .055), (1, math.sin(a) * .5 + .35, math.cos(a) * .5 + .2), k, .045, rnd)
        s.torus((x - .06, TOP + .07, .78), .05, .009, 'chilli', 'x', 10, 5)
    # Pots with trailing plants hang from the front pole.
    for x in (-1.0, -.34, .34, 1.0):
        y = 2.24
        s.lathe((x, y, .72), [(0, 0), (.06, 0), (.1, .1), (.11, .11), (.09, .11), (0, .09)], 'brick', 14)
        for k in range(3):
            a = k * 2.09
            s.rod((x + math.cos(a) * .1, y + .1, .72 + math.sin(a) * .1), (x, 2.84, .72), .004, 'rope', 4)
        for k in range(9):
            a = k * 2.4
            c, q = math.cos(a), math.sin(a)
            l = rnd.uniform(.12, .3)
            pts = [(x + c * .05, y + .11, .72 + q * .05), (x + c * .13, y + .1, .72 + q * .13), (x + c * .15, y + .1 - l, .72 + q * .15)]
            s.limb(pts, .005, .003, 'leafdeep', 4, 2, 0)
            for j in range(5):
                t = j / 5
                leaf(s, (x + c * .148, y + .09 - l * t, .72 + q * .148), (c + (.6 if j % 2 else -.6) * q, -.3, q - (.6 if j % 2 else -.6) * c), .06, .035, 'leaf2' if j % 2 else 'leaf', (c, .7, q))
            if k % 3 == 0:
                flower(s, (x + c * .14, y + .14, .72 + q * .14), (c, .6, q), 'daisy' if x * k > 0 else 'iris', .04, rnd)
    for i in range(5):
        price(s, -1.14 + i * .57 + .17, .66, (6, 3, 5, 4, 5)[i], TOP, stick=.13)


# ----------------------------------------------------------------- 7 pottery
def vase(s, at, prof, surf, bands=(), band='glazeblue', seg=20):
    """bands: (height, thickness) of painted rings."""
    s.lathe(at, prof, surf, seg)
    for y, t in bands:
        for (r0, y0), (r1, y1) in zip(prof, prof[1:]):
            if y0 <= y <= y1 and y1 > y0:
                r = r0 + (r1 - r0) * (y - y0) / (y1 - y0)
                s.torus((at[0], at[1] + y, at[2]), r - t * .3, t, band, 'y', seg, 4)
                break


def painted(s, at, r, y, surf='glazeblue', n=5):
    """Leaves and dots painted round a pot."""
    for i in range(n):
        a = i * math.tau / n + .3
        p = Vector((at[0] + math.cos(a) * r, at[1] + y, at[2] + math.sin(a) * r))
        out = Vector((math.cos(a), 0, math.sin(a)))
        side = Vector((-out.z, 0, out.x))
        for k in range(5):
            t = k * math.tau / 5
            leaf(s, p + out * .004, side * math.cos(t) + Vector((0, math.sin(t), 0)) - out * .1, r * .3, r * .14, surf, out)


def teapot(s, x, y, z, r, surf, trim, a=0):
    c, q = math.cos(a), math.sin(a)
    s.lathe((x, y, z), [(0, 0), (r * .55, 0), (r * .95, r * .35), (r, r * .7), (r * .7, r * 1.15), (r * .35, r * 1.25)], surf, 18)
    s.lathe((x, y + r * 1.22, z), [(r * .42, 0), (r * .36, r * .1), (r * .1, r * .2), (r * .13, r * .32), (0, r * .38)], trim, 14)
    s.limb([(x + c * r * .85, y + r * .5, z + q * r * .85), (x + c * r * 1.35, y + r * .7, z + q * r * 1.35), (x + c * r * 1.65, y + r * 1.2, z + q * r * 1.65)], r * .17, r * .08, surf, 7, 3, 0)
    s.torus((x - c * r * 1.05, y + r * .7, z - q * r * 1.05), r * .4, r * .07, trim, 'z', 14, 5, 1, (0, -a, 0))


@wares(7, 'GỐM SỨ')
def pottery(s, rnd):
    tall = [(0, 0), (.07, 0), (.075, .02), (.13, .16), (.135, .24), (.06, .38), (.05, .44), (.075, .5), (.06, .5), (0, .42)]
    gourd = [(0, 0), (.07, 0), (.12, .08), (.115, .16), (.055, .23), (.08, .29), (.07, .35), (.03, .39), (.04, .43), (0, .42)]
    jar = [(0, 0), (.09, 0), (.15, .07), (.165, .16), (.14, .25), (.09, .29), (.1, .31), (.08, .31), (0, .26)]
    s.box((0, TOP + .11, -.06), (2.76, .22, .4), 'wood', .015)
    for i, (x, p, c) in enumerate(((-1.14, tall, 'glaze'), (-.76, gourd, 'celadon'), (-.36, tall, 'glaze'), (.06, jar, 'glazebrown'), (.48, tall, 'celadon'), (.86, gourd, 'glaze'), (1.2, jar, 'glaze'))):
        o = (x, TOP + .22, -.06)
        vase(s, o, p, c, ((.03, .004), (.33, .005), (.36, .003)) if p is tall else ((.27, .005), (.05, .004)) if p is jar else ((.22, .006),), 'glazeblue' if c == 'glaze' else 'glazebrown' if c == 'celadon' else 'celadon')
        if c == 'glaze':
            painted(s, o, .137 if p is tall else .167 if p is jar else .12, .2 if p is tall else .155 if p is jar else .11)
    # Tea sets on trays.
    for x, c, t in ((-1.0, 'glazebrown', 'brass'), (.06, 'glaze', 'glazeblue'), (1.02, 'celadon', 'glaze')):
        s.box((x, TOP + .015, .52), (.62, .03, .42), 'wood2', .01)
        teapot(s, x - .1, TOP + .03, .45, .1, c, t, .5)
        for k in range(4):
            a = .2 + k * .62
            bowl(s, (x - .02 + math.cos(a) * .2, TOP + .03, .46 + math.sin(a) * .16), .04, .045, c, t, 12)
    # Bowls in piles between them.
    for x, n, c in ((-.5, 5, 'glaze'), (.55, 4, 'celadon')):
        for k in range(n):
            bowl(s, (x, TOP + k * .036, .42), .115, .09, c, 'glazeblue' if c == 'glaze' else 'glazebrown', 18)
        for k in range(7):
            s.lathe((x, TOP + k * .012, .74), [(0, 0), (.06, 0), (.1, .014), (0, .008)], c if k % 2 else 'glaze', 16)
    # Plates stand along the shelf, painted in blue.
    for i in range(6):
        x = -1.05 + i * .42
        s.cyl((x, SHELF + .15, -.72), .145, .016, 'glaze', 'z', 24, .004, None, (-.16, 0, 0))
        for q in (.13, .085):
            s.torus((x, SHELF + .15, -.709), q, .0045, 'glazeblue', 'z', 24, 4, 1, (-.16, 0, 0))
        if i % 2:
            for k in range(6):
                a = k * math.tau / 6
                leaf(s, (x, SHELF + .15, -.703), (math.cos(a), math.sin(a), -.16 * math.sin(a)), .06, .028, 'glazeblue', (0, 0, 1))
        else:
            fish2(s, x, SHELF + .15, -.703)
    # Chimes of clay hang from the front.
    for x in (-1.0, -.34, .34, 1.0):
        s.cyl((x, 2.5, .72), .07, .02, 'glazebrown', 'y', 14, .004)
        cord(s, x, 2.5, 2.84, .72)
        for k in range(5):
            a = k * math.tau / 5
            l = .12 + (k * 3 % 5) * .03
            px, pz = x + math.cos(a) * .055, .72 + math.sin(a) * .055
            s.rod((px, 2.49, pz), (px, 2.49 - l, pz), .003, 'rope', 4)
            s.lathe((px, 2.43 - l, pz), [(.028, 0), (.026, .03), (.012, .06), (0, .064)], ('glaze', 'celadon', 'glazeblue')[k % 3], 10)
    for x, m in ((-1.0, 16), (.06, 20), (1.02, 14)):
        price(s, x + .24, .72, m, TOP, stick=.13)


def fish2(s, x, y, z):
    """A carp painted on a plate."""
    w = lambda u, v: Vector((x + u * .1, y + v * .1, z - v * .016))  # noqa: E731
    for pts in ([w(-.5, 0), w(-.15, -.27), w(.35, -.2), w(.6, .02), w(.3, .25), w(-.15, .22)], [w(-.45, 0), w(-.85, .3), w(-.72, 0), w(-.85, -.3)]):
        s._cards([(pts, 'glazeblue')], lambda _: Vector((0, .1, 1)))
