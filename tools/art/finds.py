"""Small scenes for the book of discoveries, one for each. They exist only as icons and never go into kit.bin."""
import math

from mathutils import Euler, Matrix, Vector

import beans
import bells
import cargo
import critters
import dragon as loong_
import elder as old
import fair as feast
import islets
import hats
import kites as paper
import lion as beast
import march as walk
import models
import places
import reef
import rigging
import wreck
from kit import SURF

FINDS = {}
ALL = {**models.ALL, **cargo.CARGO, **beans.BEANS, **hats.HATS, **critters.CRITTERS, **places.PLACES, **reef.REEF, **old.ELDER, **rigging.RIGGING, **bells.BELLS, **wreck.WRECK, **loong_.DRAGON, **walk.MARCH, **feast.FAIR, **paper.KITES, **beast.LION}
for k, v in {'sun': 'ffc63a', 'jade': '4fbf8a', 'sky': '4d9bea', 'rose': 'ff7f9e', 'plum': '9a78e0', 'sea': '2f7fc4', 'bubble': 'd8f4ff'}.items():
    SURF.setdefault('y_' + k, (v, .55, 0, .12, 0))


def find(fn):
    FINDS['j_' + fn.__name__.rstrip('_')] = fn
    return fn


def put(s, what, at=(0, 0, 0), k=1, rot=(0, 0, 0)):
    """Another model, or a function that draws one, moved into this scene."""
    n = len(s.bm.verts)
    (ALL[what] if isinstance(what, str) else what)(s)
    s.bm.verts.ensure_lookup_table()
    turn = rot if isinstance(rot, Matrix) else Euler(rot, 'XYZ').to_matrix()
    m = Matrix.Translation(Vector(at)) @ turn.to_4x4() @ Matrix.Scale(k, 4)
    for v in s.bm.verts[n:]:
        v.co = m @ v.co
        v[s.nrm] = turn @ v[s.nrm]


def face(mood='smile'):
    """A face with what it feels, as apps/web/src/view/face.ts puts it together."""
    def draw(s):
        put(s, 'b_face')
        for x in (-1, 1):
            if mood == 'laugh':
                put(s, 'b_shut', (x * .068, .121, .2825), 1, (0, x * .295, 0))
            else:
                put(s, 'b_eye', (x * .068, .118, .274), 1, (-.11, x * .295, 0))
        put(s, 'b_' + mood, (0, .061 if mood == 'smile' else .052, .288), 1, (.23, 0, 0))
    return draw


def reach(s, at):
    """A hand at `at`: up and open when it is raised, hanging otherwise."""
    x, y, z = at
    side = 1 if x > 0 else -1
    if y > .14:
        f, p = Vector((x * .9, .55 + y * .6, z * .6)), Vector((0, 0, 1))
    else:
        f, p = Vector((side * .1, -.9, .3 + z)), Vector((-side, 0, 0))
    f.normalize()
    r = f.cross(p).normalized()
    put(s, 'b_palm' + ('.l' if side > 0 else '.r') if y > .14 else 'b_rest' + ('.l' if side > 0 else '.r'), at, 1, Matrix((r, f, r.cross(f))).transposed())


def bean(s, at, tone, k=1, rot=(0, 0, 0), hat=None, arms=((-.3, .02, .1), (.3, .02, .1)), mood='smile'):
    def draw(t):
        t.lathe((0, 0, 0), [(beans.bean(i / 32) if 0 < i < 32 else 0, -.32 + .75 * i / 32) for i in range(33)], 'y_' + tone, 36)
        put(t, face(mood))
        for x in (-.11, .11):
            put(t, 'b_foot', (x, -.38, .03))
        for a in arms:
            reach(t, a)
        if hat:
            put(t, hat)
    put(s, draw, at, k, rot)


def bubbles(s, spots):
    for x, y, z, r in spots:
        s.ball((x, y, z), r, 'y_bubble', seg=16)


def line(s, pts, r=.022):
    for a, b in zip(pts, pts[1:]):
        s.rod(a, b, r, 'rope')


@find
def dive(s):
    bean(s, (0, 0, 0), 'sun', 1, (0, .45, 1.15), None, ((-.17, .47, .1), (.17, .47, .1)))
    bubbles(s, [(-.2, .42, .1, .09), (-.05, .6, .0, .06), (-.24, .68, .1, .045), (.1, .4, .1, .045)])


@find
def share(s):
    bean(s, (-.34, 0, 0), 'jade', 1, (0, .75, .12))
    bean(s, (.34, .04, 0), 'rose', 1, (0, -.35, -.12))
    bubbles(s, [(0, .34, .26, .1), (.1, .53, .2, .07), (-.09, .6, .22, .05), (.02, .74, .2, .04)])


@find
def pearls(s):
    put(s, 'r_clam')
    put(s, 'r_clamtop', (0, 0, 0), 1, (-.62, 0, 0))
    s.ball((0, .0, .46), .15, 'white', seg=24)


@find
def wreck_(s):
    put(s, 'w_wreck', (0, 0, 0), .1, (0, 1.25, .12))


@find
def bell(s):
    put(s, 'w_bell')


@find
def snowman(s):
    s.ball((0, -.25, 0), .34, 'snow', (1, .92, 1), 26)
    s.ball((0, .2, 0), .235, 'snow', (1, .95, 1), 24)
    s.torus((0, .04, 0), .2, .045, 'red', 'y', 28, 8)
    s.ball((.13, -.06, .2), .05, 'red', (.8, 1.7, .5), 12)
    for x in (-.08, .08):
        s.ball((x, .25, .21), .03, 'eye', (1, 1.2, .6), 12)
    s.cyl((0, .18, .29), .03, .16, 'foam', 'z', 12, .004, .006)
    for y in (-.12, -.26):
        s.ball((0, y, .32), .028, 'eye', seg=10)
    s.rod((.28, -.16, .05), (.56, .1, .1), .018, 'wood2')
    s.rod((-.28, -.16, .05), (-.56, .06, .1), .018, 'wood2')
    put(s, 'h_cap', (0, .03, 0), 1)


@find
def thaw(s):
    put(s, lambda s: cargo.c_pho(s, 'k_enamel'), (0, 0, 0), 1.3)
    s.ball((.04, .42, .06), .15, 'snow', (1, .9, 1), 20)
    for x, y, z in [(.24, .5, .1), (-.18, .56, .1), (.12, .68, 0)]:
        s.ball((x, y, z), .035, 'glass', (1, 1.3, 1), 12)


@find
def cuddle(s):
    bean(s, (-.24, 0, 0), 'sky', 1, (0, .25, -.1), 'h_wool', ((-.27, .0, .12),))
    bean(s, (.24, 0, .02), 'rose', 1, (0, -.1, .1), 'h_wool', ((.27, .0, .12),))


@find
def folks(s):
    bean(s, (0, .06, -.34), 'plum', 1, (0, .2, 0), 'h_cone')
    bean(s, (-.4, 0, .06), 'jade', .92, (0, .45, 0), 'h_leaf')
    bean(s, (.36, 0, .16), 'sun', .86, (0, 0, 0), 'h_cap')


@find
def zipline(s):
    line(s, [(-.75, .95, 0), (.75, .5, 0)])
    bean(s, (0, 0, 0), 'sky', .9, (0, .9, .25), None, ((-.03, .66, .1), (.12, .64, .06)))


@find
def swing(s):
    line(s, [(-.5, 1.15, 0), (-.18, .56, .02), (.1, .06, .03)])
    s.rod((-.75, 1.17, 0), (-.25, 1.17, 0), .06, 'bamboo')
    bean(s, (.16, -.06, 0), 'rose', .9, (0, .5, .5), None, ((-.12, .42, .14), (.02, .5, .14)))


@find
def tug(s):
    line(s, [(-.5, .02, .24), (.5, .02, .24)], .03)
    bean(s, (-.52, 0, 0), 'sun', .9, (0, .9, .28), None, ((.1, .02, .28), (.24, .02, .2)))
    bean(s, (.52, 0, 0), 'sky', .9, (0, -.7, -.28), None, ((-.1, .02, .28), (-.24, .02, .2)))
    s.box((0, -.06, .25), (.12, .16, .012), 'red', .004)


@find
def hoist(s):
    s.box((-.42, .38, 0), (.7, .14, .6), 'wood', .02)
    line(s, [(-.5, .5, .1), (-.05, .49, .1), (.14, .4, .1), (.14, -.1, .1)])
    put(s, 'c_crate', (.14, -.32, .1), 1.1, (0, .4, 0))
    bean(s, (-.52, .78, 0), 'jade', .8, (0, .9, .2), None, ((.12, -.02, .28), (.24, -.04, .2)))


@find
def lead(s):
    put(s, 'c_pig', (.34, -.16, .06), 1.5, (0, -.4, 0))
    line(s, [(-.24, .02, .24), (0, -.1, .22), (.26, -.06, .16)])
    bean(s, (-.46, .03, 0), 'plum', .9, (0, .5, 0), None, ((-.3, .02, .1), (.26, .02, .16)))


