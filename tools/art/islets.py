"""What stands on the small islands out at sea: the lighthouse with its stairs, its gallery and the lens that turns under its roof.
The sizes are those of `LIGHTHOUSE` and `raiseLighthouse` in packages/sim/src/town.ts; towards +z lies the sand."""
import math
import random

from isles import block
from landmarks import sheet
from mathutils import Vector

PI, TAU = math.pi, math.tau
ISLETS = {}
FLOOR, LAMP = 7.5, 8.75
# Radius of the wall, by height.
WALL = ((0, 1.5), (.3, 1.47), (2, 1.38), (4.5, 1.28), (7, 1.21))
# How high the stairs are at an angle, 0 being the side of the sand.
STAIR = lambda a: a * FLOOR / 6.25  # noqa: E731


def model(fn):
    ISLETS[fn.__name__.replace('__', '.')] = fn
    return fn


def wall(y):
    for (y0, r0), (y1, r1) in zip(WALL, WALL[1:]):
        if y <= y1:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
    return WALL[-1][1]


def out(a, r, y):
    """Round the tower: 0 looks at the sand, a quarter turn on lies east."""
    return Vector((math.sin(a) * r, y, math.cos(a) * r))


def curved(s, a0, a1, y0, y1, deep, surf, bevel=.012, stick=0.0):
    """A stone of the wall between two angles and two heights. deep: how far it reaches into the wall, stick: how far out of it."""
    r0, r1 = wall(y0) + stick, wall(y1) + stick
    block(s, [out(a0, r0 - deep, y0), out(a1, r0 - deep, y0), out(a1, r0, y0), out(a0, r0, y0), out(a0, r1 - deep, y1), out(a1, r1 - deep, y1), out(a1, r1, y1), out(a0, r1, y1)], surf, bevel)


def roof(s, n, r0, r1, y0, y1, lift, surf='tile2'):
    """A roof with `n` sides that hangs like a tent and turns up at its corners."""
    tan = math.tan(PI / n)

    def at(u, t, o=0.0):
        z = (r0 + (r1 - r0) * t) * math.cos(PI / n)
        return Vector((u * z * tan, y0 + (y1 - y0) * t ** 1.45 + lift * abs(u) ** 3.2 * (1 - t) ** 2 + o, z))
    nu, nt = 8, 6
    for side in range(n):
        with s.place((0, 0, 0), (0, side * TAU / n, 0)):
            up, low, edge = [], [], []
            for k in range(nu):
                a, b = k / nu * 2 - 1, (k + 1) / nu * 2 - 1
                for i in range(nt):
                    c, d = i / nt, (i + 1) / nt
                    up.append([at(a, c), at(b, c), at(b, d), at(a, d)])
                    low.append([at(b, c, -.06), at(a, c, -.06), at(a, d, -.06), at(b, d, -.06)])
                edge.append([at(a, 0, -.06), at(b, 0, -.06), at(b, 0), at(a, 0)])
            s.faces(up, surf)
            s.faces(low, 'wood2')
            s.faces(edge, 'red')
            # Rows of tiles run down each side, closed by a round one at the eaves.
            for i in range(-2, 3):
                u = i / 2.6
                pts = [at(u * (1 - .0 * j), j / 4, .016) for j in range(5)]
                s.limb([tuple(p) for p in pts], .034, .016, surf, 5, 1, 0)
                p = at(u, 0, .012)
                s.cyl((p.x, p.y, p.z + .006), .045, .03, 'brass' if i == 0 else surf, 'z', 9, 0)
            # The ridge between two sides, with its tip curling up.
            ridge = [at(1, j / 5, .026) for j in range(6)]
            tip = ridge[0] + (ridge[0] - ridge[1]).normalized() * .13 + Vector((0, .1, 0))
            s.limb([tuple(tip)] + [tuple(p) for p in ridge], .022, .034, 'brass', 7, 2, 0)
            s.ball(tuple(tip), .036, 'gold', seg=8)


