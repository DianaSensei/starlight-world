"""What makes a machine move: wheels, the motor in a hub, hinge, turntable, piston, fan, screw, soda rocket, belt and clamp.
A cell is .5 m, centred on the origin; +Y is the way a part points, +Z its front, and its foot is at y -.25.
Pieces that move on their own are models of their own, `part.piece`; apps/web/src/view/pieces.ts says where they sit."""
import math

from mathutils import Vector

from fittings import aim, around, band, bolt, cable, coil, decal, feet, fins, gauge, gear, gland, hose, label, led, louvre, on, outward, panel, rivet, screw, spaced, spark, stripes, wrap
from kit import SURF

PI, TAU = math.pi, math.tau
DRIVES = {}
SURF.update({'m_soda': ('39b27c', .12, 0, .05, 0), 'm_soda2': ('6fd9a4', .1, 0, .12, 0), 'm_fizz': ('e9fff4', .2, 0, .25, 0)})


def model(fn):
    DRIVES[fn.__name__.rstrip('_').replace('__', '.')] = fn
    return fn


# ----------------------------------------------------------------- wheels
def tyre(s, words):
    """A tyre with two rows of lugs that reach over its shoulders, and its name on the outer side."""
    half = [(.2, .092), (.215, .113), (.262, .122), (.322, .121), (.352, .102), (.365, .06)]
    prof = [(r, -y) for r, y in half] + [(.365, .06), (.352, .102), (.322, .121), (.274, .1225), (.268, .1275), (.256, .1275), (.25, .121), (.215, .113), (.2, .092)]
    s.lathe((0, 0, 0), s.plain(prof), 'm_tyre', 16 if s.speck else 36)
    n = 19
    for side in (1, -1):
        for a in around(n, 0 if side > 0 else TAU / n / 2):
            at = lambda r, y, w: (math.cos(a + .9 * y + w) * r, y * side, math.sin(a + .9 * y + w) * r)  # noqa: B023, E731
            rows = [(.006, .386, .355, .062), (.074, .384, .355, .074), (.112, .368, .338, .078), (.1255, .338, .322, .07), (.118, .318, .318, .06)][::2 if s.speck else 1]
            polys = []
            for (y0, t0, b0, w0), (y1, t1, b1, w1) in zip(rows, rows[1:]):
                polys += [[at(t0, y0, -w0), at(t0, y0, w0), at(t1, y1, w1), at(t1, y1, -w1)]]
                polys += [[at(t0, y0, w), at(b0, y0, w * 1.1), at(b1, y1, v * 1.1), at(t1, y1, v)] for w, v in ((w0, w1), (-w0, -w1))]
            y, t, b, w = rows[0]
            polys += [[at(t, y, -w), at(t, y, w), at(b, y, w * 1.1), at(b, y, -w * 1.1)]]
            s.faces(outward(polys, at(.33, .06, 0)), 'm_lug')
    # The name runs round twice.
    for turn in (0, PI):
        for ch, x in spaced(words):
            a = turn + x * .19
            with s.place((0, 0, 0), (0, -a, 0)):
                s.text((0, .1222, -.3), ch, .036, 'm_chalk', (-PI / 2, 0, 0))


def rim(s, surf):
    s.lathe((0, 0, 0), [(.198, -.098), (.176, -.085), (.172, .03), (.18, .07), (.188, .098), (.198, .112), (.209, .113), (.214, .104), (.205, .09)], surf, 32)
    # The valve.
    with s.place((0, 0, 0), (0, .35, 0)):
        s.rod((.178, .06, 0), (.168, .112, 0), .0055, 'brass', 6)
        s.rod((.168, .108, 0), (.165, .122, 0), .0075, 'm_black', 6)


