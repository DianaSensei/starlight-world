"""What the beans carry about: crates, pots, baskets, barrels, and the small goods that lie on a counter.
Their sizes are those of packages/sim/src/cargo.ts. Many of them stand together, so none has more than about 1,500 triangles."""
import math
import random

from mathutils import Vector

from fittings import FLAT, around, aim, decal, on, outward, panel, rivet, stripes, wrap
from kit import SURF
from shore import weave

PI, TAU = math.pi, math.tau
CARGO = {}
SURF.update({
    'k_red': ('c9402f', .72, 0, 0, 0), 'k_foam': ('f4f9fb', .78, 0, 0, 0), 'k_foam2': ('dbe9ef', .78, 0, 0, 0), 'k_frost': ('eaf8ff', .5, 0, .1, 0), 'k_pink': ('ff8fb8', .5, 0, 0, 0), 'k_mint': ('8edcb8', .5, 0, 0, 0), 'k_choc': ('7a4a35', .48, 0, 0, 0),
    'k_cone': ('dda257', .6, 0, 0, 0), 'k_cone2': ('b9783a', .62, 0, 0, 0), 'k_rind': ('6db553', .38, 0, 0, 0), 'k_rind2': ('86c766', .38, 0, 0, 0), 'k_stripe': ('28602f', .38, 0, 0, 0), 'k_spot': ('e9dc8d', .42, 0, 0, 0),
    'k_shell': ('f6dfc2', .5, 0, 0, 0), 'k_shell2': ('eac49b', .5, 0, 0, 0), 'k_freckle': ('b98a5c', .55, 0, 0, 0), 'k_steel2': ('9fabb8', .3, .85, 0, 0), 'k_enamel': ('c8322c', .3, 0, 0, 0), 'k_heat': ('ffffff', .3, 0, 0, 1), 'k_cream': ('fff4df', .4, 0, 0, 0),
    'k_heart': ('fff0b8', .5, 0, 1, 0), 'k_ember': ('ff9b3a', .5, 0, .9, 0), 'k_cup': ('f4f8fa', .2, 0, 0, 0), 'k_noodle': ('fbedc4', .5, 0, 0, 0),
})


def model(fn):
    CARGO[fn.__name__] = fn
    return fn


def ngon(s, x, z, r, y, surf, n=6, turn=0.0, kz=1.0):
    """A flat round spot on what looks up."""
    decal(s, [[(x + math.cos(a) * r, y, z + math.sin(a) * r * kz) for a in around(n, turn)]], surf)


def boards(s, at, to, w, h, n, surf='wood', t=.012, gap=.005, seed=0, dark=(.84, 1.1)):
    """A face of `n` boards that lie across it, side by side. No two are of quite the same colour or length."""
    rnd = random.Random(seed)
    k = h / n
    with on(s, at, to):
        for i in range(n):
            s.tone = rnd.uniform(*dark)
            panel(s, (rnd.uniform(-.002, .002), 0, -h / 2 + (i + .5) * k), 'y', w - rnd.uniform(0, .006), k - gap, surf, t, False)
        s.tone = 1


def batten(s, x, z, w, h, y=0.0, t=.012, surf='wood2', nails=True, turn=0.0):
    """A bar nailed over the boards, `w` wide and `h` long, two nails in each end."""
    with s.place((x, y, z), (0, turn, 0)):
        panel(s, (0, 0, 0), 'y', w, h, surf, t, False)
        if nails:
            long_, wide = (h, w) if h > w else (w, h)
            for i in (-1, 1):
                for j in (-1, 1):
                    a, b = i * (long_ / 2 - .024), j * wide * .2
                    ngon(s, b if h > w else a, a if h > w else b, .0055, t + .0008, 'nail', 5, a * 40)


def stencil(s, y, k=1.0, surf='ink'):
    """This way up, and the bean of the town: what a brush leaves behind over a cut card."""
    for x in (-.055, .055):
        decal(s, [[(x + a * k, y, b * k) for a, b in ((-.026, -.008), (0, -.042), (.026, -.008))]], surf)
        decal(s, [[(x + a * k, y, b * k) for a, b in ((-.009, -.004), (.009, -.004), (.009, .03), (-.009, .03))]], surf)
    ngon(s, 0, 0, .03 * k, y, surf, 12, 0, 1.2)


@model
def c_crate(s):
    """A crate of boards with battens, iron corners and a rope on two sides to lift it by."""
    s.box((0, 0, 0), (.374, .374, .374), 'hole', 0)
    for i, to in enumerate(('z', 'x', '-z', '-x', 'y', '-y')):
        n = {'x': (1, 0, 0), '-x': (-1, 0, 0), 'y': (0, 1, 0), '-y': (0, -1, 0), 'z': (0, 0, 1), '-z': (0, 0, -1)}[to]
        at = tuple(c * .186 for c in n)
        boards(s, at, to, .39, .39, 4, seed=i + 3)
        with on(s, tuple(c * .198 for c in n), to):
            if i < 4:
                for x in (-.176, .176):
                    batten(s, x, 0, .046, .398)
            else:
                for x in (-.176, 0, .176):
                    batten(s, x, 0, .046, .398)
            if i in (0, 2):
                for z in (-.176, .176):
                    batten(s, 0, z, .304, .046, nails=False)
                batten(s, 0, 0, .042, .4, -.001, nails=False, turn=-PI / 4 if i else PI / 4)
            if i in (1, 3):
                # A rope through two holes, knotted on the inside.
                for x in (-.07, .07):
                    ngon(s, x, -.045, .017, .0012, 'hole', 8)
                s.limb([(-.07, -.004, -.045), (-.066, .017, -.03), (0, .021, .016), (.066, .017, -.03), (.07, -.004, -.045)], .0095, .0095, 'rope', 5, 3, 0)
                with s.place((0, .0008, .1)):
                    stencil(s, 0)
    for x in (-1, 1):
        for y in (-1, 1):
            for z in (-1, 1):
                for to, n in ((('-x', 'x')[x > 0], (x, 0, 0)), (('-y', 'y')[y > 0], (0, y, 0)), (('-z', 'z')[z > 0], (0, 0, z))):
                    p = [c * .187 for c in (x, y, z)]
                    k = [abs(c) for c in n].index(1)
                    p[k] = n[k] * .2095
                    with on(s, p, to):
                        panel(s, (0, 0, 0), 'y', .046, .046, 'bracket', .0035, False)
                        ngon(s, 0, 0, .006, .0042, 'm_zinc', 5)


