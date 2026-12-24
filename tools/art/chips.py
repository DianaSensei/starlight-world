"""What thinks and feels in a machine: the driver's seat, switches, sensors, and the little boards that weigh one signal against another.
Written like drives.py: +Y is the way a part points, +Z its front, its foot at y -.25. Whatever moves is a model of its own.
Signs in the colours m_l* are lit while the part sends its signal."""
import math

from fittings import FLAT, around, bolt, cable, coil, decal, feet, gauge, gland, knob, label, led, louvre, on, outward, panel, rivet, screw, stripes
from kit import SURF

PI, TAU = math.pi, math.tau
CHIPS = {}
SURF.update({
    'm_lyellow': ('ffcf4a', .4, 0, .7, 0), 'm_lcyan': ('63e2f0', .4, 0, .7, 0), 'm_lred': ('ff5c49', .4, 0, .7, 0), 'm_lpink': ('ff8cc0', .4, 0, .7, 0), 'm_lblue': ('5f9dff', .4, 0, .7, 0), 'm_lgreen': ('74e38c', .4, 0, .7, 0),
    'm_board': ('1f7a58', .42, .05, 0, 0), 'm_board2': ('2b3558', .42, .05, 0, 0), 'm_track': ('58b88c', .4, .1, 0, 0), 'm_gilt': ('f0c04e', .3, .85, 0, 0), 'm_silk': ('eef5ee', .6, 0, 0, 0),
    'm_term': ('3fae6d', .5, 0, 0, 0), 'm_ferrite': ('3a3338', .6, .2, 0, 0), 'm_eyewhite': ('fbfaf4', .2, 0, .1, 0), 'm_pupil': ('0d0d12', .1, 0, 0, 0), 'm_cushion': ('ffffff', .86, 0, 0, 1), 'm_piping': ('8c8c92', .86, 0, 0, 1),
    'm_quick': ('e23b2f', .25, 0, .35, 0),
})


def model(fn):
    CHIPS[fn.__name__.rstrip('_').replace('__', '.')] = fn
    return fn


def track(s, pts, w=.0055, y=-.1865, surf='m_track'):
    """A line of copper on a board, from pad to pad."""
    out = []
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        l = math.hypot(x1 - x0, z1 - z0)
        u, v = (x1 - x0) / l, (z1 - z0) / l
        a, b = -v * w / 2, u * w / 2
        e = w * .2
        out.append([(x0 - u * e + a, y, z0 - v * e + b), (x1 + u * e + a, y, z1 + v * e + b), (x1 + u * e - a, y, z1 + v * e - b), (x0 - u * e - a, y, z0 - v * e - b)])
    decal(s, out, surf)
    for x, z in (pts[0], pts[-1]):
        decal(s, [[(x + math.cos(a) * w * 1.25, y + .0004, z + math.sin(a) * w * 1.25) for a in around(7)]], 'm_gilt')


def small(s, x, z, kind, turn=0, y=-.188):
    """Little things soldered to a board: r resistor, c capacitor, t tin can."""
    with s.place((x, y, z), (0, turn, 0)):
        if kind == 'r':
            s.box((0, .006, 0), (.03, .012, .014), 'm_ivory', .003)
            s.box((0, .0062, 0), (.016, .0125, .0145), 'm_blue', 0)
        elif kind == 'c':
            s.lathe((0, 0, 0), [(.0155, 0), (.0155, .034), (.0135, .038), (0, .038)], 'm_blue', 10)
            s.lathe((0, 0, 0), [(.0125, .0384), (0, .0384)], 'm_silk', 10)
        else:
            s.box((0, .009, 0), (.03, .018, .022), 'm_zinc', .005)


def board(s, surf='m_board', words=None, busy=True, ends=True):
    """A tray of white plastic, the board in it on four screws, and clamps for the wires: in on the left, out on the right."""
    s.prism_y([(-.215, -.17), (-.17, -.215), (.17, -.215), (.215, -.17), (.215, .17), (.17, .215), (-.17, .215), (-.215, .17)][::-1], -.25, -.206, 'm_ivory', .01)
    s.prism_y([(-.19, -.16), (-.16, -.19), (.16, -.19), (.19, -.16), (.19, .16), (.16, .19), (-.16, .19), (-.19, .16)][::-1], -.21, -.187, surf, .003)
    for x in (-.155, .155):
        for z in (-.155, .155):
            screw(s, (x, -.187, z), 'y', .015, 'm_gilt')
    if ends:
        for x in (-1, 1):
            s.box((x * .182, -.164, 0), (.044, .05, .15), 'm_term', .005)
            for z in (-.048, 0, .048):
                screw(s, (x * .18, -.139, z), 'y', .013)
                s.box((x * .204, -.17, z), (.002, .022, .026), 'm_hollow', 0)
    if busy:
        for i, (x, z, k, t) in enumerate(((-.1, -.165, 'r', 0), (-.05, -.165, 'r', 0), (.085, -.163, 'c', 0), (.04, -.165, 't', 0), (-.105, .166, 'c', 0))):
            small(s, x, z, k, t)
        for a in ((-.155, -.048), (-.155, 0), (-.155, .048)):
            track(s, [a, (-.135, a[1]), (-.12, a[1] * .8), (-.1, a[1] * .8)])
            track(s, [(-a[0], a[1]), (.135, a[1]), (.12, a[1] * .8), (.1, a[1] * .8)])
        track(s, [(-.1, -.15), (-.1, -.135), (-.07, -.12)])
        track(s, [(.085, -.14), (.085, -.13), (.07, -.12)])
    if words:
        s.text((.035 if busy else 0, -.1866, .168), words, .036, 'm_silk', FLAT, .2)


