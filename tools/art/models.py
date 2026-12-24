"""Every model of the game. Cells are 0.5 m, centred on the origin; +Y is the way a part points, +Z its front."""
import math
import random

from mathutils import Vector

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
# Walls, decks and frames are in blocks.py.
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


def _batten(k, n=6):
    """Ends of batten k of a bat-wing sail: a fan that opens from the luff, steeper towards the yard."""
    t = k / n
    a = math.radians(-4 + 54 * t ** 1.25)
    l = 1.72 + .42 * math.sin(PI * (.12 + .7 * t))
    x, y = -.56 + .2 * t, 1.72 * t
    return Vector((x, y, 0)), Vector((x + l * math.cos(a), y + l * math.sin(a), 0))


@model
def sail(s):
    s.box((0, -.21, 0), (.4, .08, .4), 'wood2', .015)
    s.cyl((0, -.1, 0), .11, .2, 'wood', 'y', 18, .02)
    s.torus((0, -.02, 0), .1, .018, 'brass', 'y', 20, 6)
    s.cyl((0, 1.65, 0), .052, 3.4, 'wood', 'y', 14, .012)
    s.ball((0, 3.4, 0), .07, 'paint', seg=14)
    s.torus((0, 3.3, 0), .055, .014, 'brass', 'y', 16, 6)
    # Cleat and coil of rope at the foot.
    s.box((0, .22, .07), (.05, .16, .03), 'wood2', .008)
    s.torus((.02, .2, .1), .07, .016, 'rope', 'z', 18, 6)


@model
def sail__cloth(s):
    n, nu, nv = 6, 12, 4
    belly = lambda u, t: .2 * math.sin(PI * min(1, u * 1.04)) ** .8 * (.65 + .35 * math.sin(PI * (.15 + .7 * t)))
    def at(k, v, u):
        (a, b), (c, d) = _batten(k), _batten(k + 1)
        lo, hi = a.lerp(b, u), c.lerp(d, u)
        p = lo.lerp(hi, v)
        # The free edge is cut in scallops, and each panel fills on its own between two battens.
        p.x -= .15 * math.sin(PI * v) * u ** 5
        p.z = belly(u, (k + v) / n) + .045 * math.sin(PI * v) * math.sin(PI * u) ** .6 + .055
        return p
    for side in (1, -1):
        cards = []
        for k in range(n):
            vs = [0, .06] + [.06 + .88 * j / nv for j in range(1, nv)] + [.94, 1]
            us = [0, .03] + [.03 + .94 * i / nu for i in range(1, nu)] + [.97, 1]
            for i, (u0, u1) in enumerate(zip(us, us[1:])):
                for j, (v0, v1) in enumerate(zip(vs, vs[1:])):
                    seam = i in (0, len(us) - 2) or j in (0, len(vs) - 2) or i in (5, 10)
                    pts = [at(k, v0, u0), at(k, v0, u1), at(k, v1, u1), at(k, v1, u0)]
                    for q in pts:
                        q.z += .006 * side
                    cards.append((pts[::side], 'sailseam' if seam else 'sailcloth'))
        def nor(p, side=side):
            u = max(0, min(1, (p.x + .5) / 1.9))
            return Vector((-.62 * math.cos(PI * u), .06, 1)) * side
        s._cards(cards, nor)
    for k in range(n + 1):
        a, b = _batten(k)
        r = .028 if k in (0, n) else .016
        pts = [a.lerp(b, u / 6) + Vector((0, 0, belly(u / 6, k / n) + .055)) for u in range(7)]
        pts[0].x -= .06
        pts[-1] += (b - a).normalized() * .07
        for z in ((0,) if k in (0, n) else (.018, -.018)):
            for p, q in zip(pts, pts[1:]):
                s.rod(tuple(p + Vector((0, 0, z))), tuple(q + Vector((0, 0, z))), r, 'bamboo' if k not in (0, n) else 'wood', 7)
        s.ball(tuple(pts[-1]), r * 1.5, 'brass', seg=8)
        # Parrel: the rope that holds the batten to the mast.
        t = (0 - a.x) / (b.x - a.x)
        y = a.y + (b.y - a.y) * t
        s.torus((0, y, .02), .075, .011, 'rope', 'y', 14, 5)


@model
def sail__tell(s):
    """Pennant at the masthead: it streams along +x."""
    cards = []
    for i in range(10):
        a, b = i / 10, (i + 1) / 10
        for z, turn in ((.003, 1), (-.003, -1)):
            h = lambda u: .1 * (1 - u) + .004
            pts = [Vector((a * .75, -h(a), z)), Vector((b * .75, -h(b), z)), Vector((b * .75, h(b), z)), Vector((a * .75, h(a), z))][::turn]
            cards.append((pts, 'flagred' if i < 7 else 'flagcream'))
    s._cards(cards, lambda p: Vector((0, 0, p.z)))


@model
def rudder(s):
    s.box((0, 0, .13), (.34, .4, .16), 'wood2', .02)
    s.cyl((0, .0, -.02), .045, .62, 'wood', 'y', 14, .01)
    for y in (-.14, .14):
        s.torus((0, y, -.02), .06, .02, 'brass', 'y', 18, 6)


