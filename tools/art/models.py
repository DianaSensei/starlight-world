"""Every model of the game. Cells are 0.5 m, centred on the origin; +Y is the way a part points, +Z its front."""
import math

from kit import Shape

H = .25
PI = math.pi
ALL = {}


def model(fn):
    ALL[fn.__name__.rstrip('_').replace('__', '.')] = fn
    return fn


def S(n):
    return Shape(n)


# ------------------------------------------------------------------ frame
@model
def foundation(s):
    s.box((0, 0, 0), (.5, .5, .5), 'stone', .035)
    for x in (-1, 1):
        for z in (-1, 1):
            s.box((x * .12, .235, z * .12), (.225, .05, .225), 'stone2', .02)
    s.box((0, -.02, 0), (.515, .06, .515), 'stone2', .015)


@model
def foundation__leg(s):
    s.box((0, -.5, 0), (.36, 1, .36), 'stone2', .03)


@model
def bamboo(s):
    k = .205
    for a in (-k, k):
        for b in (-k, k):
            s.cyl((0, a, b), .036, .5, 'bamboo', 'x', 7, 0)
            s.cyl((a, 0, b), .04, .5, 'bamboo', 'y', 7, 0)
            s.cyl((a, b, 0), .036, .5, 'bamboo', 'z', 7, 0)
            s.cyl((a, -.02, b), .047, .02, 'bamboo2', 'y', 7, 0)
            for c in (-k, k):
                s.box((a, b, c), (.1, .1, .1), 'cream', .02)


@model
def wood(s):
    s.box((0, 0, 0), (.462, .462, .462), 'wood', .02)
    s.cage('wood2', .085, .25, .016)
    for z in (-1, 1):
        s.box((0, 0, z * .236), (.055, .34, .02), 'wood2', .006, (0, 0, .75))
        s.box((z * .236, 0, 0), (.02, .34, .055), 'wood2', .006, (.75, 0, 0))


@model
def iron(s):
    s.cage('iron', .062, .25, .01)
    for z in (-1, 1):
        s.box((0, 0, z * .218), (.035, .56, .022), 'iron2', .006, (0, 0, .785))
        s.box((z * .218, 0, 0), (.022, .56, .035), 'iron2', .006, (.785, 0, 0))
        s.box((0, z * .218, 0), (.56, .022, .035), 'iron2', .006, (0, .785, 0))
    for a in (-1, 1):
        for b in (-1, 1):
            for c in (-1, 1):
                s.box((a * .218, b * .218, c * .218), (.082, .082, .082), 'iron2', .012)


@model
def brick(s):
    s.box((0, 0, 0), (.478, .478, .478), 'mortar', .01)
    for i, y in enumerate((-.166, 0, .166)):
        o = .125 if i % 2 else 0
        for f in range(4):
            r = f * PI / 2
            for x in (-.25 + o, 0 + o, .25 + o):
                lo, hi = max(x - .115, -.25), min(x + .115, .192)
                if hi - lo < .05:
                    continue
                m, w = (lo + hi) / 2, hi - lo
                p = (math.cos(r) * m + math.sin(r) * .222, y, -math.sin(r) * m + math.cos(r) * .222)
                s.box(p, (w, .148, .056), 'brick', .012, (0, r, 0))
    for x in (-.125, .125):
        s.box((x, .222, 0), (.23, .056, .48), 'brick', .012)
        s.box((x, -.222, 0), (.23, .056, .48), 'brick', .012)


@model
def glass(s):
    s.cage('white', .04, .25, .008)


@model
def glass__pane(s):
    s.box((0, 0, 0), (.47, .47, .47), 'glass', .01)


@model
def wedge(s):
    # Slope rises from the front (+Z) to the back, like the collision shape.
    t = Shape('x')
    t.bm.free()
    s.prism([(-.25, -.25), (.25, -.25), (.25, .25)], -.25, .25, 'wood', .018)
    # prism slopes along X; turn it so the high side sits at -Z.
    from mathutils import Matrix
    s.bm.transform(Matrix.Rotation(PI / 2, 4, 'Y'))
    for x in (-.17, 0, .17):
        s.box((x, .012, .012), (.05, .03, .66), 'wood2', .008, (PI / 4, 0, 0))


@model
def float_(s):
    s.box((0, 0, 0), (.49, .49, .49), 'foam', .09)
    for x in (-.14, .14):
        s.box((x, 0, 0), (.05, .505, .505), 'white', .09)


@model
def ice(s):
    s.box((0, 0, 0), (.496, .496, .496), 'ice', .03)
    s.box((.05, .02, .03), (.2, .3, .15), 'snow', .05, (.4, .7, .2))


@model
def pad(s):
    s.box((0, -.16, 0), (.5, .18, .5), 'dark', .03)
    for x in (-.13, .13):
        for z in (-.13, .13):
            for y in (-.05, .02, .09):
                s.torus((x, y, z), .05, .013, 'steel', 'y', 12, 6)
    s.box((0, .175, 0), (.48, .12, .48), 'pink', .05)
    s.torus((0, .232, 0), .13, .02, 'white', 'y', 24, 6)


# ----------------------------------------------------------------- motion
def tyre(s, hub, w=.26):
    s.torus((0, 0, 0), .295, .092, 'rubber', 'y', 24, 7)
    s.cyl((0, 0, 0), .3, w * .72, 'rubber', 'y', 24, 0)
    for i in range(18):
        a = i / 18 * math.tau
        s.box((math.cos(a) * .372, 0, math.sin(a) * .372), (.03, w * .7, .045), 'dark', 0, (0, -a, 0))
    s.cyl((0, .03, 0), .2, w * .9, hub, 'y', 20, .02)
    for i in range(5):
        a = i / 5 * math.tau
        s.cyl((math.cos(a) * .12, .15, math.sin(a) * .12), .028, .02, 'iron2', 'y', 8, .004)


@model
def wheel(s):
    tyre(s, 'woodpaint')
    s.cyl((0, .15, 0), .06, .06, 'wood2', 'y', 14, .012)


@model
def motor(s):
    tyre(s, 'paint')
    s.cyl((0, .16, 0), .085, .07, 'copper', 'y', 16, .015)
    s.cyl((0, -.17, 0), .13, .12, 'iron2', 'y', 16, .015)


@model
def hinge(s):
    s.box((0, -.06, 0), (.5, .38, .3), 'iron2', .025)
    s.cyl((0, .2, 0), .055, .5, 'brass', 'x', 14, .012)
    for x in (-.17, .17):
        s.box((x, .12, 0), (.09, .2, .16), 'iron', .02)
    s.box((0, -.06, .155), (.2, .12, .02), 'paint', .01)


@model
def rotor(s):
    s.box((0, -.1, 0), (.5, .3, .5), 'iron2', .035)
    s.cyl((0, .1, 0), .22, .12, 'iron', 'y', 24, .015)
    s.cyl((0, .2, 0), .235, .085, 'paint', 'y', 24, .02)
    for i in range(6):
        a = i / 6 * math.tau
        s.cyl((math.cos(a) * .165, .247, math.sin(a) * .165), .022, .015, 'steel', 'y', 8, .003)


@model
def piston(s):
    s.box((0, -.05, 0), (.4, .4, .4), 'iron2', .03)
    s.box((0, -.05, 0), (.42, .07, .42), 'paint', .015)
    s.cyl((0, .17, 0), .13, .06, 'iron', 'y', 18, .01)


@model
def piston__rod(s):
    # One metre long, base at the origin; drawn stretched to the present reach.
    s.cyl((0, .5, 0), .065, 1, 'steel', 'y', 14, .008)


@model
def fan(s):
    s.box((0, -.2, 0), (.34, .1, .34), 'iron2', .02)
    s.cyl((0, -.06, 0), .07, .22, 'iron', 'y', 14, .01)
    s.torus((0, .1, 0), .455, .032, 'paint', 'y', 32, 8)
    for i in range(3):
        a = i / 3 * math.tau + .3
        s.rod((0, -.05, 0), (math.cos(a) * .45, .08, math.sin(a) * .45), .013, 'iron2', 6)