def dip(s, w=.23, d=.21, legs=5):
    """A chip on its legs, a notch at one end."""
    s.box((0, -.135, 0), (w, .062, d), 'chip', .009)
    k = d / legs
    for x in (-1, 1):
        for i in range(legs):
            z = (i - (legs - 1) / 2) * k
            with s.place((0, 0, z)):
                pts = [(w / 2 - .004, -.137), (w / 2 + .02, -.137), (w / 2 + .024, -.187), (w / 2 + .012, -.187), (w / 2 + .01, -.147), (w / 2 - .004, -.147)]
                s.prism([(x * a, b) for a, b in pts][::x], -.007, .007, 'm_zinc', 0)
    decal(s, [[(math.cos(a) * .022, -.1036, -d / 2 + .004 + math.sin(a) * .022) for a in [i / 6 * PI for i in range(7)]]], 'm_cast2')


def sign(s, pts, surf, y=-.104, t=.016):
    s.prism_y(pts, y, y + t, surf, .004)


def curve(cx, cz, r, a0, a1, n):
    return [(cx + math.cos(a0 + (a1 - a0) * i / n) * r, cz + math.sin(a0 + (a1 - a0) * i / n) * r) for i in range(n + 1)]


@model
def and_(s):
    board(s, words='VÀ')
    dip(s)
    sign(s, ([(-.072, -.07), (.0, -.07)] + curve(0, 0, .07, -PI / 2, PI / 2, 8) + [(-.072, .07)])[::-1], 'm_lyellow')
    for z in (-.036, .036):
        s.box((-.088, -.098, z), (.032, .012, .014), 'm_lyellow', .003)
    s.box((.086, -.098, 0), (.032, .012, .014), 'm_lyellow', .003)


@model
def or_(s):
    board(s, words='HOẶC')
    dip(s)
    sign(s, ([(-.078, -.07), (-.02, -.07), (.025, -.055), (.058, -.028), (.08, 0), (.058, .028), (.025, .055), (-.02, .07), (-.078, .07), (-.062, .036), (-.056, 0), (-.062, -.036)])[::-1], 'm_lcyan')
    for z in (-.036, .036):
        s.box((-.085, -.098, z), (.034, .012, .014), 'm_lcyan', .003)
    s.box((.092, -.098, 0), (.024, .012, .014), 'm_lcyan', .003)


@model
def not_(s):
    board(s, words='KHÔNG')
    dip(s)
    sign(s, [(-.07, -.072), (.046, 0), (-.07, .072)][::-1], 'm_lred')
    s.torus((.064, -.094, 0), .0135, .006, 'm_lred', 'y', 14, 6)
    s.box((-.085, -.098, 0), (.03, .012, .014), 'm_lred', .003)


@model
def memory(s):
    """Little rings of iron threaded on copper wire keep what was. The flap in front shows which: 0 or 1."""
    board(s, 'm_board2', 'NHỚ')
    s.box((0, -.17, -.02), (.25, .03, .22), 'm_black', .006)
    n = 4
    for i in range(n):
        x = -.084 + i * .056
        s.rod((x, -.136, -.122), (x, -.136, .082), .0035, 'm_wire', 5)
        if i < 3:
            s.rod((-.118, -.128, -.098 + i * .056), (.118, -.128, -.098 + i * .056), .0035, 'm_wire', 5)
        for j in range(3):
            s.torus((x, -.133, -.098 + j * .056), .017, .006, 'm_ferrite', 'z' if (i + j) % 2 else 'x', 10, 5, 1, (0, PI / 4, 0))
    for x in (-.118, .118):
        for z in (-.12, .08):
            s.box((x, -.14, z), (.02, .05, .02), 'm_ivory', .004)
    for x in (-.052, .052):
        s.box((x, -.13, .115), (.012, .11, .03), 'm_cast', .004)
    led(s, (.125, -.187, .13), 'y', 'm_lblue', .014)


@model
def memory__flap(s):
    """Turns about its axle, the origin: one side shows 0, the other 1."""
    s.rod((-.056, 0, 0), (.056, 0, 0), .005, 'm_zinc', 6)
    s.box((0, 0, 0), (.088, .012, .1), 'm_black', .004)
    s.text((0, .0064, 0), '0', .062, 'm_ivory', FLAT)
    s.text((0, -.0064, 0), '1', .062, 'm_lblue', (PI / 2, 0, 0))


@model
def timer(s):
    """An hourglass on an axle between two posts."""
    board(s, words='HẸN GIỜ', busy=False)
    track(s, [(-.155, 0), (-.12, 0), (-.105, .02)])
    track(s, [(.155, 0), (.12, 0), (.105, -.02)])
    for x in (-1, 1):
        s.prism([(x * a, b) for a, b in ((.128, -.187), (.16, -.187), (.156, -.1), (.15, .05), (.143, .066), (.13, .05))][::x], -.02, .02, 'wood2', .005)
        s.cyl((x * .143, .022, 0), .02, .03, 'brass', 'x', 12, .004)
    led(s, (0, -.187, -.15), 'y', 'm_lyellow', .014)