@model
def rudder__blade(s):
    # Tiller above, blade below, both on the post that turns.
    s.rod((0, .3, -.02), (0, .42, .5), .024, 'wood2', 10)
    s.ball((0, .42, .5), .036, 'brass', seg=10)
    for i, (y, l) in enumerate(((-.36, .34), (-.53, .42), (-.7, .46), (-.86, .4))):
        s.box((0, y, -.05 - l / 2), (.045, .162, l), 'wood' if i % 2 else 'wood2', .012)
    for z in (-.12, -.34):
        s.box((0, -.6, z), (.06, .62, .035), 'iron2', .008)
    s.cyl((0, -.5, -.02), .034, .9, 'wood', 'y', 12, .008)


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
def c_snow(s):
    """A ball of snow, one metre in radius: the game draws it at any size."""
    s.ball((0, 0, 0), .985, 'snow', (1, .985, 1), 26)
    rnd = random.Random(4)
    for _ in range(15):
        a, h = rnd.uniform(0, 2 * PI), rnd.uniform(-.9, .9)
        c = math.sqrt(1 - h * h)
        s.ball((math.cos(a) * c * .74, h * .74, math.sin(a) * c * .74), rnd.uniform(.27, .33), 'snow', seg=10)


@model
def c_snowface(s):
    """What turns the upper of two balls into a snow bean: eyes of coal, a chilli for a nose, a scarf and a cone hat."""
    for x in (-.32, .32):
        s.ball((x, .2, .93), .11, 'x_coal', (1, 1.3, .55), 12)
    s.cyl((0, -.02, 1.2), .1, .6, 'foam', 'z', 12, .005, .085)
    for i in range(5):
        a = -.6 + i * .3
        s.ball((math.sin(a) * .62, -.3 - math.cos(a) * .14, .92 - abs(a) * .28), .05, 'x_coal', seg=8)
    s.torus((0, -.72, 0), .8, .15, 'cloth', 'y', 26, 8)
    s.box((.46, -1.02, .82), (.3, .62, .1), 'cloth', .03, (-.12, .4, .1))
    s.lathe((0, .5, 0), [(1.02, 0), (.52, .44), (0, .86)], 'bamboo', 26, .02)
    s.torus((0, .5, 0), 1.0, .035, 'bamboo2', 'y', 28, 6)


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
def b_stick(s):
    """A drumstick, held at the origin, its head up the Y axis."""
    s.rod((0, -.05, 0), (0, .3, 0), .017, 'bamboo', 8)
    s.ball((0, .31, 0), .036, 'white', seg=12)


# -------------------------------------------------------------- resources
@model
def n_bamboo(s):
    rnd = random.Random(11)
    for i, (x, z, h, t) in enumerate([(0, 0, 4.7, .03), (.3, .12, 3.9, .08), (-.22, .22, 4.3, -.06), (.12, -.3, 3.5, .1), (-.32, -.18, 3.7, -.09), (.02, .36, 3, .05)]):
        n = int(h / .46)
        at = lambda k: (x + t * k * k * .06, k * .46, z + t * k * k * .025)  # noqa: B023, E731
        for k in range(n):
            r = .05 - k * .0032
            s.rod(at(k), at(k + 1), r, 'culm', 8)
            s.cyl(at(k + 1), r + .006, .022, 'culm2', 'y', 8, 0)
        for k in range(3, n + 1):
            for b in range(2 if k < n else 3):
                a = k * 2.4 + i + b * 2.6
                p = at(k)
                e = (p[0] + math.cos(a) * .26, p[1] + .16, p[2] + math.sin(a) * .26)
                s.rod(p, e, .008, 'culm', 3)
                s.spray(e, a, 6, .52, 'leaf', 'leaf2', rnd)


def inside(blobs, me, k=.8):
    """Tells whether a spot lies deep inside another ball of the same crown."""
    rest = [q for i, q in enumerate(blobs) if i != me]
    return lambda p: any((p - Vector(q[:3])).length < q[3] * k for q in rest)


def crown(s, blobs, a, b, seed=0, fill=1, leaf=.32):
    """Leafy balls that overlap, light ones on top. fill: share of the leaves; a full crown has many small ones over a dark heart."""
    for i, (x, y, z, r) in enumerate(blobs):
        if fill >= 1:
            s.leafy((x, y, z), r, a, b, seed + i * 1.7, .84, int((130 + 270 * min(1.5, r)) * fill), leaf * .8, hid=inside(blobs, i), core='leafshade')
        else:
            s.leafy((x, y, z), r, a, b, seed + i * 1.7, .84, int((80 + 130 * min(1.5, r)) * fill), leaf, oval=False)


def bole(s, h, r, surf, roots=5, seed=0, m=26):
    """A trunk in one piece: grooved bark, a slight swing, and a foot that runs out into roots."""
    ys = [-.08, .0, .06, .14, .26, .42, .64, .9, 1.2, 1.55]
    ys = [y for y in ys if y < h - .15] + [h]
    ring = lambda y: [Vector(s_at(i / m * math.tau, y)) for i in range(m)]  # noqa: E731

    def s_at(a, y):
        lobe = (.5 + .5 * math.cos(roots * (a - .4) + .5 * math.sin(y * 9))) ** 2
        q = r * (1.02 - .4 * y / h) * (1 + .05 * math.sin(2 * a + y * 2.4 + seed) + .035 * math.sin(5 * a - y * 3.1))
        q += r * (1.65 * lobe + .22) * math.exp(-max(0, y + .02) / .13)
        # Every other corner lies a little deeper: the grooves of the bark.
        q *= 1 - (.075 if round(a / math.tau * m) % 2 else 0) * (1 + .6 * math.sin(y * 7 + a * 3))
        return (math.cos(a) * q + .035 * math.sin(y * 2.1 + seed), y, math.sin(a) * q + .03 * math.sin(y * 1.6 + 1 + seed))
    rows = [ring(y) for y in ys]
    s.faces([[u[i], v[i], v[(i + 1) % m], u[(i + 1) % m]] for u, v in zip(rows, rows[1:]) for i in range(m)], surf)
    s.faces([rows[-1][::-1]], surf)
    return s_at


