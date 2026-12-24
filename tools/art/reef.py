"""What lives and stands on the bed of the sea: corals, sponges, weed, clams, fish, jellyfish and a turtle.
Weed has the roughness .785 and fish .665: the shader of the game bends the one with the current and makes the other swim."""
import math
import random

import bmesh
import bpy
import kit
from mathutils import Vector

PI = math.pi
TAU = math.tau
REEF = {}
for k, v in {
    # name: colour, roughness, metalness, glow, takes paint
    'r_lime': ('9c9484', .95, 0, 0, 0), 'r_crust': ('b07a92', .95, 0, 0, 0), 'r_coral': ('fff4ea', .77, 0, .09, .82), 'r_tip': ('fff3e2', .77, 0, .1, .35), 'r_under': ('b9a08c', .77, 0, 0, .55), 'r_poly': ('fff6e8', .77, 0, .16, .5),
    'r_weed': ('7d8f2f', .785, 0, 0, 0), 'r_weed2': ('b7b548', .785, 0, 0, 0), 'r_weed3': ('4f6e2c', .785, 0, 0, 0), 'r_grass': ('3f8f52', .785, 0, 0, 0), 'r_grass2': ('7cc06a', .785, 0, 0, 0),
    'r_soft': ('ffffff', .785, 0, .12, 1), 'r_softtip': ('fff4dc', .785, 0, .4, .3),
    'r_fish': ('ffffff', .665, 0, .05, 1), 'r_fishlow': ('fbf6ea', .665, 0, .03, .12), 'r_fishdark': ('26242e', .665, 0, 0, 0), 'r_fisheye': ('0f0f14', .665, 0, 0, 0), 'r_fishwhite': ('ffffff', .665, 0, .05, 0),
    'r_shell': ('d9cbb4', .78, 0, 0, 0), 'r_shell2': ('a5917a', .78, 0, 0, 0), 'r_nacre': ('f7ecf4', .22, .15, .06, 0), 'r_mantle': ('ffffff', .4, 0, .22, 1), 'r_pearl': ('fff3f0', .12, .1, .75, 0),
    'r_bell': ('ffffff', .86, 0, .7, 1), 'r_belldim': ('ffffff', .86, 0, .32, 1), 'r_skin': ('6f8a4c', .7, 0, 0, 0), 'r_skin2': ('a9b96c', .7, 0, 0, 0), 'r_scute': ('7a4f2c', .5, 0, 0, 0), 'r_scute2': ('c08a48', .5, 0, 0, 0),
    'r_vent': ('4a4048', .95, 0, 0, 0), 'r_vent2': ('d9a24a', .95, 0, 0, 0),
}.items():
    kit.SURF.setdefault(k, v)


def model(fn):
    REEF[fn.__name__] = fn
    return fn


# ----------------------------------------------------------------- corals
@model
def r_brain(s):
    """A dome with winding furrows."""
    t = bmesh.new()
    bmesh.ops.create_icosphere(t, subdivisions=5, radius=1)
    for v in t.verts:
        p = v.co.normalized()
        a = math.atan2(p.z, p.x)
        lat = math.acos(max(-1, min(1, p.y)))
        # Furrows run round the dome and wander up and down on their way.
        f = math.sin(lat * 19 + 1.5 * math.sin(a * 3 + lat * 2) + 1.2 * math.sin(a * 5 - lat * 4 + 1))
        k = .55 * (1 + .08 * math.sin(p.x * 3 + 1) * math.sin(p.z * 2.6)) * (1 + .038 * f * min(1, lat * 2.5))
        v.co = Vector((p.x * k * 1.08, p.y * k * .8, p.z * k))
    bmesh.ops.delete(t, geom=[v for v in t.verts if v.co.y < -.16], context='VERTS')
    s._add(t, 'r_coral', (0, .05, 0), (0, 0, 0), 0)


def branch(s, p, d, l, r, deep, rnd, surf, tip):
    q = p + d * l
    s.cyl(tuple((p + q) / 2), r, l + r * .7, surf, 'y', 7, .004, r * .82, tuple(Vector((0, 1, 0)).rotation_difference(d).to_euler('XYZ')))
    if deep == 0:
        s.ball(tuple(q), r * .95, tip, (1, 1, 1), 7)
        return
    n = 3 if deep > 1 else 2
    a0 = rnd.uniform(0, TAU)
    for i in range(n):
        a = a0 + i / n * TAU + rnd.uniform(-.4, .4)
        side = d.cross(Vector((math.sin(a), .2, math.cos(a)))).normalized()
        e = (d + side * rnd.uniform(.55, .95) + Vector((0, .35, 0))).normalized()
        branch(s, q, e, l * rnd.uniform(.66, .86), r * .78, deep - 1, rnd, surf, tip)


