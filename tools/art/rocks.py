"""Loose boulders of the four lands (p_rock*) and the broken ledges of their steep slopes (p_cliff*), with what has fallen off them (p_scree*)."""
import math
import random

from mathutils import Vector

from light import fern, vines
from nature import ground_of, vein
from stone import block, shards

TAU = math.tau
ROCKS = {}


def model(fn):
    ROCKS[fn.__name__] = fn
    return fn


@model
def p_rock(s):
    """A boulder of the meadows, two pieces of it beside it."""
    rnd = random.Random(3)
    block(s, (0, .14, 0), (.52, .42, .46), 'rock', 3, 620)
    block(s, (.5, .06, .2), (.27, .22, .24), 'rock', 8, 240, 10, cracks=1)
    block(s, (-.42, .02, .3), (.2, .16, .18), 'rock', 14, 150, 9, cracks=0)
    shards(s, 6, .56, .8, 'rock', rnd, (.03, .075))


@model
def p_rockdark(s):
    """Cinder of the forge island: split, and still glowing deep inside the cracks."""
    rnd = random.Random(4)
    for p, k, sd, tris in (((0, .18, 0), (.52, .46, .46), 23, 620), ((.46, .08, .22), (.28, .24, .26), 28, 240), ((-.44, .04, .26), (.22, .18, .2), 34, 170)):
        n = len(s.bm.faces)
        for at, d in block(s, p, k, 'rockdark', sd, tris, 13, beds=.03, worn=.02):
            vein(s, at, d, .013, 'x_lava', rnd, n, .012)
    shards(s, 7, .55, .85, 'rockdark', rnd, (.03, .08))


def icicles(s, n, y, rim, long):
    """Under an edge that looks down the slope."""
    hit = ground_of(s)
    for i in range(n):
        a = .3 + i * 2.6 / n
        q, _ = hit((0, y - .05 * (i % 3), 0), (math.cos(a), 0, math.sin(a)))
        s.lathe((q.x, q.y, q.z + .01), [(0, -long * (1 + .6 * (i % 3))), (rim * .6, -long * .3), (rim, .02), (0, .04)], 'ice', 5)


@model
def p_rocksnow(s):
    """A boulder of the frost island under a cap of snow."""
    rnd = random.Random(5)
    block(s, (0, .16, 0), (.52, .42, .46), 'rocksnow', 3, 560)
    block(s, (.5, .06, .2), (.27, .22, .24), 'rocksnow', 8, 220, 10, cracks=1)
    icicles(s, 7, .36, .024, .09)
    for x, y, z, r in ((-.02, .5, -.02, .27), (.5, .23, .2, .14), (.0, .0, .42, .3), (-.44, -.02, .1, .26)):
        s.ball((x, y, z), r, 'rocksnow', (1.2, .3, 1.05), 14)
    shards(s, 5, .56, .8, 'rocksnow', rnd, (.04, .08))


def cliff(s, surf, seed, worn=.03):
    """A broken ledge for steep slopes, about 2 m across, its beds running through all its blocks. +Z looks down the slope."""
    rnd = random.Random(seed)
    lie = (.16 * math.sin(seed), 1, .2 + .1 * math.cos(seed))
    splits = []
    for p, k, no, cuts, tris in (((0, .1, 0), (1.05, .8, .8), 0, 15, 1150), ((.85, -.12, .22), (.62, .55, .55), 1, 12, 560), ((-.8, -.2, .1), (.58, .5, .6), 2, 12, 520), ((.25, .62, -.3), (.5, .42, .42), 3, 11, 360)):
        n = len(s.bm.faces)
        # A block that has slipped no longer lies quite like the others.
        slip = tuple(c + rnd.uniform(-.06, .06) for c in lie)
        splits.append((n, block(s, p, k, surf, seed + no, tris, cuts, slip, cracks=3 if no == 0 else 1, worn=worn)))
    for i in range(8):
        a, r = rnd.uniform(0, TAU), rnd.uniform(.95, 1.35)
        k = rnd.uniform(.07, .17)
        block(s, (math.cos(a) * r, -.42 + .1 * math.sin(a * 3), abs(math.sin(a)) * r * .8 + .1), (k * 1.2, k, k), surf, seed + 20 + i, 60, 8, cracks=0, beds=.02, worn=.06, sub=3)
    return splits


@model
def p_cliff(s):
    cliff(s, 'rockmoss', 21)
    hit = ground_of(s)
    q, _ = hit((.2, 0, .1), (.55, .5, .6))
    with s.place(tuple(q), (.3, .5, 0), .8):
        fern(s, 7)
    q, _ = hit((-.3, .1, 0), (-.25, .75, .6))
    with s.place(tuple(q - Vector((0, .05, .05))), (0, -.2, 0), .75):
        vines(s, 5, 4)


@model
def p_cliff2(s):
    cliff(s, 'rock', 43)
    q, _ = ground_of(s)((-.2, 0, .1), (-.5, .6, .6))
    with s.place(tuple(q), (.3, -.4, 0), .7):
        fern(s, 6)


@model
def p_cliffdark(s):
    cliff(s, 'rockdark', 65, .018)


@model
def p_cliffsnow(s):
    cliff(s, 'rocksnow', 87)
    icicles(s, 9, .25, .03, .16)


def scree(s, surf, seed):
    """Splinters that have gathered at the foot of a face."""
    rnd = random.Random(seed)
    for i in range(8):
        a, r = i * 2.4, .52 * math.sqrt(i / 8)
        k = rnd.uniform(.07, .2) * (1.1 - r * .6)
        block(s, (math.cos(a) * r, k * .2, math.sin(a) * r * .8), (k * 1.2, k * .8, k), surf, i * 7 + 4, 44 if k < .12 else 90, 8, cracks=0, beds=.03, worn=.05, sub=3)


@model
def p_scree(s):
    scree(s, 'rock', 11)


@model
def p_screedark(s):
    scree(s, 'rockdark', 13)
