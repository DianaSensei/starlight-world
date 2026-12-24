"""What ropes run over for Phố Đậu: the pulley that hangs from a block, and the winch that reels a rope in."""
import math

import bmesh
from mathutils import Matrix

RIGGING = {}
PI = math.pi


def rig(f):
    RIGGING[f.__name__.replace('__', '.')] = f
    return f


def across(s, pts, x0, x1, surf, bevel=.008):
    """A plate with the outline `pts` (z, y), from x0 to x1."""
    n = len(s.bm.verts)
    s.prism([(-z, y) for z, y in pts][::-1], x0, x1, surf, bevel)
    s.bm.verts.ensure_lookup_table()
    turn = Matrix.Rotation(PI / 2, 4, 'Y')
    for v in s.bm.verts[n:]:
        v.co = turn @ v.co


def laid_ring(s, r, thick, thirds=12, seg=48, around=12):
    """A rope laid like those of ropes.py, round the X axis, without beginning or end."""
    t = bmesh.new()
    rings = []
    for i in range(seg):
        a = i / seg * math.tau
        lay = i / seg * thirds * math.tau / 3
        ring = []
        for j in range(around):
            b = j / around * math.tau
            c = ((b + PI / 3) % (math.tau / 3)) - PI / 3
            q = thick * math.cos(c)
            rr = r + q * math.cos(b + lay)
            ring.append(t.verts.new((q * math.sin(b + lay), math.cos(a) * rr, math.sin(a) * rr)))
        rings.append(ring)
    for i in range(seg):
        lo, hi = rings[i], rings[(i + 1) % seg]
        for j in range(around):
            k = (j + 1) % around
            t.faces.new((lo[j], lo[k], hi[k], hi[j]))
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    s._add(t, 'rope', (0, 0, 0), (0, 0, 0), 0)


@rig
def pulley(s):
    s.box((0, -.236, 0), (.34, .028, .34), 'iron2', .01)
    s.box((0, -.222, 0), (.24, .02, .24), 'paint', .008)
    for x in (-.135, .135):
        for z in (-.135, .135):
            s.cyl((x, -.217, z), .02, .018, 'steel', 'y', 8, .004)
    s.torus((0, -.19, 0), .036, .014, 'iron', 'z', 18, 8)


@rig
def pulley__block(s):
    oval = [(math.cos(a / 18 * math.tau) * .118, -.035 + math.sin(a / 18 * math.tau) * .16) for a in range(18)]
    for k in (-1, 1):
        lo, hi = sorted((k * .043, k * .066))
        across(s, oval, lo, hi, 'woodpaint', .007)
        s.box((k * .07, -.075, 0), (.012, .235, .046), 'iron2', .004)
        s.cyl((k * .082, 0, 0), .026, .018, 'brass', 'x', 12, .005)
    s.box((0, -.19, 0), (.152, .013, .046), 'iron2', .004)
    s.cyl((0, 0, 0), .017, .17, 'steel', 'x', 12, .004)
    s.cyl((0, -.198, 0), .02, .012, 'iron', 'y', 10, .003)
    s.torus((0, -.222, 0), .022, .01, 'iron', 'x', 16, 7, .82, (.6, 0, 0))


@rig
def pulley__wheel(s):
    half = [(.102, .0), (.102, .026), (.108, .033), (.163, .035), (.17, .031), (.166, .028), (.136, .025), (.118, .013), (.114, 0)]
    prof = half + [(r, -x) for r, x in half[-2:0:-1]] + [half[0]]
    s.lathe((0, 0, 0), prof, 'iron', 36, 0, (0, 0, PI / 2))
    s.cyl((0, 0, 0), .042, .074, 'brass', 'x', 18, .008)
    for i in range(5):
        a = i / 5 * math.tau
        c, d = math.cos(a), math.sin(a)
        s.rod((0, c * .03, d * .03), (0, c * .108, d * .108), .0155, 'paint', 8)
    laid_ring(s, .14, .028)


