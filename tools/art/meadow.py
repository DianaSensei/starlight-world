"""Flowers of the meadow. Petals take the colour of each copy, sway with their stems and let the light through (roughness .82).
Each has a light twin for eyes farther off than eleven metres (name + 2)."""
import math
import random

import kit
from mathutils import Vector

TAU = math.tau
MEADOW = {}
kit.SURF.update({'bud': ('ffffff', .82, 0, 0, .97), 'bud2': ('d3c3cc', .82, 0, 0, .97), 'seed': ('ffc53a', .8, 0, 0, 0), 'seed2': ('c9781f', .8, 0, 0, 0)})


def model(fn):
    MEADOW[fn.__name__] = fn
    return fn


def facing(cards, pts, up, surf, back=None):
    """A face that looks towards `up`; with `back` it has another side as well."""
    if (pts[1] - pts[0]).cross(pts[2] - pts[0]).dot(up) < 0:
        pts = pts[::-1]
    cards.append((pts, surf))
    if back:
        cards.append(([v.copy() for v in pts[::-1]], back))


def blade(cards, root, a, l, w, rise, surf):
    """A narrow leaf in two halves, folded along its rib, that bends down at the end."""
    out, side, up = Vector((math.cos(a), 0, math.sin(a))), Vector((-math.sin(a), 0, math.cos(a))), Vector((0, 1, 0))
    mid, tip = root + out * l * .5 + up * l * rise, root + out * l + up * l * rise * .9
    for d in (-1, 1):
        facing(cards, [root, mid - up * w * .3, tip, mid + side * d * w + up * w * .25], up, surf, surf)


STEMS = [(.0, .02, .37, .3), (2.2, .12, .29, .5), (4.0, .13, .33, .42), (5.3, .10, .20, .75)]


def daisy(s, cards, at, look, r, turn, k):
    """Nine petals, each folded along its middle and blunt at the end, a little uneven, around a dome of seeds."""
    look = look.normalized()
    u = look.cross(Vector((.3, .2, 1))).normalized()
    v = look.cross(u)
    ray = lambda b: u * math.cos(b) + v * math.sin(b)  # noqa: E731
    for i in range(9):
        b = turn + i / 9 * TAU
        lift = .10 + .10 * math.sin(i * 2.7 + k)
        e, l = ray(b), r * (1 + .08 * math.sin(i * 4.1 + k))
        w = ray(b + TAU / 4)
        root, tip = at + e * r * .2, at + e * l + look * r * lift * .4
        mid = at + e * l * .66 + look * r * (lift + .05)
        for d in (-1, 1):
            facing(cards, [root, mid, tip, at + e * l * .92 + w * d * r * .17 + look * r * lift * .5, at + e * l * .6 + w * d * r * .235 + look * r * lift * .9], look, 'bud' if (i + (d > 0)) % 3 else 'bud2', 'bud2')
    for q, h, h2, surf in ((.30, .02, .16, 'seed2'), (.2, .16, .22, 'seed')):
        ring = [at + ray(turn + j / 7 * TAU) * r * q + look * r * h for j in range(7)]
        ring2 = [at + ray(turn + j / 7 * TAU) * r * (q * .68) + look * r * h2 for j in range(7)]
        for j in range(7):
            facing(cards, [ring[j], ring[(j + 1) % 7], ring2[(j + 1) % 7], ring2[j]], (ring[j] - at) + look * r * .3, surf)
        if surf == 'seed':
            facing(cards, ring2, look, 'seed')