@find
def tow(s):
    s.box((.42, -.12, 0), (.66, .1, .5), 'wood', .02)
    put(s, 'c_crate', (.42, .13, 0), 1.1)
    for x in (.2, .64):
        for z in (-.27, .27):
            s.cyl((x, -.24, z), .14, .08, 'rubber', 'z', 22, .02)
            s.cyl((x, -.24, z), .06, .1, 'iron', 'z', 14, .01)
    line(s, [(.1, -.12, .1), (-.2, -.06, .18), (-.4, .04, .2)])
    bean(s, (-.55, .03, 0), 'sun', .9, (0, -.9, .24), None, ((-.02, .02, .3), (.2, .0, .22)))


@find
def kite(s):
    put(s, 'b_kite', (.12, .34, 0), .55)
    bean(s, (.12, .3, 0), 'rose', .62, (0, .5, 0), None, ((-.2, .4, .1), (.2, .4, .1)))
    line(s, [(.1, .1, .1), (-.1, -.2, .14), (-.42, -.42, .16)], .016)
    s.rod((-.46, -.62, .16), (-.4, -.36, .16), .035, 'bamboo')


def lantern_bean(s, at, tone, k=1, rot=(0, 0, 0)):
    def draw(t):
        put(t, 'b_kite', (0, .04, 0), .85)
        bean(t, (0, 0, 0), tone, .95, (0, 0, 0), None, ((-.2, .5, .06), (.2, .5, .06)))
    put(s, draw, at, k, rot)


def puffs(s, spots, surf='white'):
    for x, y, z, r in spots:
        s.ball((x, y, z), r, surf, (1, .86, 1), 16)


@find
def bubbles_(s):
    put(s, 'fan', (-.3, -.2, 0), 1.4)
    put(s, 'fan.spin', (-.3, -.2, .02), 1.4)
    bubbles(s, [(-.1, .12, .3, .1), (.2, .3, .2, .15), (.46, .08, .1, .09), (.36, .58, .1, .11), (.02, .56, .2, .07), (.6, .42, .1, .06)])


@find
def burst(s):
    bean(s, (0, .3, 0), 'plum', .9, (0, .5, .1), None, ((-.3, .3, .06), (.3, .3, .06)))
    s.cyl((0, -.42, 0), .1, .8, 'y_bubble', 'y', 18, .02, .15)
    bubbles(s, [(-.2, -.72, .1, .14), (.2, -.74, .12, .16), (0, -.78, .24, .13), (-.18, -.3, .1, .06), (.2, -.2, .1, .05)])


@find
def rod(s):
    s.box((0, -.42, 0), (.44, .3, .44), 'stone', .03)
    s.cyl((0, .1, 0), .04, .8, 'iron', 'y', 14, .01)
    s.ball((0, .52, 0), .075, 'brass', seg=16)
    for a, b in [((.3, 1.14, 0), (.1, .9, 0)), ((.1, .9, 0), (.22, .84, 0)), ((.22, .84, 0), (.01, .58, 0))]:
        s.rod(a, b, .035, 'glow', 6)


@find
def pigfly(s):
    put(s, 'c_pig', (0, .2, 0), 1.5, (-.3, .5, 0))
    puffs(s, [(-.12, -.2, -.2, .13), (.06, -.32, -.24, .16), (-.18, -.44, -.2, .17), (.1, -.54, -.16, .12)], 'y_jade')


@find
def flap(s):
    bean(s, (0, 0, 0), 'sky', 1, (0, .35, 0), None, ((-.14, .47, .12), (.14, .47, .12)))
    put(s, 'c_hen', (0, .62, .04), 1.25, (0, .6, 0))
    for x in (-1, 1):
        put(s, 'c_wing', (x * .2, .68, .04), 1.3, (0, 0, x * 1.1))


@find
def snout(s):
    put(s, 'c_pig', (-.18, 0, 0), 1.5, (.2, .9, 0))
    s.ball((.36, -.26, .3), .26, 'x_husk', (1.2, .5, 1), 20)
    put(s, 'fx_jar', (.38, -.14, .32), .52)


@find
def isle(s):
    s.lathe((0, 0, 0), [(0, -.75), (.12, -.55), (.3, -.24), (.5, -.04), (.56, .06), (.5, .1), (0, .12)], 'stone2', 14, .04)
    s.lathe((0, .06, 0), [(0, .0), (.53, 0), (.5, .07), (0, .1)], 'green', 24)
    s.cyl((.16, .28, -.08), .035, .3, 'wood2', 'y', 10, .006)
    s.leafy((.16, .52, -.08), .2, 'pink', 'pink', 3, .86, 60, .3)
    s.box((-.42, -.2, .22), (.1, .6, .03), 'y_bubble', .01)
    puffs(s, [(-.5, -.3, -.1, .17), (.42, -.26, .24, .16), (.2, -.36, .32, .12), (-.3, -.42, .3, .13)])


@find
def updraft(s):
    lantern_bean(s, (0, .3, 0), 'sun', .75, (0, .5, 0))
    s.lathe((0, 0, 0), [(.5, -.62), (.3, -.3), (.22, -.3), (.2, -.36), (0, -.36)], 'stone2', 16, .05)
    s.cyl((0, -.33, 0), .2, .04, 'redglow', 'y', 20, .004)
    for x in (-.24, .24):
        s.rod((x, -.16, .1), (x, .12, .1), .018, 'redglow')
        s.cyl((x, .16, .1), .05, .1, 'redglow', 'y', 12, .002, .004)


@find
def wide(s):
    lantern_bean(s, (.22, .2, 0), 'jade', .8, (0, .7, -.3))
    for y, l in [(.36, .34), (.1, .5), (-.14, .3)]:
        s.rod((-.3 - l, y, 0), (-.3, y, 0), .016, 'white')


@find
def speed(s):
    s.prism([(-.8, -.5), (.8, -.5), (-.8, .42)], -.24, .24, 'green', .02)
    s.ball((.04, .26, .02), .27, 'y_rose', seg=30)
    put(s, face('laugh'), (.05, .19, .05), 1, (0, .75, 0))
    for y, x in [(.6, -.4), (.5, -.62), (.72, -.66)]:
        s.rod((x - .24, y + .1, .1), (x, y - .02, .1), .016, 'white')


@find
def bow(s):
    for i, c in enumerate(['red', 'foam', 'yellow', 'green', 'blue', 'y_plum']):
        s.torus((0, -.2, 0), .7 - i * .062, .032, c, 'z', 40, 8, .5)
    puffs(s, [(-.56, -.2, .06, .17), (-.36, -.24, .1, .13), (.56, -.2, .06, .17), (.38, -.25, .1, .14), (-.72, -.26, .04, .11), (.72, -.26, .04, .1)])


@find
def toss(s):
    bean(s, (-.36, -.3, 0), 'sky', .9, (0, .8, .1), None, ((.0, .5, .16), (.2, .42, .12)))
    bean(s, (.36, .5, 0), 'rose', .8, (0, .2, -1.0), None, ((-.3, .2, .1), (.3, .2, .1)))
    for a, b in [((-.1, .28, .05), (.0, .38, .05)), ((-.02, .14, .05), (.12, .25, .05))]:
        s.rod(a, b, .016, 'white')


@find
def fly(s):
    s.box((0, -.02, 0), (.9, .1, .5), 'wood', .02)
    for x in (-.52, .52):
        put(s, 'fan', (x, .16, 0), 1.05, (-math.pi / 2, 0, 0))
        put(s, 'fan.spin', (x, .16, 0), 1.05, (-math.pi / 2, 0, 0))
    bean(s, (0, .36, 0), 'plum', .8, (0, .5, 0), 'h_ace')
    puffs(s, [(-.42, -.42, .1, .13), (-.2, -.48, .16, .16), (.1, -.44, .1, .12), (.44, -.4, .1, .13), (.28, -.5, .2, .11)])


@find
def boat(s):
    s.lathe((0, -.34, 0), [(0, -.04), (.86, -.04), (.9, 0), (0, .02)], 'y_sea', 30)
    s.prism([(-.62, .02), (-.46, -.3), (.42, -.3), (.7, .06)], -.24, .24, 'wood', .03)
    s.box((0, .0, 0), (.9, .04, .4), 'wood2', .01)
    s.cyl((-.02, .5, 0), .03, 1.0, 'bamboo', 'y', 12, .004)
    s.box((-.26, .6, 0), (.44, .56, .02), 'cream', .004, (0, .35, 0))
    bean(s, (.34, .3, .02), 'sun', .7, (0, .6, 0))


@find
def sale(s):
    put(s, 'stall', (-.2, 0, 0), 1)
    bean(s, (.48, -.3, .42), 'jade', .8, (0, -.4, 0), 'h_cone')


def frame_of(s, w=1.5, h=1.1, back='sky'):
    """A paper picture that stands behind what it shows."""
    s.box((0, 0, -.34), (w + .16, h + .24, .03), 'white', .012)
    s.box((0, .04, -.32), (w, h, .012), 'y_' + back, .004)


