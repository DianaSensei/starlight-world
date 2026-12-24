"""A sawn log: bark in plates with furrows between them, rings and a crack where the saw went through."""
import math

import bmesh
from mathutils import Vector

TAU = math.tau


def _ways(a, b):
    """Along a log, to its side, and up."""
    d = (b - a).normalized()
    side = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized()
    return d, side, side.cross(d)


def _bark(s, a, b, r, rnd, surf, fine):
    """Plates of bark round a log. Returns how far out the bark is at the angles of its two ends."""
    d, side, up = _ways(a, b)
    plates = 10 if fine else 6
    # Two edges for each plate, and the bottom of the furrow beside it.
    n = plates * 3
    m = max(2, min(14 if fine else 4, round((b - a).length / (r * (.44 if fine else 1.1)))))
    lean = [rnd.uniform(-1, 1) for _ in range(plates)]
    wide = [rnd.uniform(.74, 1.0) for _ in range(plates)]
    wave = rnd.uniform(0, TAU)
    # Where a plate has a gap across, and how far it stands out.
    gap = {(i, rnd.randrange(1, m)) for i in range(plates) for _ in range(1 + m // 6)} if m > 2 else set()
    high = {}
    for i in range(plates):
        h = rnd.uniform(.0, .04)
        for k in range(m + 1):
            if (i, k) in gap:
                h = rnd.uniform(.0, .05)
            high[i, k] = h - (.07 if (i, k) in gap else 0)

    def spot(i, k):
        t, (o, e) = k / m, divmod(i % n, 3)
        # Furrows wander.
        c = (o + (-.36 * wide[o], .36 * wide[o], .5)[e] + .1 * (lean[o] * math.sin(k * 1.3 + o) if e < 2 else 0)) / plates * TAU
        out = .885 - .02 * math.sin(k * 1.9 + o) if e == 2 else 1 + high[o, k]
        bulge = 1 + .02 * math.sin(t * 5 + wave) + .015 * math.sin(c * 2 + wave)
        return a + (b - a) * t + (side * math.cos(c) + up * math.sin(c)) * r * out * bulge
    t = bmesh.new()
    rows = [[t.verts.new(spot(i, k)) for i in range(n)] for k in range(m + 1)]
    for k in range(m):
        for i in range(n):
            j = (i + 1) % n
            t.faces.new((rows[k][i], rows[k][j], rows[k + 1][j], rows[k + 1][i]))
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    ends = [[v.co.copy() for v in rows[0]], [v.co.copy() for v in rows[-1]]]
    was = len(s.bm.faces)
    s._add(t, surf, (0, 0, 0), (0, 0, 0), 0, bent=True)
    s.bm.faces.ensure_lookup_table()
    # Each plate has weathered in its own way, and it is dark in the furrows.
    shade = [rnd.uniform(-.14, .16) for _ in range(plates)]
    for q, f in enumerate(s.bm.faces[was:]):
        o, e = divmod(q % n, 3)
        w = shade[o] + (-.2 if (o, q // n) in gap or (o, q // n + 1) in gap else 0) if e == 0 else -.42
        f[s.tones] = Vector(f[s.tones]) + Vector((w, w, w))
    return ends


def log(s, a, b, r, rnd, ends=True, knots=1, surf='x_bark'):
    """A round log from a to b."""
    a, b = Vector(a), Vector(b)
    d, side, up = _ways(a, b)
    fine = r > .14
    rims = _bark(s, a, b, r, rnd, surf, fine)
    for rim, c, way in ((rims[0], a, -d), (rims[1], b, d)):
        if not ends:
            break
        heart = c + (side * rnd.uniform(-.1, .1) + up * rnd.uniform(-.1, .1)) * r
        rings = ((1, 'x_bark2'), (.9, 'x_rings'), (.74, 'x_rings2'), (.69, 'x_rings'), (.5, 'x_rings2'), (.45, 'x_rings'), (.27, 'x_rings2'), (.21, 'x_rings')) if fine else ((1, 'x_bark2'), (.88, 'x_rings'), (.6, 'x_rings2'), (.52, 'x_rings'))
        for k, (q, colour) in enumerate(rings):
            mid = heart.lerp(c, q)
            line = [mid + ((p - c) * (1 if k == 0 else .5) + (p - c).normalized() * (0 if k == 0 else r * .485)) * q + way * .0016 * k for p in rim]
            if (line[1] - line[0]).cross(line[2] - line[0]).dot(way) < 0:
                line = line[::-1]
            s.faces([line], colour)
        # It split while it dried, from the heart outwards.
        for i in range(2 if fine else 1):
            t = rnd.uniform(0, TAU)
            out = side * math.cos(t) + up * math.sin(t)
            over = way.cross(out) * r * .035
            lift = way * (.0016 * len(rings) + .001)
            tip = heart + out * r * rnd.uniform(.55, .82) + lift
            tri = [heart + over + lift, heart - over + lift, tip]
            if (tri[1] - tri[0]).cross(tri[2] - tri[0]).dot(way) < 0:
                tri = tri[::-1]
            s.faces([tri], 'x_bark2')
    # Stubs of branches, sawn off.
    for _ in range(knots):
        t, c = rnd.uniform(.2, .8), rnd.uniform(0, TAU)
        # Nobody sits on one: they point down or sideways where the log lies.
        out = side * math.cos(c) + up * math.sin(c) * (-1 if math.sin(c) * up.y > 0 and abs(d.y) < .5 else 1)
        p = a + (b - a) * t + out * r * .92
        tip = p + out * r * .3 + d * r * .12
        s.limb([tuple(p - out * r * .1), tuple(p + out * r * .08), tuple(tip)], r * .3, r * .2, surf, 8, 1, 0)
        s.rod(tuple(tip - out * r * .01), tuple(tip + out * r * .02), r * .16, 'x_rings', 8)