def tree(s, bark, crown1, crown2, h=1.7, seed=0):
    at = bole(s, h + .3, .2, bark, 5, seed)
    for i in range(4):
        a = i * 1.62 + seed
        o = at(a, h * (.66 + .05 * i))
        s.limb([(o[0] * .3, o[1] - .12, o[2] * .3), (math.cos(a) * .2, h * .84, math.sin(a) * .2), (math.cos(a) * .42, h + .08, math.sin(a) * .42), (math.cos(a) * .66, h + .42, math.sin(a) * .66)], .085, .035, bark, 8, 3)
    # A branch that has broken off, and moss on the side away from the sun.
    o = at(seed + 5.2, h * .52)
    d = Vector((math.cos(seed + 5.2), .5, math.sin(seed + 5.2)))
    s.limb([tuple(Vector(o) - d * .06), tuple(Vector(o) + d * .05), tuple(Vector(o) + d * .12)], .045, .03, bark, 7, 2)
    s.rod(tuple(Vector(o) + d * .11), tuple(Vector(o) + d * .128), .026, 'cane', 8)
    for i in range(5):
        a = 3.5 + i * .42
        o = at(a, .1 + .09 * (i % 3))
        s.ball((o[0] * .96, o[1], o[2] * .96), .07, 'moss', (1, .55, 1), 8)
    crown(s, [(0, h + .62, 0, .92), (.68, h + .42, .2, .62), (-.6, h + .45, .38, .6), (.1, h + .35, -.7, .62), (.35, h + .4, .68, .5), (-.55, h + .55, -.42, .52), (-.12, h + 1.22, .08, .66), (.42, h + 1.02, -.3, .46), (-.45, h + 1.0, .3, .42)], crown1, crown2, seed)
    return at


@model
def n_wood(s):
    at = tree(s, 'wood2', 'leaf', 'leaf2')
    # Shelves of fungus climb one side.
    for i, (a, y, r) in enumerate(((1.5, .62, .085), (1.75, .75, .07), (1.4, .86, .055), (1.95, .55, .05))):
        x, _, z = at(a, y)
        s.lathe((x * .92, y, z * .92), [(0, -.03), (r * .6, -.022), (r, .0), (r * .92, .014), (0, .03)], 'cream' if i % 2 else 'garlic', 11)


@model
def n_coconut(s):
    """A short palm with the nuts in reach."""
    palm(s, 1.6, 9, 11, .03, 1.45, 8)
    for x, z in ((.5, .35), (-.4, .42), (-.2, -.5)):
        s.ball((x, .1, z), .115, 'wood2', (1.1, .95, 1), 10)


# ------------------------------------------------------------------- town
def roof(s, w, d, y, h, surf, over=.35):
    """Curved tiles in rows, a heavy ridge and corners that turn up."""
    a = math.atan2(h, d / 2)
    l = math.hypot(h, d / 2) + over
    n = max(4, int((w + over * 2) / .24))
    for z in (-1, 1):
        cy, cz = y + h / 2 - over * .25, z * (d / 4 + over * .4)
        s.box((0, cy, cz), (w + over * 2, .1, l), surf, .03, (z * a, 0, 0))
        dy, dz = math.sin(a) * l / 2, math.cos(a) * l / 2
        for i in range(n + 1):
            x = (w + over * 2) * (i / n - .5)
            s.rod((x, cy + .07 - dy, cz + z * dz), (x, cy + .07 + dy, cz - z * dz), .052, surf, 8)
            s.cyl((x, cy + .07 - dy, cz + z * (dz + .01)), .066, .04, 'brass' if i % 4 == 0 else surf, 'z', 12, .008)
        s.box((0, cy - dy - .04, cz + z * (dz - .06)), (w + over * 2 - .1, .1, .07), 'wood2', .02)
    s.cyl((0, y + h + .1, 0), .13, w + over * 2 + .05, surf, 'x', 14, .03)
    s.cyl((0, y + h + .25, 0), .06, w + over * 2 - .3, surf, 'x', 10, .02)
    for x in (-1, 1):
        s.rod((x * (w / 2 + over - .1), y + h + .18, 0), (x * (w / 2 + over + .22), y + h + .46, 0), .07, 'red', 10)
        s.ball((x * (w / 2 + over + .23), y + h + .48, 0), .085, 'brass', seg=12)


def flowers(s, x, y, z, n, w, kinds=('pink', 'yellow', 'foam')):
    for i in range(n):
        px = x + (i / max(1, n - 1) - .5) * w
        s.rock((px, y, z), .085, 'leaf2' if i % 2 else 'leaf', i, .9, 2)
        s.ball((px + .02, y + .08, z + .03), .042, kinds[i % len(kinds)], (1, .8, 1), 9)


