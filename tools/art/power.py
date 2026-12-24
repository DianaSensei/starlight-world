"""Where the current of a machine comes from: batteries, a jar of salt water, the sun, the wind, charcoal, and the charging post.
Written like drives.py: +Y is the way a part points, +Z its front, its foot at y -.25."""
import math

from fittings import aim, around, band, bolt, cable, coil, decal, feet, fins, gauge, gland, hose, knob, label, led, louvre, on, outward, panel, rivet, screw, spark, stripes, wrap
from kit import SURF

PI, TAU = math.pi, math.tau
POWER = {}
SURF.update({
    'm_cell': ('233f86', .16, .35, 0, 0), 'm_cell2': ('2b4c9c', .16, .35, 0, 0), 'm_silver': ('d5dce6', .3, .8, 0, 0),
    # Salt water behind glass, with its foam; copper gone green, iron gone brown.
    'm_brine': ('8fd3d6', .1, 0, .1, 0), 'm_brine2': ('c5eef0', .1, 0, .16, 0), 'm_salt': ('f7f9f8', .8, 0, .05, 0), 'm_verdigris': ('5fae96', .7, .2, 0, 0), 'm_rust': ('a4552f', .8, .15, 0, 0),
    'm_coal': ('2a2627', .7, 0, 0, 0), 'm_ember': ('ff7a3a', .6, 0, .9, 0), 'm_screen': ('16303a', .12, 0, .12, 0),
})


def model(fn):
    POWER[fn.__name__.rstrip('_').replace('__', '.')] = fn
    return fn


@model
def battery(s):
    # A case of black plastic with a painted belt; ribs keep it stiff.
    s.box((0, -.135, 0), (.46, .23, .46), 'm_black', .03)
    s.box((0, .055, 0), (.45, .15, .45), 'm_black', .03)
    s.box((0, -.03, 0), (.472, .1, .472), 'm_enamel', .02)
    for side in ('x', '-x', '-z'):
        for k in range(5):
            u = -.16 + k * .08
            at = {'x': (.231, -.15, u), '-x': (-.231, -.15, u), '-z': (u, -.15, -.231)}[side]
            s.box(at, (.012 if 'x' in side else .03, .14, .03 if 'x' in side else .012), 'm_black', .004)
    # Four cells tell how full it is.
    s.box((0, -.13, .232), (.35, .12, .012), 'm_cast2', .005)
    for i in range(4):
        x = -.123 + i * .082
        s.box((x, -.13, .2385), (.062, .082, .008), 'm_hollow', .003)
        s.box((x, -.13, .243), (.05, .07, .006), 'cyan', .002)
    label(s, (-.1, -.03, .236), 'z', .2, .066, '500 Wh', 'm_ivory', size=.044, rivets=False)
    spark(s, (.155, -.034, .2365), 'z', .06)
    # Poles with cable shoes under red and black hoods, bridged by bars of copper.
    for x, hood, sign in ((-.13, 'm_black', '−'), (.13, 'm_red', '+')):
        s.box((x, .137, .09), (.13, .02, .15), hood, .008)
        s.lathe((x, 0, .11), [(.034, .146), (.032, .172), (.026, .176)], 'brass' if x > 0 else 'm_zinc', 14)
        bolt(s, (x, .174, .11), 'y', .02)
        s.box((x, .1475, .05), (.036, .008, .012), 'm_ivory', 0)
        if sign == '+':
            s.box((x, .1475, .05), (.012, .008, .036), 'm_ivory', 0)
        s.box((x, .143, -.085), (.05, .02, .15), 'm_wire', .004)
        for z in (-.13, -.045):
            screw(s, (x, .153, z), 'y', .015)
    s.box((0, .136, -.14), (.4, .02, .13), 'm_cast2', .006)
    s.box((0, .143, -.145), (.24, .02, .05), 'm_wire', .004)
    # A strap to carry it by.
    s.limb([(-.215, .13, 0), (-.2, .18, 0), (-.13, .222, 0), (.13, .222, 0), (.2, .18, 0), (.215, .13, 0)], .015, .015, 'm_enamel', 8, 3, 0)
    for x in (-.214, .214):
        s.cyl((x, .125, 0), .024, .03, 'm_zinc', 'y', 12, .005)
    for x in (-.232, .232):
        for z in (-.18, .18):
            screw(s, (x, .06, z), 'x' if x > 0 else '-x', .012)