@model
def r_staghorn(s):
    rnd = random.Random(4)
    for i in range(6):
        a = i / 6 * TAU + rnd.uniform(-.3, .3)
        lean = rnd.uniform(.35, .85)
        d = Vector((math.cos(a) * lean, 1, math.sin(a) * lean)).normalized()
        branch(s, Vector((math.cos(a) * .08, -.05, math.sin(a) * .08)), d, rnd.uniform(.24, .33), .046, 2, rnd, 'r_coral', 'r_tip')


@model
def r_finger(s):
    """Fat upright fingers."""
    rnd = random.Random(9)
    for i in range(15):
        a, q = i * 2.4, math.sqrt((i + .5) / 15)
        h = (.62 - .34 * q) * rnd.uniform(.8, 1.2)
        x, z = math.cos(a) * q * .34, math.sin(a) * q * .34
        s.limb([(x * .5, -.08, z * .5), (x * .9, h * .5, z * .9), (x * 1.35, h, z * 1.35)], .085, .062, 'r_coral', 8, 3, .06)
        s.ball((x * 1.35, h, z * 1.35), .064, 'r_tip', (1, .8, 1), 9)


@model
def r_table(s):
    """A plate on a foot, its top full of short twigs."""
    s.lathe((0, 0, 0), [(.24, -.08), (.15, .06), (.13, .24), (.22, .36), (.5, .44)], 'r_under', 14)
    t = bmesh.new()
    n, m = 40, 7
    rows = []
    for side in (1, -1):
        for j in range(m + 1):
            q = j / m
            row = []
            for i in range(n):
                a = i / n * TAU
                edge = .86 + .07 * math.sin(a * 5 + 1) + .05 * math.sin(a * 11) + .03 * math.sin(a * 17 + 2)
                y = .43 + .09 * q ** 2 + (.03 + .012 * math.sin(a * 9 + j)) * (1 if side > 0 else -1) * (1 - q ** 6)
                row.append(t.verts.new((math.cos(a) * edge * q, y, math.sin(a) * edge * q)) if q else None)
            if q == 0:
                c = t.verts.new((0, .46 if side > 0 else .4, 0))
                row = [c] * n
            rows.append((side, row))
    for (sa, a), (sb, b) in zip(rows, rows[1:]):
        if sa != sb:
            continue
        for i in range(n):
            k = (i + 1) % n
            q = [a[i], b[i], b[k], a[k]]
            q = list(dict.fromkeys(q))
            t.faces.new(q if sa < 0 else q[::-1])
    bmesh.ops.remove_doubles(t, verts=t.verts[:], dist=.0005)
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    s._add(t, 'r_coral', (0, 0, 0), (0, 0, 0), 0)
    rnd = random.Random(3)
    for i in range(85):
        a, q = i * 2.4, math.sqrt((i + .5) / 85) * .84
        h = rnd.uniform(.05, .1)
        y = .46 + .09 * q ** 2
        s.cyl((math.cos(a) * q, y + h / 2, math.sin(a) * q), .024, h, 'r_tip' if i % 3 == 0 else 'r_coral', 'y', 5, .003, .013, (rnd.uniform(-.3, .3), 0, rnd.uniform(-.3, .3)))


@model
def r_fan(s):
    """A sea fan: a net of twigs in one plane, swaying."""
    rnd = random.Random(12)
    cards = []

    def go(p, a, l, w, deep):
        q = p + Vector((math.sin(a) * l, math.cos(a) * l, .03 * math.sin(a * 5 + l * 9)))
        side = Vector((math.cos(a), -math.sin(a), 0)) * w
        for z in (.006, -.006):
            o = Vector((0, 0, z))
            pts = [p - side + o, p + side + o, q + side * .8 + o, q - side * .8 + o]
            cards.append((pts if z < 0 else pts[::-1], 'r_soft' if deep else 'r_softtip'))
        if deep == 0:
            return
        for k in (-1, 0, 1) if deep in (5, 3) else (-1, 1):
            go(q, a * .96 + k * rnd.uniform(.26, .5), l * rnd.uniform(.72, .9), w * .74, deep - 1)

    go(Vector((0, -.05, 0)), 0, .24, .032, 5)
    s._cards(cards, lambda p: Vector((p.x * .3, .25, 1 if p.z > 0 else -1)))
    s.rock((0, 0, 0), .11, 'r_under', 3, .6, 2)


@model
def r_sponge(s):
    """Tubes, open at the top."""
    rnd = random.Random(6)
    for i in range(8):
        a, q = i * 2.4, math.sqrt(i / 8) * .3
        h, r = rnd.uniform(.45, 1.05) * (1.15 - q), rnd.uniform(.085, .125)
        rot = (math.sin(a) * q * .7, 0, -math.cos(a) * q * .7)
        prof = [(r * .72, -.06)] + [(r * (.78 + .22 * u + .05 * math.sin(u * 16 + i)), h * u) for u in (.12, .25, .38, .5, .63, .76, .88)] + [(r * 1.04, h), (r * .92, h + .02), (r * .72, h - .02), (r * .6, h * .55), (0, h * .5)]
        s.lathe((math.cos(a) * q, 0, math.sin(a) * q), prof, 'r_coral', 12, 0, rot)