@model
def wheel(s):
    tyre(s, 'PHỐ ĐẬU')
    rim(s, 'm_enamel')
    # Behind the spokes a brake drum and the axle.
    s.lathe((0, 0, 0), [(.062, .02), (.142, .018), (.158, .004), (.162, -.085), (.15, -.112), (.066, -.122), (.056, -.2), (.056, -.226), (.09, -.232), (.09, -.25)], 'm_cast2', 24)
    for a in around(6):
        # Spokes are broad at both ends and arched like a thumb.
        c, d = math.cos(a), math.sin(a)
        rows = []
        for r, y, w, t in ((.055, .07, .036, .03), (.095, .078, .03, .034), (.14, .07, .025, .034), (.186, .05, .036, .03)):
            sec = [(-w, -t), (w, -t), (w, -t * .1), (w * .55, 0), (-w * .55, 0), (-w, -t * .1)]
            rows.append([(c * r - d * u, y + v, d * r + c * u) for u, v in sec])
        s.loft(rows, 'm_enamel', (False, False))
    s.lathe((0, 0, 0), [(.084, .035), (.084, .078), (.076, .088), (.03, .09)], 'm_enamel', 24)
    for a in around(5, .3):
        bolt(s, (math.cos(a) * .056, .088, math.sin(a) * .056), 'y', .0125, 'm_zinc', False)
    s.lathe((0, 0, 0), [(.033, .088), (.034, .1), (.026, .113), (.0, .117)], 'brass', 16)


@model
def motor(s):
    tyre(s, '750 W')
    rim(s, 'm_enamel')
    s.lathe((0, 0, 0), [(.172, .03), (.13, .036)], 'm_cast2', 28)
    # Coils on their iron teeth, seen through a ring of a window.
    s.lathe((0, 0, 0), [(.142, .03), (.142, .034), (.07, .034)], 'm_hollow', 24)
    for a in around(12):
        c, d = math.cos(a), math.sin(a)
        s.box((c * .107, .052, d * .107), (.05, .03, .034), 'm_wire', .01, (0, -a, 0))
        s.box((c * .107, .052, d * .107), (.07, .02, .012), 'm_zinc', 0, (0, -a, 0))
    s.lathe((0, 0, 0), [(.137, .04), (.139, .08), (.146, .092), (.17, .088), (.178, .07)], 'm_enamel', 32)
    s.lathe((0, 0, 0), [(.078, .036), (.078, .086), (.068, .1), (.03, .105), (0, .106)], 'm_enamel', 24)
    for a in around(6, .2):
        screw(s, (math.cos(a) * .158, .0895, math.sin(a) * .158), 'y', .009)
    spark(s, (0, .1062, 0), 'y', .062)
    # The housing behind it keeps cool by its fins.
    fins(s, (0, -.12, 0), '-y', .136, .158, .085, 4, 'm_cast')
    s.lathe((0, 0, 0), [(.166, .0), (.166, -.11), (.13, -.12)], 'm_cast2', 28)
    s.lathe((0, 0, 0), [(.13, -.205), (.07, -.212), (.066, -.226), (.095, -.232), (.095, -.25)], 'm_cast2', 20)