def corner(a, w, n=4.5):
    """A square with round corners: how far its edge lies from the middle at the angle `a`."""
    c, d = abs(math.cos(a)), abs(math.sin(a))
    return w / (c ** n + d ** n) ** (1 / n)


@model
def c_pack(s):
    """A basket for a stall with a cloth knotted over it. The cloth has the colour of the goods."""
    wide = lambda v: .168 + .03 * v  # noqa: E731
    ring = lambda a, w, y: Vector((math.cos(a) * corner(a, w), y, math.sin(a) * corner(a, w)))  # noqa: E731
    weave(s, lambda u, v: ring(u * TAU, wide(v), -.2 + v * .27), 28, 6, lambda p: Vector((p.x, 0, p.z)), ('cane', 'weave', 'cane'), .008)
    s.box((0, -.197, 0), (.3, .012, .3), 'cane', 0)
    # Nobody looks through it.
    s.loft([[tuple(ring(a, wide(v) - .006, -.2 + v * .27)) for a in around(20)] for v in (0, 1)], 'weave2', (False, False))
    # Two rails bind the foot and the rim, and staves run up the corners.
    for y, w, t in ((-.195, .171, .011), (.066, .2, .01)):
        s.limb([tuple(ring(a, w, y)) for a in around(20)] + [tuple(ring(0, w, y))], t, t, 'bamboo2', 5, 1, 0)
    for a in around(4, PI / 4):
        s.limb([tuple(ring(a, wide(v) + .006, -.2 + v * .27)) for v in (0, .5, 1)], .009, .009, 'bamboo', 5, 1, 0)
    # The cloth: its corners hang down over the rim, its folds run together under the knot.
    rnd = random.Random(5)
    n = 16 if s.speck else 32
    rows = []
    for w, y, fold, sag in ((.214, .05, .004, .03), (.216, .066, .003, .02), (.207, .1, .003, .004), (.168, .134, .004, 0), (.1, .152, .006, 0), (.04, .158, .006, 0), (.018, .172, .003, 0)):
        row = []
        for i in range(n):
            a = i / n * TAU
            q = corner(a, w, 4.5 if w > .15 else 2.4)
            f = math.sin(a * 9 + 1) * fold + math.sin(a * 5) * fold * .7
            row.append((math.cos(a) * (q + f), y - sag * abs(math.sin(a * 2)) ** 3 + f * (1.2 if w < .19 else .3), math.sin(a) * (q + f)))
        rows.append(row)
    polys = [[rows[j][i], rows[j + 1][i], rows[j + 1][(i + 1) % n], rows[j][(i + 1) % n]] for j in range(1, 6) for i in range(n)]
    s.faces(outward(polys, (0, 0, 0)), 'cloth')
    s.faces(outward([[rows[0][i], rows[1][i], rows[1][(i + 1) % n], rows[0][(i + 1) % n]] for i in range(n)], (0, 0, 0)), 'hem')
    s.ball((0, .182, 0), .026, 'cloth', (1.15, .8, .9), 9)
    s.torus((0, .18, 0), .02, .009, 'hem', 'x', 9, 5, 1, (0, .3, .2))
    for d in (-1, 1):
        # Two ears that stand up and two ends that hang down.
        a = .5 + rnd.uniform(-.2, .2)
        s.limb([(0, .182, 0), (d * .045, .204, .012 * d), (d * .085, .196, .026 * d)], .011, .017, 'cloth', 6, 3, 0)
        s.limb([(0, .18, 0), (d * .02, .178, d * .04), (d * .03, .15, d * .09 * a * 2)], .01, .014, 'cloth', 6, 2, 0)
    with on(s, (.04, -.06, .196), 'z'):
        s.box((0, .003, 0), (.1, .006, .07), 'white', .002, (0, .06, 0))
        ngon(s, -.022, .002, .017, .0066, 'inkred', 10, 0, 1.25)
        for z in (-.012, .004, .018):
            decal(s, [[(x, .0066, z + c) for x, c in ((.006, -.003), (.04, -.003), (.04, .003), (.006, .003))]], 'ink')


