"""What grows between the houses besides plain bushes: hibiscus (dâm bụt), giant taro (ráy) and ti plants (huyết dụ).
Each has a light twin with the same outline (name + 2) for eyes farther off than a stone's throw."""
import math
import random

import kit
import models
from mathutils import Vector

PI, TAU = math.pi, math.tau
SHRUBS = {}
# Leaves are told by their roughness of .82: they take light from both sides, and wind moves them.
# .785 is a petal: light comes through, and autumn leaves it alone.
kit.SURF.update({'ti': ('8a2348', .82, 0, 0, 0), 'ti2': ('c4365f', .82, 0, 0, 0), 'tidark': ('55203a', .82, 0, 0, 0), 'tigreen': ('5c4a3c', .82, 0, 0, 0), 'taro': ('3f8246', .82, 0, 0, 0), 'taro2': ('6aa850', .82, 0, 0, 0), 'tarorib': ('b7cf83', .82, 0, 0, 0),
                 'hibis': ('ffffff', .785, 0, 0, .97), 'hibis2': ('b98a94', .785, 0, 0, .97)})


def model(fn):
    SHRUBS[fn.__name__] = fn
    return fn


def both(cards, pts, surf, back=None):
    """A face that can be seen from either side."""
    cards.append((pts, surf))
    cards.append(([v.copy() for v in pts[::-1]], back or surf))


def sword(cards, root, a, l, w, rise, droop, surf, edge, n=4):
    """A long leaf that rises towards angle `a`, bends over and is folded along its rib. Its margins are lighter."""
    out, side = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
    rib = lambda t: root + out * l * t * (1 - .12 * t) + Vector((0, l * (rise * t - droop * t * t), 0))  # noqa: E731
    wide = lambda t: w * math.sin(PI * min(1, .14 + .86 * t) ** .72) if t < 1 else 0  # noqa: E731
    lift = Vector((0, w * .55, 0))
    for i in range(n):
        t, u = i / n, (i + 1) / n
        for d in (-1, 1):
            q = [rib(t), rib(u), rib(u) + side * d * wide(u) + lift * (wide(u) / w), rib(t) + side * d * wide(t) + lift * (wide(t) / w)]
            q = q[:3] + q[3:] if i < n - 1 else [q[0], q[1], q[3]]
            both(cards, q if d < 0 else q[::-1], edge if d > 0 else surf, surf)


@model
def p_ti(s, far=False):
    """Ti plants: bare ringed stems of three heights, each with a tuft of long leaves, wine red with a margin of pink."""
    rnd = random.Random(5)
    cards = []
    for x, z, h, lean, turn in ((0, 0, .95, .10, 0), (.26, .12, .62, .16, 1.9), (-.2, .2, .40, .14, 4.1), (.02, -.26, .26, .1, 3)):
        top = Vector((x + lean * math.cos(turn), h, z + lean * math.sin(turn)))
        if far:
            s.rod((x, -.05, z), tuple(top), .03, 'wood2', 4)
        else:
            s.limb([(x, -.08, z), (x + lean * .3 * math.cos(turn), h * .5, z + lean * .3 * math.sin(turn)), tuple(top)], .036, .026, 'wood2', 7, 4, .16)
        m = 17 if h > .3 else 11
        for i in range(m):
            u = i / m
            a = i * 2.399963 + turn
            # Old leaves below hang, young ones in the middle stand.
            l = (.40 + .16 * math.sin(PI * min(1, .2 + u))) * rnd.uniform(.88, 1.1)
            surf, edge = ('tidark', 'ti') if u < .3 else ('ti', 'ti2') if u < .8 else ('ti2', 'ti2')
            sword(cards, top - Vector((0, .10 * (1 - u), 0)), a, l, .062 * (1.1 - .3 * u), .25 + 1.35 * u, 1.05 - .55 * u, surf, edge, 2 if far else 4)
    s._cards(cards, lambda p: Vector((p.x * .9, .55 + p.y * .25, p.z * .9)))