@model
def saltcell(s):
    # A stoneware ring, a jar, and two plates that hang in brine from a wooden bar.
    s.lathe((0, 0, 0), [(0, -.25), (.215, -.25), (.232, -.244), (.238, -.225), (.232, -.206), (.21, -.2)], 'glazebrown', 28)
    s.lathe((0, 0, 0), [(.2, -.212), (.214, -.19), (.214, .02)], 'm_brine', 28)
    s.lathe((0, 0, 0), [(.214, .02), (.214, .055), (.2, .083), (.196, .1)], 'm_brine2', 28)
    s.torus((0, .108, 0), .198, .013, 'm_brine2', 'y', 28, 6)
    s.lathe((0, 0, 0), [(.196, .052), (0, .05)], 'm_brine', 24)
    for i, a in enumerate(around(9, .3)):
        # Salt has crept up the wall and dried there.
        s.ball((math.cos(a) * .19, .062 + .012 * (i % 3), math.sin(a) * .19), .014 + .005 * (i % 2), 'm_salt', (1, 1.2, .8), 7)
    for i, a in enumerate(around(12, 1)):
        y = -.17 + .15 * ((i * .37) % 1)
        rivet(s, (math.cos(a) * .2135, y, math.sin(a) * .2135), aim(a), .006 + .003 * (i % 3), 'm_brine2')
    s.box((0, .135, 0), (.46, .03, .07), 'wood', .008)
    for x, surf, stain, wire in ((-.085, 'copper', 'm_verdigris', 'm_red'), (.085, 'm_zinc', 'm_rust', 'm_black')):
        s.box((x, .03, 0), (.022, .28, .17), surf, .004)
        s.box((x, .062, 0), (.025, .03, .175), stain, .004)
        # Crocodile clips bite the plates over the bar.
        s.box((x, .185, 0), (.03, .05, .026), 'm_zinc', .006)
        s.box((x + (.012 if x > 0 else -.012), .212, 0), (.022, .036, .03), wire, .006, (0, 0, -.3 if x > 0 else .3))
        d = 1 if x > 0 else -1
        cable(s, [(x + d * .018, .226, 0), (x + d * .08, .235, .03), (x + d * .125, .17, .1), (x + d * .11, .03, .175), (x + d * .07, -.13, .2 + .02), (x + d * .03, -.2, .235)], .0075, wire, 4)
    s.box((0, -.215, .225), (.2, .05, .04), 'wood2', .008)
    for x, surf in ((-.055, 'm_red'), (.055, 'm_black')):
        s.lathe((x, -.215, .245), [(.016, 0), (.016, .012), (.01, .018), (0, .018)], surf, 10, 0, (PI / 2, 0, 0))
    for t in (0, PI):
        wrap(s, 'MUỐI', .216, -.07, .062, 'm_ivory', t)