@model
def c_heavy(s):
    """Cast iron, and it shows: ribs, rivets, its weight on two sides and an eye to hang it from."""
    s.box((0, 0, 0), (.44, .44, .44), 'm_cast2', .02)
    for to, n in (('z', (0, 0, 1)), ('-z', (0, 0, -1)), ('x', (1, 0, 0)), ('-x', (-1, 0, 0))):
        with on(s, tuple(c * .219 for c in n), to):
            for x in (-.19, .19):
                panel(s, (x, 0, 0), 'y', .058, .448, 'm_cast', .011, False)
            for z in (-.19, .19):
                panel(s, (0, 0, z), 'y', .322, .058, 'm_cast', .0104, False)
            for x in (-.19, .19):
                for z in (-.19, 0, .19):
                    rivet(s, (x, .0105, z), 'y', .0125, 'm_zinc')
            stripes(s, (0, .0004, .128), 'y', .318, .052, 7)
            if n[2]:
                s.text((0, .0012, -.062), '70', .15, 'm_ivory', FLAT, .26)
                s.text((0, .0012, .048), 'KG', .062, 'm_ivory', FLAT, .2)
            else:
                # Two braces cross on the narrow sides.
                for a in (-1, 1):
                    with s.place((0, 0, -.034), (0, a * .92, 0)):
                        panel(s, (0, 0, 0), 'y', .034, .33, 'm_cast', .006 + a * .0006, False)
    with on(s, (0, .219, 0), 'y'):
        for x in (-.19, .19):
            panel(s, (x, 0, 0), 'y', .058, .448, 'm_cast', .011, False)
            panel(s, (0, 0, x), 'y', .322, .058, 'm_cast', .0104, False)
        s.lathe((0, 0, 0), [(.085, 0), (.08, .009), (0, .009)], 'm_cast', 16)
        for a in around(4, PI / 4):
            rivet(s, (math.cos(a) * .062, .0085, math.sin(a) * .062), 'y', .01)
    # The eye lies down, so that crates can be stacked.
    s.torus((0, .222, .03), .042, .0105, 'm_zinc', 'y', 16, 6)
    s.box((0, .228, -.008), (.05, .022, .02), 'm_cast', .005)


@model
def c_pho(s, band='k_heat'):
    """A stock pot on its way to somebody hungry: its lid is clamped down, a cloth hangs on its ear.
    The band turns with the heat: it takes the colour of the copy, see `heatOf` in apps/web/src/view/goods.ts."""
    s.lathe((0, 0, 0), [(0, -.21), (.182, -.21), (.196, -.2), (.201, -.186), (.202, -.09), (.205, -.082), (.205, -.076), (.202, -.068), (.202, .082), (.211, .088), (.213, .096), (.208, .102), (0, .102)], 'steel', 26)
    # The red band says what is in it.
    s.lathe((0, 0, 0), [(.2015, -.052), (.2045, -.05), (.2045, .062), (.2015, .064)], band, 26)
    for y in (-.043, .055):
        s.lathe((0, 0, 0), [(.2042, y - .003), (.2055, y - .002), (.2055, y + .002), (.2042, y + .003)], 'k_cream', 26)
    for a in (0, PI):
        wrap(s, 'PHỞ', .2062, .001, .07, 'k_cream', a, 1.22)
        for d in (-1, 1):
            # A star of anise on both sides of the word.
            b = a + d * .86
            with on(s, (math.sin(b) * .2052, .006, math.cos(b) * .2052), aim(PI / 2 - b)):
                for q in around(8):
                    decal(s, [[(math.cos(q) * .004, .0006, math.sin(q) * .004), (math.cos(q - .3) * .013, .0006, math.sin(q - .3) * .013), (math.cos(q) * .024, .0006, math.sin(q) * .024), (math.cos(q + .3) * .013, .0006, math.sin(q + .3) * .013)]], 'k_cream')
    s.lathe((0, 0, 0), [(.207, .102), (.2085, .112), (.196, .118), (.15, .132), (.146, .137), (.09, .152), (.03, .158), (0, .158)], 'k_steel2', 26)
    s.lathe((0, .156, 0), [(.02, 0), (.012, .012), (.012, .018), (.028, .026), (.03, .036), (.022, .045), (0, .047)], 'black', 12)
    ngon(s, .09, .02, .007, .1533, 'black', 7)
    for d in (-1, 1):
        with on(s, (d * .202, .03, 0), 'x' if d > 0 else '-x'):
            for x in (-.045, .045):
                panel(s, (x, 0, 0), 'y', .034, .05, 'k_steel2', .005, False)
                for z in (-.013, .013):
                    rivet(s, (x, .005, z), 'y', .005)
            s.limb([(-.045, .003, 0), (-.045, .034, 0), (-.03, .046, 0), (.03, .046, 0), (.045, .034, 0), (.045, .003, 0)], .0085, .0085, 'black', 6, 2, 0)
        # Clamps hold the lid.
        with s.place((0, 0, d * .205), (0, 0, 0)):
            s.box((0, .088, d * .008), (.036, .05, .01), 'brass', .003)
            s.box((0, .117, -d * .004), (.03, .008, .032), 'brass', .002)
            s.rod((-.024, .068, d * .014), (.024, .068, d * .014), .006, 'brass', 6)
    # Steam gets out through slots in the lid.
    for a in around(6, .3):
        with s.place((0, 0, 0), (0, a, 0)):
            s.box((0, .1455, .117), (.026, .003, .007), 'black', 0, (.36, 0, 0))
    # A ladle hangs on the other ear.
    s.limb([(-.232, .024, .012), (-.236, .043, .012), (-.252, .049, .012), (-.264, .032, .012), (-.262, -.04, .012), (-.258, -.132, .012)], .0065, .0055, 'k_steel2', 6, 3, 0)
    s.lathe((-.262, -.166, .012), [(0, -.022), (.02, -.02), (.034, -.008), (.038, .012), (.035, .012), (.03, -.004), (0, -.014)], 'k_steel2', 14)
    # Herbs, a lime and chillies for the top, wrapped in a leaf and tied to the knob.
    with s.place((.088, .15, .04), (.1, -.5, -.3)):
        s.box((0, .014, 0), (.1, .026, .052), 'leafdeep', .011)
        for x in (-.02, .018):
            s.box((x, .0145, 0), (.005, .0285, .0545), 'rope', .002)
        rnd = random.Random(5)
        for i in range(7):
            z = (i - 3) * .006
            tip = (.078 + rnd.random() * .022, .02 + rnd.random() * .02, z * 2.1)
            s.limb([(.04, .015, z), (.062, .02, z * 1.4), tip], .003, .0022, 'leaf2' if i % 2 else 'leaf', 5, 2, 0)
            s.ball(tip, .0095, 'leaf' if i % 2 else 'leaf2', (1.3, .35, .8), 6, (0, i, .3))
        s.ball((-.05, .02, .012), .015, 'melon', (1, .94, 1), 10)
        for z in (-.012, .0):
            s.limb([(-.045, .024, z), (-.064, .029, z - .004), (-.079, .024, z - .007)], .0055, .0014, 'chilli', 6, 3, 0)
    # A chequered cloth over one ear.
    for j in range(3):
        for i in range(4):
            x0, x1 = -.03 + i * .015, -.015 + i * .015
            y0, y1 = (.036, .012, -.034, -.082)[j:j + 2]
            o0, o1 = (.058, .066, .068, .07)[j:j + 2]
            f = lambda x, k: math.sin(x * 160 + 1) * .004 * k  # noqa: E731
            q = [(.202 + o0 + f(x0, j), .03 + y0, x0), (.202 + o1 + f(x0, j + 1), .03 + y1, x0), (.202 + o1 + f(x1, j + 1), .03 + y1, x1), (.202 + o0 + f(x1, j), .03 + y0, x1)]
            s.faces([q, [(a - .003, b, c) for a, b, c in q[::-1]]], 'silkred' if (i + j) % 2 else 'linen')
    s.faces([[(.248, .068, -.03), (.26, .066, -.03), (.26, .066, .03), (.248, .068, .03)][::-1]], 'linen')