@model
def t_stall(s):
    s.box((0, .07, 0), (3.1, .14, 1.7), 'wood2', .03)
    s.box((0, .55, 0), (2.9, .9, 1.35), 'wood', .04)
    for i in range(7):
        s.box((-1.26 + i * .42, .55, .69), (.38, .78, .05), 'paint', .02)
        # A flower in every panel, inside a painted border.
        for k in (-1, 1):
            s.box((-1.26 + i * .42 + k * .155, .55, .716), (.012, .64, .004), 'cream', 0)
            s.box((-1.26 + i * .42, .55 + k * .32, .716), (.322, .012, .004), 'cream', 0)
        for j in range(4):
            a = j * math.pi / 2
            s.ball((-1.26 + i * .42 + math.cos(a) * .052, .55 + math.sin(a) * .052, .714), .036, 'cream', (1, 1, .16), 8)
        s.ball((-1.26 + i * .42, .55, .716), .026, 'gold', (1, 1, .3), 8)
    for y in (.17, .93):
        s.box((0, y, .71), (2.95, .07, .07), 'wood2', .015)
    # Seen from behind: boards, and what is kept under the counter.
    s.box((0, .55, -.67), (2.7, .74, .03), 'dark', 0)
    for i in range(7):
        s.box((-1.26 + i * .42, 1.0 - (i % 3) * .004, -.69), (.4, .1, .04), 'wood2', .008)
    for x in (-1.42, -.47, .47, 1.42):
        s.box((x, .55, -.69), (.07, .86, .05), 'wood2', .01)
    s.box((0, .56, -.69), (2.8, .035, .05), 'wood', .008)
    for i, (x, y, w, h, c) in enumerate(((-1.18, .69, .3, .22, 'cane'), (-.8, .71, .34, .26, 'wood'), (-.2, .68, .5, .2, 'cane'), (.2, .72, .22, .28, 'glazebrown'), (.75, .69, .34, .22, 'wood'), (1.14, .72, .28, .28, 'cane'), (-1.0, .27, .62, .3, 'wood'), (0, .28, .7, .32, 'cane'), (.94, .26, .56, .28, 'wood'))):
        s.box((x, y, -.7), (w, h, .05), c, .012)
        s.box((x, y + h * .2, -.728), (w * .5, .03, .01), 'dark', .003)
    s.box((0, 1.04, .05), (3.15, .09, 1.75), 'wood2', .03)
    for x in (-1.4, 1.4):
        for z in (-.75, .75):
            s.cyl((x, 1.5, z), .055, 3.0, 'bamboo', 'y', 12, .012)
            for y in (.6, 1.4, 2.2):
                s.torus((x, y, z), .055, .012, 'bamboo2', 'y', 12, 5)
    for z in (-.75, .75):
        s.cyl((0, 2.86, z), .04, 3.1, 'bamboo', 'x', 10, .01)
    n = 9
    for i in range(n):
        x = (i - (n - 1) / 2) * .36
        c = 'cloth' if i % 2 == 0 else 'white'
        for k in range(4):
            z0, z1 = -1.05 + k * .6, -1.05 + (k + 1) * .6
            y0, y1 = 3.3 - .085 * k * k * .7, 3.3 - .085 * (k + 1) ** 2 * .7
            s.box((x, (y0 + y1) / 2, (z0 + z1) / 2), (.362, .035, math.hypot(.6, y1 - y0) + .02), c, .008, (math.atan2(y0 - y1, .6), 0, 0))
        s.prism([(x - .181, 2.48), (x - .181, 2.32), *((x - math.cos(j * math.pi / 10) * .181, 2.32 - math.sin(j * math.pi / 10) * .18) for j in range(1, 10)), (x + .181, 2.32), (x + .181, 2.48)], 1.345, 1.375, c, .006)
    s.box((0, 1.62, -.72), (2.7, .05, .3), 'wood2', .01)
    for x in (-1.2, 0, 1.2):
        s.prism([(x - .02, 1.59), (x + .02, 1.59), (x + .02, 1.4), (x - .02, 1.5)], -.8, -.62, 'wood2', .004)


def _great(y):
    """Outline of the great lantern: radius at a height above its middle."""
    t = min(1, abs(y) / 2.6)
    return .78 + 1.4 * max(0, 1 - t ** 2.5) ** .6


def _crane(u, v, k, flip=1):
    """A flying crane cut out of paper, as convex pieces in the plane."""
    P = lambda *q: [(u + flip * x * k, v + y * k) for x, y in q]
    return [
        P((-.3, -.02), (-.12, -.1), (.16, -.06), (.3, .04), (.1, .1), (-.14, .08)),
        P((.24, .02), (.32, -.0), (.62, .13), (.6, .17)), P((.6, .17), (.62, .13), (.72, .17), (.66, .21)), P((.7, .18), (.72, .16), (.9, .15)),
        P((-.26, .0), (-.28, -.05), (-.78, -.1), (-.78, -.08)), P((-.24, -.03), (-.24, -.07), (-.74, -.19), (-.74, -.17)),
        P((-.12, .06), (.14, .07), (.02, .34), (-.1, .4)), P((-.1, .4), (.02, .34), (-.1, .72), (-.24, .86)), P((-.12, .1), (-.1, .4), (-.24, .86), (-.4, .74), (-.24, .3)),
        P((-.02, -.02), (.18, -.04), (.2, -.26), (.1, -.3)), P((.1, -.3), (.2, -.26), (.34, -.5), (.32, -.62)), P((-.02, -.04), (.1, -.3), (.32, -.62), (.16, -.6), (-.04, -.24)),
    ]


