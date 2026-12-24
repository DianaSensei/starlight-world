"""The old turtle that carries beans round the eastern sea, in its real size: shell, head, flippers, tail and bell.
The shell has the measures of SHELL in packages/sim/src/elder.ts, so whoever stands on it stands on what is seen."""
import math
import random

import bmesh
import kit
from mathutils import Euler, Vector

PI = math.pi
TAU = math.tau
W, H, L = 1.04, .5, 1.32
ELDER = {}
for k, v in {
    # name: colour, roughness, metalness, glow, takes paint
    'e_seam': ('2f2a20', .7, 0, 0, 0), 'e_plate': ('5f4629', .42, 0, 0, 0), 'e_plate4': ('725431', .42, 0, 0, 0), 'e_plate2': ('876338', .4, 0, 0, 0), 'e_plate3': ('a47c43', .38, 0, 0, 0), 'e_rim': ('594b2e', .5, 0, 0, 0), 'e_rim2': ('776439', .46, 0, 0, 0),
    'e_belly': ('d9cc96', .62, 0, 0, 0), 'e_skin': ('5d6f52', .66, 0, 0, 0), 'e_skin2': ('8c9a72', .66, 0, 0, 0), 'e_scale': ('3f4d3e', .5, 0, 0, 0), 'e_beak': ('b7a574', .45, 0, 0, 0), 'e_lid': ('76865f', .66, 0, 0, 0), 'e_iris': ('c98a2e', .2, 0, .05, 0),
    'e_moss': ('5f8a3c', .95, 0, 0, 0), 'e_moss2': ('86a94f', .95, 0, 0, 0), 'e_weed': ('6f8f3a', .785, 0, 0, 0), 'e_weed2': ('a7b552', .785, 0, 0, 0), 'e_barn': ('d8d0c0', .85, 0, 0, 0), 'e_bronze': ('b9803c', .34, .85, 0, 0), 'e_coral': ('ff9d86', .77, 0, .12, 0),
}.items():
    kit.SURF.setdefault(k, v)


def model(name):
    def put(fn):
        ELDER[name] = fn
        return fn
    return put


def over(x, z, up=0.0):
    """A point over the shell; x and z are shares of its half width and half length."""
    r2 = min(1, x * x + z * z)
    y = H * math.sqrt(1 - r2)
    # Out along the slope of the shell, not straight up.
    n = Vector((x / W, y / (H * H) if y > .02 else .4, z / L)).normalized()
    return Vector((x * W, y, z * L)) + n * up


def plate(s, pts, surfs, thick, rings=((1, -.2), (.985, .55), (.95, .95), (.84, 1.1), (.82, 1.0), (.68, 1.16), (.66, 1.06), (.5, 1.22), (.48, 1.12), (.3, 1.26)), cut=.016, fine=5):
    """A horny plate: an outline on the shell, raised, with the rings it has grown in."""
    c = sum((Vector(p) for p in pts), Vector((0, 0))) / len(pts)
    line = []
    for a, b in zip(pts, pts[1:] + pts[:1]):
        a, b = Vector(a), Vector(b)
        line += [a + (b - a) * (i / fine) for i in range(fine)]
    span = min((Vector(p) - c).length for p in line)
    shrink = max(.6, 1 - cut / max(.05, span))
    n = len(line)
    for k, ((q, up), (q2, up2)) in enumerate(zip(rings, rings[1:])):
        t = bmesh.new()
        rows = [[t.verts.new(over(*(c + (p - c) * shrink * f), thick * u)) for p in line] for f, u in ((q, up), (q2, up2))]
        for i in range(n):
            j = (i + 1) % n
            t.faces.new((rows[0][i], rows[0][j], rows[1][j], rows[1][i]))
        if k == len(rings) - 2:
            m = t.verts.new(over(*c, thick * 1.2))
            for i in range(n):
                t.faces.new((rows[1][i], rows[1][(i + 1) % n], m))
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        # A strip knows no inside: it has to look away from the middle of the turtle.
        f = max(t.faces, key=lambda f: f.calc_area())
        if f.normal.dot(f.calc_center_median() - Vector((0, -.6, 0))) < 0:
            bmesh.ops.reverse_faces(t, faces=t.faces)
        s._add(t, surfs[min(k, len(surfs) - 1)], (0, 0, 0), (0, 0, 0), 0)