@find
def snap(s):
    put(s, 'b_camera', (0, 0, 0), 2.6, (0, .3, 0))


@find
def pals(s):
    frame_of(s, 1.4, 1.0)
    bean(s, (-.25, -.1, .0), 'sun', .9, (0, .1, -.12))
    bean(s, (.27, -.12, .04), 'rose', .9, (0, -.1, .12))


@find
def folk(s):
    frame_of(s, 1.0, 1.15, 'jade')
    bean(s, (0, -.08, .02), 'plum', 1.05, (0, 0, 0), 'h_cone')


@find
def pet(s):
    frame_of(s, 1.3, 1.0, 'jade')
    put(s, 'c_pig', (0, -.02, .06), 2, (0, .1, 0))


@find
def gull(s):
    frame_of(s, 1.5, 1.0)
    put(s, 'fx_gull', (0, .06, .1), 1.5, (.2, .5, -.2))
    put(s, 'fx_wing', (0, .06, .1), 1.5, (.2, .5, .12))
    put(s, 'fx_wing', (0, .06, .1), 1.5, (-.2, .5 + math.pi, .32))


@find
def sunset(s):
    frame_of(s, 1.5, 1.0, 'rose')
    s.cyl((.1, .02, -.3), .3, .03, 'y_sun', 'z', 40, .004)
    s.box((0, -.29, -.28), (1.5, .34, .05), 'y_sea', .004)
    for x, y, w in [(.1, -.18, .5), (.06, -.27, .34), (.14, -.36, .2)]:
        s.box((x, y, -.25), (w, .025, .01), 'y_sun', .002)


@find
def moon(s):
    frame_of(s, 1.2, 1.1, 'sea')
    s.ball((0, .06, -.2), .36, 'cream', (1, 1, .35), 32)
    for x, y, r in [(-.1, .16, .07), (.12, .02, .09), (-.04, -.12, .05)]:
        s.ball((x, y, -.09), r, 'sand', (1, 1, .3), 14)
    for x, y in [(-.46, .4), (.46, .34), (.44, -.32), (-.44, -.22)]:
        s.ball((x, y, -.3), .022, 'white', seg=8)


@find
def lava(s):
    frame_of(s, 1.4, 1.05, 'plum')
    s.lathe((0, -.44, -.02), [(.6, 0), (.36, .34), (.2, .64), (.15, .66), (.12, .58), (0, .57)], 'dark', 16, .05)
    s.cyl((0, .15, -.02), .125, .05, 'redglow', 'y', 18, .004)
    for a, b in [((.02, .2, .15), (.1, -.06, .3)), ((.1, -.06, .3), (.04, -.24, .42)), ((.04, -.24, .42), (.14, -.42, .56))]:
        s.rod(a, b, .035, 'redglow')
    puffs(s, [(-.04, .36, -.04, .1), (.08, .47, -.04, .12)], 'iron')


@find
def town(s):
    frame_of(s, 1.6, 1.0)
    s.lathe((0, -.42, 0), [(0, 0), (.62, 0), (.6, .06), (0, .08)], 'green', 30)
    for x, z, k, c in [(-.32, .06, 1, 'red'), (.02, -.08, 1.25, 'tile2'), (.34, .1, .9, 'red')]:
        s.box((x, -.24, z), (.24 * k, .22 * k, .22 * k), 'cream', .01)
        s.prism([(x - .17 * k, -.14 + .02 * k), (x + .17 * k, -.14 + .02 * k), (x, .06 * k)], z - .15 * k, z + .15 * k, c, .008)
    for x in (-.5, -.16, .18, .5):
        s.ball((x, .16 - .08 * math.cos(x * 3), .12), .045, 'glow', (1, 1.2, 1), 14)


@find
def turtle(s):
    frame_of(s, 1.6, 1.05, 'sea')
    put(s, 'r_turtle', (0, 0, .1), 1.05, (.5, .9, 0))
    for k in (1, -1):
        put(s, 'r_flipper', (.24 * k, .02, .28), 1.0, (.4, .9, k * .3))


def carrier(s, at, k, rot, riders):
    """The old turtle with beans on its back."""
    def draw(t):
        put(t, 'elder')
        put(t, 'elder.head', (0, .03, 1.2), 1, (-.12, -.5, 0))
        for side in (1, -1):
            put(t, 'elder.fin', (.74, -.04, .78), 1, (0, .3, .12 + .1 * side)) if side > 0 else mirror(t, 'elder.fin', (-.74, -.04, .78), (0, -.3, .1))
        put(t, 'elder.bell', (.1, -.1, 1.43))
        put(t, 'elder.lamp', (0, .98, -1.5))
        for x, z, tone, yaw in riders:
            bean(t, (x, .84, z), tone, .98, (0, yaw, 0))
    put(s, draw, at, k, rot)


def mirror(s, what, at, rot):
    n = len(s.bm.verts)
    m = len(s.bm.faces)
    put(s, what, at, 1, rot)
    s.bm.verts.ensure_lookup_table()
    s.bm.faces.ensure_lookup_table()
    for v in s.bm.verts[n:]:
        v.co.x = 2 * at[0] - v.co.x
    for f in s.bm.faces[m:]:
        f.normal_flip()


@find
def elder(s):
    carrier(s, (0, -.28, 0), .5, (.12, .5, 0), [(0, .05, 'sun', 0)])
    bubbles(s, ((-.72, .42, .2, .06), (-.6, .62, .1, .04), (.74, .3, .1, .05)))


@find
def elder2(s):
    carrier(s, (0, -.28, 0), .5, (.12, .5, 0), [(-.36, .1, 'sun', .2), (.36, .1, 'rose', -.2)])
    bubbles(s, ((-.72, .42, .2, .06), (-.6, .62, .1, .04), (.74, .3, .1, .05)))


@find
def clown(s):
    frame_of(s, 1.3, 1.0, 'sea')
    put(s, 'r_anemone', (0, -.5, .04), .9)
    put(s, 'r_clown', (-.1, .1, .26), 2.4, (0, 1.2, 0))


@find
def jelly(s):
    frame_of(s, 1.1, 1.2, 'sea')
    put(s, 'r_jelly', (0, .14, .06), .8, (0, 0, .15))
    put(s, 'r_jellyarms', (0, .1, .06), .8, (0, 0, .15))


@find
def jellies(s):
    """The stair at the spring, and a bean on its way out of the water."""
    frame_of(s, 1.5, 1.35, 'sea')
    for i, (x, y) in enumerate(((-.42, -.56), (.2, -.5), (-.08, -.12))):
        put(s, 'r_jelly', (x, y, -.12 + .06 * i), .6, (0, 0, .16 * (-1) ** i))
        put(s, 'r_jellyarms', (x, y - .02, -.12 + .06 * i), .3, (0, 0, .16 * (-1) ** i))
    bean(s, (.26, .46, .1), 'sun', .82, (0, .15, -.35), arms=((-.3, .22, .1), (.3, .22, .1)))
    bubbles(s, ((-.42, .2, 0, .06), (-.3, .44, 0, .04), (.6, -.1, 0, .05)))


@find
def jellies2(s):
    """Two beans in the air, and the lantern that only two can reach."""
    frame_of(s, 1.35, 1.5, 'sky')
    put(s, 't_skylamp', (.3, .42, .05), .62, (0, 0, -.12))
    bean(s, (.16, -.24, .1), 'sun', .72, (0, .15, -.3), arms=((-.3, .22, .1), (.3, .26, .1)))
    bean(s, (-.4, -.56, .1), 'rose', .72, (0, .15, -.2), arms=((-.3, .22, .1), (.3, .22, .1)))
    bubbles(s, ((-.5, .1, 0, .05), (.56, -.42, 0, .04)))


@find
def koi(s):
    frame_of(s, 1.5, 1.0, 'sea')
    put(s, 'r_koi', (0, 0, .12), 1.1, (0, 1.25, .1))


def hung(s, at, k=1, swing=0, small=1, rot=(0, 0, 0)):
    """A bell in its cot, swung out by `swing`; `small` is the size of the body for its note."""
    def draw(t):
        put(t, 'bell')
        put(t, 'bell.cup', (0, .19, 0), small, (swing, 0, 0))
        put(t, 'bell.tongue', (0, .19, 0), small, (swing * .4, 0, 0))
    put(s, draw, at, k, rot)


def gust(s, x, y, l, z=0, surf='y_bubble'):
    """A breath of wind that curls up at its end."""
    s.limb([(x, y, z), (x + l * .5, y + .02, z), (x + l * .85, y + .03, z), (x + l, y + .1, z), (x + l * .9, y + .16, z), (x + l * .8, y + .11, z)], .018, .01, surf, 7, 5, 0)


@find
def alarm(s):
    """The wind rings it before the storm is there."""
    hung(s, (.12, -.12, 0), 1.75, -.55, rot=(0, 1.1, 0))
    for x, y, l in ((-.78, .34, .5), (-.86, .08, .42), (-.74, -.2, .46)):
        gust(s, x, y, l, .3)