def scoop(s, x, z, r, y, surf):
    """A ball of ice cream on a sign, half sunk into it."""
    with s.place((x, y, z)):
        s.lathe((0, 0, 0), [(r, 0), (r * .92, r * .3), (r * .55, r * .52), (0, r * .6)], surf, 12)


@model
def c_cream(s):
    """The box of the ice cream seller: foam, and a strap over the lid.
    The strap turns with the heat like the band of the pot. Frost and what melts are laid over it, see `t_creamice`."""
    s.box((0, -.032, 0), (.38, .336, .38), 'k_foam', .03)
    s.box((0, .158, 0), (.4, .076, .4), 'k_pink', .026)
    s.box((0, .123, 0), (.386, .012, .386), 'k_foam2', 0)
    # Three grooves run round the foam.
    for to, n in (('z', (0, 0, 1)), ('-z', (0, 0, -1)), ('x', (1, 0, 0)), ('-x', (-1, 0, 0))):
        with on(s, tuple(c * .19 for c in n) if n[0] else (0, 0, n[2] * .19), to):
            decal(s, [[(-.158, .0006, z - .003), (.158, .0006, z - .003), (.158, .0006, z + .003), (-.158, .0006, z + .003)] for z in (.135, .15)], 'k_foam2')
            if n[2]:
                s.text((.03, .0016, .0), 'KEM', .092, 'k_enamel', FLAT, .165)
                decal(s, [[(-.048, .0016, .058), (.116, .0016, .058), (.116, .0016, .064), (-.048, .0016, .064)]], 'k_mint')
                with s.place((-.113, .0014, .02), (0, .16, 0)):
                    decal(s, [[(-.036, 0, 0), (.036, 0, 0), (0, 0, .1)]], 'k_cone')
                    for k in (.3, .62):
                        for d in (-1, 1):
                            a, b = (d * -.036 * (1 - k * .2), .1 * k * .2), (d * .036 * (1 - k * .9), .1 * k * .9)
                            decal(s, [[(a[0], .0006, a[1] - .002), (b[0], .0006, b[1] - .002), (b[0], .0006, b[1] + .003), (a[0], .0006, a[1] + .003)]], 'k_cone2')
                    scoop(s, -.021, -.012, .025, 0, 'k_mint')
                    scoop(s, .021, -.012, .025, 0, 'k_choc')
                    scoop(s, 0, -.044, .027, 0, 'k_pink')
                    scoop(s, .004, -.072, .009, .004, 'k_enamel')
            else:
                # An ice lolly with a bite taken out of it.
                with s.place((0, .0012, .0), (0, .3 * n[0], 0)):
                    decal(s, [[(-.007, 0, .05), (.007, 0, .05), (.007, 0, .095), (-.007, 0, .095)]], 'k_cone')
                    decal(s, [[(-.034, .0004, .05), (.034, .0004, .05), (.034, .0004, -.02), (.018, .0004, -.028), (.01, .0004, -.046), (-.014, .0004, -.05), (-.03, .0004, -.036), (-.034, .0004, -.02)]], 'k_pink')
                    decal(s, [[(-.034, .0008, -.0), (.034, .0008, .006), (.034, .0008, -.02), (.018, .0008, -.028), (.01, .0008, -.046), (-.014, .0008, -.05), (-.03, .0008, -.036), (-.034, .0008, -.02)]], 'k_choc')
    # The strap goes all the way round and ends in a buckle.
    for z in (-.192, .192):
        s.box((.145, -.03, z), (.04, .335, .006), 'k_heat', 0)
    for z in (-.203, .203):
        s.box((.145, .158, z), (.04, .078, .006), 'k_heat', 0)
    s.box((.145, .198, 0), (.04, .006, .4), 'k_heat', 0)
    s.box((.145, .16, .208), (.056, .03, .007), 'm_zinc', .002)
    s.box((.145, .16, .212), (.03, .012, .005), 'k_enamel', 0)
    s.limb([(-.09, .19, 0), (-.085, .222, 0), (-.05, .23, 0), (.05, .23, 0), (.085, .222, 0), (.09, .19, 0)], .0095, .0095, 'm_ivory', 6, 2, 0)


