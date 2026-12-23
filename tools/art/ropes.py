"""Ropes for Phố Đậu: a laid rope in short lengths that fit end to end, the knot at its ends, the peg it is tied to in open
ground, and the coil a bean carries."""
import math

import bmesh
from mathutils import Vector

ROPES = {}
# A length runs up +Y from the origin. It is modelled at its true size, so that light falls right on the strands.
R, L = .028, .3


def rope(f):
    ROPES[f.__name__.replace('__', '.')] = f
    return f


def laid(s, strands, thirds, rows, around):
    """Strands wound round each other. Turned by whole shares of a circle from end to end, so that lengths meet without a seam."""
    t = bmesh.new()
    rings = []
    for i in range(rows + 1):
        a = i / rows * thirds * math.tau / strands
        ring = []
        for j in range(around):
            b = j / around * math.tau
            # Outline of circles side by side; the edges run along with the strands.
            c = ((b + math.pi / strands) % (math.tau / strands)) - math.pi / strands
            r = R * math.cos(c)
            ring.append(t.verts.new((math.cos(b + a) * r, i / rows * L, math.sin(b + a) * r)))
        rings.append(ring)
    for lo, hi in zip(rings, rings[1:]):
        for j in range(around):
            k = (j + 1) % around
            t.faces.new((lo[j], hi[j], hi[k], lo[k]))
    s._add(t, 'rope', (0, 0, 0), (0, 0, 0), 0)


@rope
def l_rope(s):
    laid(s, 3, 4, 14, 12)


@rope
def l_knot(s):
    """Three turns and a crossing one, with the end sticking out. About .1 across, the rope comes in from above."""
    for i, (y, r) in enumerate(((-.034, .062), (0, .07), (.034, .062))):
        s.torus((0, y, 0), r, .024, 'rope', 'y', 16, 7)
    s.torus((0, 0, .01), .062, .024, 'rope', 'x', 16, 7)
    s.rod((.05, -.02, .05), (.1, -.1, .1), .02, 'rope', 7)
    s.ball((.104, -.108, .104), .029, 'rope', seg=8)


@rope
def l_peg(s):
    """A stake driven in askew. The origin is where the rope goes round it."""
    d = Vector((.16, 1, 0)).normalized()
    s.rod(-d * .34, d * .13, .05, 'wood', 9)
    s.rod(d * .13, d * .15, .056, 'wood2', 9)
    s.torus((0, .005, 0), .062, .02, 'rope', 'y', 14, 6)
    s.torus((.004, .04, 0), .062, .02, 'rope', 'y', 14, 6)


@rope
def l_coil(s):
    """A coil in the hands, held together by a turn round its middle."""
    for i, (y, r) in enumerate(((-.05, .17), (-.017, .185), (.017, .185), (.05, .17))):
        s.torus((0, y, 0), r, .026, 'rope', 'y', 24, 7)
    s.torus((.18, 0, 0), .062, .02, 'rope', 'z', 14, 6)