@model
def solar(s):
    feet(s, .3, t=.022, r=.014, inset=.034)
    # A post with a joint, turned so that the panel looks up.
    s.lathe((0, 0, 0), [(.05, -.23), (.046, -.2), (.034, -.18), (.034, -.09)], 'm_cast', 16)
    for x in (-.034, .034):
        s.prism([(-.03, -.12), (.03, -.12), (.03, -.05), (.05, -.008), (-.05, -.008), (-.03, -.05)], -.007 + x, .007 + x, 'm_cast', .003)
    s.cyl((0, -.075, 0), .017, .1, 'm_zinc', 'z', 12, .004)
    bolt(s, (0, -.075, .044), 'z', .019)
    # Frame of aluminium with braces across its back.
    for a in (-.238, .238):
        s.box((a, .022, 0), (.024, .044, .5), 'm_silver', .005)
        s.box((0, .022, a), (.453, .044, .024), 'm_silver', .005)
    for z in (-.09, .09):
        s.box((0, -.002, z), (.46, .022, .03), 'm_cast', .005)
    s.box((0, .026, 0), (.456, .012, .456), 'm_ivory', 0)
    # Six by six cells with cut corners, their silver lines, and two broad ones that gather the current.
    n, w = 6, .0742
    for i in range(n):
        for j in range(n):
            x, z = (i - (n - 1) / 2) * .0752, (j - (n - 1) / 2) * .0752
            k, c = w / 2 - .0022, .012
            pts = [(-k + c, -k), (k - c, -k), (k, -k + c), (k, k - c), (k - c, k), (-k + c, k), (-k, k - c), (-k, -k + c)]
            decal(s, [[(x + a, .0335, z + b) for a, b in pts]], 'm_cell' if (i + j) % 2 else 'm_cell2')
    for i in range(n):
        x = (i - (n - 1) / 2) * .0752
        for d in (-.014, .014):
            decal(s, [[(x + d - .0016, .0342, -.225), (x + d + .0016, .0342, -.225), (x + d + .0016, .0342, .225), (x + d - .0016, .0342, .225)]], 'm_silver')
    s.box((0, -.02, -.14), (.1, .03, .075), 'm_black', .008)
    cable(s, [(.03, -.03, -.16), (.05, -.08, -.17), (.045, -.15, -.11), (.03, -.21, -.07)], .008)
    gland(s, (.03, -.034, -.16), '-y', .009)
    label(s, (0, .024, .2505), 'z', .15, .034, '110 W', size=.022)


@model
def turbine(s):
    feet(s, .4, t=.024)
    # A mast with webs at its foot, a ladder rung or two, and the cable down its side.
    for a in around(4):
        with s.place((0, 0, 0), (0, -a, 0)):
            s.prism([(.036, -.226), (.13, -.226), (.13, -.212), (.052, -.1), (.036, -.1)], -.007, .007, 'm_cast', .002)
    s.lathe((0, 0, 0), [(.05, -.226), (.046, -.12), (.038, .06), (.036, .12), (.052, .13), (.054, .15), (.04, .16)], 'm_cast', 18)
    cable(s, [(-.045, -.22, .02), (-.05, -.1, .02), (-.043, .05, .02), (-.05, .14, .01)], .008)
    # The gondola: a seam all round, louvres, and a vane behind.
    with s.place((0, .22, -.04), (PI / 2, 0, 0)):
        s.lathe((0, 0, 0), [(0, -.205), (.03, -.2), (.058, -.17), (.075, -.11), (.084, -.03), (.085, .04), (.082, .1), (.074, .15), (.066, .168)], 'm_enamel', 26)
        s.lathe((0, 0, 0), [(.0855, .035), (.088, .038), (.088, .05), (.085, .053)], 'm_zinc', 26)
        s.lathe((0, 0, 0), [(.066, .165), (.06, .178), (.04, .18)], 'm_cast2', 20)
        for a in around(6, .4):
            bolt(s, (math.cos(a) * .088, .044, math.sin(a) * .088), aim(a), .008, 'm_zinc', False)
    for x in (-1, 1):
        louvre(s, (x * .078, .222, -.1), 'x' if x > 0 else '-x', .07, .05, 4, 'm_cast2')
    s.prism_y([(-.004, -.2), (.004, -.2), (.004, -.26), (-.004, -.26)], .2, .24, 'm_cast2', .001)
    with s.place((0, .25, -.2), (0, PI / 2, 0)):
        s.prism([(-.01, .02), (.05, .11), (.12, .13), (.135, .09), (.09, .0), (.03, -.02)], -.005, .005, 'm_red', .003)
    led(s, (0, .303, -.06), 'y', 'redglow', .01)
    label(s, (0, -.05, .046), 'z', .062, .034, '900 W', size=.018, rivets=False)