def lamp(s, a, y):
    """A small lantern on an iron arm that never goes out: one for every few steps."""
    r = wall(y)
    with s.place(tuple(out(a, r, y)), (0, a, 0)):
        s.cyl((0, .1, .01), .045, .03, 'iron2', 'z', 10, .004)
        s.limb([(0, .1, 0), (0, .17, .1), (0, .15, .2)], .013, .01, 'iron2', 6, 3, 0)
        s.rod((0, .15, .2), (0, .07, .2), .005, 'dark', 4)
        s.lathe((0, -.14, .2), [(.035, 0), (.072, .035), (.085, .08), (.072, .125), (.035, .16)], 'glow', 14, .05)
        for h in (-.145, .02):
            s.cyl((0, h, .2), .042, .02, 'wood2', 'y', 10, .003)
        s.rod((0, -.15, .2), (0, -.25, .2), .006, 'silkred', 4)


def window(s, a, y, w, h):
    """A small arched window, warm from inside, with a sill of stone."""
    r = wall(y)
    lean = math.atan2(wall(y - .4) - wall(y + .4), .8)
    with s.place(tuple(out(a, r, y)), (0, a, 0)):
        with s.place((0, 0, 0), (-lean, 0, 0)):
            s.box((0, 0, -.03), (w, h, .1), 'curtain', 0)
            s.cyl((0, h / 2, -.03), w / 2, .1, 'curtain', 'z', 18, 0)
            for x in (-1, 1):
                s.box((x * (w / 2 + .045), 0, .0), (.1, h + .02, .1), 'stone', .014)
            n = 5
            for i in range(n):
                a0, a1 = (i + .04) / n * PI, (i + .96) / n * PI
                q = lambda t, k, z: (math.cos(t) * k, h / 2 + math.sin(t) * k, z)  # noqa: E731
                i0, o0 = w / 2 - .005, w / 2 + (.13 if i == n // 2 else .1)
                block(s, [q(a0, i0, -.05), q(a1, i0, -.05), q(a1, i0, .052), q(a0, i0, .052), q(a0, o0, -.05), q(a1, o0, -.05), q(a1, o0, .052), q(a0, o0, .052)], 'stone' if i % 2 else 'stone2', .01)
            s.box((0, -h / 2 - .04, .03), (w + .3, .08, .18), 'stone2', .016)
            s.box((0, .04, .026), (.03, h + w * .75, .022), 'wood2', .004)
            s.box((0, h * .22, .026), (w, .026, .022), 'wood2', .004)
            s.box((0, -h * .22, .026), (w, .026, .022), 'wood2', .004)


@model
def t_lighthouse(s):
    """A tower of lime over stone with two red bands. Its lamp room stands open between eight posts; the lens is t_lighthouse.lens."""
    rnd = random.Random(11)
    # The foot: two rings of rough blocks.
    for j, (y0, y1, r, m) in enumerate(((-.5, .16, 1.72, 13), (.16, .36, 1.6, 15))):
        for i in range(m):
            a0, a1 = (i + .03 + j * .4) / m * TAU, (i + .97 + j * .4) / m * TAU
            hi, rr = y1 + rnd.uniform(-.015, .012), r + rnd.uniform(-.02, .02)
            block(s, [out(a0, 1.1, y0), out(a1, 1.1, y0), out(a1, rr, y0), out(a0, rr, y0), out(a0, 1.1, hi), out(a1, 1.1, hi), out(a1, rr - .03, hi), out(a0, rr - .03, hi)], rnd.choice(('stone', 'stone2', 'stone')), .022)
    # The wall: lime, red, lime, red, lime. A thin string of stone parts them.
    cuts = ((.3, 'limewash'), (2.35, 'red'), (3.65, 'limewash'), (5.0, 'red'), (6.1, 'limewash'), (7.02, None))
    for (y0, look), (y1, _) in zip(cuts, cuts[1:]):
        s.tone = (.84, .74, .72) if look == 'red' else 1
        n = 4
        s.lathe((0, 0, 0), [(wall(y0 + (y1 - y0) * i / n), y0 + (y1 - y0) * i / n) for i in range(n + 1)], look, 40)
        s.tone = 1
        if y0 > 1:
            r = wall(y0)
            s.lathe((0, y0, 0), [(r - .02, -.05), (r + .028, -.036), (r + .034, 0), (r + .026, .036), (r - .02, .05)], 'stone', 40)
    # Here and there the lime has come off the stones.
    for _ in range(9):
        a, y = rnd.uniform(0, TAU), rnd.uniform(.45, 6.6)
        if any(abs(y - c) < .5 for c, _ in cuts[1:5]) or (abs((a + 1.0 + PI) % TAU - PI) < .7 and y < 3.2):
            continue
        for k in range(rnd.choice((2, 3, 4))):
            w, h = rnd.uniform(.14, .24), rnd.uniform(.1, .15)
            a1, y1 = a + (k % 2) * .21 + rnd.uniform(-.02, .02), y + (k // 2) * .16
            s.tone = rnd.uniform(.86, 1.06)
            curved(s, a1, a1 + w, y1, y1 + h, .05, 'stone' if k % 2 else 'stone2', .014, .009)
            s.tone = 1
    # The door, west of the first step.
    a = -.95
    with s.place(tuple(out(a, 1.4, .3)), (0, a, 0)):
        with s.place((0, 0, 0), (-.045, 0, 0)):
            s.box((0, .72, -.02), (.86, 1.44, .16), 'black', 0)
            s.cyl((0, 1.44, -.02), .43, .16, 'black', 'z', 24, 0)
            for i in range(5):
                x = (i - 2) * .165
                top = 1.44 + math.sqrt(max(0, .41 ** 2 - x * x))
                s.tone = rnd.uniform(.86, 1.1)
                s.box((x, top / 2 + .02, .07), (.155, top - .03, .05), 'lacquer2', .01)
            s.tone = 1
            for y in (.42, 1.3):
                s.box((-.06, y, .102), (.66, .055, .014), 'iron2', .005)
                for i in range(4):
                    s.ball((-.32 + i * .18, y, .11), .014, 'iron', seg=6)
            s.torus((.28, .86, .115), .05, .011, 'brass', 'z', 14, 6)
            for x in (-1, 1):
                for i in range(5):
                    s.box((x * .5, .15 + i * .285, -.04), (.2 + .05 * (i % 2), .272, .38), 'stone' if i % 2 else 'stone2', .018)
            n = 7
            for i in range(n):
                a0, a1 = (i + .03) / n * PI, (i + .97) / n * PI
                q = lambda t, k, z: (math.cos(t) * k, 1.44 + math.sin(t) * k, z)  # noqa: E731
                k = .69 if i == n // 2 else .63
                block(s, [q(a0, .41, -.2), q(a1, .41, -.2), q(a1, .41, .15), q(a0, .41, .15), q(a0, k, -.2), q(a1, k, -.2), q(a1, k, .15), q(a0, k, .15)], 'stone' if i % 2 else 'stone2', .016)
            s.box((0, -.06, .22), (1.2, .18, .5), 'stone', .03)
            # Its name over the door, on a board held by two iron pins.
            with s.place((0, 2.32, .15), (.045, 0, 0)):
                s.box((0, 0, 0), (1.12, .26, .05), 'lacquer', .02)
                s.box((0, 0, .012), (1.04, .19, .044), 'lacquer2', .012)
                s.text((0, 0, .038), 'HẢI ĐĂNG', .13, 'letters', wide=.9)
                for x in (-.48, .48):
                    s.ball((x, 0, .036), .02, 'brass', seg=8)
                    s.rod((x * .8, 0, -.2), (x * .8, 0, 0), .016, 'iron2', 6)
    # Windows wherever the stairs are not in the way, and lamps along them.
    for a, y, w in ((2.3, 5.55, .3), (4.35, 1.75, .34), (.95, 4.35, .32), (5.5, 4.35, .32), (3.1, 1.2, .3)):
        window(s, a, y, w, w * 1.25)
    for i in range(5):
        a = .55 + i * 1.22
        lamp(s, a, STAIR(a) + 1.72)
    # Under the gallery the wall widens on a ring of carved stones; its top is the floor of the lamp room.
    s.lathe((0, 7.02, 0), [(1.18, -.04), (1.26, 0), (1.3, .1), (1.38, .2), (1.38, .455), (1.35, .47), (0, .47)], 'stone', 40)
    for i in range(20):
        a = (i + .5) / 20 * TAU
        with s.place(tuple(out(a, 1.3, 7.02)), (0, a, 0)):
            s.box((0, .07, .03), (.17, .2, .16), 'stone2', .02)
    # The lamp room.
    s.lathe((0, FLOOR, 0), [(.88, -.02), (.88, .5), (.8, .5), (.8, .1), (0, .1)], 'limewash', 32)
    s.lathe((0, FLOOR, 0), [(.88, .4), (.94, .42), (.96, .47), (.94, .52), (.78, .53)], 'red', 32)
    s.lathe((0, FLOOR, 0), [(.89, 0), (.93, .02), (.93, .1), (.88, .13)], 'stone2', 32)
    for i in range(8):
        a = (i + .5) / 8 * TAU
        p = out(a, .87, 0)
        s.cyl((p.x, FLOOR + 1.24, p.z), .036, 1.46, 'red', 'y', 10, .006)
        for y in (.56, 1.93):
            s.cyl((p.x, FLOOR + y, p.z), .052, .06, 'brass', 'y', 10, .008)
        # A bracket on either side carries the ring under the roof.
        q = out(a, 1.08, FLOOR + 1.98)
        s.limb([(p.x, FLOOR + 1.62, p.z), tuple(out(a, .96, FLOOR + 1.84)), tuple(q)], .022, .018, 'lacquer2', 6, 3, 0)
    for y in (.95, 1.55):
        s.torus((0, FLOOR + y, 0), .87, .012, 'brass', 'y', 40, 5)
    s.lathe((0, FLOOR + 1.93, 0), [(.8, 0), (.95, 0), (.97, .05), (.95, .1), (.8, .1), (.8, 0)], 'red', 32)
    roof(s, 8, 1.42, .16, FLOOR + 1.98, FLOOR + 2.95, .15)
    s.lathe((0, FLOOR + 2.9, 0), [(.19, 0), (.2, .07), (.12, .13), (.09, .2), (.17, .3), (.18, .38), (.1, .48), (.05, .54), (.03, .9), (0, .98)], 'gold', 18)
    # Four letters of the wind under a small arrow.
    top = FLOOR + 3.68
    s.rod((-.3, top, 0), (.3, top, 0), .011, 'brass', 6)
    s.prism([(.3, top + .05), (.42, top), (.3, top - .05)], -.008, .008, 'brass', 0)
    s.prism([(-.3, top + .015), (-.4, top + .07), (-.36, top), (-.4, top - .07), (-.3, top - .015)], -.008, .008, 'brass', 0)
    # What turns the lens: a table on a pillar.
    s.lathe((0, FLOOR + .1, 0), [(.3, 0), (.3, .06), (.14, .12), (.11, .55), (.24, .62), (.42, .64), (.42, .7), (0, .7)], 'iron2', 24)
    s.torus((0, FLOOR + .8, 0), .4, .016, 'brass', 'y', 28, 5)


@model
def t_lighthouse__lens(s):
    """Rings of glass round a flame, with a bull's eye on either side; the origin is the flame. It turns, and its light comes from the instance."""
    for y in (-.42, .42):
        s.torus((0, y, 0), .33, .022, 'brass', 'y', 28, 6)
    s.cyl((0, -.42, 0), .32, .03, 'brass', 'y', 28, .006)
    s.lathe((0, .42, 0), [(.33, 0), (.28, .08), (.12, .16), (.05, .22), (0, .24)], 'brass', 24)
    for i in range(6):
        a = (i + .5) / 6 * TAU
        s.rod((math.cos(a) * .33, -.42, math.sin(a) * .33), (math.cos(a) * .33, .42, math.sin(a) * .33), .012, 'brass', 6)
    # Prisms above and below the eyes, each a ring of its own.
    for y, r in ((-.33, .27), (-.255, .285), (.255, .285), (.33, .27)):
        s.lathe((0, y, 0), [(r - .03, -.03), (r, -.03), (r + .028, 0), (r, .03), (r - .03, .03)], 'glow', 28)
    s.lathe((0, 0, 0), [(.1, -.4), (.235, -.2), (.25, 0), (.235, .2), (.1, .4)], 'glow', 20)
    for x in (-1, 1):
        s.cyl((x * .27, 0, 0), .2, .05, 'glow', 'x', 26, .01)
        s.ball((x * .29, 0, 0), .1, 'glow', (.42, 1, 1), 18)
        for r in (.125, .165, .205):
            s.torus((x * .3, 0, 0), r, .012 if r < .2 else .018, 'brass' if r > .2 else 'glow', 'x', 28, 5)


@model
def t_tread(s):
    """One step of the stairs: a slab let into the wall over a bracket, hollowed by many feet. It looks outwards along +x and is walked on at .3."""
    pts = [(-.98, -.27), (.6, -.36), (.66, -.3), (.66, .3), (.6, .36), (-.98, .27)]
    s.prism_y(pts, .16, .3, 'stone', .022)
    s.prism_y([(-.98, -.2), (.5, -.29), (.5, .29), (-.98, .2)], .1, .165, 'stone2', .012)
    s.prism([(-.98, .11), (.34, .11), (.3, .04), (-.1, -.06), (-.42, -.2), (-.6, -.36), (-.98, -.4)], -.075, .075, 'stone2', .018)
    # The edge is lighter where it is worn, and moss sits in the corner by the wall.
    s.tone = 1.12
    s.prism_y([(-.6, -.302), (.6, -.372), (.6, -.33), (-.6, -.262)], .27, .304, 'stone', .008)
    s.tone = 1


@model
def t_gallery(s):
    """A twelfth of the gallery: boards that fan out over a joist, an iron rim and a curved bracket. Its top lies at .24, +x looks outwards."""
    rnd = random.Random(4)
    n = 5
    half = lambda x: .275 + (x + .88) * (.75 - .275) / 1.76  # noqa: E731
    for i in range(n):
        u0, u1 = (i + .03) / n * 2 - 1, (i + .97) / n * 2 - 1
        s.tone = rnd.uniform(.84, 1.1)
        # Nearer than this the stone round the lamp room is the floor.
        x0, x1 = -.55, .86
        s.prism_y([(x0, u0 * half(x0)), (x1, u0 * half(x1)), (x1, u1 * half(x1)), (x0, u1 * half(x0))], .17, .24, 'wood', .01)
        for x in (-.42, .62):
            s.ball((x, .241, (u0 + u1) / 2 * half(x)), .012, 'iron2', (1, .5, 1), 6)
    s.tone = 1
    for x in (-.42, .62):
        s.box((x, .12, 0), (.09, .1, half(x) * 2 - .02), 'wood2', .012)
    s.box((.885, .16, 0), (.045, .17, 1.5), 'red', .012)
    s.box((-.05, .06, 0), (1.62, .06, .07), 'iron2', .01)
    s.limb([(-.8, -.52, 0), (-.5, -.4, 0), (.1, -.12, 0), (.72, .04, 0)], .032, .024, 'iron2', 8, 4, 0)
    s.torus((-.32, -.14, 0), .11, .014, 'iron2', 'z', 18, 5)
    s.ball((.72, .02, 0), .04, 'brass', seg=8)


@model
def t_rail(s):
    """The railing over one piece of the gallery: two posts, a red handrail, and crossed bars between."""
    for z in (-.66, .66):
        s.box((0, .36, z), (.055, .72, .055), 'red', .008)
        s.lathe((0, .72, z), [(.034, 0), (.034, .02), (.02, .035), (.036, .065), (.028, .1), (0, .115)], 'brass', 10)
    s.box((0, .69, 0), (.075, .05, 1.49), 'red', .014)
    s.box((0, .1, 0), (.035, .035, 1.49), 'red', .006)
    s.box((0, .58, 0), (.03, .03, 1.3), 'lacquer2', .006)
    for z0, z1 in ((-.62, 0), (0, .62)):
        s.rod((0, .12, z0), (0, .57, z1), .012, 'iron2', 6)
        s.rod((0, .57, z0), (0, .12, z1), .012, 'iron2', 6)
        s.torus((0, .345, (z0 + z1) / 2), .07, .012, 'brass', 'x', 16, 5)
    s.rod((0, .1, 0), (0, .6, 0), .014, 'iron2', 6)


@model
def t_stakes(s):
    """Old stakes driven into the sand against the surf, tied with rope, along x. Some have sunk, one leans."""
    rnd = random.Random(9)
    tops = []
    n = 11
    for i in range(n):
        x = -.89 + i * 1.78 / (n - 1)
        h, r = rnd.uniform(.62, .9), rnd.uniform(.062, .078)
        lean = Vector((rnd.uniform(-.03, .03), 0, rnd.uniform(-.05, .05)))
        s.tone = rnd.uniform(.78, 1.08)
        s.limb([(x, -.5, 0), tuple(Vector((x, h * .5, 0)) + lean * .5), tuple(Vector((x, h, 0)) + lean)], r, r * .9, 'wood2' if i % 3 else 'wood', 9, 3, .14)
        s.cyl((x + lean.x, h + .004, lean.z), r * .82, .014, 'wood', 'y', 9, .004)
        s.tone = 1
        tops.append((x, h, r))
        if rnd.random() < .6:
            for _ in range(rnd.choice((2, 3, 5))):
                a = rnd.uniform(-1.2, 1.2)
                s.ball((x + math.sin(a) * r, rnd.uniform(.02, .22), math.cos(a) * r), rnd.uniform(.012, .022), 'white', (1, .8, 1), 7)
    # Two rounds of rope weave in and out of them.
    for y in (.24, .5):
        pts = [(-.96, y, .02)] + [(x, y + rnd.uniform(-.015, .015), (r + .012) * (1 if i % 2 else -1)) for i, (x, _, r) in enumerate(tops)] + [(.96, y, .02)]
        s.limb(pts, .016, .016, 'rope', 6, 3, .1)
    k = tops[7][0]
    s.torus((k, .5, 0), tops[7][2] + .02, .016, 'rope', 'y', 14, 5)
    for j, l in enumerate((.2, .14)):
        s.limb([(k + .03 * j, .49, .09), (k + .05 * j, .49 - l * .6, .11), (k + .02, .49 - l, .1)], .012, .008, 'rope', 5, 2, .1)


@model
def t_nest(s):
    """The nest: a hollow in a heap of sand with split shells about, four sticks with a ribbon round it, and a sign."""
    rnd = random.Random(2)
    s.lathe((0, 0, 0), [(1.05, -.06), (.92, .03), (.7, .12), (.5, .15), (.34, .1), (.2, .03), (0, .015)], 'sand', 26)
    for i in range(9):
        a, r = i * 2.4 + rnd.uniform(-.2, .2), rnd.uniform(.2, .62)
        s.ball((math.sin(a) * r, .1 + .05 * math.sin(r * 5), math.cos(a) * r), .058, 'egg', (1, .72, 1), 12, (rnd.uniform(-1, 1), a, rnd.uniform(-1, 1)))
    posts = []
    for i in range(5):
        a = (i + .5) / 5 * TAU
        x, z = math.sin(a) * 1.12, math.cos(a) * 1.12
        top = Vector((x * 1.02, .62 + rnd.uniform(-.04, .05), z * 1.02))
        s.limb([(x, -.2, z), tuple(top)], .024, .02, 'bamboo', 8, 2, .16)
        posts.append(top - Vector((0, .06, 0)))
    for i in range(5):
        a, b = posts[i], posts[(i + 1) % 5]
        line = [tuple(a.lerp(b, k / 4) - Vector((0, .09 * math.sin(k / 4 * PI), 0))) for k in range(5)]
        s.limb(line, .008, .008, 'silkred', 5, 2, 0)
        for k in (1, 2, 3):
            p = Vector(line[k])
            d = (b - a).normalized() * .034
            sheet(s, [([p + d, p - d, p + Vector((0, -.12, 0))], 'silkred' if k % 2 else 'cream')], (p.x, .3, p.z))
    # The sign looks away from the nest.
    with s.place((0, 0, 1.42), (0, 0, 0)):
        for x in (-.26, .26):
            s.limb([(x, -.3, 0), (x, .86, 0)], .03, .026, 'wood2', 8, 2, .1)
        s.box((0, .66, .035), (.8, .42, .045), 'wood', .02)
        s.box((0, .66, .042), (.72, .34, .04), 'lacquer2', .01)
        s.text((0, .57, .066), 'CỒN RÙA', .1, 'letters', wide=.6)
        s.ball((0, .75, .066), .05, 'letters', (1.15, .85, .12), 16)
        s.ball((.072, .76, .066), .02, 'letters', (1, 1, .2), 10)
        for x, y in ((-.045, .715), (.04, .712), (-.035, .795), (.04, .795)):
            s.ball((x, y, .066), .017, 'letters', (1.4, .7, .2), 8)


@model
def c_turtle(s):
    """Just hatched: a paper lantern for a shell. Its flippers are c_flipper; it lies on its belly at -.13."""
    n = 14
    prof = [(.128 * math.sin(u) * (1 + .02 * math.cos(u * 14)), -.045 + .095 * math.cos(u)) for u in (PI * .5 * (1 - i / n) + .0 for i in range(n + 1))]
    with s.place((0, 0, 0), (0, 0, 0)):
        k = len(s.bm.verts)
        s.lathe((0, 0, 0), prof[:-1] + [(0, prof[-1][1])], 'paper', 26)
        # Ribs from the middle to the rim, and a ring half way down, as on a folded lantern.
        for i in range(8):
            a = (i + .5) / 8 * TAU
            s.limb([tuple(out(a, .128 * math.sin(u) + .002, -.043 + .095 * math.cos(u))) for u in (.42, .8, 1.2, 1.55)], .0045, .005, 'leaf', 5, 2, 0)
        s.torus((0, .043, 0), .054, .0048, 'leaf', 'y', 22, 5)
        s.torus((0, -.045, 0), .126, .013, 'cream', 'y', 28, 7)
        s.ball((0, -.055, 0), .118, 'cream', (1, .5, 1), 20)
        s.bm.verts.ensure_lookup_table()
        for v in s.bm.verts[k:]:
            v.co.z *= 1.16
    s.ball((0, -.045, .165), .054, 'celadon', (.96, .92, 1.08), 18)
    s.ball((0, -.055, .13), .038, 'celadon', (1, .9, 1.2), 12)
    for x in (-1, 1):
        s.ball((x * .031, -.028, .2), .0145, 'eye', (.8, 1.2, .8), 10)
        s.ball((x * .034, -.021, .211), .0048, 'white', seg=6)
        s.ball((x * .042, -.054, .192), .012, 'pink', (.7, .6, .8), 8)
    s.ball((0, -.07, -.155), .018, 'celadon', (.7, .6, 1.8), 8)


@model
def c_flipper(s):
    """A front flipper of the left side, hinged at the origin; it reaches out along +x and a little back."""
    s.ball((.05, 0, -.012), .05, 'celadon', (1.25, .22, .62), 16, (0, .28, 0))
    s.ball((.092, -.002, -.03), .034, 'celadon', (1.2, .24, .6), 12, (0, .6, 0))
    for i in range(3):
        s.ball((.035 + i * .024, .0085, -.008 - i * .006), .0085, 'leaf', (1, .4, 1), 7)