@model
def fan__spin(s):
    s.cyl((0, .1, 0), .06, .09, 'copper', 'y', 14, .015)
    for i in range(4):
        a = i / 4 * math.tau
        s.box((math.cos(a) * .22, .1, math.sin(a) * .22), (.37, .014, .1), 'white', .005, (.35, -a, 0))


@model
def prop(s):
    s.lathe((0, 0, 0), [(0, -.25), (.12, -.25), (.13, -.1), (.1, .06), (.05, .1)], 'iron2', 16)
    s.torus((0, .1, 0), .235, .022, 'paint', 'y', 24, 8)
    for i in range(3):
        a = i / 3 * math.tau
        s.rod((math.cos(a) * .1, 0, math.sin(a) * .1), (math.cos(a) * .232, .09, math.sin(a) * .232), .012, 'iron2', 6)


@model
def prop__spin(s):
    s.lathe((0, .1, 0), [(.05, -.03), (.05, .02), (.03, .07), (0, .09)], 'brass', 12)
    for i in range(3):
        a = i / 3 * math.tau
        s.box((math.cos(a) * .125, .11, math.sin(a) * .125), (.17, .012, .11), 'brass', .004, (.55, -a, 0))


def balloon_(s, surf, mark):
    s.box((0, -.17, 0), (.3, .16, .3), 'iron2', .03)
    s.torus((0, -.06, 0), .08, .02, 'brass', 'y', 16, 6)
    for i in range(6):
        a = i / 6 * math.tau
        s.rod((0, -.06, 0), (math.cos(a) * 1.0, .85, math.sin(a) * 1.0), .012, 'cream', 5)
    prof = [(.42, .42)] + [(2.2 * math.cos(t), 2.4 + 2.2 * math.sin(t)) for t in [(-1.25 + i * .24) for i in range(11)]] + [(0, 4.58)]
    s.lathe((0, 0, 0), prof, surf, 32, .022)
    s.torus((0, .42, 0), .42, .05, mark, 'y', 24, 8)
    s.torus((0, 2.4, 0), 2.19, .055, mark, 'y', 48, 8)


@model
def balloon(s):
    balloon_(s, 'paperdim', 'brass')


@model
def hydro(s):
    balloon_(s, 'paperdim', 'red')
    s.torus((0, 3.2, 0), 2.05, .05, 'red', 'y', 48, 8)


@model
def rocket(s):
    s.lathe((0, 0, 0), [(.08, -.25), (.13, -.25), (.075, -.15), (.15, -.1), (.17, .02), (.14, .15), (.06, .24), (0, .26)], 'paint', 20)
    s.torus((0, -.02, 0), .168, .016, 'steel', 'y', 20, 6)
    for i in range(4):
        a = i / 4 * math.tau + PI / 4
        s.box((math.cos(a) * .18, -.14, math.sin(a) * .18), (.12, .16, .025), 'red', .008, (0, -a, 0))


@model
def belt(s):
    s.box((0, -.06, 0), (.5, .34, .44), 'iron2', .02)
    for z in (-.2, .2):
        s.cyl((0, .13, z), .055, .46, 'steel', 'x', 14, .01)
    for x in (-.235, .235):
        s.box((x, .12, 0), (.03, .16, .5), 'paint', .01)


@model
def belt__top(s):
    s.box((0, .195, 0), (.43, .03, .5), 'rubber', .006)
    s.prism([(-.09, -.02), (0, .09), (.09, -.02), (.09, .05), (0, .16), (-.09, .05)], 0, .012, 'yellow', 0)
    from mathutils import Matrix
    n = 14 + 0
    s.bm.verts.ensure_lookup_table()
    for v in s.bm.verts[-12:]:
        x, y, z = v.co
        v.co = (x, .212 + z * .5, y - .05)


@model
def clamp(s):
    s.box((0, -.13, 0), (.4, .24, .4), 'iron2', .03)
    s.cyl((0, .02, 0), .1, .08, 'copper', 'y', 16, .01)
    for i in range(4):
        a = i / 4 * math.tau + PI / 4
        c, d = math.cos(a), math.sin(a)
        s.box((c * .19, .07, d * .19), (.05, .2, .07), 'paint', .012, (0, -a, 0))
        s.box((c * .17, .19, d * .17), (.09, .05, .07), 'steel', .012, (0, -a, 0))


# ----------------------------------------------------------------- energy
@model
def battery(s):
    s.box((0, -.02, 0), (.44, .42, .44), 'dark', .035)
    s.box((0, -.02, 0), (.455, .17, .455), 'paint', .02)
    for x in (-.11, .11):
        s.cyl((x, .21, 0), .05, .07, 'copper' if x > 0 else 'steel', 'y', 14, .012)
    for i in range(4):
        s.box((-.12 + i * .08, -.02, .232), (.05, .1, .012), 'cyan', .004)


@model
def saltcell(s):
    s.lathe((0, 0, 0), [(0, -.25), (.21, -.25), (.21, .1), (.19, .13), (0, .13)], 'glass', 20)
    s.box((-.08, .02, 0), (.03, .42, .16), 'copper', .008)
    s.box((.08, .02, 0), (.03, .42, .16), 'iron', .008)
    s.torus((0, .12, 0), .2, .022, 'wood2', 'y', 20, 6)


@model
def solar(s):
    s.box((0, -.18, 0), (.2, .14, .2), 'iron2', .02)
    s.box((0, -.06, 0), (.06, .14, .06), 'iron', .01)
    s.box((0, .03, 0), (.5, .035, .5), 'steel', .01)
    for x in (-.16, 0, .16):
        for z in (-.16, 0, .16):
            s.box((x, .052, z), (.148, .012, .148), 'solar', .004)


@model
def turbine(s):
    s.box((0, -.2, 0), (.3, .1, .3), 'iron2', .02)
    s.cyl((0, 0, 0), .04, .4, 'steel', 'y', 12, .008)
    s.lathe((0, .22, -.06), [(0, -.16), (.06, -.14), (.085, 0), (.07, .16), (0, .2)], 'paint', 16, 0, (PI / 2, 0, 0))


@model
def turbine__spin(s):
    # Turns about the front axis; hub at y .22, z .16.
    s.ball((0, 0, .02), .065, 'red', seg=14)
    for i in range(3):
        a = i / 3 * math.tau
        s.box((math.cos(a) * .42, math.sin(a) * .42, 0), (.72, .1, .018), 'white', .007, (.3, 0, a))


@model
def generator(s):
    s.box((0, -.03, 0), (.48, .42, .48), 'iron2', .03)
    s.box((0, -.06, .236), (.26, .2, .03), 'dark', .01)
    s.box((0, -.06, .25), (.18, .12, .012), 'redglow', .004)
    s.cyl((-.14, .25, -.12), .05, .24, 'iron', 'y', 14, .01)
    s.torus((-.14, .36, -.12), .052, .012, 'dark', 'y', 14, 6)
    s.torus((.09, .2, .02), .1, .03, 'copper', 'y', 20, 8)


@model
def charger(s):
    s.box((0, -.19, 0), (.48, .12, .48), 'stone2', .025)
    s.box((0, .04, 0), (.34, .4, .28), 'paint', .05)
    s.box((0, .09, .145), (.2, .14, .012), 'cyan', .006)
    s.torus((.17, -.05, .08), .07, .017, 'dark', 'x', 16, 6)
    s.box((0, .245, 0), (.2, .02, .16), 'glow', .008)


# ------------------------------------------------------------------ logic
def base(s, surf='pcb', h=.09):
    s.box((0, -.25 + h / 2, 0), (.42, h, .42), 'white', .025)
    s.box((0, -.25 + h, 0), (.36, .025, .36), surf, .008)


def gate(s, pts, surf):
    base(s)
    s.prism(pts, -.045, .045, surf, .014)
    from mathutils import Matrix
    n = 0
    s.bm.verts.ensure_lookup_table()