def heart(cards, at, a, l, tilt, surf, rib, far):
    """A leaf like a heart on the end of its stalk: two lobes behind, a point in front, a pale rib with veins, and a hem that waves."""
    out, side = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a)))
    fwd = (out * math.cos(tilt) - Vector((0, math.sin(tilt), 0))).normalized()
    up = side.cross(fwd).normalized()
    up = up if up.y > 0 else -up
    # Half an outline: along the rib, sideways, lifted.
    line = [(-.24, .07, .03), (-.36, .20, .08), (-.30, .36, .12), (-.08, .47, .15), (.18, .46, .13), (.42, .36, .08), (.64, .22, .03), (.84, .09, -.03), (1, 0, -.1)]
    line = [line[k] for k in (1, 3, 5, 8)] if far else line
    spot = lambda x, y, z: at + (fwd * x + up * z) * l + side * y * l  # noqa: E731
    for d in (-1, 1):
        rim = [spot(x, y * d, z + (0 if far else .025 * math.sin(k * 2.6 + d))) for k, (x, y, z) in enumerate(line)]
        # Pie pieces from the rib to the hem, so that the leaf is cupped.
        feet = [spot(max(0, min(.9, (x + .1) * .62)), 0, -.02) for x, _, _ in line]
        for k in range(len(line) - 1):
            q = [feet[k], feet[k + 1], rim[k + 1], rim[k]]
            if (feet[k] - feet[k + 1]).length < 1e-4:
                q = [feet[k], rim[k + 1], rim[k]]
            nn = (q[1] - q[0]).cross(q[2] - q[0])
            both(cards, q if nn.dot(up) > 0 else q[::-1], surf)
        if far:
            continue
        for k in (1, 2, 3, 4, 5, 6):
            # Veins, a hair above the blade.
            p, e = feet[k] + up * l * .008, feet[k].lerp(rim[k], .9) + up * l * .012
            w = (fwd * l * .008)
            q = [p - w, p + w, e]
            cards.append((q if (q[1] - q[0]).cross(q[2] - q[0]).dot(up) > 0 else q[::-1], rib))
    w = side * l * .014
    q = [spot(0, 0, -.008) - w, spot(0, 0, -.008) + w, spot(.95, 0, -.07)]
    cards.append((q if (q[1] - q[0]).cross(q[2] - q[0]).dot(up) > 0 else q[::-1], rib))


@model
def p_taro(s, far=False):
    """Giant taro: big hearts on long stalks that lean out of one foot, the oldest low and wide, the youngest upright."""
    rnd = random.Random(3)
    cards = []
    n = 11
    for i in range(n):
        u = i / (n - 1)
        a = i * 2.399963 + .5
        h, out = .34 + .82 * u ** .8, .46 - .32 * u
        out *= rnd.uniform(.85, 1.15)
        top = Vector((math.cos(a) * out, h, math.sin(a) * out))
        foot = (math.cos(a) * .05, -.04, math.sin(a) * .05)
        if far:
            s.rod(foot, tuple(top), .017, 'tarorib', 3)
        else:
            s.limb([foot, (math.cos(a) * out * .35, h * .62, math.sin(a) * out * .35), tuple(top)], .026, .012, 'tarorib', 5, 3, 0)
        heart(cards, top, a, (.44 + .16 * math.sin(PI * (.25 + .6 * u))) * rnd.uniform(.9, 1.08), .85 - .5 * u + rnd.uniform(-.12, .12), 'taro2' if u > .72 else 'taro', 'tarorib', far)
    if not far:
        # A young leaf still rolled up.
        s.limb([(.02, .3, .02), (.03, .9, 0), (.0, 1.36, -.02)], .02, .006, 'taro2', 5, 3, 0)
    s._cards(cards, lambda p: Vector((p.x * .7, .8, p.z * .7)))


BOUGHS = [(0, .62, 0, .40), (.34, .46, .10, .31), (-.32, .50, .12, .32), (.04, .42, -.34, .31), (.10, .98, .04, .28), (-.16, .46, .34, .28), (.26, .84, -.2, .22), (-.24, .86, -.1, .22)]