def tuft(cards, at, n, h, rnd, lean=(0, 0)):
    for i in range(n):
        a = rnd.uniform(0, TAU)
        o = at + Vector((math.cos(a), 0, math.sin(a))) * rnd.uniform(0, .035)
        side = Vector((math.cos(a + 1.3), 0, math.sin(a + 1.3)))
        l = h * rnd.uniform(.6, 1.15)
        d = Vector((lean[0] + rnd.uniform(-.3, .3), 1, lean[1] + rnd.uniform(-.3, .3))).normalized()
        w = rnd.uniform(.008, .014)
        last = None
        for t in (0, .35, .7, 1):
            p = o + d * l * t + Vector((lean[0], 0, lean[1])) * l * .4 * t * t
            k = w * (1 - .85 * t)
            row = (p - side * k, p + side * k)
            if last:
                q = [last[0], last[1], row[1], row[0]]
                surf = 'e_weed2' if t > .8 or i % 4 == 0 else 'e_weed'
                cards.append((q, surf))
                cards.append((q[::-1], surf))
            last = row


@model('elder')
def shell(s):
    rnd = random.Random(8)
    t = bmesh.new()
    n, m = 44, 11
    rows = []
    for j in range(m + 1):
        r = math.sin(j / m * PI / 2)
        rows.append([t.verts.new((0, H, 0))] if j == 0 else [t.verts.new(over(math.sin(i / n * TAU) * r, math.cos(i / n * TAU) * r)) for i in range(n)])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            j = (i + 1) % n
            t.faces.new((a[0], b[i], b[j]) if len(a) == 1 else (a[i], b[i], b[j], a[j]))
    s._add(t, 'e_seam', (0, -.012, 0), (0, 0, 0), 0)
    # Five plates along the back.
    ends = [-.89, -.58, -.2, .2, .58, .89]
    wide = [.1, .2, .24, .24, .2, .13]
    mids = [(a + b) / 2 for a, b in zip(ends, ends[1:])]
    out = [.24, .34, .37, .34, .26]
    tone = ('e_seam', 'e_plate', 'e_plate', 'e_plate', 'e_plate4', 'e_plate4', 'e_plate2', 'e_plate2', 'e_plate3')
    for i in range(5):
        plate(s, [(-wide[i], ends[i]), (wide[i], ends[i]), (out[i], mids[i]), (wide[i + 1], ends[i + 1]), (-wide[i + 1], ends[i + 1]), (-out[i], mids[i])], tone, .042)
    # Four on either flank; they meet the ones on the back in a zigzag.
    R = .885
    cuts = [-.845, -.42, .02, .44, .845]
    ring = lambda z: (math.sqrt(max(0, R * R - z * z)), z)  # noqa: E731
    for k in (1, -1):
        for i in range(4):
            lo, hi = cuts[i], cuts[i + 1]
            pts = [(out[i], mids[i]), ring(lo), *[ring(lo + (hi - lo) * f) for f in (.33, .67)], ring(hi), (out[i + 1], mids[i + 1]), (wide[i + 1], ends[i + 1])]
            plate(s, [(x * k, z) for x, z in pts], tone, .038, fine=3)
    # The rim: a row of small plates that stand out a little.
    count = 26
    for i in range(count):
        a0, a1 = [(i + f) / count * TAU for f in (.03, .97)]
        t = bmesh.new()
        flare = 1.07 + .025 * math.cos(((i + .5) / count) * TAU * 2)
        prof = ((.9, .012), (.96, .03), (1.03, .02), (flare, -.004), (1.03, -.05), (.93, -.05))
        cols = []
        for f in (0, .08, .5, .92, 1):
            a = a0 + (a1 - a0) * f
            nip = .0 if 0 < f < 1 else -.02
            col = []
            for r, up in prof:
                y = H * math.sqrt(max(0, 1 - min(1, r) ** 2)) * .92 + up + (nip if up > 0 else 0)
                bulge = r + (.012 if f == .5 and r > 1 else 0)
                col.append(t.verts.new((math.sin(a) * bulge * W, y, math.cos(a) * bulge * L)))
            cols.append(col)
        for a, b in zip(cols, cols[1:]):
            for j in range(len(prof)):
                h = (j + 1) % len(prof)
                t.faces.new((a[j], b[j], b[h], a[h]))
        t.faces.new(cols[0])
        t.faces.new(cols[-1][::-1])
        bmesh.ops.recalc_face_normals(t, faces=t.faces)
        s._add(t, 'e_rim2' if i % 2 else 'e_rim', (0, 0, 0), (0, 0, 0), 0)
    # Belly, and the skin between it and the shell.
    s.ball((0, -.03, 0), 1, 'e_belly', (W * .84, .25, L * .88), 30)
    s.ball((0, -.01, 0), 1, 'e_skin', (W * .95, .14, L * .96), 30)
    # What has settled on it in a hundred years stays off the middle, where one sits.
    for i in range(30):
        a, r = rnd.uniform(0, TAU), rnd.uniform(.74, .93)
        z = math.cos(a) * r
        if z > .35 and rnd.random() < .6:
            z = -z
        p = over(math.sin(a) * r, z, .026)
        for j in range(5):
            b = j * 2.4 + i
            q = over(p.x / W + math.cos(b) * .035 * math.sqrt(j), p.z / L + math.sin(b) * .03 * math.sqrt(j), .022)
            s.rock(tuple(q), rnd.uniform(.022, .05), 'e_moss' if (i + j) % 3 else 'e_moss2', i + j, .5, 1, .09)
    for i in range(16):
        a, r = rnd.uniform(0, TAU), rnd.uniform(.7, 1.0)
        p = over(math.sin(a) * r, math.cos(a) * r, .03)
        q = rnd.uniform(.022, .042)
        s.lathe(tuple(p), [(q, -.02), (q * .8, q * .55), (q * .45, q * .95), (q * .3, q * .7), (0, q * .55)], 'e_barn', 9, .12, (rnd.uniform(-.4, .4), 0, rnd.uniform(-.4, .4)))
    for x, z, h in ((-.52, -.62, .2), (.6, -.55, .16), (.1, -.86, .22)):
        o = over(x, z, .02)
        for i in range(5):
            a = i / 5 * TAU + x
            d = Vector((math.cos(a) * .5, 1, math.sin(a) * .5)).normalized()
            l = h * (.6 + .4 * ((i * .618) % 1))
            s.limb([tuple(o), tuple(o + d * l * .5), tuple(o + d * l + Vector((0, l * .15, 0)))], .017, .01, 'e_coral', 6, 2, 0)
            s.ball(tuple(o + d * l + Vector((0, l * .15, 0))), .015, 'e_coral', (1, 1, 1), 6)
    # A bamboo rod for a lantern, tied on where nobody sits.
    foot = over(0, -.9, 0)
    s.limb([(0, foot.y - .02, foot.z + .1), (0, foot.y + .25, foot.z - .02), (0, .74, -1.38), (0, .98, -1.5)], .021, .011, 'bamboo', 8, 5, .05)
    s.torus((0, foot.y + .02, foot.z + .085), .032, .012, 'rope', 'y', 12, 6)
    s.torus((0, foot.y + .045, foot.z + .075), .031, .012, 'rope', 'y', 12, 6)
    cards = []
    for i in range(22):
        a = PI + rnd.uniform(-1.5, 1.5)
        r = rnd.uniform(.7, .97)
        tuft(cards, over(math.sin(a) * r, math.cos(a) * r, .02), 6, rnd.uniform(.1, .2), rnd, (math.sin(a) * .5, math.cos(a) * .7))
    s._cards(cards, lambda p: Vector((p.x * .4, .8, p.z * .4)))