def flat(s, pts, y, h, surf, bevel=.014):
    """A plate cut from a polygon in the ground plane."""
    t = Shape('t')
    t.prism(pts, 0, h, surf, bevel)
    from mathutils import Matrix
    t.bm.transform(Matrix.Translation((0, y, 0)) @ Matrix.Rotation(-PI / 2, 4, 'X'))
    import bpy
    me = bpy.data.meshes.new('t')
    lay = t.layer
    t.bm.to_mesh(me)
    n = len(s.bm.faces)
    s.bm.from_mesh(me)
    s.bm.faces.ensure_lookup_table()
    k = s.keys.index(surf)
    for f in s.bm.faces[n:]:
        f[s.layer] = k
    t.bm.free()
    bpy.data.meshes.remove(me)


@model
def seat(s):
    s.box((0, -.17, -.01), (.42, .14, .42), 'wood2', .03)
    s.box((0, -.075, .02), (.38, .08, .36), 'paint', .035)
    s.box((0, .13, -.19), (.38, .42, .08), 'paint', .035)
    s.rod((0, -.1, .2), (0, .12, .27), .018, 'iron', 8)
    s.torus((0, .14, .26), .1, .016, 'dark', 'y', 20, 6, 1, (.7, 0, 0))


@model
def autopilot(s):
    base(s)
    s.box((0, -.02, 0), (.26, .22, .26), 'paint', .05)
    s.box((0, 0, .135), (.18, .09, .012), 'black', .02)
    for x in (-.045, .045):
        s.ball((x, 0, .14), .02, 'cyan', seg=10)
    s.rod((0, .08, 0), (0, .19, 0), .01, 'steel')
    s.ball((0, .2, 0), .028, 'red', seg=10)


@model
def beacon(s):
    s.cyl((0, -.21, 0), .15, .08, 'stone2', 'y', 18, .015)
    s.cyl((0, .15, 0), .022, .7, 'bamboo', 'y', 10, .004)
    s.prism([(0, .24), (.34, .34), (0, .48)], -.012, .012, 'paint', .004)
    s.ball((0, .52, 0), .045, 'glow', seg=12)


@model
def gyro(s):
    base(s)
    s.torus((0, .01, 0), .17, .016, 'brass', 'x', 28, 6)
    s.torus((0, .01, 0), .145, .014, 'steel', 'z', 28, 6)


@model
def gyro__spin(s):
    s.cyl((0, 0, 0), .105, .035, 'copper', 'y', 24, .01)
    s.cyl((0, 0, 0), .014, .26, 'steel', 'y', 8, .003)


@model
def lever(s):
    base(s, 'dark')
    s.box((0, -.12, 0), (.1, .06, .2), 'iron2', .012)


@model
def lever__arm(s):
    s.rod((0, 0, 0), (0, .24, 0), .02, 'steel')
    s.ball((0, .26, 0), .055, 'red', seg=14)


@model
def plate(s):
    s.box((0, -.2, 0), (.5, .1, .5), 'iron2', .02)
    s.box((0, -.125, 0), (.44, .045, .44), 'paint', .015)
    s.box((0, -.13, .235), (.16, .05, .02), 'cyan', .005)


@model
def eye(s):
    base(s, 'dark')
    s.lathe((0, 0, 0), [(.16, -.16), (.17, -.06), (.15, .03), (.1, .08), (0, .08)], 'paint', 22)
    s.ball((0, .06, 0), .085, 'black', seg=16)
    s.ball((0, .12, 0), .035, 'redglow', seg=12)


@model
def altimeter(s):
    base(s)
    s.cyl((0, -.03, 0), .15, .2, 'paint', 'y', 22, .025)
    s.cyl((0, .08, 0), .12, .02, 'white', 'y', 22, .004)
    s.box((.03, .097, 0), (.1, .01, .016), 'red', .002, (0, .6, 0))


@model
def thermo(s):
    base(s)
    s.box((0, .03, 0), (.14, .34, .06), 'white', .025)
    s.ball((0, -.07, .035), .035, 'redglow', seg=12)
    s.box((0, .04, .036), (.018, .18, .012), 'redglow', .004)


@model
def lightsensor(s):
    base(s)
    s.lathe((0, 0, 0), [(.13, -.15), (.13, -.08), (.09, -.02), (0, .02)], 'glass', 18)
    s.ball((0, -.09, 0), .06, 'yellow', seg=12)


def chipface(s, surf):
    base(s)
    s.box((0, -.1, 0), (.3, .11, .3), 'chip', .02)
    for i in range(4):
        for z in (-1, 1):
            s.box((-.105 + i * .07, -.13, z * .17), (.025, .05, .05), 'steel', .004)


@model
def and_(s):
    chipface(s, 'yellow')
    flat(s, [(-.1, -.1), (0, -.1), (.05, -.087), (.087, -.05), (.1, 0), (.087, .05), (.05, .087), (0, .1), (-.1, .1)], -.045, .03, 'yellow', .006)


@model
def or_(s):
    chipface(s, 'cyan')
    flat(s, [(-.1, -.1), (0, -.09), (.07, -.05), (.12, 0), (.07, .05), (0, .09), (-.1, .1), (-.06, 0)], -.045, .03, 'cyan', .006)


@model
def not_(s):
    chipface(s, 'red')
    flat(s, [(-.09, -.1), (.06, 0), (-.09, .1)], -.045, .03, 'red', .006)
    s.cyl((.09, -.03, 0), .025, .03, 'red', 'y', 12, .005)


@model
def timer(s):
    base(s)
    s.lathe((0, 0, 0), [(.12, -.15), (.12, -.13), (.09, -.1), (.02, 0), (.09, .1), (.12, .13), (.12, .15)], 'glass', 18)
    for y in (-.15, .15):
        s.cyl((0, y, 0), .14, .03, 'brass', 'y', 20, .008)
    s.lathe((0, 0, 0), [(0, -.135), (.095, -.13), (0, -.05)], 'yellow', 14)


@model
def pulse(s):
    chipface(s, 'pink')
    flat(s, [(-.12, -.02), (-.05, -.02), (-.02, .08), (.03, -.06), (.06, .02), (.12, .02), (.12, -.02), (.08, -.02), (.03, -.12), (-.02, .02), (-.03, -.06), (-.12, -.06)], -.045, .03, 'pink', 0)


@model
def memory(s):
    chipface(s, 'blue')
    for i in range(3):
        s.box((0, -.03, -.08 + i * .08), (.2, .03, .045), 'blue', .008)


@model
def radio(s):
    base(s)
    s.box((0, -.06, 0), (.28, .18, .16), 'paint', .035)
    s.cyl((-.06, -.06, .085), .05, .015, 'dark', 'z', 16, .004)
    s.rod((.1, 0, 0), (.16, .3, 0), .009, 'steel')
    s.ball((.16, .3, 0), .02, 'redglow', seg=10)


# ------------------------------------------------------------------ goods
@model
def icebox(s):
    s.box((0, -.03, 0), (.49, .43, .49), 'white', .05)
    s.box((0, .2, 0), (.5, .09, .5), 'paint', .035)
    s.box((0, .13, .248), (.12, .05, .03), 'steel', .01)
    s.box((0, -.06, .248), (.14, .14, .01), 'blue', .004, (0, 0, PI / 4))


@model
def stall(s):
    s.box((0, -.04, 0), (.48, .4, .42), 'wood', .02)
    s.box((0, .185, .01), (.56, .05, .52), 'wood2', .015)
    s.box((0, -.03, .216), (.4, .28, .02), 'paint', .008)
    s.lathe((0, -.03, .228), [(0, .012), (.075, .012), (.08, 0), (0, 0)], 'yellow', 20, rot=(PI / 2, 0, 0))
    for x in (-.235, .235):
        s.cyl((x, .54, -.2), .017, .7, 'bamboo', 'y', 10, .004)
        s.cyl((x, .5, .2), .017, .62, 'bamboo', 'y', 10, .004)
    for i in range(6):
        x = -.275 + i * .11
        surf = 'paint' if i % 2 == 0 else 'white'
        s.box((x, .875, .05), (.112, .02, .72), surf, .006, (.2, 0, 0))
        s.cyl((x, .795, .402), .055, .016, surf, 'z', 16, .004)
    s.box((.2, .235, .13), (.09, .06, .07), 'iron2', .012)
    s.box((.2, .268, .13), (.045, .008, .01), 'dark', .002)