@model
def r_anemone(s):
    s.lathe((0, 0, 0), [(.3, -.04), (.24, .06), (.21, .15), (.26, .22), (0, .22)], 'r_under', 18)
    rnd = random.Random(2)
    for i in range(54):
        a, q = i * 2.4, math.sqrt((i + .5) / 54)
        lean = q * 1.15
        l = rnd.uniform(.26, .36)
        b = Vector((math.cos(a) * q * .23, .2, math.sin(a) * q * .23))
        d = Vector((math.cos(a) * math.sin(lean), math.cos(lean), math.sin(a) * math.sin(lean)))
        e = b + d * l + Vector((0, .04 * q, 0))
        s.limb([tuple(b), tuple(b + d * l * .5 - Vector((0, .02 * q, 0))), tuple(e)], .021, .013, 'r_soft', 5, 2, 0)
        s.ball(tuple(e), .021, 'r_softtip', (1, 1, 1), 6)


@model
def r_rock(s):
    """Limestone full of holes, about two metres across; pink crust on its top."""
    rnd = random.Random(21)
    holes = [Vector((rnd.gauss(0, 1), rnd.uniform(-.2, .9), rnd.gauss(0, 1))).normalized() for _ in range(11)]
    t = bmesh.new()
    bmesh.ops.create_icosphere(t, subdivisions=5, radius=1)
    for v in t.verts:
        p = v.co.normalized()
        k = 1 + .09 * math.sin(p.x * 3.1 + 1) * math.sin(p.z * 2.7 + p.y * 2) + .06 * math.sin(p.x * 6.3 + p.y * 5) * math.sin(p.z * 7.1) + .025 * math.sin(p.x * 17 + p.z * 5) * math.sin(p.y * 15 + p.z * 11)
        for i, h in enumerate(holes):
            d = (p - h).length / (.2 + .13 * (i % 3) / 2)
            if d < 1:
                k -= .2 * (1 - d * d) ** 2
        v.co = Vector((p.x * k, p.y * k * .88, p.z * k))
    n = len(s.bm.faces)
    s._add(t, 'r_lime', (0, 0, 0), (0, 0, 0), 0)
    s.bm.faces.ensure_lookup_table()
    crust = s.keys.index('r_crust')
    for f in s.bm.faces[n:]:
        f.normal_update()
        c = f.calc_center_median()
        if f.normal.y + .25 * math.sin(c.x * 6 + 2) * math.sin(c.z * 5) > .72:
            f[s.layer] = crust


# ----------------------------------------------------------------- weed
def ribbon(cards, line, wide, surf, turn=0, both=True):
    """A leaf along a line of points; `wide` is its half width at each of them."""
    for i in range(len(line) - 1):
        p, q = line[i], line[i + 1]
        side = Vector((math.cos(turn), 0, math.sin(turn)))
        a, b = side * wide[i], side * wide[i + 1]
        pts = [p - a, p + a, q + b, q - b] if wide[i + 1] > 1e-4 else [p - a, p + a, q]
        cards.append((pts, surf))
        if both:
            cards.append(([v.copy() for v in pts[::-1]], surf))


def kelp(s, seed, h):
    """A stalk with long wavy leaves on small floats."""
    rnd = random.Random(seed)
    stem = lambda u: Vector((.14 * math.sin(u * 5 + seed) * u, h * u, .14 * math.sin(u * 4.1 + seed * 2) * u))  # noqa: E731
    n = int(h * 6.5)
    s.limb([tuple(stem(i / 8)) for i in range(9)], .026, .012, 'r_weed3', 5, 2, 0)
    cards = []
    for i in range(n):
        u = .1 + .9 * i / (n - 1)
        a = i * 2.4 + rnd.uniform(-.3, .3)
        o = stem(u)
        out = Vector((math.cos(a), 0, math.sin(a)))
        l = rnd.uniform(.75, 1.15) * (1.1 - .45 * u)
        line = [o + out * (.04 + l * t) + Vector((0, l * (.62 * t - .5 * t * t) + .03 * math.sin(t * 13 + i), 0)) for t in (0, .22, .45, .7, 1)]
        ribbon(cards, line, [.03, .125, .15, .1, 0], ('r_weed', 'r_weed2', 'r_weed')[i % 3], a + PI / 2)
        if i % 2 == 0:
            s.ball(tuple(o + out * .05), .03, 'r_weed2', (1, 1.25, 1), 6)
    for i in range(6):
        a = i / 6 * TAU
        s.rod((math.cos(a) * .015, .08, math.sin(a) * .015), (math.cos(a) * .16, -.05, math.sin(a) * .16), .012, 'r_weed3', 4)
    s._cards(cards, lambda p: Vector((p.x, .5, p.z)))