# ----------------------------------------------------------------- joints
@model
def hinge(s):
    feet(s)
    # Whatever is hung on it folds down in front of the cheeks, so the body stays low.
    s.box((0, -.14, -.01), (.4, .18, .34), 'm_cast', .034)
    s.box((0, -.05, -.02), (.36, .05, .2), 'm_cast', .02)
    panel(s, (-.075, -.142, .16), 'z', .2, .115, t=.01)
    label(s, (-.075, -.142, .171), 'z', .12, .05, '900 Nm', 'm_ivory', size=.03, rivets=False)
    for x in (-.15, .15):
        # Cheeks round the pin.
        with s.place((x, 0, 0), (0, PI / 2, 0)):
            s.prism([(-.085, -.06), (.085, -.06), (.066, .2)] + [(math.cos(a) * .058, .25 + math.sin(a) * .058) for a in (-.3, .35, 1., PI / 2, PI - 1., PI - .35, PI + .3)] + [(-.066, .2)], -.024, .024, 'm_cast', .006)
        s.cyl((x, .25, 0), .042, .062, 'brass', 'x', 18, .006)
    s.cyl((0, .25, 0), .02, .43, 'm_chrome', 'x', 12, .004)
    bolt(s, (-.212, .25, 0), '-x', .026)
    # The little motor that folds it, and a scale of degrees on the other cheek.
    fins(s, (.1, -.075, .1), 'x', .036, .046, .085, 4, 'm_cast2', 14)
    s.cyl((.205, -.075, .1), .04, .04, 'm_enamel', 'x', 16, .008)
    s.box((.2, .0, .055), (.03, .16, .06), 'm_cast2', .01, (.42, 0, 0))
    gear(s, (.178, .125, .034), 'x', .058, .022, 13, 'brass')
    cable(s, [(.08, -.075, .13), (.05, -.08, .19), (.0, -.05, .2), (-.02, -.02, .17)], .008)
    gland(s, (-.02, -.035, .155), 'z', .01)
    for k in range(4):
        # Ribs behind.
        s.box((-.12 + k * .08, -.12, -.185), (.014, .14, .02), 'm_cast', .004)


@model
def hinge__leaf(s):
    """Turns about the pin, which is its origin. What the hinge carries lies on top of it."""
    s.cyl((0, 0, 0), .046, .222, 'm_zinc', 'x', 20, .006)
    for x in (-.056, .056):
        s.cyl((x, 0, 0), .0475, .008, 'm_hollow', 'x', 20, 0)
    # A strap like a T: narrow where it folds down between the cheeks.
    s.prism_y([(-.105, .02), (-.105, .19), (-.075, .215), (.075, .215), (.105, .19), (.105, .02), (.105, -.03), (.2, -.065), (.215, -.09), (.215, -.2), (.19, -.22), (-.19, -.22), (-.215, -.2), (-.215, -.09), (-.2, -.065), (-.105, -.03)][::-1], -.024, -.002, 'm_enamel', .005)
    for x, z in ((-.06, .16), (.06, .16), (-.17, -.16), (.17, -.16), (0, -.16)):
        bolt(s, (x, -.024, z), '-y', .017)
    gear(s, (.178, 0, 0), 'x', .076, .022, 17, 'm_zinc')


@model
def rotor(s):
    feet(s)
    # A cast drum with ribs down to its corners; the motor stands in the fourth.
    s.lathe((0, 0, 0), [(.2, -.226), (.196, -.2), (.172, -.17), (.168, -.02), (.19, 0), (.195, .02), (.2, .035), (.2, .062), (.15, .064)], 'm_cast', 32)
    for a in around(4, TAU / 8):
        if abs(a - TAU / 8) < .01:
            continue
        with s.place((0, 0, 0), (0, -a, 0)):
            s.prism([(.15, -.225), (.262, -.225), (.262, -.2), (.19, -.03), (.15, -.03)], -.014, .014, 'm_cast', .005)
    for a in around(16, .1):
        rivet(s, (math.cos(a) * .2, .048, math.sin(a) * .2), aim(a), .008)
    fins(s, (.176, -.224, .176), 'y', .046, .056, .13, 5, 'm_enamel', 18)
    s.lathe((.176, 0, .176), [(.052, -.094), (.052, -.03), (.044, -.015), (.02, -.01), (.018, .07)], 'm_cast2', 16)
    label(s, (-.0, -.1, .171), 'z', .13, .055, '450 Nm', size=.027)
    louvre(s, (-.171, -.1, 0), '-x', .12, .08, 4)
    cable(s, [(.225, -.17, .15), (.235, -.17, .06), (.2, -.14, .02), (.165, -.1, .01)], .008)
    gland(s, (.166, -.1, .01), 'x', .01)