SIDES = ((0, 0, 1), (1, 0, 0), (0, 0, -1), (-1, 0, 0))


def rim(n, x, y, out):
    """A place on one of the four sides of the box, `x` along it and `out` from its middle."""
    return (n[0] * out + n[2] * x, y, n[2] * out - n[0] * x)


@model
def t_creamice(s):
    """What the cold leaves on the box of ice cream. It hangs from the lower edge of the lid, `y` 0, and is laid flatter and flatter as that gets warm:
    first the rime on the lid sinks away, then the icicles get short."""
    rnd = random.Random(21)
    for n in SIDES:
        tips = []
        for i in range(12):
            x = -.176 + i * .032
            l = rnd.uniform(.03, .062)
            tips.append([rim(n, a, b, .1925) for a, b in ((x - .017, .002), (x - .009, -l * .55), (x, -l), (x + .008, -l * .6), (x + .017, .002))][::1 if n[2] or n[0] else -1])
        s.faces(tips, 'k_frost')
        for i in range(7):
            x = -.168 + i * .056 + rnd.uniform(-.014, .014)
            l, r = rnd.uniform(.05, .125), rnd.uniform(.009, .0135)
            s.lathe(rim(n, x, 0, .196), [(0, -l), (r * .42, -l * .62), (r * .8, -l * .25), (r, .004), (0, .006)], 'k_frost', 8)
        # Rime along the edge of the lid, thickest in the corners.
        for i in range(8):
            x = -.18 + i * .0514
            k = 1 + .5 * abs(x) / .18
            s.ball(rim(n, x, .077, .184 - .008 * (i % 2)), .024 * k * rnd.uniform(.8, 1.15), 'k_frost', (1.25, .42, 1.25), 9)
    for i in range(9):
        a, q = i * 2.4, .035 * math.sqrt(i + .5)
        s.ball((math.cos(a) * q * 1.15 - .05, .0785, math.sin(a) * q * 1.15), .026 * rnd.uniform(.7, 1.2), 'k_frost', (1.4, .24, 1.4), 9)


@model
def t_creamrun(s):
    """Ice cream that has melted and runs down the box from under the lid, `y` 0. It is laid longer and longer the warmer it gets."""
    rnd = random.Random(8)
    for k, n in enumerate(SIDES):
        spots = (-.15, -.088, -.02, .05, .108, .163)
        for i, x in enumerate(spots):
            l, r = rnd.uniform(.09, .285), rnd.uniform(.0125, .0195)
            surf = ('k_pink', 'k_cream', 'k_choc', 'k_mint', 'k_cream', 'k_pink')[(i + k * 2) % 6]
            bend = rnd.uniform(-.008, .008)
            s.limb([rim(n, x, .008, .1905), rim(n, x + bend, -l * .5, .1915), rim(n, x + bend * .4, -l, .1925)], r * 1.15, r * .8, surf, 9, 4, 0)
            s.ball(rim(n, x + bend * .4, -l, .1935), r * 1.12, surf, (1, 1.25, 1), 10)
            # Where two of them meet under the lid.
            s.ball(rim(n, x + .028, -.004, .188), .025, surf, (1.2, .62, .7) if n[2] else (.7, .62, 1.2), 8)


def egg(s, at, rot, surf, r=.05, seg=9):
    s.lathe(at, [(0, -r), (r * .62, -r * .74), (r * .94, -r * .2), (r * .92, r * .2), (r * .66, r * .82), (r * .3, r * 1.18), (0, r * 1.28)], surf, seg, 0, rot)