@model
def t_greatlamp__paper(s):
    gores, rows, seg = 20, 26, 6
    def at(u, y, lift=0):
        """Point at `u` metres around (measured where the lantern is widest) and height y."""
        a = u / 2.18
        r = _great(y) * (1 - .04 * (1 - abs(math.sin(a * gores / 2)) ** .6)) + lift
        return Vector((math.sin(a) * r, 4.2 + y, math.cos(a) * r))
    out = lambda p: Vector((p.x, (p.y - 4.2) * .35, p.z))
    ys = [2.6 * math.sin((i / rows * 2 - 1) * PI / 2) for i in range(rows + 1)]
    us = [math.tau * 2.18 * i / (gores * seg) for i in range(gores * seg + 1)]
    cards = []
    for a, b in zip(us, us[1:]):
        for c, d in zip(ys, ys[1:]):
            cards.append(([at(a, c), at(b, c), at(b, d), at(a, d)], 'paper'))
    s._cards(cards, out)
    # Bamboo ribs in the folds, and the two hoops they are tied to.
    for g in range(gores):
        u = math.tau * 2.18 * g / gores
        pts = [at(u, y, .008) for y in ys[::2]]
        for p, q in zip(pts, pts[1:]):
            s.rod(tuple(p), tuple(q), .02, 'bamboo2', 6)
    for y in (-2.56, 2.56):
        s.torus((0, 4.2 + y, 0), _great(y) + .01, .06, 'brass', 'y', 48, 10)
    # Cut paper: scallops along both rims, cranes and small clouds between them. Lit from inside they stand out dark.
    pieces = []
    for sign in (1, -1):
        for g in range(gores):
            m = math.tau * 2.18 * (g + .5) / gores
            w = math.tau * 2.18 / gores / 2
            edge = [(m + w * math.cos(t * PI / 8), sign * (1.86 - .3 * math.sin(t * PI / 8))) for t in range(9)]
            for (x0, y0), (x1, y1) in zip(edge, edge[1:]):
                pieces.append([(x0, y0), (x1, y1), (x1, sign * 2.0), (x0, sign * 2.0)])
            pieces.append([(m - .07, sign * 1.44), (m, sign * 1.35), (m + .07, sign * 1.44), (m, sign * 1.53)])
    ring = math.tau * 2.18
    for n, (y, k, f) in enumerate(((.18, 1.05, 1), (-.42, .8, 1), (.34, .9, 1), (-.2, 1.1, 1), (.4, .75, 1), (-.45, .95, 1))):
        pieces += _crane(ring * (n + .5) / 6, y, k, f)
        cu, cv = ring * (n + 1.02) / 6, -y * 1.5
        for x, r in ((-.2, .1), (0, .15), (.19, .11)):
            disc = [(cu + x + r * math.cos(t * PI / 6), cv + max(-.02, r * math.sin(t * PI / 6))) for t in range(12)]
            pieces.append(disc)
    cards = []
    for poly in pieces:
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(poly, poly[1:] + poly[:1]))
        if area < 0:
            poly = poly[::-1]
        # Follow the curve: every piece is a fan of narrow strips.
        cx, cy = sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly)
        for a, b in zip(poly, poly[1:] + poly[:1]):
            m0, m1 = ((a[0] + cx) / 2, (a[1] + cy) / 2), ((b[0] + cx) / 2, (b[1] + cy) / 2)
            cards.append(([at(cx, cy, .035), at(*m0, .035), at(*m1, .035)], 'tile'))
            cards.append(([at(*m0, .035), at(*a, .035), at(*b, .035), at(*m1, .035)], 'tile'))
    s._cards(cards, out)


@model
def t_table_shade(s):
    """The cloth of the parasol over a table, apart from it so that it can fold."""
    s.shade(((.02, 2.52), (.5, 2.45), (.95, 2.3), (1.3, 2.08), (1.32, 1.95)), 12, 1.95)


# ----------------------------------------------------------------- plants
@model
def p_grass(s):
    s.tuft(15, .42, .3, 'leaf', 'leaf2', 4)


@model
def p_flower(s):
    for i in range(3):
        a = i * 2.1
        x, z = math.cos(a) * .13, math.sin(a) * .13
        s.rod((x, 0, z), (x * 1.3, .26 + i * .05, z * 1.3), .008, 'leaf', 3)
        for k in range(5):
            b = k / 5 * math.tau
            s.ball((x * 1.3 + math.cos(b) * .04, .27 + i * .05, z * 1.3 + math.sin(b) * .04), .03, 'paint', (1, .5, 1), 4)
        s.ball((x * 1.3, .28 + i * .05, z * 1.3), .022, 'yellow', seg=5)


@model
def p_flower2(s):
    """The same flowers from afar."""
    for i in range(3):
        a = i * 2.1
        x, z = math.cos(a) * .13, math.sin(a) * .13
        s.rod((x, 0, z), (x * 1.3, .26 + i * .05, z * 1.3), .01, 'leaf', 3)
        s.lathe((x * 1.3, .27 + i * .05, z * 1.3), [(0, -.012), (.068, .004), (.024, .022)], 'paint', 5)
        s.lathe((x * 1.3, .27 + i * .05, z * 1.3), [(.026, .02), (0, .038)], 'yellow', 5)