@model
def turbine__spin(s):
    # Turns about the front axis; hub at y .22, z .16.
    with s.place((0, 0, 0), (PI / 2, 0, 0)):
        s.lathe((0, 0, 0), [(.062, -.022), (.066, -.01), (.066, .03), (.054, .062), (.032, .084), (.012, .094), (0, .095)], 'm_red', 20)
        for a in around(3, PI / 6 + PI / 3):
            s.lathe((math.cos(a) * .05, .008, math.sin(a) * .05), [(.024, 0), (.024, .025), (.018, .03)], 'm_cast2', 10, 0, aim(a))
    for i in range(3):
        a = i / 3 * TAU
        with s.place((0, 0, .01), (0, 0, a)):
            # Long and thin like real ones: broad near the root, turned less and less towards the tip.
            rows = [(.045, .045, .5, .02, 0, 0), (.1, .1, .42, .014, .01, 0), (.2, .115, .28, .01, .016, 0), (.42, .09, .16, .007, .01, 0), (.62, .066, .09, .005, .002, 0), (.7, .056, .07, .004, 0, 0), (.77, .03, .05, .003, -.006, 0)]
            out = []
            for r, c, p, t, sw, _ in rows:
                sec = [(-.35, 0), (-.18, .9), (.1, 1), (.65, .05), (.1, -.35), (-.18, -.6)]
                out.append([(r, sw + math.cos(p) * u * c - math.sin(p) * v * t, math.sin(p) * u * c + math.cos(p) * v * t) for u, v in sec])
            s.loft(out[:5], 'white', (False, False))
            s.loft(out[4:6], 'm_red', (False, False))
            s.loft(out[5:], 'white', (False, True))


@model
def generator(s):
    # A small steam set: firebox and boiler in one, its dynamo beside it.
    feet(s, .48, t=.024)
    s.box((-.04, -.06, 0), (.36, .33, .42), 'm_cast', .04)
    s.box((-.04, -.06, 0), (.372, .035, .432), 'm_cast2', .008)
    for x in (-.19, .11):
        for y in (-.17, .06):
            rivet(s, (x, y, .211), 'z', .011)
    for k in range(5):
        rivet(s, (-.222, -.0605, -.17 + k * .085), '-x', .008)
        rivet(s, (-.19 + k * .075, -.0605, -.217), '-z', .008)
    # Fire door on two hinges, open by a hand's breadth of a window.
    s.box((-.05, -.075, .214), (.21, .19, .02), 'm_cast2', .01)
    s.box((-.05, -.06, .226), (.16, .125, .016), 'm_soot', .012)
    s.box((-.05, -.055, .2345), (.1, .06, .006), 'redglow', .002)
    for i in range(4):
        s.box((-.083 + i * .022, -.055, .24), (.007, .066, .008), 'm_soot', .002)
    for y in (-.1, -.02):
        s.box((-.14, y, .226), (.05, .018, .02), 'm_zinc', .004)
        s.cyl((-.158, y, .23), .009, .03, 'm_zinc', 'y', 8, .002)
    s.rod((.03, -.06, .238), (.052, -.03, .252), .006, 'm_zinc', 6)
    s.ball((.054, -.027, .254), .012, 'm_red', seg=8)
    s.box((-.05, -.19, .222), (.18, .035, .03), 'm_soot', .006)
    for i in range(4):
        s.ball((-.11 + i * .04, -.172, .23), .014, 'm_coal' if i % 2 else 'm_ember', (1.1, .7, .9), 6)
    # Boiler on top, with its dial, a safety valve, and the chimney.
    s.cyl((-.04, .115, .03), .1, .3, 'm_enamel', 'z', 24, .018)
    for z in (-.08, .06):
        s.torus((-.04, .115, z), .101, .006, 'brass', 'z', 24, 5)
    for a in around(6, .3):
        rivet(s, (-.04 + math.cos(a) * .075, .115 + math.sin(a) * .075, .181), 'z', .008)
    gauge(s, (-.04, .12, .181), 'z', .036, .66)
    s.lathe((.0, 0, .08), [(.018, .2), (.018, .225), (.026, .23), (.026, .24), (.012, .248), (0, .25)], 'brass', 12)
    s.lathe((-.14, 0, -.12), [(.052, .1), (.054, .12), (.042, .14), (.04, .345), (.05, .35), (.05, .37), (.036, .372), (.034, .33)], 'm_soot', 18)
    s.torus((-.14, .24, -.12), .042, .005, 'm_zinc', 'y', 18, 5)
    # The dynamo, driven by a belt from the crank.
    s.cyl((.17, -.1, -.03), .078, .26, 'm_cast2', 'z', 20, .014)
    for z in (-.1, -.06, -.02, .02):
        s.torus((.17, -.1, z), .079, .0055, 'm_cast', 'z', 20, 4)
    coil(s, (.17, -.1, .098), 'z', .062, .035, 3, 'm_wire', 18)
    s.cyl((.17, -.1, .15), .066, .022, 'm_enamel', 'z', 18, .005)
    s.cyl((.17, .09, .15), .03, .022, 'm_enamel', 'z', 14, .005)
    for x in (-1, 1):
        s.box((.17 + x * .049, -.0, .15), (.005, .19, .018), 'm_tyre', 0, (0, 0, x * .19))
    s.rod((.17, .09, .05), (.17, .09, .16), .012, 'm_zinc', 8)
    s.box((.165, .05, .02), (.06, .07, .07), 'm_cast', .01)
    spark(s, (.2495, -.1, -.04), 'x', .06)
    hose(s, [(.13, -.03, -.15), (.13, .06, -.19), (.09, .1, -.2), (.03, .1, -.17)], .012, 'copper', 'brass')