@model
def c_eggs(s):
    """Eggs in straw, in a basket with a handle. One of them has freckles, one is blue: somebody keeps ducks."""
    look = lambda p: Vector((p.x, .05, p.z))  # noqa: E731
    r = lambda v: .148 + .045 * math.sin(v * 1.5)  # noqa: E731
    weave(s, lambda u, v: Vector((math.cos(u * TAU) * r(v), -.195 + v * .17, math.sin(u * TAU) * r(v))), 26, 5, look, ('cane', 'weave', 'rope'), .008)
    s.lathe((0, 0, 0), [(0, -.2), (.15, -.2), (.153, -.192), (.144, -.186), (.171, -.1), (.186, -.03)], 'weave2', 20)
    # Rope is wound round the rim.
    s.torus((0, -.022, 0), .195, .0125, 'bamboo2', 'y', 26, 6)
    for a in () if s.speck else around(13, .1):
        s.torus((math.cos(a) * .195, -.022, math.sin(a) * .195), .0145, .004, 'rope', 'z', 7, 4, 1, (0, -a, 0))
    s.lathe((0, 0, 0), [(.186, -.04), (.13, -.034), (0, -.03)], 'straw2', 20, .03)
    rnd = random.Random(9)
    cards = []
    for i in range(46):
        a, d = i * 2.4, .175 * math.sqrt((i + .5) / 46)
        p = Vector((math.cos(a) * d, -.03 + rnd.uniform(0, .012), math.sin(a) * d))
        b = a + rnd.uniform(-1.3, 1.3)
        l = rnd.uniform(.04, .085)
        e = p + Vector((math.cos(b) * l, rnd.uniform(.006, .045), math.sin(b) * l))
        w = Vector((-math.sin(b), 0, math.cos(b))) * .003
        q = [p - w, p + w, e]
        cards += [(q, ('straw', 'k_noodle', 'straw')[i % 3]), ([c.copy() for c in q[::-1]], 'straw')]
    s._cards(cards, lambda _: Vector((0, 1, 0)))
    for i, a in enumerate(around(6, .3)):
        egg(s, (math.cos(a) * .105, .004, math.sin(a) * .105), (math.sin(a) * .5, a, -math.cos(a) * .5), ('k_shell', 'k_shell2', 'egg', 'k_shell2', 'celadon', 'k_shell')[i])
    egg(s, (.004, .036, 0), (.12, 0, .16), 'k_shell2', .053, 11)
    for i in range(16):
        # Freckles on the one that lies on top.
        a, u = i * 2.4, rnd.uniform(-.1, .95)
        n = Vector((math.cos(a) * math.cos(u), math.sin(u), math.sin(a) * math.cos(u)))
        p = Vector((.004 + .01 * -math.sin(u), .036, 0)) + Vector((n.x * .0505, n.y * (.0665 if n.y > 0 else .053), n.z * .0505))
        x = n.cross(Vector((.3, 1, .1))).normalized()
        y = x.cross(n)
        k = rnd.uniform(.002, .0042)
        s._cards([([p + n * .0012 + (x * math.cos(b) + y * math.sin(b)) * k for b in around(5)][::-1], 'k_freckle')], lambda _, m=n: m)
    # The handle: two canes bound together.
    for d in (-.012, .012):
        s.limb([(math.cos(a) * .193, -.05 + math.sin(a) * .235, d) for a in (0, .4, .8, 1.2, PI / 2, PI - 1.2, PI - .8, PI - .4, PI)], .0085, .0085, 'bamboo2', 5, 1, 0)
    for a in (PI / 2 - .16, PI / 2, PI / 2 + .16, .3, PI - .3):
        p = (math.cos(a) * .193, -.05 + math.sin(a) * .235, 0)
        s.box(p, (.026, .022, .046), 'rope', .005, (0, 0, a - PI / 2))


@model
def c_melon(s):
    """A water melon with torn stripes, the pale spot where it lay, and a curl of its stalk."""
    n, rows = 8, 15
    rnd = random.Random(21)
    # Each stripe has two edges that wander to and fro on their own way from pole to pole.
    edge = [[(rnd.uniform(-.075, .075) if 0 < j < rows else 0) for j in range(rows + 1)] for _ in range(n * 2)]
    col = []
    for i in range(n):
        a = i / n * TAU
        for k, o in enumerate((0, .27, .455, .6)):
            w = {0: edge[i * 2], 1: edge[i * 2 + 1]}.get(k, [0] * (rows + 1))
            col.append([a + o * TAU / n * 1.28 + w[j] for j in range(rows + 1)])
    m = len(col)

    def at(i, j):
        u = j / rows * PI
        a = col[i % m][j] + (TAU if i >= m else 0)
        r = .2185 + .0016 * math.cos(a * n)
        return (math.sin(u) * math.cos(a) * r, math.cos(u) * r * .97 - .012 * math.exp(-(u / .16) ** 2), math.sin(u) * math.sin(a) * r)
    by = {}
    for j in range(rows):
        for i in range(m):
            x, y, z = at(i, j)
            pale = (Vector((x, y, z)) - Vector((.05, -.21, .06))).length < .1
            surf = 'k_spot' if pale else 'k_stripe' if i % 4 == 0 else ('k_rind', 'k_rind2', 'k_rind')[i % 4 - 1]
            by.setdefault(surf, []).append([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)])
    for surf, polys in by.items():
        s.faces(outward(polys, (0, 0, 0)), surf)
    s.limb([(0, .198, 0), (.004, .216, .002), (.018, .228, .006), (.034, .223, .016), (.032, .21, .026)], .008, .0035, 'bamboo2', 6, 3, 0)
    s.lathe((0, .2, 0), [(.017, 0), (.012, .006), (0, .007)], 'culm', 8)