@model
def rotor__top(s):
    """The turntable, which goes round with what it carries."""
    gear(s, (0, .076, 0), 'y', .235, .034, 40, 'm_zinc', .12)
    s.lathe((0, 0, 0), [(.19, .11), (.19, .122), (.222, .128), (.228, .14), (.228, .222), (.214, .238), (.17, .24), (.164, .232), (.06, .232), (.056, .24), (.03, .242), (0, .242)], 'm_enamel', 40)
    for a in around(12):
        # Marks round its rim show how far it has turned.
        s.box((math.cos(a) * .2275, .18, math.sin(a) * .2275), (.004, .05, .03), 'm_black' if round(a / TAU * 12) else 'm_red', 0, (0, -a, 0))
    for a in around(6, .26):
        bolt(s, (math.cos(a) * .113, .232, math.sin(a) * .113), 'y', .017)
    s.box((.19, .2398, 0), (.03, .003, .02), 'm_red', 0)


@model
def rotor__pinion(s):
    gear(s, (0, .074, 0), 'y', .054, .038, 9, 'brass')
    s.lathe((0, 0, 0), [(.026, .11), (.026, .122), (.014, .128), (0, .128)], 'm_cast2', 10)


@model
def piston(s):
    feet(s)
    s.box((0, -.19, 0), (.32, .07, .32), 'm_cast', .018)
    s.lathe((0, 0, 0), [(.135, -.156), (.138, -.146), (.138, .06), (.135, .07)], 'm_enamel', 28)
    for y in (-.1, .02):
        band(s, (0, y, 0), 'y', .137, .016, 'm_zinc', 28, False, .005)
    s.box((0, .11, 0), (.32, .085, .32), 'm_cast', .018)
    for x in (-.13, .13):
        for z in (-.13, .13):
            s.rod((x, -.16, z), (x, .07, z), .0135, 'm_chrome', 8)
            bolt(s, (x, .1525, z), 'y', .021)
    s.lathe((0, 0, 0), [(.1, .15), (.1, .172), (.088, .182), (.08, .182), (.076, .2), (.064, .205), (.058, .2)], 'brass', 24)
    for a in around(6):
        screw(s, (math.cos(a) * .09, .181, math.sin(a) * .09), 'y', .007)
    # Oil goes round through a valve on the side.
    s.box((.205, -.05, 0), (.07, .1, .1), 'm_cast2', .012)
    s.cyl((.205, -.05, .075), .024, .06, 'm_black', 'z', 14, .005)
    s.cyl((.205, -.05, -.075), .024, .06, 'm_black', 'z', 14, .005)
    led(s, (.241, -.03, 0), 'x', 'm_green', .009)
    hose(s, [(.205, .0, .028), (.212, .06, .034), (.2, .105, .02), (.16, .11, .02)], .013)
    hose(s, [(.205, -.1, -.028), (.212, -.15, -.034), (.2, -.19, -.02), (.16, -.19, -.02)], .013)
    gauge(s, (0, .11, .16), 'z', .034, .62)
    label(s, (0, -.04, .139), 'z', .11, .05, '1 m', size=.032)
    stripes(s, (0, -.19, .1605), 'z', .26, .034, 7)


@model
def piston__rod(s):
    # One metre long, base at the origin; drawn stretched to the present reach.
    s.cyl((0, .5, 0), .056, 1, 'm_chrome', 'y', 20, .004)


@model
def piston__head(s):
    """The plate on the end of the rod, which carries the load. Its upper face is the origin."""
    s.lathe((0, 0, 0), [(.062, -.05), (.072, -.044), (.076, -.024)], 'm_cast', 20)
    s.box((0, -.012, 0), (.34, .024, .34), 'm_enamel', .006)
    for x in (-.13, .13):
        for z in (-.13, .13):
            bolt(s, (x, -.024, z), '-y', .017)