@model
def charger(s):
    s.box((0, -.225, 0), (.48, .05, .48), 'stone2', .012)
    s.box((0, -.19, 0), (.4, .03, .38), 'm_cast2', .008)
    # A post like those by the road, its head leaning back.
    s.box((-.02, .02, 0), (.3, .4, .25), 'm_enamel', .045)
    s.box((-.02, .02, .0), (.312, .024, .262), 'm_cast2', .006)
    s.box((-.02, .1, .125), (.22, .15, .014), 'm_black', .008)
    s.box((-.02, .1, .1325), (.19, .12, .004), 'm_screen', 0)
    # What it shows: a battery that fills, and a bolt of lightning.
    s.box((-.052, .1, .1348), (.1, .05, .001), 'cyan', 0)
    s.box((-.052, .1, .1352), (.09, .04, .001), 'm_screen', 0)
    for i in range(3):
        s.box((-.082 + i * .026, .1, .1357), (.02, .03, .001), 'cyan', 0)
    s.box((.003, .1, .1348), (.008, .022, .001), 'cyan', 0)
    spark(s, (.045, .1, .1347), 'z', .07, 'cyan', plate=False)
    label(s, (-.02, -.045, .126), 'z', .17, .05, 'TRẠM SẠC', size=.026)
    for x in (-.075, .035):
        knob(s, (x, -.115, .125), 'z', .02, turn=.5 if x > 0 else -.7)
    led(s, (-.02, -.115, .125), 'z', 'm_green', .011)
    louvre(s, (-.171, -.09, 0), '-x', .13, .1, 5)
    louvre(s, (-.02, -.09, -.126), '-z', .16, .1, 5)
    # A strip of light under the cap.
    s.box((-.02, .213, 0), (.27, .014, .22), 'glow', .004)
    s.box((-.02, .234, 0), (.31, .032, .26), 'm_enamel', .014)
    # The plug rests in its holster, the cable hangs down in a loop.
    s.box((.145, .06, .03), (.04, .12, .09), 'm_black', .012)
    s.box((.185, .095, .03), (.06, .05, .055), 'm_black', .014)
    s.box((.215, .05, .03), (.036, .1, .045), 'm_enamel', .012, (0, 0, .22))
    s.cyl((.197, .125, .03), .02, .035, 'm_zinc', 'y', 12, .004)
    cable(s, [(.225, .0, .03), (.24, -.08, .05), (.235, -.17, .09), (.2, -.185, .13), (.165, -.15, .13), (.15, -.09, .09), (.14, -.05, .05)], .013, 'm_black', 5)
    gland(s, (.13, -.045, .045), 'x', .014)
    for x in (-.2, .2):
        for z in (-.2, .2):
            bolt(s, (x, -.2, z), 'y', .016)