@model
def p_flower(s, far=False):
    """Daisies: four heads on bent stems, each looking its own way, over a few narrow leaves."""
    rnd = random.Random(4)
    cards = []
    for k, (a, out, h, lean) in enumerate(STEMS):
        foot = Vector((math.cos(a) * out, -.02, math.sin(a) * out))
        top = foot + Vector((math.cos(a) * lean * .16, h, math.sin(a) * lean * .16))
        look = Vector((math.cos(a + .5) * lean, 1, math.sin(a + .5) * lean))
        r = .078 if h > .22 else .06
        if far:
            s.rod(tuple(foot), tuple(top), .007, 'leaf', 3)
            blade(cards, foot.lerp(top, .22), a + 1.4 + k, .11, .02, .55, 'leafdeep')
            u = look.normalized()
            e = u.cross(Vector((.3, .2, 1))).normalized()
            g = u.cross(e)
            ray = lambda b: e * math.cos(b) + g * math.sin(b)  # noqa: B023, E731
            # The same petals, each a single wedge: a plain disc turned into a flower at a step.
            for i in range(9):
                b = k * 1.3 + i / 9 * TAU
                tip, w = top + ray(b) * r * (.95 + .076 * math.sin(i * 4.1 + k)) + u * r * .1, ray(b + TAU / 4) * r * .28
                facing(cards, [top + u * r * .02, tip - w, tip + w], u, 'bud', 'bud2')
            facing(cards, [top + ray(i / 4 * TAU) * r * .32 + u * r * .17 for i in range(4)], u, 'seed')
            continue
        s.limb([tuple(foot), tuple(foot.lerp(top, .5) + Vector((math.cos(a + 2) * .02, 0, math.sin(a + 2) * .02))), tuple(top)], .0075, .005, 'leaf', 4, 2, 0)
        daisy(s, cards, top, look, r, k * 1.3, k)
        for j in range(2):
            blade(cards, foot.lerp(top, .22 + .26 * j), a + 1.4 + j * 2.5 + k, .10 - .03 * j, .012, .55, 'leaf' if j else 'leafdeep')
    for i in range(5 if far else 7):
        blade(cards, Vector((0, 0, 0)), i * TAU / (5 if far else 7) + rnd.uniform(-.2, .2), rnd.uniform(.13, .19), .022 if far else .017, .5, 'leafdeep' if i % 2 else 'leaf')
    s._cards(cards, lambda p: Vector((p.x * .8, .5, p.z * .8)))


@model
def p_spike(s, far=False):
    """Salvia: upright spikes, whorl over whorl of small open tubes that get smaller towards a tip still in bud, over broad leaves in pairs."""
    cards = []
    for k, (a, out, h) in enumerate(((0, .02, .46), (1.4, .13, .36), (3.3, .12, .40), (4.9, .14, .29))):
        foot = Vector((math.cos(a) * out, -.02, math.sin(a) * out))
        top = foot + Vector((math.cos(a) * .03, h, math.sin(a) * .03))
        if far:
            # As many whorls as one can still tell apart, each flower one lip up and one down.
            s.rod(tuple(foot), tuple(foot.lerp(top, .95)), .008, 'leaf', 3)
            for i in range(5):
                at, z = foot.lerp(top, .36 + .15 * i), .052 * (1.12 - .8 * (i / 4) ** 1.4)
                for j in range(4 if i < 4 else 3):
                    b = j / (4 if i < 4 else 3) * TAU + i * .63 + k
                    e, w = Vector((math.cos(b), 0, math.sin(b))), Vector((-math.sin(b), 0, math.cos(b))) * z
                    mouth = at + e * z + Vector((0, z * .55, 0))
                    facing(cards, [at, mouth + w * .62, mouth - w * .62], Vector((0, 1, 0)), 'bud', 'bud2')
                    facing(cards, [mouth + w * .56, mouth + e * z * .25 - Vector((0, z * .8, 0)), mouth - w * .56], e, 'bud')
            continue
        s.limb([tuple(foot), tuple(foot.lerp(top, .5)), tuple(top)], .008, .004, 'leaf', 4, 1, 0)
        for i in range(7):
            t = .36 + .62 * i / 6
            at, z = foot.lerp(top, t), .052 * (1.12 - .8 * (i / 6) ** 1.4)
            for j in range(5 if i < 5 else 3):
                b = j / (5 if i < 5 else 3) * TAU + i * .63 + k
                e, w = Vector((math.cos(b), 0, math.sin(b))), Vector((-math.sin(b), 0, math.cos(b)))
                mouth = at + e * z + Vector((0, z * .42, 0))
                # Upper lip, and a lower lip that hangs.
                facing(cards, [at, mouth + w * z * .3, mouth + e * z * .15 + Vector((0, z * .3, 0)), mouth - w * z * .3], Vector((0, 1, 0)), 'bud', 'bud2')
                facing(cards, [mouth + w * z * .28, mouth + e * z * .3 - Vector((0, z * .55, 0)), mouth - w * z * .28], e, 'bud')
        for j in range(3):
            for d in (0, math.pi):
                blade(cards, foot.lerp(top, .06 + .12 * j), a + j * 1.57 + d, .13 - .025 * j, .030 - .004 * j, .35, 'leafdeep' if j < 2 else 'leaf')
    if far:
        for i in range(6):
            blade(cards, Vector((0, .02, 0)), i * TAU / 6 + .4, .17, .045, .35, 'leafdeep')
    s._cards(cards, lambda p: Vector((p.x, .28, p.z)))


for _fn in (p_flower, p_spike):
    def _far(s, fn=_fn):
        fn(s, True)
    MEADOW[_fn.__name__ + '2'] = _far