# ----------------------------------------------------------------- thrust
def blade(s, rows, surf, tip=None):
    """A twisted blade that grows along +x: rows of (distance, chord, pitch, thickness, sweep, lift)."""
    out = []
    for r, c, p, t, sw, up in rows:
        sec = [(-.5, 0), (-.3, .8), (.05, 1), (.5, .1), (.05, -.25), (-.3, -.3)]
        out.append([(r, up + math.sin(p) * u * c + math.cos(p) * v * t, sw + math.cos(p) * u * c - math.sin(p) * v * t) for u, v in sec])
    if tip:
        s.loft(out[:-1], surf, (False, False))
        s.loft(out[-2:], tip, (False, True))
    else:
        s.loft(out, surf, (False, True))


@model
def fan(s):
    feet(s, .36, t=.024, r=.016, inset=.036)
    # Four webs hold up the pod of the motor.
    for a in around(4, TAU / 8):
        with s.place((0, 0, 0), (0, -a, 0)):
            s.prism([(.05, -.228), (.15, -.228), (.15, -.215), (.066, -.12), (.05, -.12)], -.009, .009, 'm_cast', .003)
    s.lathe((0, 0, 0), [(.05, -.226), (.052, -.15), (.07, -.125), (.072, -.11)], 'm_cast', 18)
    fins(s, (0, -.11, 0), 'y', .064, .078, .1, 4, 'm_cast2', 20)
    s.lathe((0, 0, 0), [(.078, -.01), (.078, .012), (.066, .03), (.03, .032)], 'm_enamel', 20)
    # A duct with a rolled lip, pulled in below like a bell.
    s.lathe((0, 0, 0), [(.452, .02), (.446, .07), (.448, .12), (.462, .15), (.48, .156), (.494, .142), (.497, .11), (.49, .04), (.482, -.02), (.474, -.034), (.462, -.03), (.452, .02)], 'm_enamel', 44)
    s.torus((0, .06, 0), .4935, .0085, 'm_zinc', 'y', 44, 5)
    for i, a in enumerate(around(3, .5)):
        c, d = math.cos(a), math.sin(a)
        # Struts shaped like a wing, with a foot on the duct.
        rows = []
        for r, y in ((.066, -.06), (.27, -.045), (.462, .0)):
            rows.append([(c * r - d * u, y + v, d * r + c * u) for u, v in ((-.006, -.032), (.006, -.032), (.011, -.004), (.006, .024), (-.006, .024), (-.011, -.004))])
        s.loft(rows, 'm_cast', (False, False))
        s.box((c * .476, .02, d * .476), (.028, .07, .06), 'm_cast', .006, (0, -a, 0))
        bolt(s, (c * .49, .035, d * .49), aim(a), .013)
    # Current comes up along one strut.
    a = .5
    c, d = math.cos(a), math.sin(a)
    cable(s, [(c * .45, -.03, d * .45), (c * .3, -.075, d * .3), (c * .14, -.085, d * .14), (c * .07, -.07, d * .07)], .007)
    s.box((c * .43, -.022, d * .43), (.07, .04, .05), 'm_black', .008, (0, -a, 0))
    led(s, (c * .43, -.001, d * .43), 'y', 'm_green', .008)


@model
def fan__spin(s):
    s.lathe((0, 0, 0), [(.072, .036), (.074, .07), (.066, .115), (.044, .15), (.02, .166), (0, .17)], 'm_black', 20)
    # A white curl on the nose shows from afar that it runs.
    nose = [(0, .17), (.02, .166), (.044, .15), (.066, .115), (.0735, .076)]
    pts = []
    for i in range(12):
        t = i / 11
        r = .004 + .068 * t ** .8
        (r0, y0), (r1, y1) = next(p for p in zip(nose, nose[1:]) if r <= p[1][0])
        y = y0 + (y1 - y0) * (r - r0) / (r1 - r0)
        pts.append((math.cos(t * 7) * r, y, math.sin(t * 7) * r))
    s.limb(pts, .005, .011, 'white', 5, 2, 0)
    for i, a in enumerate(around(5)):
        with s.place((0, .098, 0), (0, -a, 0)):
            blade(s, [(.055, .1, .75, .014, 0, 0), (.16, .13, .55, .012, .0, 0), (.3, .125, .38, .009, .012, 0), (.395, .105, .28, .007, .024, 0), (.436, .09, .24, .005, .03, 0)], 'white', 'm_red' if i % 5 == 0 else 'm_enamel')