@find
def chord(s):
    """Three sizes, 4 to 5 to 6: a chord."""
    for x, k in ((-.46, 1), (.02, .8), (.4, .66)):
        put(s, 'bell.cup', (x, -.3 + .385 * k * 1.35, 0), k * 1.35, (0, .3, 0))
    for x, y in ((-.42, .5), (.06, .42), (.44, .32)):
        s.ball((x, y, .1), .06, 'y_sun', (1.2, .85, .8), 14, (0, 0, .4))
        s.rod((x + .058, y + .01, .1), (x + .058, y + .26, .1), .014, 'y_sun')
        s.limb([(x + .058, y + .26, .1), (x + .12, y + .2, .1), (x + .13, y + .12, .1)], .016, .006, 'y_sun', 6, 3, 0)


@find
def belfry(s):
    """A bean pulls the rope of a bell over its head."""
    hung(s, (.2, .36, 0), 1.15, .5, rot=(0, .9, 0))
    bean(s, (-.24, -.34, .1), 'sky', .85, (0, .7, .08), arms=((.18, .36, .22), (.2, .22, .26)))
    line(s, [(.02, .36, .16), (-.02, -.02, .3), (-.03, -.42, .32)], .02)


@find
def bullseye(s):
    """A snowball meets its bell."""
    hung(s, (.22, -.08, 0), 1.6, -.4, rot=(0, 1.0, 0))
    s.ball((-.3, .02, .32), .15, 'snow', (1, .96, 1), 22)
    for x, y, r in ((-.06, .2, .045), (-.04, -.1, .035), (-.12, .32, .03), (-.02, .06, .05)):
        s.ball((x, y, .36), r, 'snow', seg=10)
    for d in (-.1, .0, .1):
        s.rod((-.86, .02 + d * 1.3, .32), (-.54 + abs(d), .02 + d, .32), .014, 'y_bubble', 6)


@find
def pavlov(s):
    """It rings, and a pig thinks of dinner."""
    hung(s, (-.42, .3, -.1), 1.05, .45, .8, rot=(0, .5, 0))
    put(s, 'c_pig', (.16, -.22, .1), 1.75, (0, -.35, 0))
    for x, y, r in ((.02, -.4, .035), (.0, -.52, .028)):
        s.ball((x, y, .62), r, 'y_sky', (1, 1.4, 1), 10)
    s.cyl((-.42, -.5, .34), .17, .09, 'wood', 'y', 18, .012, .14)
    s.ball((-.42, -.45, .34), .13, 'yellow', (1, .4, 1), 14)


FRONT = (0, math.pi / 2, 0)


@find
def half(s):
    """The load hangs from the wheel, one end of the rope from the beam: the hand carries half."""
    s.rod((-.62, .84, 0), (.12, .84, 0), .06, 'bamboo')
    put(s, 'pulley.wheel', (0, .12, 0), 1.7, FRONT)
    line(s, [(-.238, .84, 0), (-.238, .12, 0)], .036)
    line(s, [(.238, .12, 0), (.3, .8, 0)], .036)
    put(s, 'b_fist.r', (.297, .74, 0), 2.1, (0, 0, math.pi / 2 - .09))
    s.rod((0, .12, .09), (0, -.3, .09), .03, 'iron2')
    s.rod((0, .12, -.09), (0, -.3, -.09), .03, 'iron2')
    put(s, 'c_crate', (0, -.62, 0), 1.15)


def big_drum(s, at, k):
    put(s, 't_drum', at, k)


def drummer(s, at, tone, k, yaw, up):
    """One stick down, one up."""
    side = math.sin(yaw)
    bean(s, at, tone, k, (0, yaw, 0), None, ((-.2, .3, .3), (.24, .42 + up, .16)))
    for x, y, z, tip in ((-.2, .3, .3, 1.0), (.24, .42 + up, .16, .1)):
        c, n = math.cos(yaw), side
        p = Vector((at[0] + (x * c + z * n) * k, at[1] + y * k, at[2] + (z * c - x * n) * k))
        d = Vector((math.sin(tip) * n, math.cos(tip), math.sin(tip) * c)) * .36 * k
        s.rod(tuple(p - d * .15), tuple(p + d), .024 * k, 'bamboo')
        s.ball(tuple(p + d), .05 * k, 'white', seg=12)


@find
def drum(s):
    big_drum(s, (.28, -1.02, -.1), 1.02)
    drummer(s, (-.42, -.3, .62), 'jade', 1.0, 2.2, .1)


@find
def drums(s):
    put(s, 't_drum', (0, -.92, 0), .92, (0, math.pi / 2, 0))
    drummer(s, (-.82, -.32, .16), 'sun', .84, math.pi / 2, .12)
    drummer(s, (.82, -.32, .16), 'rose', .84, -math.pi / 2, -.06)


def canes(s, pairs, y=-.62, long=1.05, gap=.27, step=.0):
    """Pairs of bamboo poles that lie towards the eye, every pair with ends of its own colour."""
    for x, tone in pairs:
        for side in (-1, 1):
            a, b = (x + side * gap, y, -long), (x + side * gap * (1 + step), y, long)
            s.rod(a, b, .06, 'bamboo', 14)
            for k in (.2, .5, .8):
                s.torus(tuple(a[i] + (b[i] - a[i]) * k for i in range(3)), .06, .012, 'bamboo2', 'z', 14, 5)
            s.rod((b[0], y, long - .26), (b[0], y, long + .01), .066, 'y_' + tone, 14)


def note(s, x, y, z=.2, k=1):
    s.ball((x, y, z), .075 * k, 'y_sun', (1.2, .85, .8), 14, (0, 0, .4))
    s.rod((x + .07 * k, y + .01, z), (x + .07 * k, y + .32 * k, z), .018 * k, 'y_sun')
    s.limb([(x + .07 * k, y + .32 * k, z), (x + .15 * k, y + .25 * k, z), (x + .16 * k, y + .15 * k, z)], .02 * k, .008 * k, 'y_sun', 6, 3, 0)


@find
def sap(s):
    """A bean hops in between two poles."""
    canes(s, [(0, 'rose')], gap=.36)
    bean(s, (.04, -.04, .34), 'sun', 1.12, (0, .35, -.14), None, ((-.36, .3, .08), (.36, .34, .08)))


@find
def saps(s):
    """Two of them, side by side, each in a pair of poles."""
    canes(s, [(-.46, 'sea'), (.46, 'jade')], gap=.25)
    bean(s, (-.42, -.08, .34), 'sky', .92, (0, .3, .1), None, ((-.34, .34, .06), (.34, .2, .08)))
    bean(s, (.44, .04, .34), 'rose', .92, (0, -.3, -.1), None, ((-.34, .16, .08), (.34, .36, .06)))


@find
def song(s):
    """Quick and high over shut poles: the whole song."""
    canes(s, [(0, 'plum')], gap=.08)
    bean(s, (0, .16, .3), 'jade', 1.0, (0, -.25, .16), 'h_flower', ((-.38, .36, .06), (.38, .3, .08)))
    for x, y, k in ((-.78, .36, 1.1), (.68, .5, 1.25), (-.62, -.22, .85), (.86, .02, .9)):
        note(s, x, y, .2, k)


@find
def cable(s):
    line(s, [(-.95, .72, 0), (.95, .42, 0)], .034)
    for x in (-.24, .24):
        y = .57 - x * .158
        put(s, 'pulley.wheel', (x, y + .15, 0), 1.05, FRONT)
        s.rod((x, y + .15, .06), (x * .5, .28, .06), .024, 'iron2')
    s.box((0, -.18, 0), (.84, .3, .5), 'red', .05)
    s.box((0, .24, 0), (.92, .07, .58), 'wood2', .025)
    for x in (-.38, .38):
        for z in (-.21, .21):
            s.box((x, .09, z), (.05, .32, .05), 'cream', .01)
    bean(s, (-.17, -.03, .08), 'sun', .54, (0, .3, 0), None, ())
    bean(s, (.19, -.03, .08), 'jade', .54, (0, -.1, 0), None, ())
    s.box((0, -.2, .255), (.7, .06, .02), 'cream', .008)


@find
def weight(s):
    s.rod((-.4, 1.0, 0), (.4, 1.0, 0), .06, 'bamboo')
    s.rod((0, 1.0, 0), (0, .62, .1), .028, 'iron2')
    put(s, 'pulley.wheel', (0, .6, 0), 2.1, FRONT)
    line(s, [(-.294, .6, 0), (-.34, -.1, 0)], .036)
    line(s, [(.294, .6, 0), (.32, .3, 0)], .036)
    bean(s, (-.36, -.62, 0), 'sky', .95, (0, .3, .06), None, ((-.02, .56, .12), (.1, .47, .14)))
    put(s, 'c_crate', (.34, .02, 0), 1.0)


def curve(pts, n=14):
    """A smooth line through all points but the first and the last."""
    p = [Vector(q) for q in pts]
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for i in range(n):
            t = i / n
            out.append(((b * 2) + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) * .5)
    return [*out, p[-2]]


def way(d):
    d = d.normalized()
    return (-math.asin(max(-1, min(1, d.y))), math.atan2(d.x, d.z), 0)