@model
def heater(s):
    s.box((0, -.08, 0), (.48, .32, .48), 'iron2', .03)
    s.cyl((0, .1, 0), .2, .05, 'dark', 'y', 24, .01)
    for r in (.06, .11, .16):
        s.torus((0, .128, 0), r, .013, 'redglow', 'y', 24, 6)
    s.cyl((.14, -.1, .245), .03, .025, 'paint', 'z', 12, .005)


@model
def cooler(s):
    s.box((0, 0, 0), (.49, .48, .44), 'white', .035)
    s.torus((0, .02, .222), .16, .016, 'steel', 'z', 26, 6)
    for i in range(5):
        a = i / 5 * math.tau
        s.box((math.cos(a) * .08, .02 + math.sin(a) * .08, .222), (.13, .05, .01), 'cyan', .004, (.4, 0, a))
    s.box((0, -.2, .225), (.3, .03, .012), 'blue', .004)


@model
def furnace(s):
    s.lathe((0, 0, 0), [(0, -.25), (.25, -.25), (.26, -.1), (.24, .08), (.15, .2), (.12, .25), (.08, .25), (.08, .15), (0, .15)], 'brick', 22)
    s.torus((0, -.22, 0), .245, .03, 'stone2', 'y', 22, 6)
    s.box((0, -.1, .225), (.17, .15, .06), 'dark', .03)
    s.box((0, -.12, .252), (.11, .08, .012), 'redglow', .02)
    s.torus((0, .245, 0), .1, .02, 'stone2', 'y', 20, 6)


@model
def stove(s):
    # Clay stove with a pot of water on it.
    s.lathe((0, 0, 0), [(0, -.25), (.24, -.25), (.25, -.18), (.22, -.04), (.23, .0), (.17, .0), (.15, -.08), (0, -.08)], 'brick', 22)
    s.box((0, -.17, .215), (.16, .1, .06), 'dark', .02)
    s.box((0, -.185, .243), (.1, .05, .012), 'redglow', .01)
    for i in range(3):
        a = i / 3 * math.tau + .5
        s.box((math.cos(a) * .19, .015, math.sin(a) * .19), (.06, .04, .05), 'stone2', .012, (0, -a, 0))
    s.lathe((0, 0, 0), [(0, .03), (.12, .03), (.17, .08), (.175, .17), (.19, .18), (.18, .19), (.16, .18), (.155, .15), (0, .15)], 'iron2', 24)
    s.lathe((0, 0, 0), [(0, .152), (.154, .152), (0, .1521)], 'cyan', 20)
    for x in (-1, 1):
        s.torus((x * .19, .13, 0), .035, .01, 'dark', 'z', 12, 6)


@model
def drill(s):
    s.box((0, -.12, 0), (.42, .26, .42), 'yellow', .035)
    s.cyl((0, .03, 0), .13, .06, 'iron2', 'y', 18, .01)


@model
def drill__spin(s):
    s.lathe((0, 0, 0), [(.1, .04), (.11, .1), (.08, .2), (.05, .3), (0, .42)], 'steel', 14)
    for i in range(14):
        a = i * .8
        y = .07 + i * .022
        r = .115 - i * .0065
        s.box((math.cos(a) * r, y, math.sin(a) * r), (.05, .022, .06), 'iron', .005, (0, -a, .3))


@model
def table(s):
    s.box((0, .215, 0), (.5, .07, .5), 'wood', .018)
    for x in (-.2, .2):
        for z in (-.2, .2):
            s.box((x, -.03, z), (.06, .44, .06), 'wood2', .012)
    s.box((0, .09, 0), (.4, .03, .4), 'cloth', .01)


# -------------------------------------------------------------------- fun
@model
def lamp(s):
    s.cyl((0, -.23, 0), .07, .05, 'wood2', 'y', 14, .01)
    s.lathe((0, 0, 0), [(.075, -.2), (.13, -.16), (.18, -.08), (.2, 0), (.18, .08), (.13, .16), (.075, .2)], 'paper', 24, .05)
    s.cyl((0, .215, 0), .08, .04, 'red', 'y', 16, .008)
    s.torus((0, .245, 0), .025, .007, 'brass', 'z', 12, 5)


@model
def horn(s):
    base(s, 'dark')
    s.lathe((0, -.02, 0), [(.05, -.13), (.06, 0), (.1, .1), (.2, .2), (.21, .2), (.12, .09), (0, .02)], 'brass', 24)


@model
def firework(s):
    s.box((0, -.2, 0), (.4, .1, .4), 'wood2', .02)
    for x in (-.1, .1):
        for z in (-.1, .1):
            s.cyl((x, .03, z), .075, .4, 'paint', 'y', 16, .01)
            s.torus((x, .2, z), .07, .012, 'yellow', 'y', 16, 5)


# ------------------------------------------------------------------ cargo
@model
def c_crate(s):
    s.box((0, 0, 0), (.4, .4, .4), 'wood', .015)
    s.cage('wood2', .055, .215, .01)
    s.box((0, 0, .205), (.05, .44, .02), 'wood2', .006, (0, 0, .785))
    s.box((0, 0, -.205), (.05, .44, .02), 'wood2', .006, (0, 0, .785))


@model
def c_pack(s):
    # Woven basket of goods with a cloth tied over it, dyed like what is inside.
    s.box((0, -.03, 0), (.4, .34, .4), 'thatch', .05)
    for y in (-.15, -.06, .03):
        s.box((0, y, 0), (.415, .03, .415), 'bamboo', .012)
    s.box((0, .145, 0), (.42, .08, .42), 'cloth', .035)
    s.lathe((0, 0, 0), [(0, .24), (.03, .235), (.05, .2), (.09, .18), (0, .17)], 'cloth', 14)
    s.box((0, .02, .21), (.13, .13, .012), 'white', .005)


@model
def g_cup(s):
    s.lathe((0, 0, 0), [(0, 0), (.036, 0), (.05, .1), (.044, .1), (.04, .085), (0, .085)], 'white', 16)
    s.lathe((0, 0, 0), [(0, .088), (.043, .088), (0, .0885)], 'paint', 16)
    s.lathe((0, 0, 0), [(.041, .025), (.045, .06), (.049, .06), (.045, .025), (.041, .025)], 'paint', 16)
    s.cyl((.015, .12, 0), .006, .09, 'red', 'y', 8, .001, rot=(0, 0, -.25))


@model
def g_bowl(s):
    s.lathe((0, 0, 0), [(0, 0), (.035, 0), (.04, .015), (.07, .055), (.064, .058), (0, .045)], 'white', 18)
    s.lathe((0, 0, 0), [(0, .068), (.03, .066), (.061, .053), (0, .05)], 'paint', 18)
    for i in range(3):
        a = i * 2.1
        s.ball((math.cos(a) * .024, .068, math.sin(a) * .024), .013, 'leaf2' if i else 'egg', seg=8)


@model
def g_ball(s):
    for x, y, z in ((-.035, .035, .015), (.036, .035, .02), (0, .035, -.035), (0, .088, 0)):
        s.ball((x, y, z), .037, 'paint', seg=10)
    s.box((0, .004, 0), (.15, .008, .12), 'leaf2', .003)


@model
def g_bar(s):
    for y, r in ((.017, .1), (.05, -.16), (.083, .25)):
        s.box((0, y, 0), (.12, .031, .07), 'paint', .009, (0, r, 0))


@model
def g_sack(s):
    s.lathe((0, 0, 0), [(0, 0), (.05, 0), (.062, .03), (.055, .07), (.026, .095), (.045, .12), (.02, .115), (0, .105)], 'thatch', 14)
    s.lathe((0, 0, 0), [(.027, .088), (.034, .095), (.027, .102), (.02, .095), (.027, .088)], 'paint', 14)
    s.box((0, .045, .057), (.04, .04, .012), 'paint', .004, (-.12, 0, 0))