@model
def prop(s):
    s.prism_y([(math.cos(a) * .15, math.sin(a) * .15) for a in around(8, TAU / 16)][::-1], -.25, -.226, 'm_cast2', .006)
    for a in around(4, TAU / 8):
        bolt(s, (math.cos(a) * .118, -.226, math.sin(a) * .118), 'y', .015)
    # A gearcase like a drop, with ribs round its waist.
    s.lathe((0, 0, 0), [(.074, -.226), (.07, -.2), (.09, -.17), (.1, -.13), (.098, -.075), (.082, -.02), (.062, .03), (.05, .055)], 'm_enamel', 22)
    for y, r in ((-.15, .096), (-.12, .101), (-.09, .101)):
        s.torus((0, y, 0), r, .006, 'm_cast', 'y', 22, 5)
    s.lathe((0, 0, 0), [(.05, .05), (.052, .062), (.04, .068)], 'brass', 16)
    # The ring round the screw pushes the water together.
    s.lathe((0, 0, 0), [(.206, .06), (.2, .11), (.204, .15), (.216, .166), (.23, .16), (.236, .13), (.23, .07), (.218, .036), (.21, .038), (.206, .06)], 'm_enamel', 32)
    for a in around(3, .3):
        c, d = math.cos(a), math.sin(a)
        rows = []
        for r, y in ((.07, -.05), (.14, -.02), (.222, .075)):
            rows.append([(c * r - d * u, y + v, d * r + c * u) for u, v in ((-.004, -.026), (.004, -.026), (.009, 0), (.004, .024), (-.004, .024), (-.009, 0))])
        s.loft(rows, 'm_cast', (False, False))
        bolt(s, (c * .232, .1, d * .232), aim(a), .011)
    # Zinc that rusts in place of the rest, and the cable.
    s.box((-.095, -.11, .0), (.026, .075, .04), 'm_zinc', .008)
    cable(s, [(.05, -.16, .075), (.075, -.17, .11), (.1, -.2, .13), (.11, -.235, .135)], .01, 'm_hose')
    gland(s, (.045, -.155, .066), 'z', .012)


@model
def prop__spin(s):
    s.lathe((0, 0, 0), [(.036, .066), (.044, .08), (.044, .125), (.034, .15), (.016, .166), (0, .17)], 'brass', 16)
    for a in around(4):
        with s.place((0, .102, 0), (0, -a, 0)):
            blade(s, [(.034, .05, .95, .012, 0, 0), (.09, .1, .75, .01, .006, 0), (.145, .125, .58, .008, .022, 0), (.18, .1, .48, .006, .042, 0), (.196, .05, .44, .003, .06, 0)], 'brass')