def scales(s, spots, surf='e_scale'):
    for x, y, z, r, n in spots:
        q = Vector(n).normalized().rotation_difference(Vector((0, 1, 0))).inverted().to_euler('XYZ')
        s.ball((x, y, z), r, surf, (1, .32, 1.15), 7, tuple(q))


@model('elder.head')
def head(s):
    """Hinged at the origin, inside the shell; it looks along +Z."""
    s.limb([(0, -.03, -.12), (0, -.02, .06), (0, .02, .2), (0, .07, .36)], .165, .125, 'e_skin', 18, 6, .035)
    # The children of the village have hung a bell round its neck.
    s.torus((0, .024, .2), .168, .016, 'red', 'z', 22, 7, 1, (-.25, 0, 0))
    # Folds of old skin.
    for z, y, r in ((.03, -.022, .165), (.1, -.005, .158), (.17, .012, .15), (.235, .03, .143)):
        s.torus((0, y, z), r, .014, 'e_skin2', 'z', 22, 6, 1, (-.2, 0, 0))
    s.ball((0, .11, .47), .19, 'e_skin', (.92, .84, 1.12), 26)
    s.ball((0, .05, .53), .15, 'e_skin2', (.98, .6, 1.12), 20)
    # A beak, and a mouth that seems to smile a little.
    s.ball((0, .118, .585), .135, 'e_beak', (.88, .66, 1.12), 20, (.2, 0, 0))
    s.ball((0, .064, .7), .042, 'e_beak', (.8, 1.05, .9), 12, (.3, 0, 0))
    s.ball((0, .066, .572), .141, 'e_seam', (.96, .07, 1.06), 22, (-.1, 0, 0))
    for k in (1, -1):
        s.ball((k * .024, .158, .702), .008, 'e_seam', (1, .8, .6), 7)
        # Kind eyes under heavy lids.
        s.ball((k * .134, .15, .545), .052, 'e_iris', (.62, 1, 1), 14)
        s.ball((k * .15, .152, .556), .036, 'eye', (.55, 1, 1), 12)
        s.ball((k * .165, .166, .57), .009, 'white', (1, 1, 1), 6)
        s.ball((k * .13, .186, .538), .062, 'e_lid', (.74, .46, 1.05), 14, (.28, 0, -k * .5))
        s.ball((k * .132, .108, .545), .054, 'e_lid', (.66, .42, 1.02), 12, (0, 0, k * .3))
    # Plates on the crown and the cheeks.
    crown = [(0, .275, .49, .05, (0, 1, .1)), (0, .262, .4, .045, (0, 1, -.3)), (0, .258, .585, .036, (0, 1, .7))]
    for k in (1, -1):
        crown += [(k * .06, .262, .445, .038, (k * .4, 1, -.1)), (k * .058, .262, .54, .036, (k * .4, 1, .3)), (k * .1, .23, .39, .032, (k * .8, 1, -.3)), (k * .165, .13, .46, .034, (k, .1, -.1)), (k * .168, .075, .5, .028, (k, -.2, 0)), (k * .16, .07, .435, .028, (k, -.3, -.2)), (k * .16, .18, .425, .028, (k, .5, -.2))]
    scales(s, crown)
    # Weed has grown under its chin like a beard.
    rnd = random.Random(5)
    cards = []
    for i in range(26):
        a = rnd.uniform(-1, 1)
        o = Vector((a * .1, -.005 + .025 * a * a, .6 + rnd.uniform(-.07, .05) - .06 * a * a))
        l = rnd.uniform(.12, .27) * (1 - .4 * abs(a))
        side = Vector((math.cos(i * 2.1), 0, math.sin(i * 2.1)))
        last = None
        for t in (0, .33, .66, 1):
            p = o + Vector((a * .05 * t + .015 * math.sin(t * 5 + i), -l * t, -.06 * t * t))
            k = .011 * (1 - .8 * t)
            row = (p - side * k, p + side * k)
            if last:
                q = [last[0], last[1], row[1], row[0]]
                surf = 'e_weed2' if (i + int(t * 3)) % 3 == 0 else 'e_weed'
                cards.append((q, surf))
                cards.append((q[::-1], surf))
            last = row
    s._cards(cards, lambda p: Vector((p.x * 3, .2, .8)))