@model
def timer__glass(s):
    """Turned upside down whenever its signal changes. The axle runs through the origin."""
    s.lathe((0, 0, 0), [(.07, -.15), (.076, -.12), (.072, -.075), (.04, -.03), (.012, 0), (.04, .03), (.072, .075), (.076, .12), (.07, .15)], 'glass', 18)
    for y in (-1, 1):
        s.lathe((0, 0, 0), [(0, y * .15), (.092, y * .15), (.098, y * .157), (.098, y * .17), (.09, y * .178), (0, y * .178)], 'brass', 20)
        s.lathe((0, 0, 0), [(.06, y * .1785), (.05, y * .184), (0, y * .185)], 'wood2', 14)
    for a in around(3, .4):
        c, d = math.cos(a) * .088, math.sin(a) * .088
        s.rod((c, -.155, d), (c, .155, d), .007, 'wood', 7)
        s.ball((c, 0, d), .012, 'wood', seg=7)
    # The sand that has run through, and what is left above.
    s.lathe((0, 0, 0), [(.0708, -.149), (.0768, -.12), (.0728, -.075), (.05, -.066), (.0, -.045)], 'm_yellow', 18)
    s.lathe((0, 0, 0), [(.0128, 0), (.0408, .03), (.0568, .0525), (.03, .046), (0, .042)], 'm_yellow', 18)
    s.rod((0, -.05, 0), (0, .01, 0), .003, 'm_yellow', 5)
    s.rod((-.13, 0, 0), (-.094, 0, 0), .009, 'brass', 8)
    s.rod((.094, 0, 0), (.13, 0, 0), .009, 'brass', 8)
    s.torus((0, 0, 0), .094, .0055, 'brass', 'y', 20, 5)


@model
def pulse(s):
    """A metronome."""
    board(s, words='NHỊP', busy=False)
    track(s, [(.155, 0), (.12, 0), (.11, .02)])
    y0, y1 = -.187, .13
    pt = lambda x, y, z: (x * (1 - .52 * (y - y0) / (y1 - y0)), y, z * (1 - .5 * (y - y0) / (y1 - y0)))  # noqa: E731
    a, b = .105, .085
    ring = lambda y: [pt(-a, y, b), pt(a, y, b), pt(a, y, -b), pt(-a, y, -b)]  # noqa: E731
    lo, hi = ring(y0), ring(y1)
    s.faces(outward([[lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]] for i in (1, 2, 3)] + [hi], (0, 0, 0)), 'wood')
    # The front stands open and shows the scale.
    f = lambda x, y, d=0.: (pt(x, y, b)[0], y, pt(x, y, b)[2] - d)  # noqa: E731
    s.faces(outward([[f(-.03, y0 + .03, .012), f(.03, y0 + .03, .012), f(.045, y1 - .03, .012), f(-.045, y1 - .03, .012)]], (0, 0, 0)), 'm_dial')
    s.faces(outward([[f(-a, y0), f(a, y0), f(a, y0 + .035), f(-a, y0 + .035)], [f(-a, y0 + .035), f(-.05, y0 + .035), f(-.062, y1 - .02), f(-a, y1)], [f(.05, y0 + .035), f(a, y0 + .035), f(a, y1), f(.062, y1 - .02)], [f(-a, y1), f(-.062, y1 - .02), f(.062, y1 - .02), f(a, y1)]], (0, 0, 0)), 'wood2')
    for i in range(7):
        y = y0 + .07 + i * .03
        w = .016 if i % 2 else .028
        s.faces(outward([[f(-w, y, .0115), f(w, y, .0115), f(w, y + .004, .0115), f(-w, y + .004, .0115)]], (0, 0, 0)), 'ink')
    s.lathe((0, y1, 0), [(.052, -.001), (.058, .004), (.05, .016), (.018, .022), (.012, .03), (.016, .04), (0, .046)], 'brass', 14)
    for x in (-1, 1):
        for z in (-1, 1):
            s.ball((x * .1, -.187, z * .082), .013, 'brass', seg=8)
    led(s, (.13, -.187, .14), 'y', 'm_lpink', .014)


@model
def pulse__arm(s):
    """Swings to and fro on its pin, the origin."""
    s.box((0, .11, 0), (.007, .25, .003), 'm_zinc', 0)
    s.prism([(-.018, .125), (.018, .125), (.013, .165), (-.013, .165)], -.007, .009, 'm_red', .003)
    s.cyl((0, 0, .002), .01, .01, 'brass', 'z', 10, .002)