@model
def rocket(s):
    """A bottle of soda, shaken: the cork points down."""
    # Shaped like the bottles of the drinks stall, standing on its neck.
    s.lathe((0, 0, 0), [(.04, -.19), (.046, -.165), (.074, -.135), (.118, -.105), (.144, -.07), (.15, -.04), (.15, .085)], 'm_soda', 28)
    s.lathe((0, 0, 0), [(.15, -.0405), (.1515, -.04), (.1515, .04), (.15, .0405)], 'm_ivory', 28)
    for t in (0, PI):
        wrap(s, 'SODA', .1535, 0, .056, 'm_red', t, 1.12)
    for i, a in enumerate(around(22, .2)):
        # Bubbles behind the glass.
        y, r = ((-.066, .1455), (.072, .15), (-.092, .128), (-.078, .139))[i % 4]
        rivet(s, (math.cos(a) * r, y, math.sin(a) * r), aim(a), .0065 + .0035 * (i % 3), 'm_fizz')
    s.lathe((0, 0, 0), [(.153, .083), (.158, .09), (.157, .1), (.146, .134), (.12, .172), (.084, .209), (.046, .237), (.02, .249), (0, .252)], 'm_enamel', 28)
    s.torus((0, .087, 0), .153, .007, 'm_zinc', 'y', 28, 5)
    # The nozzle, screwed on where the cap was.
    s.lathe((0, 0, 0), [(.046, -.25), (.06, -.248), (.036, -.206), (.05, -.2), (.05, -.176), (.04, -.17)], 'brass', 18)
    s.lathe((0, 0, 0), [(.052, -.2475), (.03, -.21), (0, -.205)], 'm_hollow', 14)
    for y in (-.055, .058):
        band(s, (0, y, 0), 'y', .1505, .013, 'm_zinc', 28, y > 0, .004)
    for a in around(4, TAU / 8):
        c, d = math.cos(a), math.sin(a)
        with s.place((0, 0, 0), (0, -a, 0)):
            s.prism([(.128, -.09), (.15, -.06), (.15, .03), (.188, -.01), (.236, -.13), (.243, -.235), (.215, -.232), (.17, -.17)], -.008, .008, 'm_red', .004)
            s.box((.156, -.02, 0), (.014, .09, .034), 'm_zinc', .003)
        for y in (-.045, .005):
            bolt(s, (c * .162, y, d * .162), aim(a), .0085, 'm_zinc', False)
    gauge(s, (0, .088, .148), 'z', .026, .9)


# ------------------------------------------------------------------- hold
@model
def belt(s):
    # Skids, legs and a frame one can look through.
    for x in (-.2, .2):
        s.box((x, -.235, 0), (.06, .03, .48), 'm_cast2', .006)
        for z in (-.17, .17):
            s.box((x, -.08, z), (.04, .3, .05), 'm_cast', .007)
            bolt(s, (x, -.22, z * 1.3), 'y', .014)
    for z in (-.17, .17):
        s.box((0, -.13, z), (.38, .035, .03), 'm_cast', .006)
    for x in (-.2, .2):
        s.rod((x, -.18, -.15 if x > 0 else .15), (x, .04, .15 if x > 0 else -.15), .009, 'm_cast', 6)
    # Channels at both sides, dished like the real ones.
    for x in (-1, 1):
        with s.place((0, 0, 0)):
            pts = [(.214, .035), (.246, .035), (.246, .052), (.234, .06), (.234, .165), (.246, .172), (.246, .19), (.214, .19)]
            s.prism([(x * a, b) for a, b in pts][::x], -.248, .248, 'm_enamel', .003)
        for z in (-.19, -.065, .065, .19):
            bolt(s, (x * .234, .112, z), 'x' if x > 0 else '-x', .013)
    # Rollers under the loop.
    for z in (-.08, .08):
        s.cyl((0, .035, z), .026, .42, 'm_zinc', 'x', 14, .005)
    # The motor hangs below, and its chain runs behind a guard.
    fins(s, (-.09, -.05, .0), 'x', .056, .068, .15, 6, 'm_enamel', 18)
    s.cyl((.095, -.05, 0), .05, .05, 'm_cast2', 'x', 16, .008)
    s.box((-.03, .02, 0), (.09, .035, .07), 'm_cast2', .008)
    s.box((.165, .0, .06), (.028, .13, .17), 'm_cast2', .01, (-.9, 0, 0))
    spark(s, (.18, .0, .06), 'x', .045)