def winding(s, pts, k=.24, look=(0, 0, 1), big=1.35, bare=(), legs=(.24, .62)):
    """The dragon along a line from its neck to its tail; `bare`: places without a comb, where somebody sits."""
    line = curve(pts)
    run = [0]
    for a, b in zip(line, line[1:]):
        run.append(run[-1] + (b - a).length)

    def at(u):
        d = u * run[-1]
        i = next((i for i, r in enumerate(run) if r > d), len(run) - 1)
        f = (d - run[i - 1]) / max(1e-6, run[i] - run[i - 1])
        return line[i - 1].lerp(line[i], f), line[i - 1] - line[i]
    u, last = 0, -9
    while u < .95:
        p, d = at(u)
        z = k * (1 if u < .55 else 1 - .72 * ((u - .55) / .4) ** 1.4)
        put(s, 'dragon', p, z, way(d))
        if not any(abs(u - b) < .07 for b in bare):
            put(s, 'dragon.crest', p, z, way(d))
        u += .47 * z / run[-1]
    p, d = at(.95)
    put(s, 'dragon.tail', p, k * .8, way(d))
    for u in legs:
        p, d = at(u)
        put(s, 'dragon.leg', p + Vector((0, -.12 * k, 0)), k, way(d))
    q = way(Vector(look))
    big *= k
    turn = Euler(q, 'XYZ').to_matrix()
    neck = Vector(line[0])
    put(s, 'dragon.head', neck, big, q)
    put(s, 'dragon.jaw', neck + turn @ Vector((0, -.12, .42)) * big, big, (q[0] + .3, q[1], 0))
    put(s, 'dragon.whisker', neck + turn @ Vector((.2, .08, 1.24)) * big, big, q)


def sea(s, y=-.62, r=.95):
    s.cyl((0, y, 0), r, .1, 'y_sea', 'y', 40, .03)
    s.torus((0, y + .05, 0), r * .55, .02, 'y_bubble', 'y', 36, 6)


@find
def carp(s):
    sea(s)
    put(s, 'carp', (0, .06, .1), 1.75, (-.5, 1.15, 0))
    put(s, 'carp.tail', (-.55, -.3, -.13), 1.75, (-.7, 1.5, 0))
    bubbles(s, ((-.62, -.02, .1, .06), (-.36, -.44, .4, .08), (.1, -.4, .4, .06), (.62, -.3, .1, .05), (-.8, -.3, .2, .05)))


@find
def dragon(s):
    """Up out of the sea after its pearl."""
    sea(s, -.86, .85)
    winding(s, [(.5, .5, .5), (.16, .46, .28), (-.3, .42, .0), (-.52, .12, -.1), (-.12, -.12, .0), (.4, -.28, .05), (.3, -.62, -.05), (-.2, -.84, -.1), (-.6, -.9, -.1)], .25, (.62, .12, .8), 1.5)
    put(s, 'dragon.pearl', (.72, .82, .35), .62, (.3, .5, 0))


@find
def wyrm(s):
    winding(s, [(-.6, -.1, .6), (-.3, -.12, .3), (.12, -.2, .02), (.55, -.28, -.2), (.9, -.05, -.5), (1.1, .2, -.8)], .46, (-.5, .1, .85), 1.12, (.28, .4), (.5,))
    bean(s, (.24, .2, .04), 'sun', .95, (0, -.4, 0), None, ((-.34, .24, .1), (.34, .3, .1)))


@find
def wyrm2(s):
    winding(s, [(-.9, -.1, .5), (-.62, -.02, .32), (-.1, .0, .1), (.4, -.16, -.02), (.78, -.2, -.16), (1.05, .1, -.4)], .34, (-.55, .05, .8), 1.3, (.18, .3, .55, .68), (.42, .86))
    bean(s, (-.16, .32, .14), 'sun', .78, (0, -.35, 0), None, ((-.34, .3, .1), (.34, .14, .1)))
    bean(s, (.42, .18, .02), 'rose', .78, (0, -.35, 0), None, ((-.34, .14, .1), (.34, .32, .1)))


@find
def gem(s):
    """A leap from its head to what it never catches."""
    winding(s, [(-.3, -.4, .5), (-.42, -.52, .1), (-.7, -.62, -.3), (-1.0, -.5, -.7), (-1.2, -.3, -.9)], .42, (.55, .25, .8), 1.05, (), ())
    put(s, 'dragon.pearl', (.52, .56, .1), 1.05, (.3, .5, 0))
    bean(s, (.1, .06, .2), 'jade', .72, (0, .4, -.4), None, ((-.2, .42, .12), (.24, .44, .12)))


def hauler(s, at, tone, k, side, rope, hat=None, lean=.42):
    """Leans back from the middle and holds a rope that runs along X at `rope` (y, z). `side`: where it stands, -1 or 1."""
    turn = Euler((0, -side * .8, -side * lean), 'XYZ').to_matrix().transposed()
    hands = [tuple(turn @ (Vector((at[0] - side * d, rope[0], rope[1])) - Vector(at)) / k) for d in (.2, .42)]
    bean(s, at, tone, k, (0, -side * .8, -side * lean), hat, hands)


def cloth(s, x, y, z, k=1):
    """The red cloth in the middle of the rope."""
    s.ball((x, y, z), .085 * k, 'red', (.9, 1, 1), 16)
    for d, tip in ((-1, -.16), (1, .12)):
        a, b = Vector((x + d * .02, y - .03, z + .03)), Vector((x + tip * k, y - .42 * k, z + .06))
        s.rod(tuple(a), tuple(b), .05 * k, 'red', 8)
        s.ball(tuple(b), .06 * k, 'red', (1, .5, .6), 10)


@find
def heave(s):
    """The cloth comes over the line, to the side that pulls."""
    s.rod((-.98, -.06, .36), (.98, -.06, .36), .055, 'rope', 14)
    hauler(s, (-.3, -.02, -.02), 'sun', 1.12, -1, (-.06, .36), 'h_band')
    cloth(s, .62, -.06, .38, 1.4)
    s.box((.62, -.7, .38), (.12, .03, .5), 'white', .004)
    for x, y, r in ((.1, -.56, .08), (.24, -.6, .06), (-.02, -.6, .06)):
        s.ball((x, y, .3), r, 'y_reed', (1.2, .7, 1), 10)


@find
def heave2(s):
    """Two on one side, at the same moment."""
    s.rod((-1.0, -.1, .36), (1.0, -.1, .36), .05, 'rope', 14)
    hauler(s, (-.52, -.08, 0), 'rose', .9, -1, (-.1, .36))
    hauler(s, (.16, -.08, 0), 'sky', .9, -1, (-.1, .36))
    cloth(s, .84, -.1, .38, 1.15)
    for x in (-.66, .02):
        for d in (-.13, 0, .13):
            s.rod((x + d * .9, .54 - abs(d) * .4, .1), (x + d * 1.7, .78 - abs(d) * .8, .1), .026, 'y_sun', 8)


@find
def heave3(s):
    """Five in a row: the cloth is tied round the head of the winner."""
    for i in range(7):
        a = i * .9
        s.torus((math.cos(a) * .03, -.6 + i * .025, -.02 + math.sin(a) * .03), .6 - i * .012, .05, 'rope', 'y', 40, 8)
    bean(s, (0, -.12, .1), 'jade', 1.15, (0, .15, 0), None, ((-.36, .34, .06), (.36, .34, .06)))
    s.torus((0, .16, .1), .27, .045, 'red', 'y', 28, 8)
    for i in range(5):
        a = math.pi * (.14 + .18 * i)
        s.ball((math.cos(a) * .8, .12 + math.sin(a) * .62, .1), .075, 'y_sun', (1, 1, .4), 12)


def tinted(what, tone):
    """A model of film in a colour of its own: icons have no paint."""
    def draw(s):
        n = len(s.bm.faces)
        ALL[what](s)
        s.bm.faces.ensure_lookup_table()
        swap = {s.keys.index(k): s.keys.index(v) for k, v in {'film': 'y_%s1' % tone, 'film2': 'y_%s2' % tone, 'film3': 'y_%s3' % tone}.items()}
        for f in s.bm.faces[n:]:
            f[s.layer] = swap.get(f[s.layer], f[s.layer])
    return draw


SURF.update({'y_wax': ('fff1d6', .5, 0, .1, 0), 'y_smoke': ('e9edf5', .9, 0, .2, 0), 'y_flame': ('ffa52e', .5, 0, .9, 0), 'y_flame2': ('fff0a8', .5, 0, 1, 0)})
for tone, shades in {'fire': ('ff9a5a', 'ff5f45', 'd93a35'), 'honey': ('ffe489', 'ffc33e', 'e79a2a'), 'ash': ('9aa0ad', '858b99', '6f7584')}.items():
    for i, shade in enumerate(shades):
        SURF.setdefault('y_%s%d' % (tone, i + 1), (shade, .55, 0, 0 if tone == 'ash' else (.75, .4, .15)[i], 0))