@model
def r_kelp(s):
    kelp(s, 1, 5.6)


@model
def r_kelp2(s):
    kelp(s, 5, 3.6)


@model
def r_seagrass(s):
    rnd = random.Random(8)
    cards = []
    for i in range(30):
        a, q = i * 2.4, math.sqrt((i + .5) / 30) * .42
        o = Vector((math.cos(a) * q, -.03, math.sin(a) * q))
        h = rnd.uniform(.45, .95)
        lean = Vector((math.cos(a * 1.7), 0, math.sin(a * 1.7))) * rnd.uniform(.05, .22)
        ribbon(cards, [o + Vector((0, h * t, 0)) + lean * t * t for t in (0, .3, .62, 1)], [.02, .022, .018, 0], 'r_grass2' if i % 3 == 0 else 'r_grass', rnd.uniform(0, PI))
    s._cards(cards, lambda p: Vector((p.x * .6, 1, p.z * .6)))


@model
def r_sargass(s):
    """Broad ruffled red weed."""
    rnd = random.Random(5)
    cards = []
    for i in range(14):
        a = i * 2.4
        h = rnd.uniform(.35, .6)
        out = Vector((math.cos(a), 0, math.sin(a)))
        line = [out * (.03 + .32 * h * t * t) + Vector((0, h * t - .02, 0)) + out.cross(Vector((0, 1, 0))) * .04 * math.sin(t * 9 + i) for t in (0, .25, .5, .75, 1)]
        ribbon(cards, line, [.02, .08, .11, .09, .02], 'r_soft', a + PI / 2)
    s._cards(cards, lambda p: Vector((p.x, .6, p.z)))


# ----------------------------------------------------------------- clams, stars, shells
def valve(s, up):
    """One half of a giant clam, hinged at the origin, opening towards +Z. Its rim runs in waves."""
    t = bmesh.new()
    n, m = 48, 9
    grid = []
    for j in range(m + 1):
        v = j / m
        row = []
        for i in range(n + 1):
            u = i / n * 2 - 1
            fold = math.cos(u * PI * 3.5)
            w = .62 * math.sin(PI * (.5 + .5 * u) * .92 + .04 * PI) ** .5
            reach = v * (.72 * (1 - .5 * u * u) + .045 * fold * v)
            deep = .3 * math.sin(PI * min(1, v * .93 + .05)) ** .7 * (1 - .55 * u * u) + .04 * fold * v
            row.append((u * w * (.35 + .65 * math.sin(PI * .5 * min(1, v * 1.6))), -deep if not up else deep, reach + .02))
        grid.append(row)
    for skin, (thick, surf) in enumerate(((0, 'r_shell'), (.035, 'r_nacre'))):
        q = bmesh.new()
        vs = [[q.verts.new((x, y + (thick if not up else -thick) * (1 if j < m else .2), z)) for x, y, z in row] for j, row in enumerate(grid)]
        for a, b in zip(vs, vs[1:]):
            for i in range(n):
                f = [a[i], a[i + 1], b[i + 1], b[i]]
                q.faces.new(f[::-1] if (skin == 0) == up else f)
        s._add(q, surf, (0, 0, 0), (0, 0, 0), 0)
    t.free()
    # The mantle: thick soft lips that follow the rim.
    k = 1 if up else -1
    rim = [Vector((x * .93, y * .8 - k * .028, z * .93)) for x, y, z in grid[m]][3:-3]
    s.limb([tuple(p) for p in rim], .05, .05, 'r_mantle', 8, 1, 0)
    # Spots along the lips.
    for p in rim[1::3]:
        s.ball((p.x * .97, p.y - k * .012, p.z + .035), .017, 'r_softtip', (1, 1, 1), 6)


@model
def r_clam(s):
    valve(s, False)
    s.lathe((0, -.33, .3), [(.42, -.06), (.36, .05), (.2, .12)], 'r_shell2', 14)
    s.ball((0, -.17, .32), .26, 'r_mantle', (1.25, .45, .9), 16)


@model
def r_clamtop(s):
    valve(s, True)


@model
def r_pearl(s):
    s.ball((0, 0, 0), .1, 'r_pearl', (1, 1, 1), 18)


@model
def r_star(s):
    t = bmesh.new()
    n = 40
    rows = [[t.verts.new((0, .055, 0))]]
    for q, y in ((.35, .052), (.7, .035), (1, 0)):
        rows.append([t.verts.new((math.cos(i / n * TAU) * r * q, y * (.5 + .5 * r / .2), math.sin(i / n * TAU) * r * q)) for i in range(n) for r in [.075 + .145 * (.5 + .5 * math.cos(i / n * TAU * 5)) ** 1.6]])
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            k = (i + 1) % n
            t.faces.new((a[0], b[k], b[i]) if len(a) == 1 else (a[i], a[k], b[k], b[i]))
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    s._add(t, 'r_coral', (0, 0, 0), (0, 0, 0), 0)
    for i in range(5):
        a = i / 5 * TAU
        for q in (.05, .1, .15):
            s.ball((math.cos(a) * q, .05 - q * .14, math.sin(a) * q), .012, 'r_tip', (1, .7, 1), 6)