@model
def lever(s):
    s.prism_y([(-.2, -.15), (-.15, -.2), (.15, -.2), (.2, -.15), (.2, .15), (.15, .2), (-.15, .2), (-.2, .15)][::-1], -.25, -.218, 'm_cast2', .008)
    for x in (-.15, .15):
        for z in (-.15, .15):
            bolt(s, (x, -.218, z), 'y', .015)
    # A box with a round back, slit open for the arm.
    prof = [(-.15, -.218), (.15, -.218)] + [(math.cos(a) * .135, -.15 + math.sin(a) * .1) for a in [i / 8 * PI for i in range(9)]]
    for x in (-.062, .062):
        with s.place((x, 0, 0), (0, -PI / 2, 0)):
            s.prism(prof, -.04, .04, 'm_enamel', .008)
    s.box((0, -.165, 0), (.05, .1, .25), 'm_hollow', 0)
    s.cyl((0, -.11, 0), .028, .23, 'm_zinc', 'x', 14, .005)
    for x in (-.107, .107):
        s.cyl((x, -.11, 0), .042, .014, 'm_cast2', 'x', 16, .004)
    # ON lies in front, OFF behind.
    for x in (-.062,):
        s.text((x, -.0848, .1055), 'BẬT', .028, 'ink', (-PI / 2 + .73, 0, 0))
        s.text((x, -.0848, -.1055), 'TẮT', .028, 'ink', (-PI / 2 - .73, 0, 0))
    led(s, (.062, -.058, .045), (.42, 0, 0), 'm_lgreen', .013)
    gland(s, (0, -.2, -.152), '-z', .012)
    cable(s, [(0, -.2, -.17), (0, -.205, -.2), (.0, -.23, -.22), (0, -.245, -.245)], .01)


@model
def lever__arm(s):
    s.lathe((0, 0, 0), [(.013, -.01), (.0125, .19), (.01, .2)], 'm_chrome', 12)
    s.lathe((0, 0, 0), [(.02, .135), (.022, .14), (.02, .15), (.014, .155)], 'm_zinc', 12)
    s.lathe((0, 0, 0), [(.012, .192), (.03, .2), (.046, .22), (.05, .245), (.044, .272), (.026, .29), (0, .296)], 'm_red', 18)


@model
def plate(s):
    # A weighing platform: a tray, four springs, and the dial in front.
    s.box((0, -.225, 0), (.49, .05, .49), 'm_cast2', .014)
    s.box((0, -.196, 0), (.44, .012, .44), 'm_cast', .003)
    for x in (-.17, .17):
        for z in (-.17, .17):
            coil(s, (x, -.19, z), 'y', .024, .05, 4, 'm_zinc', 10)
    s.box((0, -.176, .222), (.2, .07, .05), 'm_enamel', .012)
    s.box((-.03, -.172, .2485), (.11, .042, .004), 'm_hollow', .001)
    s.text((-.03, -.172, .251), 'KG', .026, 'm_lcyan')
    led(s, (.066, -.172, .247), 'z', 'm_lgreen', .012)
    stripes(s, (0, -.212, .2455), 'z', .4, .018, 12)


@model
def plate__top(s):
    """Sinks under what stands on it."""
    s.prism_y([(-.24, -.2), (-.2, -.24), (.2, -.24), (.24, -.2), (.24, .2), (.2, .24), (-.2, .24), (-.24, .2)][::-1], -.146, -.116, 'm_enamel', .008)
    s.box((0, -.114, 0), (.37, .012, .37), 'm_tyre', .004)
    for i in range(7):
        s.box((0, -.1065, -.15 + i * .05), (.34, .005, .02), 'm_lug', .002)
    for x in (-.21, .21):
        for z in (-.13, .13):
            screw(s, (x, -.116, z), 'y', .011)


@model
def eye(s):
    """An eye on a neck. Its lids are models of their own: it dozes until something comes near."""
    board(s, 'm_board2', busy=False)
    for z in (-.12, .12):
        track(s, [(-.155, z * .4), (-.13, z * .4), (-.09, z)])
        track(s, [(.155, z * .4), (.13, z * .4), (.09, z)])
    s.lathe((0, 0, 0), [(.12, -.187), (.124, -.17), (.106, -.156), (.076, -.142), (.07, -.115), (.082, -.1)], 'm_cast', 24)
    for a in around(8):
        bolt(s, (math.cos(a) * .106, -.158, math.sin(a) * .106), 'y', .008, 'm_zinc', False)
    s.lathe((0, 0, 0), [(.082, -.112), (.128, -.086), (.15, -.044), (.155, .0), (.148, .012), (.14, .006)], 'm_enamel', 28)
    # Ball, iris with its rays, pupil, and a spark of light.
    s.lathe((0, 0, 0), [(.14, -.01), (.134, .038), (.114, .078), (.085, .106), (.07, .116)], 'm_eyewhite', 28)
    s.lathe((0, 0, 0), [(.071, .1155), (.066, .121), (.03, .126)], 'm_lcyan', 24)
    for a in around(12):
        c, d = math.cos(a), math.sin(a)
        decal(s, [[(c * .066, .1218, d * .066), (c * .036 - d * .004, .1262, d * .036 + c * .004), (c * .036 + d * .004, .1262, d * .036 - c * .004)]], 'm_blue')
    s.lathe((0, 0, 0), [(.034, .1255), (.028, .13), (0, .132)], 'm_pupil', 18)
    s.ball((-.02, .13, -.022), .0095, 'glint', (1, .4, 1), 8)


@model
def eye__lid(s):
    """Half a shell round the eye. It opens about the X axis: shut, its edge lies in the middle."""
    r = .147
    rows = []
    n, m = 5, 12
    for j in range(n + 1):
        t = j / n * 1.42
        # From the rim in the middle down to the side, front first.
        rows.append([(math.cos(b) * r, math.cos(t) * math.sin(b) * r, -math.sin(t) * math.sin(b) * r) for b in [PI * (i + .0) / m for i in range(m + 1)]])
    s.loft(rows, 'm_enamel', closed=False)
    inner = [[(x * .965, y * .965, z * .965) for x, y, z in rows[0]], rows[0]]
    s.loft(inner, 'm_seam', closed=False)
    # A rounded rim keeps out the dust.
    s.limb([(x * 1.01, y * 1.01, z + .002) for x, y, z in rows[0]], .0055, .0055, 'm_cast2', 5, 1, 0)
    for x in (-r, r):
        s.cyl((x, 0, 0), .016, .014, 'm_zinc', 'x', 10, .003)