@model
def p_bush(s, fill=1, leaf=.32):
    crown(s, [(0, .3, 0, .42), (.37, .22, .1, .3), (-.33, .22, .15, .32), (.05, .2, -.34, .3), (.12, .5, .06, .26), (-.18, .2, .36, .22)], 'leaf', 'leaf2', 0, fill, leaf)


@model
def p_bush2(s):
    """The same bush from afar: fewer, larger leaves."""
    p_bush(s, .3, .56)


CHERRY = [(.3, 2.6, 0, .84), (1.22, 2.25, .3, .6), (-.62, 2.4, .72, .64), (-.24, 2.2, -.9, .62), (.8, 2.32, -.74, .5), (.62, 2.34, .84, .52), (.18, 3.2, .1, .58), (-.72, 2.65, -.12, .5)]


def cherry(s, sides=9, steps=5):
    """Stem and limbs of a cherry tree: it leans and splits, and carries one ball of flowers or leaves on each limb."""
    s.limb([(-.04, -.12, .02), (.02, .5, 0), (.16, 1.05, .05), (.12, 1.6, -.04)], .2, .13, 'wood2', sides, steps)
    for i in range(5):
        a = i / 5 * math.tau + .4
        s.limb([(math.cos(a) * .05, .42, math.sin(a) * .05), (math.cos(a) * .2, .1, math.sin(a) * .2), (math.cos(a) * .46, -.08, math.sin(a) * .46)], .1, .04, 'wood2', max(5, sides - 3), 3)
    for x, y, z, _ in CHERRY[1:6]:
        s.limb([(.13, 1.35, 0), (x * .35 + .08, 1.75, z * .35), (x * .8, y - .12, z * .8)], .085, .035, 'wood2', max(5, sides - 2), max(2, steps - 1))
    s.limb([(.12, 1.5, -.03), (.25, 2.0, .03), (.2, 3.0, .08)], .1, .04, 'wood2', max(5, sides - 2), 3)


def in_rest(x, y, z):
    """Tells whether a spot lies deep inside another ball of the cherry tree."""
    rest = [q for q in CHERRY if q[:3] != (x, y, z)]
    return lambda p: any((p - Vector(q[:3])).length < q[3] * .82 for q in rest)


def blossom(s, share, size, sides=9, steps=5):
    cherry(s, sides, steps)
    for i, (x, y, z, r) in enumerate(CHERRY):
        s.bloom((x, y, z), r, round((330 if sides > 7 else 190) * r * r * share), size, i * 1.7, .86, in_rest(x, y, z), sides > 7)


def twigs(s, at, to, r, depth, rnd, split=3):
    """Bare branches that fork again and again, each bending up towards the light."""
    p, q = Vector(at), Vector(to)
    d = q - p
    m = p + d * .5 + Vector((rnd.uniform(-.06, .06), rnd.uniform(-.02, .05), rnd.uniform(-.06, .06))) * d.length
    s.limb([tuple(p), tuple(m), tuple(q)], r, r * .55, 'wood2', 5 if depth > 1 else 4, 2)
    if depth < 1:
        return
    side = d.cross(Vector((.3, 1, .2))).normalized()
    other = side.cross(d).normalized()
    turn = rnd.uniform(0, 6)
    for i in range(split):
        a = turn + i / split * math.tau
        w = (d.normalized() + (side * math.cos(a) + other * math.sin(a)) * rnd.uniform(.55, .95) + Vector((0, .3, 0))).normalized()
        o = p + d * rnd.uniform(.62, 1)
        twigs(s, tuple(o), tuple(o + w * d.length * rnd.uniform(.58, .8)), r * .5, depth - 1, rnd, split)


@model
def p_blossom(s):
    blossom(s, 1.5, .132)


@model
def p_blossom2(s):
    """The same tree from afar: fewer, larger flowers."""
    blossom(s, .42, .27, 6, 2)


@model
def p_green(s, share=1, leaf=.25):
    """The cherry tree in summer and autumn: the shader turns its leaves."""
    cherry(s, 9 if share == 1 else 6, 5 if share == 1 else 2)
    for i, (x, y, z, r) in enumerate(CHERRY):
        s.leafy((x, y, z), r, 'leaf', 'leaf2', i * 1.7, .86, int((460 if share == 1 else 300) * r * share), leaf, oval=share == 1, hid=in_rest(x, y, z), core='leafshade' if share == 1 else None)


@model
def p_green2(s):
    p_green(s, .36, .52)


@model
def p_bare(s, depth=2, sides=9):
    """The cherry tree in winter."""
    rnd = random.Random(11)
    cherry(s, sides, 5 if sides > 7 else 2)
    for x, y, z, r in CHERRY[1:6]:
        o = Vector((x * .8, y - .12, z * .8))
        for i in range(3):
            a = math.atan2(z, x) + (i - 1) * .95
            twigs(s, tuple(o), (o.x + math.cos(a) * r * .7, o.y + r * (.5 + .25 * (i % 2)), o.z + math.sin(a) * r * .7), .03, depth, rnd)
    for i in range(5):
        a = i / 5 * math.tau
        o = Vector((.22, 2.35 + .14 * i, .05))
        twigs(s, tuple(o), (o.x + math.cos(a) * .5, o.y + .45, o.z + math.sin(a) * .5), .035, depth, rnd)