@model
def r_urchin(s):
    s.ball((0, .06, 0), .085, 'r_fishdark', (1, .8, 1), 12)
    for i in range(64):
        y = 1 - 1.55 * (i + .5) / 64
        a = i * 2.4
        q = math.sqrt(max(0, 1 - y * y))
        d = Vector((math.cos(a) * q, y, math.sin(a) * q))
        s.cyl(tuple(Vector((0, .06, 0)) + d * .15), .006, .17, 'r_fishdark', 'y', 4, 0, .001, tuple(Vector((0, 1, 0)).rotation_difference(d).to_euler('XYZ')))


@model
def r_conch(s):
    t = [(.0, 0), (.03, .01), (.05, .03), (.045, .05), (.075, .07), (.068, .095), (.105, .12), (.1, .15), (.13, .18), (.12, .22), (.07, .29), (.02, .34), (0, .35)]
    s.lathe((0, .1, -.16), t, 'r_shell', 16, 0, (PI / 2, 0, 0))
    s.ball((.06, .09, .05), .06, 'pink', (.7, .8, 1.5), 10)


# ----------------------------------------------------------------- fish. They look along +Z.
def body(s, prof, flat, surf, low, seg=12):
    """prof: (z, half height, middle) from the nose to the root of the tail."""
    for part in (0, 1):
        t = bmesh.new()
        rows = []
        for z, r, y in prof:
            rows.append([t.verts.new((math.sin(a) * r * flat, y + math.cos(a) * r, z)) for a in (i / seg * TAU for i in range(seg))])
        for a, b in zip(rows, rows[1:]):
            for i in range(seg):
                belly = seg * .33 <= i + .5 <= seg * .67
                if belly == bool(part):
                    k = (i + 1) % seg
                    t.faces.new((a[i], a[k], b[k], b[i]))
        if not part:
            t.faces.new(rows[0][::-1])
            t.faces.new(rows[-1])
        bmesh.ops.delete(t, geom=[v for v in t.verts if not v.link_faces], context='VERTS')
        s._add(t, low if part else surf, (0, 0, 0), (0, 0, 0), 0)


def fin(s, pts, surf):
    """A thin fin in the plane of the fish; pts: (z, y)."""
    cards = []
    v = [Vector((0, y, z)) for z, y in pts]
    for x, turn in ((.003, 1), (-.003, -1)):
        cards.append(([p + Vector((x, 0, 0)) for p in v][::turn], surf))
    s._cards(cards, lambda p: Vector((1 if p.x > 0 else -1, 0, 0)))


def side_fins(s, z, y, x, l, surf):
    cards = []
    for k in (1, -1):
        pts = [Vector((k * x, y, z)), Vector((k * (x + l * .55), y - l * .32, z - l * .5)), Vector((k * (x + l * .3), y - l * .5, z - l * .85)), Vector((k * x, y - l * .22, z - l * .35))]
        cards += [(pts, surf), ([p.copy() for p in pts[::-1]], surf)]
    s._cards(cards, lambda p: Vector((p.x, .4, 0)))


def eyes(s, x, y, z, r):
    for k in (1, -1):
        s.ball((k * x, y, z), r, 'r_fishwhite', (.5, 1, 1), 8)
        s.ball((k * (x + r * .3), y, z + r * .1), r * .62, 'r_fisheye', (.5, 1, 1), 7)


def band(s, z, h, y, flat, w, surf):
    """A stripe that lies on the body."""
    t = bmesh.new()
    seg = 14
    rows = [[t.verts.new((math.sin(i / seg * TAU) * (h + .004) * flat * k, y + math.cos(i / seg * TAU) * (h + .003) * k, z + d)) for i in range(seg)] for d, k in ((-w, .98), (0, 1.01), (w, .98))]
    for a, b in zip(rows, rows[1:]):
        for i in range(seg):
            t.faces.new((a[i], b[i], b[(i + 1) % seg], a[(i + 1) % seg]))
    s._add(t, surf, (0, 0, 0), (0, 0, 0), 0)


@model
def r_fish1(s):
    """Small and round, for big schools."""
    body(s, [(.13, .008, 0), (.115, .025, 0), (.07, .046, .002), (.01, .055, .003), (-.05, .042, 0), (-.095, .02, 0), (-.115, .014, 0)], .5, 'r_fish', 'r_fishlow', 10)
    fin(s, [(-.105, .01), (-.165, .055), (-.15, .0), (-.165, -.055), (-.105, -.01)], 'r_fish')
    fin(s, [(.05, .045), (.0, .085), (-.06, .06), (-.05, .038)], 'r_fish')
    fin(s, [(-.06, -.036), (-.07, -.062), (.0, -.075), (.005, -.05)], 'r_fish')
    side_fins(s, .045, -.008, .022, .055, 'r_fishlow')
    eyes(s, .0165, .012, .09, .011)