@rig
def winch(s):
    s.box((0, -.235, 0), (.49, .03, .46), 'iron2', .01)
    s.box((0, -.216, .205), (.36, .014, .03), 'paint', .005)
    s.box((0, -.216, -.205), (.36, .014, .03), 'paint', .005)
    for x in (-.21, .21):
        for z in (-.195, .195):
            s.cyl((x, -.213, z), .018, .02, 'steel', 'y', 8, .004)
    side = [(-.19, -.222), (.19, -.222), (.085, .035), (.05, .075), (-.05, .075), (-.085, .035)]
    for k in (-1, 1):
        lo, hi = sorted((k * .18, k * .202))
        across(s, side, lo, hi, 'iron', .006)
    # The motor on one side, the bearing on the other.
    s.cyl((.217, -.02, 0), .118, .03, 'iron2', 'x', 24, .006)
    for r in (.098, .078):
        s.torus((.234, -.02, 0), r, .0125, 'copper', 'x', 28, 7)
    s.cyl((.236, -.02, 0), .062, .026, 'paint', 'x', 20, .007)
    s.box((.222, -.165, 0), (.045, .1, .12), 'dark', .01)
    s.cyl((-.214, 0, 0), .05, .028, 'brass', 'x', 18, .007)
    s.cyl((-.23, 0, 0), .024, .02, 'steel', 'x', 10, .004)


@rig
def winch__drum(s):
    s.cyl((0, 0, 0), .07, .33, 'wood', 'x', 20, .004)
    for k in (-1, 1):
        s.cyl((k * .162, 0, 0), .192, .014, 'iron2', 'x', 32, .004)
        s.torus((k * .162, 0, 0), .19, .0105, 'steel', 'x', 36, 6)
        for i in range(6):
            a = i / 6 * math.tau
            # One of the six is painted: it shows the drum turning.
            s.cyl((k * .162, math.cos(a) * .135, math.sin(a) * .135), .034 if i else .042, .021, 'paint' if i == 0 else 'dark', 'x', 14, .004)
    s.cyl((0, 0, 0), .02, .37, 'steel', 'x', 10, .003)


@rig
def winch__rope(s):
    """Coils side by side, .1 out from the axis; drawn thicker the more is on the drum."""
    n, w = 10, .3
    t = w / n / 2
    prof = []
    for i in range(n):
        x = -w / 2 + t * (2 * i + 1)
        for a in (-1.15, -.6, 0, .6, 1.15):
            prof.append((.1 - t + t * math.cos(a), x + t * math.sin(a) / math.sin(1.15) * .97))
    prof = [(.07, -w / 2)] + prof + [(.07, w / 2)]
    s.lathe((0, 0, 0), prof, 'rope', 24, 0, (0, 0, PI / 2))


@rig
def rope__hook(s):
    """For a loose end: the rope is tied to its eye at the origin, the hook hangs .2 below. The latch keeps a load from slipping off."""
    s.torus((0, 0, 0), .027, .0095, 'iron', 'x', 20, 8)
    s.cyl((0, -.041, 0), .019, .026, 'brass', 'y', 14, .005)
    s.cyl((0, -.062, 0), .0225, .02, 'paint', 'y', 14, .005)
    mid, r = -.136, .043
    turn = lambda a: (math.cos(math.radians(a)) * r, mid + math.sin(math.radians(a)) * r, 0)  # noqa: E731
    s.limb([(0, -.064, 0), (.012, -.082, 0), *(turn(a) for a in (38, 0, -45, -90, -130, -165, -190)), (-.056, -.108, 0)], .0185, .008, 'iron', 14, knots=0)
    s.ball((-.056, -.108, 0), .0088, 'iron', seg=12)
    s.rod((.002, -.08, 0), (-.0475, -.114, 0), .0045, 'steel', 8)
    s.cyl((.002, -.08, 0), .0085, .034, 'steel', 'z', 10, .002)