@model
def altimeter(s):
    board(s, words=None, busy=False)
    # A drum that leans forward, its dial like those in old aeroplanes.
    with s.place((0, -.035, 0), (.42, 0, 0)):
        s.lathe((0, 0, 0), [(.12, -.13), (.15, -.09), (.158, -.03), (.158, .035), (.15, .05)], 'm_enamel', 30)
        s.lathe((0, 0, 0), [(.158, .012), (.168, .018), (.17, .05), (.16, .062), (.146, .064), (.14, .05), (.138, .034), (0, .034)], 'brass', 30)
        s.lathe((0, 0, 0), [(.1385, .0345), (0, .0345)], 'm_board2', 30)
        for i in range(26):
            a = way(i / 25)
            l = .024 if i % 5 == 0 else .012
            u, v = math.cos(a), -math.sin(a)
            p = lambda d, w: (u * d - v * w, .0352, v * d + u * w)  # noqa: B023, E731
            w = .0028 if i % 5 == 0 else .0016
            decal(s, [[p(.132, -w), p(.132, w), p(.132 - l, w), p(.132 - l, -w)]], 'm_silk')
        for i in range(6):
            a = way(i / 5)
            s.text((math.cos(a) * .088, .0352, -math.sin(a) * .088), str(i * 10), .024, 'm_silk', FLAT)
        s.text((0, .0352, .075), 'MÉT', .018, 'm_lcyan', FLAT)
        for a in around(4, PI / 4):
            screw(s, (math.cos(a) * .158, .06, math.sin(a) * .158), 'y', .008)
    s.prism_y([(-.09, -.09), (.09, -.09), (.09, .09), (-.09, .09)][::-1], -.19, -.13, 'm_cast', .012)
    # Little tubes that take in the air.
    for x in (-.05, .05):
        s.limb([(x, -.13, -.09), (x, -.1, -.15), (x, -.06, -.165)], .008, .008, 'copper', 7, 3, 0)


def way(u):
    """Angle on a dial, 0..1 clockwise from the lower left to the lower right."""
    return PI * (1.25 - 1.5 * u)


@model
def altimeter__hand(s):
    """Lies on the dial and points up at the angle nought; the origin is its axle."""
    decal(s, [[(-.005, .006, .02), (.005, .006, .02), (.0065, .006, -.05), (0, .006, -.118), (-.0065, .006, -.05)]], 'm_yellow')
    s.lathe((0, 0, 0), [(.013, .0), (.013, .01), (.008, .014), (0, .015)], 'm_black', 12)


@model
def altimeter__mark(s):
    """The height it was set to."""
    decal(s, [[(-.011, .004, -.134), (0, .004, -.108), (.011, .004, -.134)]], 'm_quick')


@model
def thermo(s):
    board(s, busy=False)
    track(s, [(-.155, 0), (-.13, 0), (-.1, .03)])
    track(s, [(.155, 0), (.13, 0), (.1, .03)])
    # A board of enamel like those on the porch, leaning back a little.
    s.prism([(-.07, -.187), (.07, -.187), (.07, .19), (.045, .222), (-.045, .222), (-.07, .19)], -.03, .0, 'wood2', .006)
    s.prism([(-.058, -.16), (.058, -.16), (.058, .182), (.038, .208), (-.038, .208), (-.058, .182)], -.001, .006, 'm_dial', .002)
    for i in range(13):
        y = -.08 + i * .02
        w = .022 if i % 3 == 0 else .013
        s.box((-.022 - w / 2, y, .0064), (w, .0026, .001), 'ink', 0)
        s.box((.022 + w / 2, y, .0064), (w, .0026, .001), 'ink', 0)
    for i, words in enumerate(('-20', '10', '40', '70', '100')):
        s.text((-.045 if False else -.044, -.08 + i * .06 + .0088, .0066), words, .0125, 'ink')
    s.text((.0, .184, .0066), '°C', .022, 'm_red')
    # The tube with its bulb.
    s.lathe((0, -.115, .012), [(0, -.022), (.014, -.017), (.02, 0), (.014, .017), (.006, .022)], 'm_quick', 14)
    s.rod((0, -.1, .012), (0, .168, .012), .0072, 'glass', 8)
    s.ball((0, .168, .012), .0072, 'glass', seg=8)
    for y in (-.06, .15):
        s.box((0, y, .012), (.03, .008, .016), 'm_zinc', .002)
    for x in (-.05, .05):
        screw(s, (x, -.145, .006), 'z', .008)
    s.box((0, -.17, .03), (.16, .035, .06), 'm_enamel', .01)
    led(s, (0, -.1525, .035), 'y', 'm_lred', .012)


@model
def thermo__column(s):
    """The red in the tube, one metre tall; drawn as tall as it is warm. Its foot is the origin."""
    s.rod((0, 0, 0), (0, 1, 0), .0078, 'm_quick', 8)