@model
def p_bare2(s):
    p_bare(s, 1, 6)


@model
def n_wood_bare(s):
    """The timber tree in winter."""
    rnd = random.Random(4)
    bole(s, 2.0, .2, 'wood2')
    for i in range(8):
        a = i * 2.4
        o = Vector((0, 1.2 + i * .11, 0))
        twigs(s, tuple(o), (math.cos(a) * .72, o.y + .62, math.sin(a) * .72), .06, 2, rnd)


def pine(s, tiers, arms, fingers, wide=.36):
    """A fir under snow: rings of drooping branches that get shorter and stand up more towards the top."""
    rnd = random.Random(5)
    top = 3.75
    for i in range(6):
        u, v = i / 6, (i + 1) / 6
        s.rod((0, u * top * .97, 0), (0, v * top * .97 + .02, 0), .12 * (1 - .9 * u), 'wood2', 9)
    for i in range(4):
        a = i / 4 * math.tau + .4
        s.rod((math.cos(a) * .27, -.04, math.sin(a) * .27), (math.cos(a) * .06, .24, math.sin(a) * .06), .055, 'wood2', 7)
    for i in range(tiers):
        u = i / (tiers - 1)
        # Rings crowd together towards the top and hide the stem.
        y = .6 + u ** .78 * 2.9
        l = 1.26 * (1 - u) ** .78 + .27
        k = max(5, round(arms * (1 - .45 * u)))
        for j in range(k):
            a = (j + .5 * (i % 2)) / k * math.tau + rnd.uniform(-.16, .16)
            s.bough((0, y + rnd.uniform(-.05, .05), 0), a, l * rnd.uniform(.88, 1.1), .1 + .55 * u * u, .42 - .1 * u, wide * (1 + .35 * u), 'pine', 'pinelight', 'snow', fingers, rnd)
    for j in range(5):
        a = j / 5 * math.tau
        s.bough((0, top - .36, 0), a, .27, 1.5, .5, .42, 'pine', 'pinelight', 'snow', 2, rnd)
    s.ball((0, top - .02, 0), .055, 'snow', (1, 2.1, 1), 8)


@model
def p_pine(s):
    pine(s, 13, 10, 7, .33)
    # Cones hang from the upper branches.
    for i in range(9):
        a, y = i * 2.4, 2.0 + .13 * i
        r = .74 - .062 * i
        s.lathe((math.cos(a) * r, y - .2, math.sin(a) * r), [(0, -.09), (.026, -.07), (.036, -.03), (.03, .02), (.012, .05), (0, .055)], 'wood2', 6, .16)


@model
def p_pine2(s):
    """The same fir from afar."""
    pine(s, 9, 7, 2, .5)


def palm(s, h, fronds, leaflets, lean=.018, l=1.75, seed=3, w=.055, far=False):
    rnd = random.Random(seed)
    n = round(h / .2)
    at = lambda i: (lean * (i * .2 / .5) ** 2, .02 + i * .2, 0)  # noqa: E731
    # Every ring is the scar of a fallen leaf, a little wider on top and not quite level.
    if far:
        for i in range(n):
            r = .135 - .045 * i / n + (.035, .012)[i] if i < 2 else .135 - .045 * i / n
            s.cyl(at(i + .5), r * .9, .22, 'wood' if i % 2 else 'wood2', 'y', 6, 0, r * 1.08, (0, 0, -lean * i * .32))
    else:
        s.limb([(-.0, -.08, 0), *[at(i) for i in range(0, n + 1, 3)], at(n)], .118, .082, 'wood2', 11, 3, .02)
        m = round(n * 1.7)
        for i in range(m):
            t = i / m * n
            r = .128 - .042 * i / m
            x, y, _ = at(t)
            a = rnd.uniform(0, 6)
            s.lathe((x, y, 0), [(r * .9, -.05), (r * 1.1, .025), (r * 1.02, .045), (r * .86, .05)], ('wood', 'cane', 'wood')[i % 3], 11, .03, (.12 * math.sin(a), a, .12 * math.cos(a) - lean * t * .32))
        # Roots that grip the sand.
        for i in range(9):
            a = i / 9 * math.tau + rnd.uniform(-.2, .2)
            c, d = math.cos(a), math.sin(a)
            s.limb([(c * .09, .14, d * .09), (c * .17, .05, d * .17), (c * rnd.uniform(.24, .34), -.03, d * .28)], .034, .014, 'wood2', 5, 2, .1)
    x, y, _ = at(n)
    s.ball((x, y - .02, 0), .15, 'green', (1, 1.3, 1), 10)
    if not far:
        # Brown web and the stumps of old stalks under the crown.
        for i in range(12):
            a = i * 2.4
            c, d = math.cos(a), math.sin(a)
            s.limb([(x + c * .08, y - .16 - .02 * (i % 3), d * .08), (x + c * .17, y - .02, d * .17), (x + c * .24, y + .06 + .03 * (i % 2), d * .24)], .034, .014, ('wood', 'thatch', 'green')[i % 3], 5, 2, 0)
    for i in range(fronds):
        # Young leaves stand in the middle, old ones hang.
        old = (i * .618) % 1
        s.plume((x, y + .1, 0), i / fronds * math.tau + rnd.uniform(-.12, .12), l * rnd.uniform(.88, 1.08), 1.0 - 1.0 * old, .95 + .2 * old, 'leaf' if i % 2 else 'leafdeep', 'leaf2', leaflets, w, .36, rnd)
    for i in range(4 if far else 7):
        a = i * 1.7
        q = (x + math.cos(a) * .17, y - .12 - (i % 3) * .07, math.sin(a) * .17)
        s.ball(q, .112, ('leaf2', 'green', 'mango')[i % 3] if not far else 'green' if i == 1 else 'wood2', (.94, 1.16, .94), 10)
        if not far:
            s.ball((q[0], q[1] + .115, q[2]), .045, 'cane', (1, .5, 1), 7)
            s.limb([(x, y + .02, 0), (x + math.cos(a) * .1, y + .03, math.sin(a) * .1), (q[0], q[1] + .11, q[2])], .012, .01, 'cane', 5, 2, 0)