@model
def r_clown(s):
    body(s, [(.15, .012, 0), (.13, .04, 0), (.08, .07, .002), (.01, .08, .004), (-.06, .06, .002), (-.11, .032, 0), (-.135, .026, 0)], .52, 'r_fish', 'r_fish', 12)
    for z, h, w in ((.085, .068, .014), (.0, .08, .017), (-.1, .038, .011)):
        band(s, z, h, .003, .52, w * 1.6, 'r_fishdark')
        band(s, z, h + .002, .003, .52, w, 'r_fishwhite')
    fin(s, [(-.125, .02), (-.18, .05), (-.205, 0), (-.18, -.05), (-.125, -.02)], 'r_fish')
    fin(s, [(.06, .07), (.02, .115), (-.02, .09), (-.05, .11), (-.09, .05)], 'r_fish')
    fin(s, [(-.09, -.04), (-.07, -.09), (-.02, -.1), (.0, -.07)], 'r_fish')
    side_fins(s, .055, -.01, .035, .08, 'r_fish')
    eyes(s, .0285, .018, .112, .014)


@model
def r_angel(s):
    """Tall and flat with long fins."""
    body(s, [(.15, .012, -.01), (.12, .05, 0), (.06, .115, .008), (-.02, .13, .01), (-.09, .08, .005), (-.125, .03, 0)], .26, 'r_fish', 'r_fish', 12)
    for z, h in ((.085, .092), (-.02, .13)):
        band(s, z, h, .008, .26, .013, 'r_fishdark')
    fin(s, [(.04, .12), (-.06, .2), (-.19, .29), (-.13, .12), (-.1, .07)], 'r_fish')
    fin(s, [(-.1, -.06), (-.13, -.1), (-.18, -.27), (-.05, -.18), (.03, -.11)], 'r_fish')
    fin(s, [(-.115, .025), (-.185, .06), (-.175, 0), (-.185, -.06), (-.115, -.025)], 'r_fishlow')
    side_fins(s, .05, -.01, .03, .07, 'r_fishlow')
    eyes(s, .0165, .02, .112, .014)


@model
def r_tuna(s):
    """Long and fast; swims off the reef."""
    body(s, [(.42, .012, 0), (.38, .045, 0), (.26, .1, .004), (.08, .13, .006), (-.12, .105, .004), (-.28, .055, 0), (-.38, .02, 0), (-.42, .016, 0)], .62, 'r_fish', 'r_fishlow', 14)
    fin(s, [(-.4, .012), (-.52, .15), (-.47, 0), (-.52, -.15), (-.4, -.012)], 'r_fish')
    fin(s, [(.14, .12), (.04, .22), (.02, .13)], 'r_fish')
    fin(s, [(-.04, .115), (-.13, .19), (-.13, .1)], 'r_fish')
    fin(s, [(-.13, -.09), (-.13, -.18), (-.04, -.105)], 'r_fish')
    side_fins(s, .2, -.01, .07, .16, 'r_fish')
    eyes(s, .043, .02, .33, .018)