@model
def thermo__mark(s):
    """The warmth it was set to."""
    s.prism([(.012, 0), (.03, -.009), (.052, -.009), (.052, .009), (.03, .009)], .006, .0095, 'm_red', .001)


@model
def lightsensor(s):
    board(s, words=None)
    # A cell that drinks light under a dome, and a ring with sun and moon.
    s.lathe((0, 0, 0), [(.136, -.187), (.138, -.17), (.126, -.158), (.112, -.156)], 'm_enamel', 28)
    s.lathe((0, 0, 0), [(.112, -.157), (0, -.157)], 'm_black', 24)
    s.lathe((0, 0, 0), [(.074, -.157), (.074, -.148), (.07, -.145), (0, -.145)], 'm_ivory', 20)
    pts = []
    for i in range(7):
        # The snaking track of a light-dependent resistor.
        z = -.045 + i * .015
        w = math.sqrt(max(0, .06 ** 2 - z * z))
        pts += [(-w if i % 2 else w, z), (w if i % 2 else -w, z)]
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        s.box(((x0 + x1) / 2, -.1445, (z0 + z1) / 2), (abs(x1 - x0) + .005, .002, abs(z1 - z0) + .005), 'm_lyellow', 0)
    for i, a in enumerate(around(8, PI / 8)):
        s.box((math.cos(a) * .124, -.1575, math.sin(a) * .124), (.012, .003, .008), 'm_yellow' if math.sin(a) < 0 else 'm_blue', 0, (0, -a, 0))
    s.torus((0, -.153, 0), .106, .007, 'm_zinc', 'y', 24, 6)
    # Ribs of the dome: the glass itself is only a glint.
    s.lathe((0, 0, 0), [(.026, -.052), (.022, -.044), (0, -.041)], 'm_zinc', 12)
    for a in around(6):
        c, d = math.cos(a), math.sin(a)
        s.limb([(c * r, y, d * r) for r, y in ((.103, -.152), (.1, -.118), (.082, -.082), (.052, -.058), (.024, -.05))], .0045, .0045, 'm_zinc', 5, 2, 0)
    led(s, (.088, -.187, .163), 'y', 'm_lyellow', .013)


@model
def radio(s):
    board(s, busy=False)
    # A field radio: rounded like a tin of biscuits, with its grille, dial and aerial.
    s.box((0, -.07, -.01), (.31, .24, .17), 'm_enamel', .035)
    s.box((0, -.07, -.01), (.318, .012, .178), 'm_cast2', .003)
    s.lathe((-.07, -.075, .0755), [(.066, 0), (.066, .006), (.058, .01), (.054, .004), (0, .004)], 'm_cast2', 20, 0, (PI / 2, 0, 0))
    for r in (.014, .028, .042):
        s.torus((-.07, -.075, .081), r, .0035, 'm_zinc', 'z', 16, 4)
    s.box((.075, -.03, .0765), (.11, .06, .008), 'm_dial', .003)
    for i in range(7):
        s.box((.035 + i * .0135, -.026 if i % 2 else -.022, .081), (.002, .014 if i % 2 else .022, .001), 'ink', 0)
    s.box((.062, -.03, .0815), (.003, .05, .001), 'm_red', 0)
    for x in (.045, .105):
        knob(s, (x, -.115, .075), 'z', .019, turn=x * 9)
    led(s, (.075, -.165, .072), 'z', 'm_lred', .009)
    # Handle, and an aerial in three lengths.
    s.limb([(-.12, .048, -.01), (-.115, .085, -.01), (-.08, .1, -.01), (.02, .1, -.01), (.055, .085, -.01), (.06, .048, -.01)], .009, .009, 'm_black', 7, 3, 0)
    s.cyl((.118, .06, -.04), .015, .03, 'm_black', 'y', 12, .003)
    a, b = (.118, .07, -.04), (.17, .325, -.06)
    at = lambda t: tuple(p + (q - p) * t for p, q in zip(a, b))  # noqa: E731
    for i, r in enumerate((.0085, .0062, .0042)):
        s.rod(at(i / 3), at((i + 1) / 3 + .01), r, 'm_chrome', 7)
    s.ball(b, .012, 'm_lred', seg=10)
    s.rod((.15, -.05, -.01), (.162, -.05, -.01), .02, 'm_zinc', 12)


@model
def gyro(s):
    board(s, 'm_board2', busy=False)
    for x in (-1, 1):
        # A fork holds the outer ring.
        s.prism([(x * a, b) for a, b in ((.15, -.187), (.19, -.187), (.196, -.06), (.194, .02), (.182, .036), (.172, .02), (.168, -.06))][::x], -.018, .018, 'm_enamel', .005)
        s.cyl((x * .184, .01, 0), .014, .036, 'm_zinc', 'x', 10, .003)
    s.torus((0, .01, 0), .168, .0095, 'brass', 'z', 36, 8)
    s.torus((0, .01, 0), .147, .0085, 'm_chrome', 'x', 34, 8)
    for z in (-1, 1):
        s.cyl((0, .01 + z * .158, 0), .008, .03, 'm_zinc', 'y', 8, .002)
    for i in range(12):
        a = i / 12 * TAU
        s.box((math.cos(a) * .168, .01 + math.sin(a) * .168, .0095), (.012 if i % 3 == 0 else .007, .002, .002), 'ink', 0, (0, 0, a))
    led(s, (0, -.187, .15), 'y', 'm_lgreen', .013)