def share(u):
    """How much of its full width a flipper has, from the hinge to the round tip."""
    return (.62 + .9 * u - 1.05 * u * u) * math.sqrt(max(0, 1 - max(0, (u - .78) / .235) ** 2)) / .81


def paddle(s, long, wide, sweep, spots, seed):
    """A flipper: hinged at the origin, reaching out along +X, its front edge towards +Z."""
    t = bmesh.new()
    n, m = 14, 10
    rows = []
    for i in range(n + 1):
        u = i / n
        w = wide * share(u)
        c = Vector((long * u, -.05 * long * u * u, -sweep * u * u))
        th = .055 * (1 - .75 * u) + .008
        row = []
        for j in range(m):
            a = j / m * TAU
            # Thick in front, sharp behind.
            z = math.cos(a)
            row.append(t.verts.new(c + Vector((0, math.sin(a) * th * (.62 + .38 * z), z * w * .5))))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for j in range(m):
            k = (j + 1) % m
            t.faces.new((a[j], a[k], b[k], b[j]))
    t.faces.new(rows[0][::-1])
    t.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    s._add(t, 'e_skin', (0, 0, 0), (0, 0, 0), 0)
    rnd = random.Random(seed)
    for u, v, r in spots:
        w = wide * share(u)
        th = .055 * (1 - .75 * u) + .008
        y = -.05 * long * u * u + th * .95 * math.sqrt(max(0, 1 - v * v)) * (.62 + .38 * v)
        s.ball((long * u, y, -sweep * u * u + v * w * .5), r * rnd.uniform(.85, 1.1), 'e_scale' if rnd.random() < .7 else 'e_skin2', (1.15, .2, .95), 7)