@model
def c_heavy(s):
    s.box((0, 0, 0), (.46, .46, .46), 'iron2', .03)
    s.box((0, 0, 0), (.482, .07, .482), 'yellow', .012)
    s.box((0, 0, 0), (.07, .475, .475), 'iron', .012)
    for x in (-.18, .18):
        for y in (-.18, .18):
            s.cyl((x, y, .23), .025, .02, 'steel', 'z', 8, .004)
            s.cyl((x, y, -.23), .025, .02, 'steel', 'z', 8, .004)


@model
def c_pho(s):
    s.lathe((0, 0, 0), [(0, -.21), (.17, -.21), (.2, -.17), (.21, .09), (.215, .1), (.215, .115), (0, .115)], 'steel', 26)
    s.lathe((0, .115, 0), [(.205, 0), (.17, .04), (.08, .065), (0, .07)], 'steel', 26)
    s.ball((0, .2, 0), .03, 'red', seg=12)
    for x in (-1, 1):
        s.torus((x * .215, .03, 0), .05, .013, 'dark', 'x', 14, 6)
    s.torus((0, -.05, 0), .209, .012, 'red', 'y', 26, 6)


@model
def c_cream(s):
    s.box((0, -.02, 0), (.4, .36, .4), 'white', .05)
    s.box((0, .17, 0), (.41, .06, .41), 'pink', .03)
    s.lathe((0, 0, .205), [(0, -.1), (.05, .0), (.055, .02)], 'bamboo', 12)
    s.ball((0, .05, .21), .058, 'pink', seg=12)


@model
def c_eggs(s):
    s.lathe((0, 0, 0), [(0, -.2), (.15, -.2), (.2, -.02), (.21, 0), (.19, 0), (.15, -.1), (0, -.1)], 'thatch', 22, .03)
    s.torus((0, 0, 0), .2, .02, 'bamboo2', 'y', 22, 6)
    for i in range(6):
        a = i / 6 * math.tau
        s.ball((math.cos(a) * .105, 0, math.sin(a) * .105), .062, 'egg', (1, 1.3, 1), 12)
    s.ball((0, .035, 0), .062, 'egg', (1, 1.3, 1), 12)
    s.torus((0, 0, 0), .19, .014, 'bamboo2', 'z', 24, 6, .5)


@model
def c_melon(s):
    s.ball((0, 0, 0), .22, 'melon', (1, .96, 1), 22)
    for i in range(8):
        a = i / 8 * PI
        s.torus((0, 0, 0), .213, .012, 'melon2', 'x', 28, 5, 1, (0, a, 0))
    s.rod((0, .2, 0), (.03, .27, 0), .012, 'bamboo2')


@model
def c_boom(s):
    s.cyl((0, 0, 0), .2, .4, 'red', 'y', 24, .02)
    for y in (-.13, .13):
        s.torus((0, y, 0), .2, .015, 'yellow', 'y', 24, 6)
    s.box((0, 0, .2), (.15, .12, .02), 'yellow', .006)
    s.rod((0, .2, 0), (.05, .28, .02), .01, 'cream')


@model
def c_core(s):
    s.ball((0, 0, 0), .19, 'glow', seg=20)
    for ax in 'xyz':
        s.torus((0, 0, 0), .215, .02, 'brass', ax, 30, 8)


# ------------------------------------------------------------- characters
@model
def b_body(s):
    prof = [(0, -.31), (.13, -.3), (.215, -.24), (.255, -.14), (.27, 0), (.268, .12), (.245, .24), (.195, .34), (.11, .41), (0, .43)]
    s.lathe((0, 0, 0), prof, 'paper', 28, .028)
    for y, r in ((-.24, .216), (-.02, .27), (.2, .254)):
        s.torus((0, y, 0), r - .004, .008, 'cream', 'y', 28, 5)
    s.cyl((0, -.3, 0), .13, .04, 'wood2', 'y', 18, .01)


@model
def b_face(s):
    for x in (-1, 1):
        s.ball((x * .085, .13, .235), .042, 'eye', (.8, 1.25, .5), 14)
        s.ball((x * .073, .15, .258), .013, 'white', seg=8)
        s.ball((x * .15, .06, .205), .032, 'pink', (1, .6, .4), 10)
    s.torus((0, .072, .247), .03, .008, 'eye', 'z', 16, 5, .5, (0, 0, PI))


@model
def b_foot(s):
    s.ball((0, 0, .025), .085, 'wood2', (.85, .6, 1.25), 14)


@model
def b_hand(s):
    s.ball((0, 0, 0), .06, 'cream', seg=12)


@model
def h_cap(s):
    s.cyl((0, .4, 0), .12, .05, 'wood2', 'y', 18, .012)
    s.torus((0, .45, 0), .03, .009, 'brass', 'z', 14, 6)


@model
def h_cone(s):
    s.lathe((0, .3, 0), [(.36, 0), (.35, .02), (.18, .15), (0, .27)], 'thatch', 24, .02)
    s.lathe((0, .3, 0), [(.35, 0), (0, .2)], 'bamboo2', 24)


@model
def h_chef(s):
    s.cyl((0, .4, 0), .165, .1, 'white', 'y', 20, .015)
    for i in range(5):
        a = i / 5 * math.tau
        s.ball((math.cos(a) * .09, .52, math.sin(a) * .09), .11, 'white', seg=12)
    s.ball((0, .56, 0), .12, 'white', seg=12)


@model
def h_wool(s):
    s.ball((0, .3, 0), .235, 'red', (1, .75, 1), 20)
    s.torus((0, .27, 0), .225, .04, 'white', 'y', 24, 8)
    s.ball((0, .5, 0), .06, 'white', seg=10)


@model
def h_band(s):
    s.torus((0, .27, 0), .232, .028, 'red', 'y', 24, 8)
    s.box((-.06, .25, -.26), (.05, .15, .02), 'red', .006, (.3, 0, .4))
    s.box((.05, .24, -.26), (.05, .15, .02), 'red', .006, (.3, 0, -.3))