def bearer(s, at, tone, k, yaw, lamp, shade, tip, size, face=0.0, side=1, hat=None):
    """Holds a lantern up on a stick whose end is at `tip`; `face`: where the lantern looks."""
    turn = Euler((0, yaw, 0), 'XYZ').to_matrix()
    bean(s, at, tone, k, (0, yaw, 0), hat, ((-side * .31, .0, .06), (side * .29, .06, .26)))
    hand = Vector(at) + turn @ Vector((side * .29, .06, .26)) * k
    tip = Vector(tip)
    s.rod(tuple(hand - (tip - hand) * .18), tuple(tip), .02, 'bamboo', 8)
    put(s, tinted(lamp, shade), tuple(tip + (Vector((0, .27 * size, .02)) if lamp == 't_starlamp' else Vector((0, 0, 0)))), size, (0, face, 0))


@find
def march(s):
    """A star held high, and the flower that takes the candle out to sea."""
    bearer(s, (-.46, -.3, .1), 'jade', 1.0, .3, 't_starlamp', 'fire', (.14, -.02, .42), 1.5, .15, 1, 'h_flower')
    put(s, 't_lotuslamp', (.52, -.62, .5), 2.3, (.1, 0, 0))


@find
def ember(s):
    """A burning candle leans over to one that still smokes."""
    s.cyl((-.3, -.42, 0), .15, .7, 'y_wax', 'y', 26, .03)
    s.lathe((-.3, -.07, 0), [(.15, -.05), (.158, .0), (.12, .015), (.0, -.01)], 'y_wax', 26)
    s.rod((-.3, -.08, 0), (-.29, .04, 0), .012, 'black', 8)
    # Smoke, thinner and wider the higher it is; the flame reaches for it.
    for i in range(9):
        u = i / 8
        s.ball((-.29 + .07 * math.sin(i * .95), .09 + u * .62, .02), .026 + .034 * u, 'y_smoke', (1, 1.25, .8), 14)
    turn = Euler((0, 0, .85), 'XYZ').to_matrix()
    root = Vector((.62, -.08, .06))
    top = root + turn @ Vector((0, .55, 0))
    s.rod(tuple(root), tuple(top), .13, 'y_wax', 26)
    s.rod(tuple(top), tuple(top + turn @ Vector((0, .07, 0))), .012, 'black', 8)
    at = top + turn @ Vector((0, .05, 0))
    for r, h, surf, z in ((.1, .42, 'y_flame', 0), (.055, .24, 'y_flame2', .06)):
        s.lathe(tuple(at + Vector((0, 0, z))), [(0, -.02), (r * .75, h * .14), (r, h * .3), (r * .72, h * .55), (r * .26, h * .82), (0, h)], surf, 20, 0, (0, 0, .28))


@find
def ember2(s):
    """One lantern burns, the other gets its fire from it."""
    bearer(s, (-.66, -.3, .0), 'sky', .86, .45, 't_harelamp', 'honey', (-.2, .52, .34), 1.4, .75, 1)
    bearer(s, (.66, -.3, .0), 'plum', .86, -.45, 't_harelamp', 'ash', (.3, .52, .34), 1.4, -.75, -1)
    for i, (x, y) in enumerate(((-.04, -.02), (.05, .05), (.14, .06))):
        s.ball((x, y, .66), .042 - .007 * i, 'y_flame', seg=10)


SURF.update({'y_lava': ('ff6a14', .5, 0, .9, 0), 'y_lava2': ('ffc23a', .5, 0, 1.2, 0), 'y_crust': ('3a2c2e', .95, 0, 0, 0)})


def lava(s, y, wide=.64):
    """A piece of a stream: a dark bank all around, cracks of light in the skin."""
    s.lathe((0, y, 0), [(0, -.12), (wide * .9, -.12), (wide, -.02), (wide * .93, .035), (wide * .84, .0), (0, .0)], 'y_crust', 34)
    s.lathe((0, y + .004, 0), [(0, .012), (wide * .8, .012), (wide * .84, 0), (0, 0)], 'y_lava', 34)
    for i in range(7):
        a = i * 2.4
        r = wide * (.22 + .5 * ((i * .37) % 1))
        s.ball((math.cos(a) * r, y + .012, math.sin(a) * r), .1 + .05 * ((i * .61) % 1), 'y_crust' if i % 3 else 'y_lava2', (1.4, .16, .8), 14)


@find
def leiden(s):
    """Runs over it on a skin of steam."""
    lava(s, -.56)
    bean(s, (.02, .06, .04), 'sky', .96, (0, .7, -.22), None, ((-.31, .12, .1), (.31, .14, .1)))
    puffs(s, [(-.2, -.42, .2, .13), (.12, -.44, .26, .12), (-.44, -.4, .12, .1), (-.6, -.3, .02, .075), (.34, -.45, .16, .08)])


@find
def leiden2(s):
    """One is carried, the steam under the other is pressed flat."""
    lava(s, -.72)
    bean(s, (0, -.2, .02), 'sun', .84, (0, .45, -.1), None, ((-.29, .4, .08), (.29, .4, .08)))
    bean(s, (.03, .5, .0), 'rose', .72, (0, .35, .12), None, ((-.36, .22, .1), (.36, .22, .1)))
    puffs(s, [(-.22, -.62, .22, .09), (.1, -.63, .28, .09), (.32, -.62, .14, .08), (-.42, -.6, .06, .08)])


@find
def stove(s):
    """The biggest stove in town."""
    lava(s, -.5)
    put(s, lambda s: cargo.c_pho(s, 'k_enamel'), (0, -.2, .02), 1.36)
    puffs(s, [(-.08, .36, .04, .11), (.08, .54, .0, .14), (-.06, .76, .02, .1)], 'y_smoke')


def shards(s, spots, k=2.1):
    """Pieces of clay, each lying another way: `spots`: (x, y, z)."""
    for i, at in enumerate(spots):
        put(s, 't_shard', at, k * (.75 + .5 * ((i * .37) % 1)), (i * 1.9, i * 2.7, i * 1.3))


@find
def pot(s):
    """The stick has just gone through it, and money comes out."""
    s.rod((0, .72, 0), (0, 1.1, 0), .016, 'rope')
    put(s, 't_potneck', (0, .78, 0), 1.9)
    shards(s, [(-.52, .12, .1), (.5, .2, .06), (-.34, -.3, .24), (.62, -.2, .12), (-.66, -.12, .0), (.2, -.66, .2), (-.2, .02, .3)])
    for i, (x, y, z) in enumerate([(.02, -.1, .3), (-.42, -.6, .2), (.28, -.34, .3), (-.08, -.46, .34), (.36, .04, .3), (-.72, -.42, .1)]):
        put(s, 'fx_coin', (x, y, z), .32, (1.2 + i * .5, i * .9, i * .4))
    put(s, 't_whack', (.86, -.72, .42), 1.45, (.1, 0, .98))


@find
def pot2(s):
    """One has the stick, the other has the eyes."""
    bean(s, (-.52, -.14, 0), 'sky', 1.12, (0, .3, -.05), None, ((-.26, .0, .24), (-.17, .12, .28)))
    put(s, 't_blind', (-.52, -.14, 0), 1.17, (0, .3, -.05))
    put(s, 't_whack', (-.68, -.04, .4), 1.05, (.25, .2, .42))
    bean(s, (.62, -.2, .0), 'rose', .96, (0, -.5, .06), None, ((-.17, .0, .27), (.13, -.02, .3)))
    # What the one calls goes over to the other.
    for i, r in enumerate((.16, .27, .38)):
        for j in range(8):
            a, b = [math.pi + .62 - (j + d) / 8 * 1.24 for d in (0, 1)]
            s.rod((.34 + math.cos(a) * r, .0 + math.sin(a) * r, .34), (.34 + math.cos(b) * r, .0 + math.sin(b) * r, .34), .024 - .003 * i, 'y_sun', 8)


@find
def dust(s):
    """Flour in the air, and a spark in the middle of it."""
    for i in range(26):
        a = i * 2.4
        r = .7 * ((i + .5) / 26) ** .5
        s.ball((math.cos(a) * r, .02 + math.sin(a) * r * .92, -.12 + .1 * math.sin(i * 1.7)), .15 + .1 * ((i * .61) % 1), 'snow', seg=18)
    for n, big, surf, z in ((11, .62, 'y_flame', .16), (9, .4, 'y_flame2', .26)):
        for i in range(n):
            a = i / n * math.tau + z
            l = big * (1 if i % 2 else .66)
            s.cyl((math.cos(a) * l * .5, .02 + math.sin(a) * l * .5, z), .11 * big / .5, l, surf, 'y', 10, .002, .004, (0, 0, a - math.pi / 2))
    s.ball((0, .02, .3), .13, 'y_flame2', seg=18)
    shards(s, [(-.66, -.62, .3), (.6, -.68, .3), (.76, .5, .26), (-.72, .56, .26)], 2)