@model
def c_boom(s):
    """A keg of firecrackers. The fuse on its lid is long enough to think again."""
    r = lambda y: .176 + .024 * (1 - (y / .2) ** 2)  # noqa: E731
    ys = [-.2, -.12, 0, .12, .2]
    s.lathe((0, 0, 0), [(0, -.194)] + [(r(y) - .006, max(-.194, min(.182, y))) for y in ys] + [(0, .182)], 'hole', 16)
    n = 14
    rnd = random.Random(4)
    for i in range(n):
        a0, a1 = (i + .035) / n * TAU, (i + .965) / n * TAU
        am = (a0 + a1) / 2
        p = lambda a, y, o=0.0: (math.cos(a) * (r(y) + o), y, math.sin(a) * (r(y) + o))  # noqa: E731
        s.tone = rnd.uniform(.86, 1.08)
        polys = []
        for lo, hi in zip(ys, ys[1:]):
            polys += [[p(a0, lo), p(a0, hi), p(am, hi, .0025), p(am, lo, .0025)], [p(am, lo, .0025), p(am, hi, .0025), p(a1, hi), p(a1, lo)]]
        polys.append([p(a0, .2), p(a0, .2, -.016), p(a1, .2, -.016), p(a1, .2)])
        s.faces(outward(polys, (0, 0, 0)), 'k_red')
    s.tone = 1
    q = r(.2) - .015
    for i in range(4):
        z0, z1 = -q + i * q / 2 + .0025, -q + (i + 1) * q / 2 - .0025
        half = lambda z: math.sqrt(max(0, q * q - z * z))  # noqa: E731
        zs = [z0, (z0 * 2 + z1) / 3, (z0 + z1 * 2) / 3, z1]
        s.tone = rnd.uniform(.86, 1.08)
        decal(s, [[(-half(z), .1845, z) for z in zs] + [(half(z), .1845, z) for z in zs[::-1]]], 'wood')
    s.tone = 1
    for y in (-.1995, .1995):
        s.lathe((0, 0, 0), [(q - .001, y * .9), (q - .001, y), (q + .0125, y), (q + .0125, y * .9)][::1 if y > 0 else -1], 'hole', 28)
    for y, h in ((-.165, .026), (-.1, .018), (.1, .018), (.165, .026)):
        s.lathe((0, 0, 0), [(r(y - h / 2) - .001, y - h / 2), (r(y - h / 2) + .0075, y - h / 2 + .002), (r(y + h / 2) + .0075, y + h / 2 - .002), (r(y + h / 2) - .001, y + h / 2)], 'brass', 28)
        for a in (.62, 3.9):
            with on(s, (math.cos(a) * (r(y) + .007), y, math.sin(a) * (r(y) + .007)), aim(a)):
                rivet(s, (0, 0, 0), 'y', .006, 'copper')
    # A label with a flame on two sides.
    for a in (PI / 2, -PI / 2):
        with on(s, (math.cos(a) * .203, 0, math.sin(a) * .203), aim(a)):
            decal(s, [[(-.066, .0022, 0), (0, .0032, .066), (.066, .0022, 0), (0, .0032, -.066)]], 'ink')
            decal(s, [[(-.057, .003, 0), (0, .004, .057), (.057, .003, 0), (0, .004, -.057)]], 'm_yellow')
            decal(s, [[(-.022, .0046, .012), (-.012, .0046, .03), (.012, .0046, .03), (.022, .0046, .012), (.014, .0046, -.008), (.004, .0046, -.036), (-.006, .0046, -.012), (-.016, .0046, -.018)]], 'k_enamel')
            decal(s, [[(-.01, .0052, .016), (0, .0052, .027), (.01, .0052, .016), (.002, .0052, -.008)]], 'm_yellow')
    # The fuse comes out of a brass collar and lies in a loop.
    s.lathe((.02, .186, 0), [(.018, 0), (.016, .01), (.009, .013), (0, .013)], 'brass', 9)
    s.limb([(.02, .196, 0), (.022, .222, .004), (.0, .234, .03), (-.045, .212, .05), (-.07, .197, .02), (-.05, .196, -.02), (-.03, .205, -.045)], .0055, .0045, 'cream', 5, 3, 0)
    s.ball((-.028, .207, -.049), .0085, 'k_ember', (1, 1, 1.4), 6)
    # A string of small ones hangs over the hoop.
    for i in range(9):
        a = 1.02 - (.028 if i % 2 else -.028)
        y = .145 - i * .021
        q = r(y) + .017
        c, d = math.cos(a), math.sin(a)
        t = (i % 2 * 2 - 1) * .42
        with s.place((c * q, y, d * q), (0, PI / 2 - a, 0)):
            with s.place((0, 0, 0), (0, 0, t)):
                s.rod((0, -.019, 0), (0, .017, 0), .0078, 'k_enamel', 6)
                s.rod((0, .011, 0), (0, .0175, 0), .0083, 'm_yellow', 6)
    s.limb([(math.cos(1.02) * (r(y) + .012), y, math.sin(1.02) * (r(y) + .012)) for y in (.19, .13, .05, -.03)], .003, .003, 'cream', 4, 1, 0)


@model
def c_core(s):
    """The heart of the great lamp: a drop of light held by two lotus cups in a cage of brass."""
    s.lathe((0, 0, 0), [(0, -.125), (.05, -.118), (.1, -.085), (.128, -.03), (.13, .02), (.11, .07), (.07, .105), (.03, .128), (0, .134)], 'glow', 20)
    # Veins of brighter light.
    for i, a in enumerate(around(6)):
        w = lambda k: a + .16 * math.sin(k * 5 + i)  # noqa: E731, B023
        pts = [(math.cos(w(k)) * q, y, math.sin(w(k)) * q) for k, (q, y) in enumerate(((.06, -.115), (.128, -.04), (.133, .02), (.112, .072), (.05, .121)))]
        s.limb(pts, .0055, .0035, 'k_heart', 5, 2, 0)
    for d in (-1, 1):
        s.lathe((0, 0, 0), [(0, d * .206), (.03, d * .204), (.036, d * .176), (.024, d * .162), (.05, d * .14), (.046, d * .13), (0, d * .13)][::-d], 'brass', 14)
        for a in around(8, .2 * d):
            e = lambda o, r, y: (math.cos(a + o) * r, d * y, math.sin(a + o) * r)  # noqa: E731, B023
            line = [e(-.3, .05, .142), e(-.36, .098, .115), e(0, .146, .062), e(.36, .098, .115), e(.3, .05, .142)]
            s.faces(outward([line], (0, 0, 0)), 'brass')
            s.faces([[tuple(v * .985 for v in p) for p in outward([line], (0, 0, 0))[0]][::-1]], 'copper')
    for ax in 'xyz':
        s.torus((0, 0, 0), .227, .0125, 'brass', ax, 28, 6)
    # A square foot on each side lets it stand; at the twelve crossings sit knobs that keep it from rolling.
    for to, n in (('z', (0, 0, 1)), ('-z', (0, 0, -1)), ('x', (1, 0, 0)), ('-x', (-1, 0, 0)), ('y', (0, 1, 0)), ('-y', (0, -1, 0))):
        with on(s, tuple(c * .222 for c in n), to):
            s.box((0, .009, 0), (.118, .018, .118), 'bracket', .006)
            s.lathe((0, .018, 0), [(.032, 0), (.028, .003), (0, .003)], 'brass', 10)
            for i in (-1, 1):
                for j in (-1, 1):
                    rivet(s, (i * .042, .0175, j * .042), 'y', .007, 'brass')
    b = .227 * math.sqrt(.5)
    for i, j in ((-1, -1), (-1, 1), (1, -1), (1, 1)):
        for p in ((i * b, j * b, 0), (0, i * b, j * b), (j * b, 0, i * b)):
            s.ball(p, .023, 'copper', seg=8)