@model
def belt__top(s):
    # The loop of rubber: flat on top, round at both ends.
    y0, y1, r = .065, .212, .0735
    line = [(-.176, y1), (.176, y1)][::-1]
    ends = lambda z, a0: [(z + math.cos(a0 + PI * i / 7) * r, (y0 + y1) / 2 + math.sin(a0 + PI * i / 7) * r) for i in range(8)]  # noqa: E731
    line = ends(-.175, PI / 2) + ends(.175, -PI / 2)
    m = len(line)
    for x0, x1, surf in ((-.212, .212, 'm_tyre'),):
        a = [(x0, y, z) for z, y in line]
        b = [(x1, y, z) for z, y in line]
        s.faces(outward([[a[i], a[(i + 1) % m], b[(i + 1) % m], b[i]] for i in range(m)] + [a, b], (0, (y0 + y1) / 2, 0)), surf)
    for x in (-.196, .196):
        s.box((x, y1 + .0005, 0), (.006, .002, .35), 'm_chalk', 0)
    for z in (-.175, .175):
        for x in (-.2125, .2125):
            s.cyl((x, (y0 + y1) / 2, z), .03, .004, 'm_zinc', 'x', 12, 0)


def rib(s, side):
    """A third of one arm of the arrow that travels along with the belt: cut like this it bends round the rollers. The origin lies on the rubber."""
    w, d, t = side * .13 / 3, .0125, .017
    p = [(0, d + t), (0, d - t), (w, -d - t), (w, t - d)]
    up = [(a, .0095, b) for a, b in p]
    dn = [(a, -.004, b) for a, b in p]
    s.faces(outward([up] + [[up[i], up[(i + 1) % 4], dn[(i + 1) % 4], dn[i]] for i in range(4)], (w / 2, -.02, 0)), 'm_yellow')


@model
def belt__rib(s):
    rib(s, 1)


@model
def belt__rib2(s):
    rib(s, -1)


@model
def clamp(s):
    feet(s)
    s.prism_y([(math.cos(a) * .205, math.sin(a) * .205) for a in around(8, TAU / 16)][::-1], -.226, -.07, 'm_enamel', .016)
    # The magnet: a winding between two plates of iron.
    s.lathe((0, 0, 0), [(.16, -.07), (.16, -.052), (.1, -.05)], 'm_cast2', 24)
    coil(s, (0, -.05, 0), 'y', .118, .08, 6, 'm_wire', 24)
    s.lathe((0, 0, 0), [(.1, .028), (.142, .03), (.146, .036), (.146, .062), (.14, .07), (.06, .072), (.056, .064), (0, .064)], 'm_cast', 24)
    for a in around(4):
        c, d = math.cos(a), math.sin(a)
        # Where a jaw turns.
        with s.place((0, 0, 0), (0, -a, 0)):
            for z in (-.034, .034):
                s.prism([(.13, -.07), (.215, -.07), (.215, -.02), (.2, -.004), (.182, -.004), (.13, -.05)], z - .008, z + .008, 'm_cast', .003)
    label(s, (0, -.148, .1895), 'z', .11, .045, 'KẸP', size=.028)
    stripes(s, (0, -.148, -.1895), '-z', .13, .04, 4)
    cable(s, [(.12, -.05, .03), (.15, -.045, .06), (.155, -.06, .09), (.145, -.09, .11)], .007, 'm_red')
    cable(s, [(.11, -.03, .05), (.145, -.02, .075), (.15, -.05, .105), (.138, -.09, .125)], .007, 'm_black')
    led(s, (-.15, -.0695, -.095), 'y', 'cyan', .011)


@model
def clamp__jaw(s):
    """One of four fingers. It turns about its pin, the origin, and grips towards -x."""
    s.cyl((0, 0, 0), .014, .1, 'm_chrome', 'z', 10, .003)
    s.prism([(-.022, -.018), (.018, -.02), (.03, .02), (.034, .12), (.016, .19), (-.012, .206), (-.05, .204), (-.056, .186), (-.016, .172), (.004, .12), (-.002, .04)], -.024, .024, 'm_enamel', .006)
    # A rubber sole on the finger tip.
    s.box((-.034, .208, 0), (.05, .012, .06), 'm_tyre', .004)
    for z in (-.0255, .0255):
        s.cyl((.012, .06, z), .012, .004, 'm_zinc', 'z', 10, .001)