@find
def coop(s):
    """Somebody had been asleep in it."""
    n = 26
    s.lathe((0, -.86, 0), [(0, 0), (.24, 0), (.4, .11), (.5, .32), (.5, .46), (.47, .46), (.47, .32), (.38, .14), (0, .06)], 'y_clay', n)
    for i in range(13):
        a = i / 13 * math.tau
        s.box((math.cos(a) * .485, -.42 + .05 * ((i * .62) % 1), math.sin(a) * .485), (.17, .1 + .12 * ((i * .37) % 1), .035), 'y_clay', .004, (0, math.pi / 2 - a, .3 + .9 * ((i * .53) % 1)))
    s.torus((0, -.5, 0), .5, .014, 'y_clay2', 'y', 34, 5)
    put(s, 'c_hen', (0, -.12, .02), 1.5, (0, .55, 0))
    for i, at in enumerate([(-.62, .36, .1), (.66, .2, .12), (-.56, -.1, .3), (.5, .66, 0), (-.2, .74, .1)]):
        put(s, 't_feather', at, 2.4, (.4 + i, i * 1.3, .6 + i * .9))
    shards(s, [(.74, -.7, .2), (-.74, -.74, .2)], 2)


SURF.update({'y_soot': ('3b3740', .7, 0, .05, 0), 'y_volt': ('fff3a0', .5, 0, 1, 0), 'y_kjade': ('45b98a', .85, 0, .4, 0), 'y_kplum': ('9a78e0', .85, 0, .4, 0), 'y_ksky': ('4d9bea', .85, 0, .4, 0), 'y_korange': ('ff9440', .85, 0, .4, 0), 'y_kgrass': ('6db04a', .85, 0, .1, 0)})


def papered(what, tone, old='paper'):
    """A paper kite, or cloth, in a colour of its own: icons have no paint."""
    def draw(s):
        n = len(s.bm.faces)
        ALL[what](s)
        s.bm.faces.ensure_lookup_table()
        for f in s.bm.faces[n:]:
            if s.keys[f[s.layer]] == old:
                f[s.layer] = s.keys.index(tone)
    return draw


def flown(s, what, tone, at, k, rot, to, tails=(), way=(-1, -.5), r=.014):
    """A kite with its ribbons, and its line down to `to`. `way`: where the wind takes the ribbons."""
    put(s, papered(what, tone), at, k, rot)
    turn = Euler(rot, 'XYZ').to_matrix()
    on = lambda p: Vector(at) + turn @ Vector(p) * k  # noqa: E731
    for i, t in enumerate(tails):
        a, d = on(t), Vector((*way, 0)).normalized()
        side = Vector((-d.y, d.x, 0))
        pts = [a + d * (u * .5) + side * (.06 * math.sin(u * 6 + i * 2)) for u in (0, .25, .5, .75, 1)]
        for j, (p, q) in enumerate(zip(pts, pts[1:])):
            patch_line(s, p, q, .05, tone if j % 2 else 'y_kcream')
    a, b = on((0, .1, .62)), Vector(to)
    mid = (a + b) / 2 + Vector((0, -.12 * (b - a).length, 0))
    line(s, [tuple((a * (1 - t) + mid * t) * (1 - t) + (mid * (1 - t) + b * t) * t) for t in [i / 10 for i in range(11)]], r)


def patch_line(s, a, b, w, surf):
    """A piece of ribbon from `a` to `b`, seen from in front."""
    d = (b - a).normalized()
    n = Vector((-d.y, d.x, 0)) * w
    for side in (1, -1):
        pts = [a + n, a - n, b - n, b + n]
        if (pts[1] - pts[0]).cross(pts[3] - pts[0]).z * side < 0:
            pts.reverse()
        s._cards([([p + Vector((0, 0, side * .006)) for p in pts], surf)], lambda p, k=side: Vector((0, 0, k)))


SAO = ((-1.42, .12, -.22), (1.42, .12, -.22))
CA = ((-.44, -.86, 0), (.44, -.86, 0))
DEN = ((-.34, -.56, 0), (.34, -.56, 0))


@find
def kite_up(s):
    """High above the clouds, and quite still."""
    flown(s, 't_kitesao', 'y_kjade', (.06, .34, 0), .58, (-.25, -.2, .16), (-.5, -.9, .5), SAO, (-.7, -1), .018)
    puffs(s, [(.28, -.5, -.1, .2), (.52, -.44, -.14, .26), (.76, -.54, -.1, .17), (-.74, -.2, -.3, .13), (-.6, -.16, -.32, .17), (-.45, -.22, -.3, .11)])


@find
def kite_two(s):
    """One holds it up into the wind, the other has the reel."""
    put(s, papered('t_kiteden', 'y_kred'), (.42, .5, .05), .66, (-.1, .45, .08))
    bean(s, (.44, -.38, .02), 'rose', .92, (0, -.5, 0), None, ((-.24, .5, .1), (.24, .5, .1)))
    bean(s, (-.56, -.34, .1), 'sky', .92, (0, .8, .1), None, ((-.13, .06, .3), (.13, .06, .3)))
    put(s, 't_kitespool', (-.33, -.28, .32), .72, (0, .8, 0))
    line(s, [(-.32, -.22, .34), (-.1, -.12, .36), (.2, .2, .4), (.6, .56, .42)], .016)


@find
def kite_run(s):
    """The reel hops away over the grass, and somebody runs after it."""
    for i in range(15):
        x = -.95 + i * .135
        s.cyl((x, -.8 + .02 * (i % 3), .1 + .1 * (i % 2)), .03, .2 + .05 * (i % 4), 'y_kgrass', 'y', 6, .002, .003, (0, 0, .35 * math.sin(i * 2.1)))
    bean(s, (-.42, -.18, 0), 'sun', 1.05, (0, 1.0, -.3), None, ((-.12, .08, .32), (.16, .12, .3)))
    put(s, 't_kitespool', (.4, -.34, .16), 1.25, (.2, -.5, .3))
    line(s, [(.42, -.28, .2), (.56, .1, .1), (.76, .56, 0), (.98, .98, -.1)], .02)
    puffs(s, [(-.86, -.58, 0, .1), (-1.0, -.46, 0, .07), (.08, -.6, .14, .08), (-.04, -.64, .16, .055)], 'y_smoke')


@find
def kite_hop(s):
    """It lifts whoever holds on."""
    flown(s, 't_kitesao', 'y_kplum', (.34, .62, -.1), .44, (-.3, -.35, .1), (-.18, .12, .2), SAO, (.7, -.7), .02)
    bean(s, (-.24, -.24, .1), 'jade', .98, (0, .5, -.34), None, ((.0, .38, .16), (.12, .33, .16)))
    puffs(s, [(-.5, -.86, .1, .12), (-.32, -.9, .16, .09), (-.68, -.84, .05, .08)], 'y_smoke')
    for x, l in ((-.62, .2), (-.42, .28), (-.2, .2)):
        s.rod((x, -.72, .1), (x + .05, -.72 + l, .1), .018, 'white', 8)


@find
def kite_tow(s):
    """No sail and no propeller."""
    sea(s, -.66, .95)
    for k in range(9):
        a, b = [(-.74 + .9 * (k + d) / 9, -.5 + .16 * (2 * (k + d) / 9 - 1) ** 2) for d in (0, 1)]
        for z in (-.2, .2):
            s.box(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z), (.11, .2, .05), 'wood', .008, (0, 0, math.atan2(b[1] - a[1], b[0] - a[0])))
        s.box(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .09, 0), (.11, .04, .4), 'wood2', .006, (0, 0, math.atan2(b[1] - a[1], b[0] - a[0])))
    bean(s, (-.36, -.1, 0), 'sky', .8, (0, .9, .16), 'h_cone', ((-.08, .1, .3), (.1, .12, .3)))
    flown(s, 't_kiteca', 'y_korange', (.5, .56, 0), .62, (-.2, .45, -.4), (-.1, -.04, .1), CA, (-1, -.3), .018)
    for x, y in ((-.92, -.52), (-1.0, -.6), (-.84, -.62)):
        s.ball((x, y, .1), .07, 'white', (1.4, .7, 1), 12)


def note(s, x, y, k, two=False):
    for d in ((0, .3) if two else (0,)):
        s.ball((x + d * k, y, .3), .1 * k, 'y_sun', (1.25, .9, .6), 14)
        s.rod((x + (d + .1) * k, y, .3), (x + (d + .1) * k, y + .46 * k, .3), .024 * k, 'y_sun', 8)
    if two:
        s.box((x + .25 * k, y + .45 * k, .3), (.34 * k, .08 * k, .05), 'y_sun', .004)
    else:
        s.rod((x + .1 * k, y + .46 * k, .3), (x + .27 * k, y + .3 * k, .3), .03 * k, 'y_sun', 8)


@find
def kite_chord(s):
    """Two flutes, one tune."""
    flown(s, 't_kitesao', 'y_ksky', (-.24, .5, -.1), .46, (-.25, .2, .14), (-.62, -.95, .3), (), r=.016)
    flown(s, 't_kitesao', 'y_kred', (.3, -.02, .1), .46, (-.25, -.25, -.12), (.06, -.98, .4), (), r=.016)
    note(s, .5, .46, .8, True)
    note(s, -.66, -.16, .8)
    note(s, .52, -.66, .62)