@model
def r_koi(s):
    """A carp lantern come alive: paper body with ribs and a flame inside."""
    n = 11
    prof = []
    for i in range(n + 1):
        u = i / n
        r = .17 * math.sin(PI * (.08 + .86 * u ** .8)) ** .75
        prof.append((.42 - .84 * u, r, .01 * math.sin(u * PI)))
    seg = 16
    t = bmesh.new()
    rows = []
    for k in range(len(prof) * 2 - 1):
        a = prof[k // 2]
        b = prof[min(len(prof) - 1, (k + 1) // 2)]
        z, r, y = [(p + q) / 2 for p, q in zip(a, b)]
        r *= .94 if k % 2 else 1
        rows.append([t.verts.new((math.sin(i / seg * TAU) * r * .74, y + math.cos(i / seg * TAU) * r, z)) for i in range(seg)])
    for a, b in zip(rows, rows[1:]):
        for i in range(seg):
            t.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    t.faces.new(rows[0][::-1])
    t.faces.new(rows[-1])
    s._add(t, 'r_bell', (0, 0, 0), (0, 0, 0), 0)
    for pts in ([(-.38, .03), (-.62, .2), (-.56, .02), (-.64, -.18), (-.38, -.03)], [(.12, .16), (.0, .27), (-.14, .23), (-.12, .14)], [(-.1, -.13), (-.18, -.24), (.02, -.16)]):
        fin(s, pts, 'r_belldim')
    side_fins(s, .18, -.05, .1, .2, 'r_belldim')
    eyes(s, .088, .04, .31, .034)
    for k in (1, -1):
        s.limb([(k * .03, -.05, .4), (k * .07, -.09, .46), (k * .06, -.14, .47)], .007, .003, 'gold', 5, 3, 0)


@model
def r_jelly(s):
    """A paper bell with folds and a warm light inside; the game makes it beat."""
    prof = [(.0, .3)] + [(.36 * math.sin(a), .3 * math.cos(a)) for a in (.25, .5, .75, 1.0, 1.25, 1.5)] + [(.37, -.03), (.345, -.075)]
    s.lathe((0, 0, 0), prof[::-1], 'r_bell', 32, .035)
    s.lathe((0, 0, 0), [(.33, -.07), (.3, .02), (.2, .14), (0, .19)], 'r_belldim', 20)
    for i in range(16):
        a = i / 16 * TAU
        s.ball((math.cos(a) * .355, -.08, math.sin(a) * .355), .022, 'r_softtip', (1, 1, 1), 6)
    # Fine veins from the rim, and the flower of four petals that moon jellyfish carry on top.
    on = lambda a, b, out=.002: ((.36 + out) * math.sin(b) * math.cos(a), (.3 + out) * math.cos(b), (.36 + out) * math.sin(b) * math.sin(a))
    for i in range(16):
        a = (i + .5) / 16 * TAU
        s.limb([on(a, 1.5), on(a, 1.2), on(a, .95 if i % 2 else 1.08)], .0075, .003, 'r_softtip', 4, 3, 0)
    for i in range(4):
        a = i / 4 * TAU
        s.limb([on(a - .5, .3), on(a - .52, .5), on(a - .22, .7), on(a + .22, .7), on(a + .52, .5), on(a + .5, .3)], .011, .011, 'r_softtip', 5, 3, 0)


@model
def r_jellyarms(s):
    rnd = random.Random(7)
    cards = []
    for i in range(12):
        a = i / 12 * TAU
        o = Vector((math.cos(a) * .3, 0, math.sin(a) * .3))
        l = rnd.uniform(.75, 1.15)
        ribbon(cards, [o * (1 - .25 * t) - Vector((0, l * t, 0)) + Vector((math.sin(t * 7 + i), 0, math.cos(t * 6 + i))) * .035 * t for t in (0, .25, .5, .75, 1)], [.011, .01, .008, .006, 0], 'r_softtip', a)
    for i in range(5):
        a = i / 5 * TAU + .3
        o = Vector((math.cos(a) * .08, .08, math.sin(a) * .08))
        ribbon(cards, [o - Vector((0, .7 * t, 0)) + Vector((math.sin(t * 9 + i), 0, math.cos(t * 8 + i))) * .05 * t for t in (0, .2, .4, .6, .8, 1)], [.03, .055, .05, .045, .03, 0], 'r_soft', a)
    s._cards(cards, lambda p: Vector((p.x, .3, p.z)))


@model
def t_skylamp(s):
    """A sky lantern: a paper bag full of warm air over a small flame, with a bell under it."""
    prof = [(.27, -.42), (.31, -.2), (.37, .1), (.4, .3), (.36, .47), (.24, .58), (.1, .63), (0, .64)]
    s.lathe((0, 0, 0), prof, 'paper', 24, .02)
    s.torus((0, -.42, 0), .275, .018, 'bamboo', 'y', 24, 6)
    # Bamboo ribs that show through the paper, and a gold band with eight beans on it.
    for i in range(8):
        a = i / 8 * TAU
        s.limb([(math.cos(a) * r * 1.005, y, math.sin(a) * r * 1.005) for r, y in prof[:-1]], .007, .005, 'bamboo', 4, 2, 0)
        a += TAU / 16
        s.ball((math.cos(a) * .37, .08, math.sin(a) * .37), .034, 'gold', (1, 1.35, 1), 8)
    s.torus((0, -.06, 0), .345, .009, 'gold', 'y', 24, 5)
    s.torus((0, .22, 0), .392, .009, 'gold', 'y', 24, 5)
    for a in (0, PI / 2):
        x, z = math.cos(a) * .27, math.sin(a) * .27
        s.rod((-x, -.42, -z), (x, -.42, z), .008, 'bamboo', 5)
    s.ball((0, -.36, 0), .07, 'glow', (1, 1.5, 1), 10)
    s.rod((0, -.43, 0), (0, -.62, 0), .007, 'red', 5)
    s.lathe((0, -.78, 0), [(.115, 0), (.1, .02), (.075, .09), (.05, .15), (0, .17)], 'brass', 16)
    s.ball((0, -.79, 0), .03, 'brass', seg=8)
    s.lathe((0, -1.12, 0), [(0, 0), (.04, .005), (.033, .13), (.018, .22), (0, .23)], 'red', 8, .2)


@model
def r_turtle(s):
    """Shell, belly and head; the flippers are apart."""
    t = bmesh.new()
    bmesh.ops.create_uvsphere(t, u_segments=26, v_segments=16, radius=1)
    t.transform(__import__('mathutils').Euler((-PI / 2, 0, 0)).to_matrix().to_4x4())
    for v in t.verts:
        x, y, z = v.co
        wide = .42 * (1 - .16 * z)
        v.co = Vector((x * wide, (y * .2 if y > 0 else y * .1), z * .54))
    s._add(t, 'r_scute', (0, 0, 0), (0, 0, 0), 0)
    # Plates of the shell.
    for z, w in ((.32, .1), (.13, .13), (-.08, .13), (-.28, .1)):
        s.ball((0, .2 * math.sqrt(max(.05, 1 - (z / .54) ** 2)) - .02, z), .1, 'r_scute2', (w / .1, .4, 1.0), 6)
    for k in (1, -1):
        for z, x in ((.2, .24), (0, .28), (-.2, .23)):
            y = .2 * math.sqrt(max(.05, 1 - (z / .54) ** 2 - (x / .43) ** 2))
            s.ball((k * x, y - .015, z), .1, 'r_scute2', (.85, .4, .95), 6, (0, 0, -k * .5))
    s.torus((0, 0, 0), .5, .03, 'r_skin2', 'y', 28, 6)
    s.ball((0, .02, .6), .11, 'r_skin', (.9, .85, 1.35), 16)
    s.ball((0, 0, .5), .09, 'r_skin2', (1, .8, 1.3), 12)
    for k in (1, -1):
        s.ball((k * .075, .055, .67), .022, 'eye', (.7, 1, 1), 8)
        s.ball((k * .26, -.02, -.5), .1, 'r_skin', (.7, .22, 1.35), 12, (0, -k * .5, 0))
    s.ball((0, -.01, -.57), .045, 'r_skin', (.6, .5, 1.6), 8)


@model
def r_flipper(s):
    """Hinged at the origin, reaching out along +X."""
    s.ball((.3, 0, -.06), .3, 'r_skin', (1.05, .1, .36), 16, (0, .32, 0))
    for i in range(5):
        s.ball((.16 + i * .085, .028, -.02 - i * .03), .035, 'r_skin2', (1, .3, .9), 6)


# ----------------------------------------------------------------- vents
@model
def r_chimney(s):
    """A chimney of ore where hot water comes out of the ground."""
    rnd = random.Random(11)
    for i, (x, z, h, r) in enumerate(((0, 0, 1.5, .27), (.42, .16, .95, .2), (-.3, .34, .7, .17), (.1, -.42, .55, .16))):
        prof = [(r * 1.5, -.1)] + [(r * (1.25 - .45 * u + .11 * math.sin(u * 21 + i) + rnd.uniform(-.03, .03)), h * u) for u in (.08, .2, .32, .45, .58, .7, .82, .92)] + [(r * .82, h), (r * .55, h + .01), (r * .4, h - .14), (0, h - .2)]
        s.lathe((x, 0, z), prof, 'r_vent', 12, .05)
        s.torus((x, h, z), r * .68, .035, 'r_vent2', 'y', 16, 6)
        s.cyl((x, h - .12, z), r * .42, .02, 'x_lava', 'y', 12, 0)
    for i in range(12):
        a = i * 2.4
        q = rnd.uniform(.45, .85)
        s.rock((math.cos(a) * q, .0, math.sin(a) * q), rnd.uniform(.09, .2), 'r_vent' if i % 3 else 'r_vent2', i, .7, 1)


# ----------------------------------------------------------------- from afar
def thin(s, ratio):
    """Leaves out all that nobody sees from fifteen metres away."""
    me = bpy.data.meshes.new('thin')
    s.bm.to_mesh(me)
    s.bm.free()
    ob = bpy.data.objects.new('thin', me)
    bpy.context.collection.objects.link(ob)
    mod = ob.modifiers.new('thin', 'DECIMATE')
    mod.ratio = ratio
    out = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    s.bm = bmesh.new()
    s.bm.from_mesh(out)
    s.layer = s.bm.faces.layers.int['surf']
    s.axis = s.bm.faces.layers.int['axis']
    s.tones = s.bm.faces.layers.float_vector['tone']
    s.nrm = s.bm.verts.layers.float_vector['nrm']
    bpy.data.objects.remove(ob)
    for m in (me, out):
        bpy.data.meshes.remove(m)


def light(fn, ratio):
    def make(s):
        fn(s)
        thin(s, ratio)
    return make


for n, ratio in {'r_staghorn': .11, 'r_finger': .16, 'r_table': .13, 'r_anemone': .12, 'r_brain': .13, 'r_sponge': .2, 'r_rock': .09, 'r_chimney': .2, 'r_urchin': .3, 'r_star': .3, 'r_conch': .3}.items():
    REEF[n + '2'] = light(REEF[n], ratio)