# ------------------------------------------------------------- on a counter
@model
def g_cup(s):
    """A cup to go: what is in it shows through the side, ice swims on top."""
    s.lathe((0, 0, 0), [(0, .003), (.033, .003), (.035, 0), (.037, .006), (.0475, .098)], 'k_cup', 14)
    s.lathe((0, 0, 0), [(.0385, .012), (.0402, .012), (.0452, .056), (.0435, .056)], 'paint', 14)
    s.torus((0, .099, 0), .0478, .0026, 'k_cup', 'y', 14, 4)
    s.lathe((0, 0, 0), [(.0465, .086), (0, .087)], 'paint', 14)
    for x, z, t in ((-.016, .012, .4), (.018, .008, 1.1), (.002, -.02, .1)):
        s.box((x, .09, z), (.018, .016, .018), 'ice', .002, (t, t * 2, .3))
    s.rod((.008, .03, -.006), (.03, .148, -.012), .0042, 'red', 6)
    s.rod((.03, .147, -.012), (.05, .158, -.017), .0042, 'white', 6)


@model
def g_bowl(s):
    """Noodles in soup: herbs on top, chopsticks across the rim."""
    s.lathe((0, 0, 0), [(0, .004), (.026, .004), (.03, 0), (.033, .01), (.055, .03), (.07, .056), (.0665, .057), (.058, .044)], 'glaze', 16)
    s.lathe((0, 0, 0), [(.0605, .039), (.0655, .047), (.064, .048), (.059, .04)], 'glazeblue', 16)
    s.lathe((0, 0, 0), [(.0645, .0505), (0, .052)], 'paint', 16)
    for i in range(4):
        a = i * 1.7
        s.torus((math.cos(a) * .018, .0535, math.sin(a) * .018), .02 + i * .003, .0032, 'k_noodle', 'y', 9, 4, .8, (.12, a, 0))
    for i in range(3):
        a = i * 2.1 + .4
        s.ball((math.cos(a) * .03, .056, math.sin(a) * .03), .011, ('leaf2', 'k_shell2', 'chilli')[i], (1, .5, .7), 6)
    for d in (-.005, .005):
        s.rod((-.084, .061, .03 + d), (.078, .061, .012 + d * .4), .0028, 'wood2', 5)


@model
def g_ball(s):
    """Rice balls with a belt of seaweed on a leaf."""
    s.faces([[(-.075, .004, 0), (-.04, .004, .058), (.03, .004, .06), (.082, .004, .004), (.034, .004, -.056), (-.036, .004, -.056)]], 'leaf2')
    for x, z, t in ((-.035, .018, .3), (.036, .02, -.4), (0, -.032, 0)):
        with s.place((x, .035, z), (0, t, 0)):
            tri = [(math.sin(a) * .036, math.cos(a) * .036 - .002) for a in around(3)]
            pts = []
            for i in range(3):
                a, b = Vector(tri[i]), Vector(tri[(i + 1) % 3])
                pts += [a.lerp(b, .22), a.lerp(b, .78)]
            s.prism([tuple(p) for p in pts], -.014, .014, 'paint', .005)
            s.box((0, -.016, 0), (.026, .024, .031), 'k_stripe', .002)
    s.ball((.004, .012, .05), .008, 'chilli', seg=6)


@model
def g_bar(s):
    """Three bars, each in a band of paper."""
    for y, t in ((.017, .1), (.05, -.16), (.083, .25)):
        with s.place((0, y, 0), (0, t, 0)):
            s.box((0, 0, 0), (.12, .031, .07), 'paint', .007)
            s.box((0, 0, 0), (.044, .0335, .0725), 'linen', .002)
            with on(s, (0, .0168, 0), 'y'):
                ngon(s, 0, 0, .012, .0006, 'inkred', 8, 0, 1.25)


@model
def g_sack(s):
    """A small sack, open enough to see what it holds."""
    s.lathe((0, 0, 0), [(0, 0), (.044, 0), (.059, .014), (.062, .036), (.054, .064), (.043, .08), (.05, .094), (.045, .098), (.036, .088)], 'thatch', 15, .05)
    s.torus((0, .079, 0), .0445, .0035, 'rope', 'y', 14, 4)
    s.lathe((0, 0, 0), [(.041, .086), (.026, .098), (0, .104)], 'paint', 12, .06)
    s.limb([(.004, .079, .044), (.012, .07, .053), (.016, .052, .061)], .003, .0025, 'rope', 4, 2, 0)
    with s.place((0, .036, .0605), (-.1, 0, 0)):
        with on(s, (0, 0, 0), 'z'):
            s.box((0, .001, 0), (.044, .003, .034), 'linen', 0)
            ngon(s, 0, 0, .011, .0032, 'paint', 8)