@find
def kite_bolt(s):
    """Franklin knew what he was doing. This one did not."""
    put(s, papered('t_kiteca', 'y_korange'), (.42, .36, 0), .6, (-.2, .45, -.3))
    zig = [(-.2, 1.12), (.02, .92), (-.1, .86), (.18, .64), (.06, .58), (.4, .34)]
    for z, w, surf in ((.66, .07, 'y_flame'), (.72, .04, 'y_volt')):
        for i, (a, b) in enumerate(zip(zig, zig[1:])):
            s.rod((*a, z), (*b, z), w * (1 - .1 * i), surf, 6)
    bean(s, (-.4, -.42, .1), 'soot', .92, (0, .35, .08), None, ((-.36, .24, .1), (.32, .28, .1)))
    line(s, [(.3, .4, .3), (.24, .1, .24), (.1, -.12, .2), (-.12, -.18, .2)], .018)
    for i in range(5):
        s.rod((-.52 + i * .06, .0, .06), (-.62 + i * .11, .18 - abs(i - 2) * .03, .06), .016, 'y_soot', 6)
    puffs(s, [(-.78, .02, 0, .08), (-.86, .18, 0, .1), (-.02, -.02, -.1, .07)], 'y_smoke')


def dyed(what, tone):
    """A part of a lion in a colour of its own: icons have no paint."""
    def draw(s):
        n = len(s.bm.faces)
        ALL[what](s)
        s.bm.faces.ensure_lookup_table()
        for f in s.bm.faces[n:]:
            if s.keys[f[s.layer]] in DYED:
                f[s.layer] = s.keys.index(tone)
    return draw


DYED = ('l_shell', 'l_silk', 'l_silk2', 'l_dye', 'l_dye2')


def squeezed(what, k):
    def draw(s):
        n = len(s.bm.verts)
        what(s)
        s.bm.verts.ensure_lookup_table()
        for v in s.bm.verts[n:]:
            v.co.z *= k
    return draw


def lion_head(s, tone, at=(0, 0, 0), k=1, look=0.0, bite=-.1, yaw=0.0):
    """Head, fur, jaw, ears and pompoms. `look`: how far it looks down, `bite`: how far the jaw is open."""
    turn = Euler((look, yaw, 0), 'YXZ').to_matrix()
    on = lambda p: tuple(Vector(at) + turn @ Vector(p) * k)  # noqa: E731
    way = lambda *r: turn @ Euler(r, 'XYZ').to_matrix()  # noqa: E731
    for n in ('d_lion_head', 'd_lion_mane'):
        put(s, dyed(n, tone), at, k, turn)
    put(s, dyed('d_lion_jaw', tone), on((0, -.08, .04)), k, way(bite, 0, 0))
    for d in (-1, 1):
        put(s, dyed('d_lion_ear', tone), on((d * .36, .56, -.04)), k, way(-.1, d * .3, -d * .62))
        put(s, 'd_lion_pom', on((d * .17, .70, .16)), k, way(.45, 0, -d * .3))


def lion_cloth(s, tone, line, k=1, bands=6):
    """The cloth along a line of points from the nape to the tail, and the end of it. The points lie in the plane x = const."""
    line = [Vector(p) for p in line]
    for i in range(bands):
        at = lambda u: line[min(len(line) - 2, int(u * (len(line) - 1)))].lerp(line[min(len(line) - 1, int(u * (len(line) - 1)) + 1)], u * (len(line) - 1) - min(len(line) - 2, int(u * (len(line) - 1))))  # noqa: E731,B023
        p, q = at(i / bands), at((i + 1) / bands)
        d = p - q
        put(s, squeezed(dyed('d_lion_band', tone), d.length * 1.32 / k), tuple((p + q) / 2), k, (-math.atan2(d.y, d.z), 0, 0))
    d = line[-2] - line[-1]
    turn = -math.atan2(d.y, d.z)
    put(s, dyed('d_lion_tail', tone), tuple(line[-1]), k, (turn, 0, 0))
    put(s, dyed('d_lion_brush', tone), tuple(line[-1] + Euler((turn, 0, 0), 'XYZ').to_matrix() @ Vector((0, .3, -.33)) * k), k, (turn, 0, 0))


SURF.setdefault('y_lred', ('e8432f', .5, .04, .06, 0))
SURF.setdefault('y_lgold', ('ffb92e', .5, .04, .06, 0))


@find
def lion(s):
    """Two under one skin, both in the air."""
    def draw(t):
        bean(t, (0, 0, 0), 'sky', 1, (0, 0, 0), None, ((-.24, .02, .3), (.24, .02, .3)))
        bean(t, (0, -.06, -1.25), 'rose', 1, (0, 0, 0), None, ((-.24, .02, .3), (.24, .02, .3)))
        lion_head(t, 'y_lred', (0, 0, 0), 1, -.16, .1)
        lion_cloth(t, 'y_lred', [(0, .04, -.16), (0, .14, -.5), (0, .1, -.85), (0, -.04, -1.2)])
    put(s, draw, (.2, -.2, .42), .74, (0, .78, 0))


@find
def lion_up(s):
    """The head on the shoulders of the tail, and luck above both."""
    def draw(t):
        bean(t, (0, .72, .1), 'sky', .8, (0, 0, 0), None, ((-.24, .02, .3), (.24, .02, .3)))
        bean(t, (0, -.24, 0), 'rose', .8, (0, 0, 0), None, ((-.2, .4, .05), (.2, .4, .05)))
        lion_head(t, 'y_lgold', (0, .78, .1), .8, -.42, .2)
        lion_cloth(t, 'y_lgold', [(0, .86, -.05), (0, .7, -.36), (0, .3, -.42), (0, -.1, -.26)], .8, 6)
        put(t, 'd_luck_green', (0, 1.66, .5), .95)
    put(s, draw, (0, -.52, 0), .74, (0, .82, 0))


@find
def lion_all(s):
    """A lettuce in the mouth, crackers on both sides."""
    lion_head(s, 'y_lred', (0, -.34, 0), .92, -.05, .12, .32)
    put(s, 'd_luck_green', (.16, -.17, .5), .62, (.3, .3, .2))
    for x in (-.62, .64):
        for i in range(5):
            put(s, 'd_luck_string', (x + .02 * math.sin(i * 2), .62 - .24 * i, -.05), 1.2, (0, i * .7, .06 * (-1) ** i))


@find
def lamp(s):
    """The lighthouse with both of its beams out."""
    def draw(t):
        islets.t_lighthouse(t)
        with t.place((0, islets.LAMP, 0)):
            islets.t_lighthouse__lens(t)
            for x in (-1, 1):
                t.faces([[(x * .5, .2, 0), (x * 3.6, 1.1, 0), (x * 3.6, -1.1, 0), (x * .5, -.2, 0)][::x], [(x * .5, .2, -.02), (x * 3.6, 1.1, -.02), (x * 3.6, -1.1, -.02), (x * .5, -.2, -.02)][::-x]], 'y_sun')
        for i in range(12):
            with t.place(tuple(islets.out(i * math.pi / 6, 1.92, islets.FLOOR - .24)), (0, i * math.pi / 6 - math.pi / 2, 0)):
                islets.t_gallery(t)
            with t.place(tuple(islets.out(i * math.pi / 6, 2.72, islets.FLOOR)), (0, i * math.pi / 6 - math.pi / 2, 0)):
                islets.t_rail(t)
    put(s, draw, (0, -.55, 0), .115, (0, .55, 0))


def turtle(s, at, k=1, yaw=0.0, stroke=.3):
    """A hatchling with its flippers out."""
    def draw(t):
        put(t, islets.c_turtle)
        for x in (-1, 1):
            for z, size, turn in ((.095, 1, stroke * x), (-.105, .62, -.5)):
                put(t, lambda q: islets.c_flipper(q), (x * .1, -.075, z), size, Euler((0, turn if x > 0 else math.pi - turn, 0), 'XYZ').to_matrix())
    put(s, draw, at, k, (0, yaw, 0))


@find
def turtles(s):
    """One of them at the edge of the water."""
    s.lathe((0, -.2, 0), [(.9, -.1), (.86, 0), (0, .04)], 'sand', 40)
    s.lathe((.28, -.17, .3), [(.52, -.05), (.52, 0), (0, .004)], 'y_sea', 36)
    s.torus((.28, -.165, .3), .53, .025, 'white', 'y', 40, 6)
    turtle(s, (-.1, .07, -.08), 2.2, .75)


@find
def turtles2(s):
    """All eight in a line, on their way."""
    s.lathe((0, -.2, 0), [(1.0, -.1), (.96, 0), (0, .04)], 'sand', 40)
    for i in range(8):
        a = -.9 + i * .3
        turtle(s, (math.sin(a * 1.5) * .28 + (.22 if i % 2 else -.18), -.02, .72 - i * .2), 1, .3 * math.cos(a * 2), .3 if i % 2 else -.3)