def hibiscus(s, cards, at, d, r, rnd, far):
    """Five broad petals that open like a funnel, dark at the bottom, with a long pillar of pollen."""
    d = d.normalized()
    u = d.cross(Vector((.2, 1, .1))).normalized()
    v = d.cross(u)
    turn = rnd.uniform(0, TAU)
    ray = lambda b: u * math.cos(b) + v * math.sin(b)  # noqa: E731
    for k in range(5):
        b = turn + k / 5 * TAU
        if far:
            p = [at, at + (ray(b - .54) * .76 + d * .42) * r, at + (ray(b - .24) * 1.02 + d * .36) * r, at + (ray(b + .24) * 1.02 + d * .36) * r, at + (ray(b + .56) * .76 + d * .36) * r]
            both(cards, p, 'hibis')
            continue
        inner = [at, at + (ray(b - .42) * .34 + d * .24) * r, at + (ray(b + .42) * .34 + d * .22) * r]
        both(cards, inner, 'hibis2')
        # A broad round end with a wave in its hem.
        rim = [at + (ray(b + o) * q + d * h) * r for o, q, h in ((-.56, .74, .42), (-.36, .97, .30 + .1 * (k % 2)), (0, 1.05, .42), (.36, .98, .28), (.58, .76, .36))]
        both(cards, [inner[1], *rim, inner[2]], 'hibis')
        # Fine dark lines out of the throat.
        for o in (-.26, 0, .26):
            root = at + (ray(b + o * .7) * .3 + d * .245) * r
            cards.append(([root - ray(b + TAU / 4) * r * .025, root + ray(b + TAU / 4) * r * .025, at + (ray(b + o) * .72 + d * .375) * r][::-1], 'hibis2'))
    if not far:
        tip = at + d * r * 1.18 - Vector((0, r * .12, 0))
        s.rod(tuple(at), tuple(tip), r * .05, 'hibis', 4)
        s.ball(tuple(tip), r * .13, 'pollen', seg=5)


@model
def p_hibis(s, far=False):
    """Hibiscus: thin stems out of one foot, a loose crown of dark leaves, and large flowers that take the colour of each copy."""
    rnd = random.Random(12)
    for i in range(6):
        a = i * 2.4 + .3
        r = .1 + .16 * rnd.random()
        if far and i > 2:
            continue
        p = [(math.cos(a) * .06, -.08, math.sin(a) * .06), (math.cos(a) * r, .28, math.sin(a) * r), (math.cos(a) * (r + .14), .62, math.sin(a) * (r + .14))]
        s.limb(p, .024, .012, 'wood2', 3 if far else 6, 1 if far else 3)
    for i, (x, y, z, r) in enumerate(BOUGHS):
        if far:
            s.leafy((x, y, z), r, 'leafdeep', 'leaf', i * 1.7, .84, int(28 + 102 * r), .42, oval=False, hid=models.inside(BOUGHS, i), core='leafshade')
        else:
            s.leafy((x, y, z), r, 'leafdeep', 'leaf', i * 1.7, .84, int(46 + 170 * r), .33, hid=models.inside(BOUGHS, i), core='leafshade')
    cards = []
    n = 14
    heart_of = Vector((0, .55, 0))
    for i in range(n):
        # Evenly round the bush, more of them above than below, each on the outermost leaves.
        a, y = i * 2.399963 + 1, .92 - 1.0 * (i + .5) / n + rnd.uniform(-.06, .06)
        q = math.sqrt(max(0, 1 - y * y))
        d = Vector((math.cos(a) * q, y, math.sin(a) * q))
        reach = 0
        for bx, by, bz, br in BOUGHS:
            m = heart_of - Vector((bx, by, bz))
            k = m.dot(d)
            inner = k * k - m.length_squared + br * br
            reach = max(reach, -k + math.sqrt(inner)) if inner > 0 else reach
        hibiscus(s, cards, heart_of + d * (reach * (.97 - .1 * abs(d.y)) + .05), (d + Vector((0, .25, 0))), .15 * rnd.uniform(.85, 1.15), rnd, far)
    s._cards(cards, lambda p: Vector((p.x, p.y - .3, p.z)))


for _fn in (p_ti, p_taro, p_hibis):
    def _far(s, fn=_fn):
        fn(s, True)
    SHRUBS[_fn.__name__ + '2'] = _far