@model
def gyro__spin(s):
    s.lathe((0, 0, 0), [(.0, -.012), (.05, -.012), (.056, -.02), (.106, -.022), (.112, -.014), (.112, .014), (.106, .022), (.056, .02), (.05, .012), (0, .012)], 'copper', 32)
    for a in around(6):
        # Holes and one white mark show that it turns.
        c, d = math.cos(a), math.sin(a)
        decal(s, [[(c * .033 + math.cos(b) * .009, .0126, d * .033 + math.sin(b) * .009) for b in around(8)]], 'm_hollow')
    s.box((.081, .0212, 0), (.045, .001, .012), 'm_ivory', 0)
    s.lathe((0, 0, 0), [(0, -.146), (.006, -.14), (.009, -.03), (.02, -.012)], 'm_chrome', 10)
    s.lathe((0, 0, 0), [(.02, .012), (.009, .03), (.006, .14), (0, .146)], 'm_chrome', 10)


@model
def autopilot(s):
    """A small steersman of tin, both hands on the wheel."""
    board(s, words='TỰ LÁI', busy=False)
    s.lathe((0, 0, 0), [(.1, -.187), (.104, -.17), (.088, -.15), (.066, -.13), (.062, -.11), (.07, -.1)], 'm_cast', 20)
    for x in (-1, 1):
        s.limb([(x * .07, -.125, .02), (x * .13, -.12, .06), (x * .1, -.1, .125), (x * .062, -.098, .148)], .012, .01, 'm_zinc', 7, 3, 0)
        s.ball((x * .062, -.098, .15), .019, 'm_ivory', seg=8)
    s.rod((0, -.14, .07), (0, -.105, .145), .009, 'm_cast2', 7)
    s.torus((0, -.1, .152), .062, .0085, 'm_black', 'y', 20, 6, 1, (.55, 0, 0))
    s.rod((-.055, -.1, .152), (.055, -.1, .152), .006, 'm_black', 6)


@model
def autopilot__head(s):
    """Looks about; the origin is its neck."""
    s.lathe((0, 0, 0), [(.052, -.012), (.06, .0), (.054, .012)], 'm_zinc', 16)
    s.box((0, .098, 0), (.22, .18, .18), 'm_enamel', .044)
    s.box((0, .1, .083), (.176, .1, .02), 'm_black', .016)
    for x in (-.04, .04):
        s.ball((x, .106, .094), .019, 'cyan', (1, 1.25, .4), 12)
    s.limb([(-.02, .076, .0935), (0, .07, .0945), (.02, .076, .0935)], .003, .003, 'cyan', 5, 2, 0)
    for x in (-1, 1):
        s.cyl((x * .115, .1, 0), .032, .02, 'm_zinc', 'x', 14, .005)
        s.cyl((x * .128, .1, 0), .014, .012, 'm_red', 'x', 10, .003)
        for z in (-.05, .05):
            rivet(s, (x * .11, .16, z), 'x' if x > 0 else '-x', .007)
    # A cap with a peak, for it is the captain.
    s.lathe((0, 0, 0), [(.096, .182), (.1, .186), (.1, .2), (.112, .216), (.108, .228), (.06, .24), (0, .243)], 'm_ivory', 22)
    s.lathe((0, 0, 0), [(.1012, .185), (.1012, .201)], 'm_black', 22)
    s.prism_y([(-.08, .06)] + [(math.sin(a) * .1, .06 + math.cos(a) * .075) for a in (-1.1, -.7, -.35, 0, .35, .7, 1.1)] + [(.08, .06)], .178, .188, 'm_black', .003)
    s.lathe((0, .194, .0995), [(.013, 0), (.011, .004), (0, .005)], 'brass', 10, 0, (PI / 2, 0, 0))
    s.rod((.07, .19, -.05), (.082, .285, -.055), .004, 'm_chrome', 6)
    s.ball((.082, .29, -.055), .014, 'm_lred', seg=10)