@model
def p_palm(s):
    palm(s, 3.4, 11, 13)


@model
def p_palm2(s):
    """The same palm from afar."""
    palm(s, 3.4, 9, 5, w=.14, far=True)


@model
def p_cloud(s):
    for i, (x, y, z, r) in enumerate([(0, 0, 0, 1.6), (1.5, -.2, .3, 1.2), (-1.5, -.15, .1, 1.25), (.5, .3, -.9, 1.1), (2.5, -.4, -.1, .8), (-2.5, -.35, 0, .85)]):
        s.ball((x, y, z), r, 'snow', (1, .62, 1), 14)


# --------------------------------------------------------------- effects
@model
def fx_puff(s):
    s.ball((0, 0, 0), .5, 'paint', seg=14)


@model
def fx_spark(s):
    s.ball((0, 0, 0), .5, 'spark', seg=6)


@model
def fx_petal(s):
    """One petal of the cherry tree: a cup with a notch at its broad end."""
    line = [(0, .0, -.05), (.024, .008, -.03), (.043, .018, .004), (.036, .022, .036), (.012, .017, .046), (0, .012, .034), (-.012, .017, .046), (-.036, .022, .036), (-.043, .018, .004), (-.024, .008, -.03)]
    p = [Vector(q) for q in line]
    c = Vector((0, .004, .004))
    cards = []
    for i, a in enumerate(p):
        b = p[(i + 1) % len(p)]
        cards += [([c.copy(), b.copy(), a.copy()], 'petal'), ([c.copy(), a.copy(), b.copy()], 'petal')]
    s._cards(cards, lambda q: Vector((-q.x * 3, 1, -q.z * 2)))


@model
def fx_leaf(s):
    """A fallen leaf: a pointed oval, bent along its rib."""
    mid = [(0, 0, -.075), (0, .012, -.03), (0, .014, .02), (0, .002, .085)]
    out = [.0, .036, .034, .0]
    cards = []
    for side in (-1, 1):
        for i in range(3):
            a, b = Vector(mid[i]), Vector(mid[i + 1])
            pts = [a, b, b + Vector((side * out[i + 1], .014, 0)), a + Vector((side * out[i], .014, 0))]
            pts = [p for k, p in enumerate(pts) if k == 0 or (p - pts[k - 1]).length > .001]
            cards.append((pts, 'cloth'))
            cards.append(([v.copy() for v in pts[::-1]], 'cloth'))
    s._cards(cards, lambda q: Vector((0, 1, 0)))


@model
def fx_wing(s):
    # One wing of a gull or a butterfly, hinged at the origin.
    s.blade((0, 0, 0), (.5, .02, -.08), .2, .16, 'cloth')
    s.blade((.5, .02, -.08), (1, -.04, -.3), .16, .02, 'cloth')


@model
def fx_gull(s):
    s.ball((0, 0, 0), .16, 'white', (.75, .7, 2.1), 14)
    s.ball((0, .06, .34), .1, 'white', seg=12)
    s.cyl((0, .04, .46), .03, .12, 'foam', 'z', 8, 0, .008)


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


@model
def b_kite(s):
    """The lantern a bean hangs under. The origin is the bar in its hands."""
    s.cyl((0, 0, 0), .024, .56, 'wood2', 'x', 14, .008)
    for x in (-1, 1):
        s.ball((x * .29, 0, 0), .034, 'brass', seg=12)
    n = 12
    prof = [(.62, .5), (.655, .56), (.63, .66), (.55, .78), (.42, .88), (.24, .945), (.1, .965)]
    s.lathe((0, 0, 0), prof, 'paper', 48, .035)
    s.lathe((0, 0, 0), [(.1, .955), (.24, .935), (.42, .868), (.55, .77), (.625, .66), (.62, .5)][::-1], 'paperdim', 48, .035)
    s.torus((0, .505, 0), .625, .02, 'wood2', 'y', 48, 7)
    s.torus((0, .965, 0), .1, .017, 'wood2', 'y', 24, 7)
    s.torus((0, 1.02, 0), .045, .012, 'brass', 'y', 18, 6)
    for i in range(6):
        a = i / 6 * math.tau + .26
        x = math.cos(a) * .62
        s.rod((x, .5, math.sin(a) * .62), ((.27 if x > 0 else -.27), .015, 0), .0075, 'cream', 5)
    for i in range(n):
        a = i / n * math.tau
        s.cyl((math.cos(a) * .632, .45, math.sin(a) * .632), .011, .1, 'red', seg=8, bevel=.003)
        s.ball((math.cos(a) * .632, .392, math.sin(a) * .632), .02, 'red', (1, 1.5, 1), 8)