# -------------------------------------------------------------- resources
@model
def n_bamboo(s):
    for i, (x, z, h, t) in enumerate([(0, 0, 4.2, .02), (.3, .12, 3.6, .05), (-.22, .22, 3.9, -.04), (.1, -.3, 3.2, .06), (-.3, -.18, 3.4, -.06)]):
        n = int(h / .7)
        at = lambda k: (x + t * k * 1.4, k * .7, z)  # noqa: B023, E731
        for k in range(n):
            r = .066 - k * .004
            s.rod(at(k), at(k + 1), r, 'leaf2' if k % 3 == 2 else 'green', 9)
            s.cyl(at(k + 1), r + .007, .035, 'leaf2', 'y', 9, 0)
        for k in range(9):
            a = k * 2.4 + i
            u = n - .1 - (k // 2) * .55
            s.frond((x + t * u * 1.4, u * .7, z), a, .3, (.03, .13, .1, .01), 'leaf2' if k % 2 else 'leaf', .5, .45)


def tree(s, trunk, crown, crown2, h=1.7, seed=0):
    s.cyl((0, h / 2, 0), .2, h, trunk, 'y', 12, .02, .14)
    for i in range(4):
        a = i * PI / 2 + .4
        s.box((math.cos(a) * .2, .06, math.sin(a) * .2), (.32, .12, .1), trunk, .04, (0, -a, .25))
    for i, (x, y, z, r) in enumerate([(0, h + .75, 0, .95), (.6, h + .35, .2, .65), (-.55, h + .4, .35, .62), (.05, h + .3, -.65, .66), (-.2, h + 1.35, .1, .6)]):
        s.rock((x, y, z), r, crown if i % 2 else crown2, seed + i * 1.7, .82, 3)


@model
def n_wood(s):
    tree(s, 'wood2', 'leaf', 'leaf2')


@model
def n_latex(s):
    tree(s, 'stone', 'leaf2', 'green', 2.1, 3)
    s.torus((0, 1.0, 0), .19, .018, 'cream', 'y', 14, 6, 1, (.35, 0, 0))
    s.lathe((0, .72, .24), [(0, 0), (.08, .01), (.1, .1), (.085, .1), (0, .03)], 'wood', 14)
    s.cyl((0, .8, .24), .08, .01, 'white', 'y', 14, 0)


@model
def n_rice(s):
    for i in range(16):
        a = i * 2.4
        r = .08 + .5 * math.sqrt(i / 16)
        x, z = math.cos(a) * r, math.sin(a) * r
        h = .62 + (i % 4) * .07
        for k in range(3):
            b = a + k * 2.1
            s.box((x + math.cos(b) * .05, h * .42, z + math.sin(b) * .05), (.028, h * .85, .008), 'leaf2' if k else 'leaf', 0, (.18 * math.sin(b), -b, .22 * math.cos(b)))
        s.rod((x, h * .5, z), (x + math.cos(a) * .1, h + .1, z + math.sin(a) * .1), .008, 'green', 5)
        for k in range(5):
            u = k / 5
            s.ball((x + math.cos(a) * (.1 + u * .13), h + .1 - u * u * .16, z + math.sin(a) * (.1 + u * .13)), .024, 'yellow', (1, 1.35, 1), 6)


@model
def n_beans(s):
    for i, (x, z) in enumerate([(0, 0), (.45, .2), (-.4, .28), (.1, -.45), (-.3, -.3)]):
        h = .85 + (i % 3) * .12
        s.rod((x, 0, z), (x, h, z), .014, 'bamboo2', 6)
        for k in range(7):
            a = k * 2.3 + i
            y = .16 + k * h * .12
            s.ball((x + math.cos(a) * .11, y, z + math.sin(a) * .11), .1, 'leaf' if k % 2 else 'leaf2', (1, .35, 1), 8)
            if k % 2:
                s.rod((x + math.cos(a + 1) * .1, y, z + math.sin(a + 1) * .1), (x + math.cos(a + 1) * .15, y - .17, z + math.sin(a + 1) * .15), .02, 'green', 6)


@model
def n_tea(s):
    for i, (x, z, r) in enumerate([(0, 0, .42), (.55, .2, .33), (-.5, .15, .35), (.08, -.52, .34)]):
        s.rock((x, r * .72, z), r, 'pine' if i % 2 else 'leaf', i * 1.7, .8, 3)
        for k in range(8):
            a = k * 2.4 + i
            q = .35 + (k % 3) * .22
            s.ball((x + math.cos(a) * r * q, r * (.72 + .8 * math.sqrt(1 - q * q)) - .02, z + math.sin(a) * r * q), .05, 'leaf2', (.6, 1.3, .6), 6)


@model
def n_chili(s):
    for i, (x, z) in enumerate([(0, 0), (.42, .25), (-.42, .2), (.05, -.45)]):
        s.rod((x, 0, z), (x, .4, z), .022, 'wood2', 6)
        s.rock((x, .5, z), .27, 'leaf' if i % 2 else 'pine', i * 2.1, .85, 2)
        for k in range(7):
            a = k * 2.4 + i
            y = .36 + (k % 3) * .12
            px, pz = x + math.cos(a) * .25, z + math.sin(a) * .25
            s.lathe((px, y, pz), [(0, -.13), (.012, -.09), (.028, -.02), (.02, .015), (0, .02)], 'red', 7, 0, (.15 * math.sin(a), 0, .25 * math.cos(a)))


@model
def n_coconut(s):
    # A short palm with the nuts in reach.
    for i in range(4):
        s.cyl((i * i * .02, .22 + i * .4, 0), .13 - i * .011, .46, 'wood' if i % 2 else 'wood2', 'y', 10, .015, None, (0, 0, -i * .045))
    for i in range(9):
        s.frond((.19, 1.66, 0), i / 9 * math.tau + .2, .36, (.07, .26, .24, .16, .02), 'leaf' if i % 2 else 'leaf2', .75 if i % 2 else .45, .42)
    for i in range(5):
        a = i * 1.3
        s.ball((.17 + math.cos(a) * .17, 1.62 - (i % 2) * .1, math.sin(a) * .17), .115, 'green' if i % 3 == 1 else 'wood2', (1, 1.12, 1), 10)
    for x, z in ((.5, .35), (-.4, .42), (-.2, -.5)):
        s.ball((x, .1, z), .115, 'wood2', (1.1, .95, 1), 10)


def ore(s, stone, vein, seed):
    s.rock((0, .3, 0), .72, stone, seed, .78, 3)
    s.rock((.55, .12, .3), .38, stone, seed + 1, .8, 2)
    s.rock((-.5, .1, -.3), .42, stone, seed + 2, .75, 2)
    for i in range(11):
        a = i * 2.4 + seed
        u = .25 + (i % 4) * .2
        r = .7 * math.cos(math.asin(min(.95, u)))
        s.box((math.cos(a) * r * .97, .3 + u * .54, math.sin(a) * r * .97), (.17, .15, .15), vein, .03, (a, u * 3, a * .7))


@model
def n_stone(s):
    ore(s, 'stone', 'stone2', 1)


@model
def n_ironore(s):
    ore(s, 'stone2', 'ironore', 4)


@model
def n_copperore(s):
    ore(s, 'stone', 'copperore', 7)


@model
def n_sulfur(s):
    ore(s, 'dark', 'sulfur', 9)


@model
def n_limestone(s):
    for i, (x, z, r) in enumerate([(0, 0, .62), (.5, .3, .42), (-.45, .2, .4), (.1, -.5, .38)]):
        for k in range(3):
            s.cyl((x, .1 + k * .2, z), r * (1 - k * .16), .19, 'lime' if k % 2 else 'cream', 'y', 9, .04, r * (.94 - k * .16), (0, i + k, 0))


@model
def n_sand(s):
    s.lathe((0, 0, 0), [(1.0, -.05), (.8, .12), (.5, .35), (.2, .52), (0, .56)], 'sand', 20)
    s.lathe((.6, 0, .4), [(.5, -.05), (.3, .14), (0, .25)], 'sand', 16)


@model
def n_ice(s):
    for i, (x, z, h, r, t) in enumerate([(0, 0, 1.5, .28, .08), (.4, .15, .95, .22, .35), (-.38, .1, 1.1, .24, -.3), (.1, -.4, .8, .2, .2), (-.15, .42, .65, .18, -.15)]):
        s.cyl((x, h * .45, z), r, h * .9, 'ice', 'y', 6, .02, r * .8, (0, i, t * -.6))
        s.cyl((x + t * h * .55, h * 1.0, z), r * .8, h * .3, 'ice', 'y', 6, .01, .01, (0, i, t * -.6))


# ------------------------------------------------------------------- town
def roof(s, w, d, y, h, surf, over=.35):
    a = math.atan2(h, d / 2)
    l = math.hypot(h, d / 2) + over
    for z in (-1, 1):
        s.box((0, y + h / 2 - over * .25, z * (d / 4 + over * .4)), (w + over * 2, .12, l), surf, .03, (z * a, 0, 0))
        for i in range(int((w + over * 2) / .3)):
            x = -(w / 2 + over) + .15 + i * .3
            s.box((x, y + h / 2 - over * .25 + .07, z * (d / 4 + over * .4)), (.07, .07, l), surf, .025, (z * a, 0, 0))
    s.box((0, y + h + .06, 0), (w + over * 2 + .1, .16, .2), 'wood2', .04)
    for x in (-1, 1):
        s.box((x * (w / 2 + over), y + h + .2, 0), (.14, .3, .16), 'red', .04, (0, 0, -x * .5))


@model
def t_house(s):
    s.box((0, .12, 0), (4.9, .24, 4.1), 'stone2', .05)
    s.box((0, 1.4, 0), (4.4, 2.5, 3.6), 'cream', .05)
    for x in (-2.2, -.75, .75, 2.2):
        for z in (-1.8, 1.8):
            s.box((x, 1.4, z), (.16, 2.5, .16), 'wood2', .025)
    for z in (-1, 1):
        s.box((0, 2.6, z * 1.82), (4.6, .16, .14), 'wood2', .025)
        s.box((0, .5, z * 1.82), (4.6, .12, .12), 'wood2', .025)
    s.box((0, 1.1, 1.83), (1.2, 1.9, .1), 'wood', .02)
    for x in (-1.48, 1.48):
        s.box((x, 1.55, 1.82), (.9, .9, .08), 'glow', .02)
        for k in (-.3, 0, .3):
            s.box((x + k, 1.55, 1.87), (.04, .9, .03), 'wood2', .006)
        s.box((x, 1.55, 1.87), (.9, .04, .03), 'wood2', .006)
    roof(s, 4.6, 3.8, 2.65, 1.3, 'tile', .45)


@model
def t_stall(s):
    s.box((0, .5, 0), (2.9, 1.0, 1.4), 'wood', .04)
    s.box((0, 1.04, .05), (3.1, .1, 1.7), 'wood2', .03)
    s.box((0, .52, .72), (2.7, .75, .05), 'paint', .02)
    for x in (-1.4, 1.4):
        for z in (-.75, .75):
            s.cyl((x, 1.45, z), .05, 2.9, 'bamboo', 'y', 10, .01)
    for i in range(8):
        x = -1.4 + i * .4
        s.box((x, 2.95, .1), (.4, .06, 2.2), 'cloth' if i % 2 else 'white', .02, (.16, 0, 0))
        s.cyl((x, 2.72, 1.19), .2, .05, 'cloth' if i % 2 else 'white', 'z', 16, .01)
    for x, k in ((-.95, 'melon'), (-.3, 'foam'), (.35, 'pink'), (1.0, 'leaf2')):
        s.box((x, 1.16, .15), (.5, .16, .5), 'thatch', .02)
        for i in range(5):
            s.ball((x - .13 + (i % 3) * .13, 1.27, .03 + (i // 3) * .2), .085, k, seg=9)


@model
def t_board(s):
    for x in (-1, 1):
        s.box((x * .95, 1.1, 0), (.14, 2.2, .14), 'wood2', .03)
    s.box((0, 1.35, 0), (1.9, 1.25, .1), 'wood', .025)
    roof(s, 2.1, .7, 2.1, .3, 'tile2', .12)
    for i, (x, y, r) in enumerate([(-.6, 1.6, .05), (-.05, 1.62, -.04), (.55, 1.58, .07), (-.4, 1.08, -.06), (.25, 1.1, .04)]):
        s.box((x, y, .06), (.42, .36, .015), 'white' if i % 2 else 'cream', .004, (0, 0, r))
        s.ball((x, y + .14, .075), .025, 'red', seg=8)


@model
def t_gate(s):
    for x in (-1, 1):
        s.cyl((x * 2.3, 1.9, 0), .17, 3.8, 'red', 'y', 16, .03)
        s.cyl((x * 2.3, .15, 0), .26, .3, 'stone2', 'y', 16, .04)
    s.box((0, 3.2, 0), (5.0, .2, .22), 'red', .04)
    s.box((0, 3.85, 0), (5.9, .24, .36), 'red', .06)
    s.box((0, 4.03, 0), (6.3, .16, .5), 'tile2', .05)
    s.box((0, 3.52, .05), (1.3, .5, .12), 'paint', .03)


@model
def t_shrine(s):
    s.box((0, .13, 0), (4, .26, 4), 'stone', .05)
    s.box((0, .33, 0), (3.4, .16, 3.4), 'stone2', .04)
    for x in (-1.3, 1.3):
        for z in (-1.3, 1.3):
            s.cyl((x, 1.6, z), .11, 2.5, 'red', 'y', 14, .02)
    for k, (w, y) in enumerate(((4.2, 2.85), (2.7, 3.75))):
        s.lathe((0, y, 0), [(w * .72, 0), (w * .7, .08), (w * .35, .5), (.2, .75), (0, .78)], 'tile2', 4, 0, (0, PI / 4, 0))
        if k == 0:
            s.box((0, 3.5, 0), (1.5, .6, 1.5), 'cream', .03)
    s.ball((0, 4.7, 0), .16, 'brass', seg=14)
    s.lathe((0, 1.9, 0), [(.12, -.5), (.4, -.35), (.52, 0), (.4, .35), (.12, .5)], 'glow', 20, .05)


@model
def t_hut(s):
    for x in (-1.7, 1.7):
        for z in (-1.5, 1.5):
            s.cyl((x, .55, z), .09, 1.5, 'wood2', 'y', 10, .015)
    s.box((0, .55, 0), (3.8, .14, 3.4), 'wood', .03)
    s.box((0, 1.65, 0), (3.3, 2.1, 2.9), 'bamboo', .05)
    for i in range(9):
        s.cyl((-1.6 + i * .4, 1.65, 1.47), .055, 2.1, 'bamboo2', 'y', 8, .01)
    s.box((0, 1.45, 1.5), (.95, 1.65, .1), 'wood2', .02)
    s.box((1.1, 1.8, 1.5), (.6, .55, .08), 'glow', .02)
    s.lathe((0, 2.55, 0), [(3.0, 0), (2.9, .12), (1.3, .95), (.15, 1.5), (0, 1.52)], 'thatch', 20, .035)


@model
def t_igloo(s):
    s.lathe((0, 0, 0), [(1.85, 0), (1.82, .5), (1.6, 1.05), (1.15, 1.55), (.55, 1.82), (0, 1.88)], 'snow', 20, .008)
    for y, r in ((.45, 1.83), (.92, 1.66), (1.35, 1.33)):
        s.torus((0, y, 0), r, .02, 'ice', 'y', 24, 5)
    s.cyl((0, .55, 1.75), .72, 1.0, 'snow', 'z', 18, .06)
    s.cyl((0, .5, 2.24), .5, .06, 'dark', 'z', 18, 0)
    s.ball((0, .85, 2.3), .12, 'glow', seg=12)


@model
def t_smithy(s):
    s.box((0, .1, 0), (4.4, .2, 3.6), 'stone2', .05)
    s.box((0, 1.3, -1.2), (4.2, 2.3, .9), 'brick', .05)
    s.box((0, .85, -.72), (1.4, 1.0, .1), 'dark', .06)
    s.box((0, .6, -.68), (1.1, .45, .08), 'redglow', .05)
    s.cyl((1.2, 3.1, -1.2), .4, 2.0, 'brick', 'y', 14, .05, .3)
    for x in (-2, 2):
        s.box((x, 1.4, 1.4), (.18, 2.5, .18), 'wood2', .03)
    s.box((0, 2.7, .1), (4.9, .14, 3.7), 'tile2', .04, (.12, 0, 0))
    s.box((-1.1, .45, .7), (.5, .5, .5), 'wood2', .04)
    s.box((-1.1, .8, .7), (.75, .2, .32), 'iron2', .05)


@model
def t_greatlamp(s):
    s.cyl((0, .3, 0), 1.9, .6, 'stone', 'y', 28, .08)
    s.cyl((0, .75, 0), 1.35, .35, 'stone2', 'y', 28, .06)
    for i in range(4):
        a = i * PI / 2 + PI / 4
        s.cyl((math.cos(a) * 2.6, 3.9, math.sin(a) * 2.6), .16, 7.8, 'red', 'y', 14, .03)
    s.torus((0, 7.7, 0), 2.6, .14, 'red', 'y', 40, 8)
    s.cyl((0, 7.4, 0), .06, .9, 'brass', 'y', 10, .01)
    for i in range(4):
        a = i * PI / 2 + PI / 4
        s.rod((math.cos(a) * 2.6, 7.7, math.sin(a) * 2.6), (0, 7.8, 0), .07, 'red', 8)
    for y in (1.5, 6.85):
        s.cyl((0, y, 0), .8, .22, 'brass', 'y', 28, .04)


@model
def t_greatlamp__paper(s):
    s.lathe((0, 4.2, 0), [(.75, -2.6), (1.35, -2.25), (1.95, -1.3), (2.15, 0), (1.95, 1.3), (1.35, 2.25), (.75, 2.6)], 'paper', 40, .045)


@model
def t_post(s):
    s.cyl((0, .1, 0), .24, .2, 'stone2', 'y', 14, .03)
    s.cyl((0, 1.75, 0), .075, 3.4, 'wood2', 'y', 12, .015)
    s.box((.35, 3.3, 0), (.9, .09, .09), 'wood2', .02)
    s.rod((.7, 3.28, 0), (.7, 3.05, 0), .01, 'dark')


@model
def t_lantern(s):
    s.lathe((0, 0, 0), [(.1, -.3), (.24, -.24), (.33, -.1), (.35, 0), (.33, .1), (.24, .24), (.1, .3)], 'paper', 26, .05)
    for y in (-.31, .31):
        s.cyl((0, y, 0), .11, .05, 'wood2', 'y', 16, .01)
    s.rod((0, -.33, 0), (0, -.55, 0), .012, 'red')
    s.cyl((0, -.6, 0), .035, .14, 'red', 'y', 10, .01, .05)


@model
def t_crates(s):
    for x, y, z, r in ((-.45, .3, 0, .1), (.35, .3, .1, -.15), (-.05, .88, .05, .3)):
        s.box((x, y, z), (.58, .58, .58), 'wood', .02, (0, r, 0))
        for k in (-.25, .25):
            s.box((x, y + k, z), (.62, .07, .62), 'wood2', .012, (0, r, 0))


@model
def t_bench(s):
    s.box((0, .45, 0), (1.8, .12, .55), 'stone', .04)
    for x in (-.65, .65):
        s.box((x, .2, 0), (.2, .4, .45), 'stone2', .04)


@model
def t_portal(s):
    for x in (-1, 1):
        s.box((x * 1.5, 1.7, 0), (.4, 3.4, .5), 'blue', .08)
        for i in range(5):
            s.ball((x * 1.5, .5 + i * .6, .27), .08, 'glow' if i % 2 else 'pink', seg=10)
    s.box((0, 3.6, 0), (3.9, .7, .55), 'blue', .12)
    s.box((0, 3.6, .29), (3.1, .42, .03), 'cyan', .03)
    s.box((0, .06, 0), (3.6, .12, 1.4), 'dark', .03)


# ----------------------------------------------------------------- plants
@model
def p_grass(s):
    for i in range(9):
        a = i * 2.4
        r = .05 + (i % 3) * .05
        s.box((math.cos(a) * r, .13, math.sin(a) * r), (.035, .3 + (i % 3) * .06, .008), 'leaf2' if i % 2 else 'leaf', 0, (.25 * math.sin(a), -a, .3 * math.cos(a)), .2)


@model
def p_flower(s):
    for i in range(3):
        a = i * 2.1
        x, z = math.cos(a) * .13, math.sin(a) * .13
        s.rod((x, 0, z), (x * 1.3, .26 + i * .05, z * 1.3), .008, 'leaf', 5)
        for k in range(5):
            b = k / 5 * math.tau
            s.ball((x * 1.3 + math.cos(b) * .04, .27 + i * .05, z * 1.3 + math.sin(b) * .04), .028, 'paint', (1, .5, 1), 7)
        s.ball((x * 1.3, .28 + i * .05, z * 1.3), .022, 'yellow', seg=7)


@model
def p_bush(s):
    for i, (x, y, z, r) in enumerate([(0, .3, 0, .42), (.35, .2, .1, .3), (-.3, .2, .15, .32), (.05, .18, -.32, .28)]):
        s.rock((x, y, z), r, 'leaf' if i % 2 else 'leaf2', i * 2.3, .85, 2)


@model
def p_pine(s):
    s.cyl((0, .5, 0), .13, 1.0, 'wood2', 'y', 10, .02)
    for i in range(4):
        s.cyl((0, 1.15 + i * .62, 0), .98 - i * .2, .85, 'pine', 'y', 10, .03, .12, (0, i * .5, 0))
        s.cyl((0, 1.36 + i * .62, 0), .62 - i * .13, .44, 'snow', 'y', 10, .02, .1, (0, i * .5, 0))


@model
def p_palm(s):
    for i in range(7):
        s.cyl((i * i * .018, .28 + i * .5, 0), .13 - i * .009, .54, 'wood' if i % 2 else 'wood2', 'y', 10, .015, None, (0, 0, -i * .035))
    for i in range(11):
        s.frond((.69, 3.56, 0), i / 11 * math.tau, .46, (.09, .34, .34, .26, .16, .02), 'leaf' if i % 2 else 'leaf2', .8 if i % 2 else .45, .36)
    for i in range(3):
        s.ball((.7 + math.cos(i * 2.1) * .15, 3.45, math.sin(i * 2.1) * .15), .11, 'wood2', seg=10)


@model
def p_lily(s):
    s.cyl((0, .02, 0), .32, .02, 'leaf', 'y', 18, .006)
    s.cyl((.42, .02, .2), .2, .02, 'leaf2', 'y', 16, .006)
    for i in range(6):
        a = i / 6 * math.tau
        s.ball((math.cos(a) * .07, .09, math.sin(a) * .07), .055, 'pink', (.7, 1.4, .7), 8)
    s.ball((0, .1, 0), .04, 'yellow', seg=8)


@model
def p_rock(s):
    s.rock((0, .2, 0), .5, 'stone', 2, .7, 2)
    s.rock((.45, .1, .2), .25, 'stone2', 5, .75, 2)


@model
def p_mushroom(s):
    s.cyl((0, .12, 0), .05, .26, 'cream', 'y', 10, .01)
    s.lathe((0, .24, 0), [(.17, 0), (.16, .05), (.09, .12), (0, .14)], 'redglow', 16)
    for i in range(5):
        a = i * 1.26
        s.ball((math.cos(a) * .1, .33, math.sin(a) * .1), .02, 'white', seg=6)


@model
def p_cloud(s):
    for i, (x, y, z, r) in enumerate([(0, 0, 0, 1.6), (1.5, -.2, .3, 1.2), (-1.5, -.15, .1, 1.25), (.5, .3, -.9, 1.1), (2.5, -.4, -.1, .8), (-2.5, -.35, 0, .85)]):
        s.ball((x, y, z), r, 'snow', (1, .62, 1), 14)


# --------------------------------------------------------------- effects
@model
def fx_puff(s):
    s.ball((0, 0, 0), .5, 'paint', seg=10)


@model
def fx_spark(s):
    s.ball((0, 0, 0), .5, 'spark', seg=6)


@model
def fx_bubble(s):
    s.ball((0, 0, 0), .5, 'glass', seg=12)
    s.ball((-.17, .25, .33), .1, 'white', (1, 1, .5), 6)


@model
def coat__soap(s):
    # Foam lying on a block: wide low mounds with small bubbles between them.
    for i in range(7):
        a = i * 2.4
        r = .19 * math.sqrt(i / 7)
        s.ball((math.cos(a) * r, .252, math.sin(a) * r), .062 + (i * 5 % 3) * .014, 'white', (1.25, .42, 1.25), 8)
    for i in range(6):
        a = i * 2.4 + 1.1
        r = .1 + .12 * math.sqrt(i / 6)
        s.ball((math.cos(a) * r, .274, math.sin(a) * r), .02 + (i % 3) * .008, 'glass', seg=6)
    for x, z, y in ((.253, -.1, .17), (.253, .12, .2), (-.253, .05, .19), (.08, .253, .18), (-.12, .253, .2), (.1, -.253, .19)):
        s.ball((x, y, z), .055, 'white', (.35 if abs(x) > .2 else 1.2, 1.1, .35 if abs(z) > .2 else 1.2), 6)


@model
def coat__glue(s):
    # Rice paste: a smooth puddle that runs down the sides.
    for i in range(6):
        a = i * 2.4
        r = .19 * math.sqrt(i / 6)
        s.ball((math.cos(a) * r, .25, math.sin(a) * r), .1 + (i % 3) * .018, 'cream', (1.2, .16, 1.2), 9)
    for x, z, h in ((.252, -.12, .13), (.252, .08, .2), (-.252, .1, .16), (.1, .252, .18), (-.13, .252, .11), (-.02, -.252, .2)):
        s.ball((x, .26 - h * .5, z), h * .58, 'cream', (.12, 1, .28) if abs(x) > .2 else (.28, 1, .12), 7)


@model
def fx_rod(s):
    # Unit rod from the origin up +Y, radius 1: stretched into wires and ropes.
    s.cyl((0, .5, 0), 1, 1, 'spark', 'y', 6, 0)