@model
def beacon(s):
    # Three stones hold the pole; a lantern on top, and a flag that waves.
    s.prism_y([(math.cos(a) * .19, math.sin(a) * .19) for a in around(8, TAU / 16)][::-1], -.25, -.215, 'stone2', .01)
    s.lathe((0, 0, 0), [(.15, -.217), (.146, -.19), (.12, -.178), (.06, -.17), (.05, -.13), (.034, -.12)], 'm_cast', 20)
    for a in around(4, TAU / 8):
        bolt(s, (math.cos(a) * .118, -.183, math.sin(a) * .118), 'y', .014)
    s.rod((0, -.14, 0), (0, .5, 0), .0185, 'bamboo', 12)
    for y in (.0, .16, .33):
        s.torus((0, y, 0), .0185, .0035, 'bamboo2', 'y', 12, 5)
    for y in (.245, .455):
        s.torus((0, y, 0), .021, .006, 'rope', 'y', 12, 5)
        s.rod((0, y, 0), (.03, y, 0), .004, 'rope', 5)
    # Cloth in a swallow's tail, with a lighter hem and a star.
    from mathutils import Vector
    cards = []
    nx, ny = 9, 6
    x0, y0, y1 = .024, .235, .465
    edge = lambda t: .4 - .085 * (1 - abs(2 * t - 1))  # noqa: E731
    pt = lambda i, j, z: Vector((x0 + (edge(j / ny) - x0) * i / nx, y0 + (y1 - y0) * j / ny, z))  # noqa: E731
    for i in range(nx):
        for j in range(ny):
            hem = j in (0, ny - 1) and False or i in (0,)
            for z, turn in ((.003, 1), (-.003, -1)):
                cards.append(([pt(i, j, z), pt(i + 1, j, z), pt(i + 1, j + 1, z), pt(i, j + 1, z)][::turn], 'flagtrim' if hem else 'flag'))
    s._cards(cards, lambda p: Vector((0, 0, p.z)))
    star = [(math.sin(i * PI / 5) * (.052 if i % 2 == 0 else .022), math.cos(i * PI / 5) * (.052 if i % 2 == 0 else .022)) for i in range(10)]
    for z, turn in ((.0045, 1), (-.0045, -1)):
        cards = []
        for i in range(10):
            a, b = star[i], star[(i + 1) % 10]
            tri = [Vector((.155, .35, z)), Vector((.155 + b[0], .35 + b[1], z)), Vector((.155 + a[0], .35 + a[1], z))]
            cards.append((tri[::turn], 'flagcream'))
        s._cards(cards, lambda p: Vector((0, 0, p.z)))
    s.lathe((0, 0, 0), [(.03, .497), (.034, .505), (.026, .512)], 'brass', 12)
    s.ball((0, .54, 0), .036, 'glow', seg=12)
    for a in around(4):
        c, d = math.cos(a) * .037, math.sin(a) * .037
        s.limb([(c * .75, .508, d * .75), (c * 1.06, .54, d * 1.06), (c * .5, .573, d * .5)], .0035, .0035, 'brass', 4, 2, 0)
    s.lathe((0, 0, 0), [(.024, .572), (.012, .586), (.004, .605), (0, .606)], 'brass', 10)


@model
def seat(s):
    # A chair one would like to sit in: springs, a cushion with buttons, wood and piping.
    s.box((0, -.236, -.01), (.42, .028, .42), 'wood2', .008)
    for x in (-.15, .15):
        for z in (-.15, .12):
            coil(s, (x, -.222, z), 'y', .03, .05, 4, 'm_zinc', 10)
            screw(s, (x * 1.22, -.222, z * 1.18), 'y', .012)
    s.box((0, -.162, -.01), (.42, .03, .4), 'wood', .01)
    s.box((0, -.108, .012), (.4, .085, .37), 'm_cushion', .036)
    s.box((0, -.146, .012), (.408, .012, .378), 'm_piping', .005)
    # The back is stuffed in four rolls.
    with s.place((0, -.1, -.158), (-.06, 0, 0)):
        s.box((0, .2, -.036), (.4, .42, .03), 'wood', .012)
        for i in range(4):
            s.box((-.138 + i * .092, .2, .006), (.094, .36, .07), 'm_cushion', .028)
        s.box((0, .386, .008), (.38, .05, .08), 'm_piping', .022)
        for x in (-.092, 0, .092):
            for y in (.12, .27):
                s.ball((x, y, .03), .013, 'brass', (1, 1, .6), 8)
        for x in (-.17, .17):
            for y in (.05, .36):
                screw(s, (x, y, -.052), '-z', .013)
    for x in (-1, 1):
        # Arm rests.
        s.box((x * .213, -.03, -.02), (.034, .028, .25), 'wood2', .01)
        s.rod((x * .213, -.15, .06), (x * .213, -.035, .07), .012, 'm_cast', 8)
    # Dash: a column, a dial, a key and two pedals.
    s.box((0, -.085, .205), (.14, .23, .045), 'm_cast2', .012)
    s.box((0, .035, .2), (.1, .05, .06), 'm_cast2', .016, (.3, 0, 0))
    s.lathe((0, .04, .2), [(.03, -.01), (.022, .04), (.015, .118)], 'm_cast', 12, 0, (.62, 0, 0))
    gauge(s, (-.034, -.04, .2275), 'z', .027, .3, rim='m_zinc')
    led(s, (.036, -.03, .2275), 'z', 'm_lgreen', .009)
    s.rod((.036, -.075, .225), (.036, -.075, .248), .006, 'brass', 7)
    s.box((.036, -.075, .25), (.02, .008, .006), 'brass', .002)
    for x in (-.09, .09):
        s.box((x, -.185, .2), (.05, .012, .075), 'm_zinc', .004, (.75, 0, 0))


@model
def seat__wheel(s):
    """The steering wheel lies flat and turns about Y; the origin is its hub."""
    s.torus((0, 0, 0), .1, .0125, 'm_black', 'y', 26, 8)
    for a in around(10, .2):
        # Finger grips below the rim.
        s.ball((math.cos(a) * .1, -.007, math.sin(a) * .1), .0115, 'm_black', seg=6)
    for a in (0, PI, PI / 2):
        s.box((math.cos(a) * .052, -.004, math.sin(a) * .052), (.09, .008, .017), 'm_zinc', .003, (0, -a, 0))
    s.lathe((0, 0, 0), [(.026, -.018), (.03, -.004), (.027, .01), (.014, .016), (0, .017)], 'm_enamel', 16)
    s.box((0, .001, -.1), (.014, .026, .026), 'm_red', .004)