@model('elder.fin')
def fin(s):
    spots = [(u, v, .052 * (1 - .45 * u)) for i, u in enumerate((.12, .22, .32, .42, .52, .62, .72, .82, .91)) for v in ((.55, .1, -.35) if i % 2 else (.3, -.12, -.5)) if u < .85 or v > -.3]
    paddle(s, 1.2, .46, .42, spots, 2)


@model('elder.paddle')
def back(s):
    spots = [(u, v, .038) for i, u in enumerate((.25, .42, .58, .74)) for v in ((.4, -.1) if i % 2 else (.15, -.35))]
    paddle(s, .56, .34, .2, spots, 4)


@model('elder.tail')
def tail(s):
    s.limb([(0, 0, .1), (0, -.02, -.08), (0, -.05, -.24)], .07, .014, 'e_skin', 10, 4, .04)


@model('elder.lamp')
def lamp(s):
    """Hangs from the origin, at the tip of the rod on the shell."""
    s.rod((0, 0, 0), (0, -.1, 0), .005, 'rope', 6)
    s.cyl((0, -.105, 0), .05, .02, 'wood2', 'y', 12, .004)
    s.lathe((0, -.24, 0), [(.05, -.13), (.105, -.105), (.145, -.05), (.155, 0), (.145, .05), (.105, .105), (.05, .13)], 'paper', 20, .05)
    s.cyl((0, -.375, 0), .05, .02, 'wood2', 'y', 12, .004)
    s.rod((0, -.385, 0), (0, -.43, 0), .005, 'red', 6)
    for i in range(7):
        a = i / 7 * TAU
        s.rod((math.cos(a) * .008, -.43, math.sin(a) * .008), (math.cos(a) * .018, -.54, math.sin(a) * .018), .004, 'red', 5)


@model('elder.bell')
def bell(s):
    """Hangs from the origin."""
    s.torus((0, -.025, 0), .022, .007, 'e_bronze', 'z', 12, 6)
    s.lathe((0, -.19, 0), [(.088, 0), (.08, .02), (.066, .05), (.06, .1), (.048, .13), (.02, .145), (0, .147)], 'e_bronze', 22)
    s.torus((0, -.187, 0), .083, .009, 'e_bronze', 'y', 22, 6)
    s.torus((0, -.13, 0), .063, .004, 'gold', 'y', 22, 5)
    s.lathe((0, -.19, 0), [(.075, .002), (.05, .06), (0, .1)], 'dark', 16)
    s.ball((0, -.2, 0), .02, 'iron2', (1, 1.2, 1), 9)
    for k in (1, -1):
        s.blade((0, -.03, .012), (k * .1, -.13, .03), .012, .03, 'red', .006)
        s.ball((k * .028, -.02, .014), .03, 'red', (1, .62, .4), 9, (0, 0, k * .3))
