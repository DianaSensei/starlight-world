"""What works by the wind and what goes up for Phố Đậu: a sail like the wing of a bat, a rudder with holes as the old junks have it,
a balloon of helium with the face of a bean, and one of hydrogen in its net. Cloth, blade and bags are pieces of their own, which the
game turns and lets swing: see REST in fittings.py and MOVES in apps/web/src/view/works.ts."""
import math

from mathutils import Vector

from fittings import TAU, around, band, bolt, feet, gauge, hose, label, on, rivet, spaced
from kit import SURF
from rigging import across

PI = math.pi
ALOFT = {}
SURF.update({
    # Cloth of the bags in the colour of whoever built them and in cream, its hems, and what is printed on it.
    'a_silk': ('ffffff', .86, 0, .05, 1), 'a_silk2': ('b8adb2', .86, 0, .04, 1), 'a_cream': ('f8ebd0', .86, 0, .05, 0), 'a_hem': ('c79f6a', .86, 0, .03, 0), 'a_red': ('cf372d', .86, 0, .04, 0),
    'a_ink': ('38231f', .86, 0, 0, 0), 'a_white': ('fffdf7', .86, 0, .08, 0), 'a_blush': ('f7938f', .86, 0, .05, 0), 'a_mouth': ('9c3035', .86, 0, 0, 0), 'a_tongue': ('fb8a86', .86, 0, 0, 0),
    'a_yellow': ('ffc021', .86, 0, .05, 0), 'a_leaf': ('6fb84c', .86, 0, .04, 0), 'a_leaf2': ('93d162', .86, 0, .04, 0),
    # Sailcloth of three bolts that were not dyed on the same day.
    'a_sail': ('ffffff', .9, 0, .03, 1), 'a_sail2': ('f0e9e2', .9, 0, .03, 1), 'a_sail3': ('e3dad1', .9, 0, .03, 1), 'm_brown': ('7d4a2a', .42, 0, 0, 0),
})


def model(fn):
    ALOFT[fn.__name__.replace('__', '.')] = fn
    return fn


# ------------------------------------------------------------------ cloth
class Skin:
    """Curved cloth made of flat pieces, and whatever is printed on it. spot(t, u) gives a place on it and the way it looks there.
    ts, us: where its corners lie. A number that stands there twice is a fold: spot is asked with a little less and a little more."""

    def __init__(self, spot, ts, us):
        near = lambda q, i: q[i] - 1e-6 if i + 1 < len(q) and q[i + 1] == q[i] else q[i] + 1e-6 if i and q[i - 1] == q[i] else q[i]  # noqa: E731
        self.ts, self.us = ts, us
        self.net = [[spot(near(ts, j), near(us, i)) for i in range(len(us))] for j in range(len(ts))]

    def cells(self):
        """Rows and columns that are more than a fold."""
        return [j for j in range(len(self.ts) - 1) if self.ts[j] < self.ts[j + 1]], [i for i in range(len(self.us) - 1) if self.us[i] < self.us[i + 1]]

    def lay(self, s, pieces, sides, lift):
        """pieces: (corners with their ways, surface), anticlockwise for whoever stands on the side the skin looks to.
        Corners that lie and look alike become one, so that light and shadow run over the cloth without steps."""
        seen = {}
        for side in sides:
            for corners, surf in pieces:
                vs = []
                # Seen from behind they go the other way round, but begin with the same one: pieces and prints are cut along one line.
                for p, n in corners if side > 0 else (corners[0], *corners[:0:-1]):
                    at, way = p + n * lift * side, n * side
                    same = seen.setdefault(tuple(round(c, 4) for c in at), [])
                    v = next((v for v, w in same if w.dot(way) > .97), None)
                    if v is None:
                        v = s.bm.verts.new(at)
                        v[s.nrm] = way
                        same.append((v, way))
                    if v not in vs:
                        vs.append(v)
                for i in range(1, len(vs) - 1):
                    if not s.bm.faces.get((vs[0], vs[i], vs[i + 1])):
                        s.bm.faces.new((vs[0], vs[i], vs[i + 1]))[s.layer] = s.keys.index(surf)

    def draw(self, s, surf_of, sides=(1,), lift=0):
        """The cloth itself; surf_of(t, u) tells its colour in the middle of a piece."""
        rows, cols = self.cells()
        n = self.net
        self.lay(s, [((n[j][i], n[j][i + 1], n[j + 1][i + 1], n[j + 1][i]), surf_of((self.ts[j] + self.ts[j + 1]) / 2, (self.us[i] + self.us[i + 1]) / 2)) for j in rows for i in cols], sides, lift)

    def stamp(self, s, outline, surf, flat, sides=(1,), lift=.004):
        """A print: it lies flat on the triangles of the cloth, whatever their size. outline: places on a sheet of paper, anticlockwise.
        flat(place, t, u): where a place of the cloth lies on that sheet."""
        rows, cols = self.cells()
        lo, hi = [min(q[k] for q in outline) for k in (0, 1)], [max(q[k] for q in outline) for k in (0, 1)]
        pieces = []
        for j in rows:
            for i in cols:
                four = [(self.net[a][b], Vector(flat(self.net[a][b][0], self.ts[a], self.us[b]))) for a, b in ((j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i))]
                if any(max(q[k] for _, q in four) < lo[k] or min(q[k] for _, q in four) > hi[k] for k in (0, 1)):
                    continue
                for three in ((four[0], four[1], four[2]), (four[0], four[2], four[3])):
                    (a, b, c) = (q for _, q in three)
                    whole = (b - a).cross(c - a)
                    if whole < 1e-9:
                        continue
                    part = cut(outline, (a, b, c))
                    if len(part) < 3:
                        continue
                    spots = []
                    for q in part:
                        w = ((b - q).cross(c - q) / whole, (c - q).cross(a - q) / whole, (a - q).cross(b - q) / whole)
                        spots.append(tuple(sum((g[m] * k for (g, _), k in zip(three, w)), Vector((0, 0, 0))) for m in (0, 1)))
                    pieces.append(([(p, n.normalized()) for p, n in spots], surf))
        self.lay(s, pieces, sides, lift)


def cut(outline, frame):
    """What of an outline lies inside a frame without dents. Both go anticlockwise."""
    out = [Vector(q) for q in outline]
    for a, b in zip(frame, (*frame[1:], frame[0])):
        side = [(b - a).cross(q - a) for q in out]
        kept = []
        for i, q in enumerate(out):
            p, d, e = out[i - 1], side[i - 1], side[i]
            if (d < 0) != (e < 0):
                kept.append(p.lerp(q, d / (d - e)))
            if e >= 0:
                kept.append(q)
        out = [q for i, q in enumerate(kept) if (q - kept[i - 1]).length > 1e-5]
        if len(out) < 3:
            return []
    return out


def oval(x, y, w, h, n=28):
    return [(x + math.cos(a) * w, y + math.sin(a) * h) for a in around(n)]


def face(put, k, far=False, chin=0):
    """The face of a bean, `k` metres from its middle to its side; its mouth lies lower by `chin`. put(outline, surface, layer) prints on whatever it is drawn on."""
    at = lambda line: [(x * k, y * k) for x, y in line]  # noqa: E731
    n = 12 if far else 28
    for x in (-1, 1):
        put(at(oval(x * .4, .1, .135, .205, n)), 'a_ink', 2)
        put(at(oval(x * .66, -.2, .135, .08, n)), 'a_blush', 2)
        put(at(oval(x * .4 - .045, .185, .056, .07, n // 2)), 'a_white', 3)
        if not far:
            put(at(oval(x * .4 + .05, .02, .026, .032, 10)), 'a_white', 3)
    grin = [Vector((math.cos(a) * .165, -.13 - chin + math.sin(a) * .185)) for a in [-PI * i / (n // 2) for i in range(n // 2 + 1)][::-1]]
    put(at(grin), 'a_mouth', 2)
    if not far:
        put(at(cut(oval(0, -.31 - chin, .105, .085, 18), grin)), 'a_tongue', 3)


def cord(s, line, w, surf):
    """A cord that lies on a skin. line: places, each with the way the skin looks there."""
    polys = []
    for (p, n), (q, m) in zip(line, line[1:]):
        a, b = (q - p).cross(n).normalized() * w, (q - p).cross(m).normalized() * w
        up, on_ = p + n * w * 1.3, q + m * w * 1.3
        polys += [[p + a, q + b, on_, up], [q - b, p - a, up, on_]]
    s.faces(polys, surf)


def loop(s, pts, r, surf, seg=5):
    """A tied rope: a ring through these points."""
    n = len(pts)
    p = [Vector(q) for q in pts]
    mid = sum(p, Vector()) / n
    rows = []
    for i in range(n + 1):
        q, d = p[i % n], (p[(i + 1) % n] - p[i % n - 1]).normalized()
        out = (q - mid)
        out = (out - d * out.dot(d)).normalized()
        up = d.cross(out)
        rows.append([q + (out * math.cos(a) + up * math.sin(a)) * r for a in around(seg)])
    s.loft(rows, surf, (False, False))


# ------------------------------------------------------------------- sail
PANELS = 6
# How far in front of the mast the battens lie, and how high the yard hangs above the boom where it crosses the mast.
AHEAD = .078
SLING = 2.15
# Where the ropes run through the ring at the head of the mast.
HEAD, WIDE, ROPE = 3.12, .088, .068


def batten(k):
    """Ends of a batten: a fan that opens from the luff, steeper towards the yard."""
    t = k / PANELS
    a = math.radians(-4 + 54 * t ** 1.25)
    l = 1.72 + .42 * math.sin(PI * (.12 + .7 * t))
    x, y = -.56 + .2 * t, 1.72 * t
    return Vector((x, y, 0)), Vector((x + l * math.cos(a), y + l * math.sin(a), 0))


def belly(u, t):
    """How deep the wind has blown it, before the mast."""
    deep = lambda q: .2 * max(0, math.sin(PI * min(1, q * 1.04))) ** .8 * (.65 + .35 * math.sin(PI * (.15 + .7 * t)))  # noqa: E731
    a, b = batten(t * PANELS)
    return deep(u) - deep(-a.x / (b.x - a.x)) + AHEAD


def rod_at(k, u):
    a, b = batten(k)
    p = a.lerp(b, u)
    p.z = belly(min(1, max(0, u)), k / PANELS)
    return p


def find(x, y):
    """The place on the sail that lies at x, y as one looks at it, and the way it looks there."""
    off = lambda q: (cloth(*q)[0].x - x) ** 2 + (cloth(*q)[0].y - y) ** 2  # noqa: E731
    best = min(((t / 8, u / 24) for t in range(PANELS * 8) for u in range(25)), key=off)
    k = .06
    while k > 1e-4:
        near = min(((min(PANELS - 1e-3, max(0, best[0] + i * k * 2)), min(1, max(0, best[1] + j * k))) for i in (-1, 0, 1) for j in (-1, 0, 1)), key=off)
        best, k = near, k / 2 if near == best else k
    return cloth(*best)


def cloth(t, u):
    """A place on the sail, `t` panels above the boom, `u` from its mast to its free edge, and the way it looks there."""
    def place(t, u):
        k = min(PANELS - 1, max(0, math.floor(t)))
        v = t - k
        p = rod_at(k, u).lerp(rod_at(k + 1, u), v)
        # The free edge is cut in scallops, and each panel fills on its own between two battens.
        p.x -= .15 * math.sin(PI * v) * max(0, u) ** 5
        p.z += .055 * math.sin(PI * v) * max(0, math.sin(PI * min(1, max(0, u)))) ** .6
        return p
    k = min(PANELS - 1, max(0, math.floor(t)))
    e = 1e-3
    t0, t1 = max(k, t - e), min(k + 1 - 1e-7, t + e)
    u0, u1 = max(0, u - e), min(1, u + e)
    return place(t, u), (place(t, u1) - place(t, u0)).cross(place(t1, u) - place(t0, u)).normalized()


@model
def sail(s):
    feet(s, .47)
    # The step: a cast shoe with four ribs, in which wedges hold the mast.
    s.lathe((0, 0, 0), [(.132, -.224), (.132, -.206), (.1, -.186), (.088, -.1), (.084, .01), (.095, .02), (.095, .05), (.072, .056)], 'm_cast', 26)
    for a in around(4, PI / 4):
        with s.place((0, 0, 0), (0, a, 0)):
            s.prism([(.07, -.224), (.19, -.224), (.19, -.204), (.1, -.03), (.07, -.03)], -.011, .011, 'm_cast', .003)
    s.torus((0, .035, 0), .096, .011, 'm_enamel', 'y', 26, 6)
    for a in around(6, .3):
        s.box((math.cos(a) * .067, .066, math.sin(a) * .067), (.026, .05, .034), 'wood2', .004, (0, -a, 0), .8)
    # A pole that is thinner towards its head, with an iron hoop wherever it could split.
    s.lathe((0, 0, 0), [(.055, .02), (.0555, .8), (.051, 1.9), (.042, 3.2)], 'wood', 16)
    for y, r in ((.17, .055), (.5, .0554), (2.98, .0436)):
        band(s, (0, y, 0), 'y', r, .034, 'm_cast2', 16, y < .3)
    # Its head: a cap with a ring for the ropes, and the staff of the pennant with a gilt knob.
    s.lathe((0, 0, 0), [(.044, 3.17), (.05, 3.18), (.05, 3.215), (.03, 3.245), (0, 3.25)], 'm_enamel', 16)
    s.torus((0, HEAD, 0), WIDE, .0105, 'm_zinc', 'y', 22, 6)
    for a in around(4, PI / 4):
        s.rod((math.cos(a) * .04, HEAD - .03, math.sin(a) * .04), (math.cos(a) * WIDE, HEAD - .002, math.sin(a) * WIDE), .0075, 'm_zinc', 6)
    s.rod((0, 3.24, 0), (0, 3.52, 0), .009, 'm_zinc', 7)
    s.lathe((0, 0, 0), [(.009, 3.51), (.024, 3.525), (.027, 3.545), (.018, 3.565), (.008, 3.6), (0, 3.605)], 'brass', 12)


@model
def sail__gear(s):
    """What the sail is hauled up with, on the side of the driver: the rope down the mast, its cleat and what is left of it in a coil."""
    s.limb([(0, HEAD + .012, -ROPE + .012), (0, HEAD, -ROPE), (0, HEAD - .2, -.105), (0, 1.4, -.108), (0, .5, -.104), (0, .34, -.084)], .0085, .0085, 'rope', 6, 3, 0)
    s.box((0, .3, -.058), (.036, .13, .02), 'm_cast2', .004)
    s.limb([(-.012, .37, -.068), (0, .345, -.084), (0, .3, -.088), (0, .255, -.084), (.012, .23, -.068)], .013, .009, 'm_zinc', 8, 4, 0)
    for i in range(4):
        s.torus((0, .3 + (i - 1.5) * .017, -.084), .021, .0075, 'rope', 'y', 12, 5, 1, (.25 if i % 2 else -.25, 0, .3 if i % 2 else -.3))
    # The coil hangs from the cleat.
    for i, (r, x, z) in enumerate(((.082, 0, -.094), (.076, .006, -.108), (.085, -.005, -.12), (.079, .002, -.133))):
        s.torus((x, .245 - r, z), r, .0082, 'rope', 'z', 20, 5, 1, (0, 0, i))
    s.torus((0, .235, -.112), .024, .0075, 'rope', 'x', 12, 5)


@model
def sail__lift(s):
    """The rope that carries the yard: one metre of it hangs from the ring."""
    s.rod((0, 0, ROPE), (0, -1, ROPE), .0085, 'rope', 6)


@model
def sail__cloth(s):
    far = s.speck > 0
    edge, hem = .028, .075
    cols = [0, edge, .2, .4, .6, .8, 1 - edge, 1] if far else [0, edge] + [.1 * i for i in range(1, 10)] + [1 - edge, 1]
    steps = [0, .5, 1] if far else [0, hem, .3, .5, .7, 1 - hem, 1]
    sheet = Skin(cloth, [k + v for k in range(PANELS) for v in steps], cols)

    def tone(t, u):
        v = t % 1
        if u < edge or u > 1 - edge or (not far and (v < hem or v > 1 - hem)):
            return 'sailseam'
        return ('a_sail', 'a_sail2', 'a_sail', 'a_sail3')[(int(u * 5) * 7 + int(t) * 3 + int(u * 5) * int(t)) % 4]
    sheet.draw(s, tone, (1, -1), .004)
    # A smiling badge on both sides, sewn on with a hem. Its head is tilted, so that a batten runs between eyes and mouth.
    x0, y0, r = .6, 1.785, .47
    c, d = math.cos(.47), math.sin(.47)
    put = lambda line, surf, layer, c=c, d=d: sheet.stamp(s, line, surf, lambda p, t, u: ((p.x - x0) * c + (p.y - y0) * d, (p.y - y0) * c - (p.x - x0) * d), (1, -1), .004 + layer * .0022)  # noqa: E731
    put(oval(0, 0, r, r, 18 if far else 44), 'a_hem', .7)
    put(oval(0, 0, r - .035, r - .035, 18 if far else 44), 'a_cream', 1.4)
    face(put, r - .03, far, .1)
    # Two patches: this one has been out in worse weather.
    if not far:
        for a, b, w, h, surf in ((1.04, .6, .13, .1, 'check1'), (-.2, 1.15, .085, .1, 'a_hem')):
            put([(a - x0 + (i_ * w - j_ * .2 * h), b - y0 + (j_ * h + i_ * .2 * w)) for i_, j_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))], surf, 1, 1, 0)
            tacks = []
            for i in range(20):
                e, side = (i % 5 + .5) / 2.5 - 1, i // 5
                dx, dy = ((e * w, h), (w, -e * h), (-e * w, -h), (-w, e * h))[side]
                p, n = find(a + (dx - dy * .2) * .96, b + (dy + dx * .2) * .96)
                # Stitches lie across the edge.
                go = Vector((.2, -1, 0) if side % 2 == 0 else (1, .2, 0))
                go = (go - n * go.dot(n)).normalized()
                e1, e2 = go * .015, n.cross(go) * .0036
                tacks.append(([(p + e1 * i_ + e2 * j_, n) for i_, j_ in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 'linen'))
            sheet.lay(s, tacks, (1, -1), .0085)
        # The strips of cloth are sewn together with a flat seam.
        for u in (.2, .4, .6, .8):
            for k in range(PANELS):
                quads = []
                for v0, v1 in zip(steps, steps[1:]):
                    quads.append(([cloth(k + min(v, 1 - 1e-6), u + w) for v, w in ((v0, -.004), (v0, .004), (v1, .004), (v1, -.004))], 'sailseam'))
                sheet.lay(s, quads, (1, -1), .0055)
    # A rope is sewn all around the cloth.
    rim = lambda u: [cloth(k + v, u)[0] for k in range(PANELS) for v in ((0, .5) if far else (0, .25, .5, .75))] + [rod_at(PANELS, u)]  # noqa: E731
    for u in (0, 1):
        s.limb(rim(u), .0095, .0095, 'rope', 5, 1, 0)
    for k in range(PANELS + 1):
        spar = k in (0, PANELS)
        a, b = batten(k)
        n = 6
        pts = [rod_at(k, u / n) for u in range(n + 1)]
        pts[0] -= (b - a).normalized() * .05
        pts[-1] += (b - a).normalized() * .075
        if spar:
            s.limb([p + Vector((0, 0, .004)) for p in pts], .031, .025, 'wood', 10, 2, 0)
            for p, q, r in ((pts[0], pts[1], .034), (pts[-1], pts[-2], .028)):
                d = (q - p).normalized()
                s.rod(p - d * .006, p + d * .05, r, 'm_enamel', 10)
        else:
            # Two canes, one on each side, tied together through the cloth.
            for z in (.0205, -.0205):
                s.limb([p + Vector((0, 0, z)) for p in pts], .0155, .013, 'bamboo', 6, 2 if not far else 1, 0)
                if not far:
                    for u in (.09, .27, .45, .63, .81, .96):
                        p, d = rod_at(k, u) + Vector((0, 0, z)), (b - a).normalized()
                        s.rod(p - d * .006, p + d * .006, .0185, 'bamboo2', 6)
            if not far:
                for u in (.0, .18, .36, .54, .72, .9, 1.02):
                    p, d = rod_at(k, min(1, u)) + (b - a) * max(0, u - 1), (b - a).normalized()
                    side = Vector((-d.y, d.x, 0))
                    loop(s, [p + d * .009 * math.sin(e) + side * math.cos(e) * .0215 + Vector((0, 0, math.sin(e) * .0385)) for e in around(8, .3)], .0075, 'cord', 3)
        # Parrel: the rope that holds it to the mast, with beads that let it slide.
        u = -a.x / (b.x - a.x)
        y = a.y + (b.y - a.y) * u
        ring = [(math.sin(e) * .076, y + .012 * math.cos(e), .022 - math.cos(e) * (.097 if math.cos(e) > 0 else .098)) for e in around(8 if far else 14)]
        loop(s, ring, .008, 'rope', 3 if far else 5)
        if not far:
            for e in (-1.1, -.55, 0, .55, 1.1):
                at = Vector((math.sin(e) * .076, y + .012 * math.cos(e), .022 - math.cos(e) * .097))
                with s.place(at, (0, -e, 0)):
                    s.lathe((0, 0, 0), [(.009, -.016), (.0165, -.006), (.0165, .006), (.009, .016)], 'wood2', 7, 0, (0, 0, PI / 2))
    # Lashing of the yard, from which everything hangs.
    top = rod_at(PANELS, .29)
    for i in range(3):
        loop(s, [(math.cos(e) * .012 + (i - 1) * .017, SLING + .01 + math.cos(e) * .046, top.z + math.sin(e) * .044) for e in around(9)], .0078, 'rope', 5)
    # Sheets: every batten is held by a line of its own, and all of them meet in one block at the boom.
    end = batten(0)[1] + Vector((.36, .34, 0))
    for k in range(1, PANELS - 1):
        s.rod(rod_at(k, 1.02), end + Vector((0, (k - 2.5) * .02, belly(1, 0))), .0052, 'rope', 5)
    for x in (-.05, .02):
        s.rod(end + Vector((0, 0, belly(1, 0))), rod_at(0, 1.02) + Vector((x, .02, 0)), .0062, 'rope', 5)
    with s.place(end + Vector((0, 0, belly(1, 0))), (0, 0, -.35)):
        s.prism([(-.022, -.06), (.022, -.06), (.03, 0), (.022, .06), (-.022, .06), (-.03, 0)], -.016, .016, 'wood2', .006)


@model
def sail__tell(s):
    """Pennant at the masthead: it streams along +x."""
    cards = []
    n = 4 if s.speck else 10
    for i in range(n):
        a, b = i / n, (i + 1) / n
        for z, turn in ((.003, 1), (-.003, -1)):
            h = lambda u: .1 * (1 - u) + .004  # noqa: E731
            pts = [Vector((a * .75, -h(a), z)), Vector((b * .75, -h(b), z)), Vector((b * .75, h(b), z)), Vector((a * .75, h(a), z))][::turn]
            cards.append((pts, 'flagred' if a < .69 else 'flagcream'))
    s._cards(cards, lambda p: Vector((0, 0, p.z)))


# ----------------------------------------------------------------- rudder
@model
def rudder(s):
    """The trunk: whichever way the boat goes, it looks the same from all four sides."""
    for y in (-.219, .219):
        s.box((0, y, 0), (.49, .056, .49), 'woodpaint', .012)
        k = math.copysign(1, y)
        for i in range(-1, 2, 2):
            # Two battens across the boards, and an iron collar round the hole.
            s.box((i * .165, y + k * .031, 0), (.05, .016, .44), 'wood2', .004)
            for z in (-.17, 0, .17):
                rivet(s, (i * .165, y + k * .039, z), 'y' if k > 0 else '-y', .011, 'nail')
        with on(s, (0, y + k * .028, 0), 'y' if k > 0 else '-y'):
            s.lathe((0, 0, 0), [(.092, 0), (.09, .012), (.062, .016), (.06, .036), (.047, .038)], 'm_cast', 22)
            s.lathe((0, 0, 0), [(.049, .02), (.049, .043), (.041, .045)], 'brass', 18)
            for a in around(4, PI / 4):
                bolt(s, (math.cos(a) * .077, .012, math.sin(a) * .077), 'y', .0085, washer=False)
    for x in (-.2, .2):
        for z in (-.2, .2):
            s.box((x, 0, z), (.066, .386, .066), 'wood', .008)
            for y in (-.166, .166):
                # Iron angles hold posts and boards together.
                a, b = math.copysign(1, x), math.copysign(1, z)
                s.box((x + a * .031, y, z), (.011, .05, .058), 'm_cast2', .002)
                s.box((x, y, z + b * .031), (.058, .05, .011), 'm_cast2', .002)
                rivet(s, (x + a * .0365, y, z), 'x' if a > 0 else '-x', .009)
                rivet(s, (x, y, z + b * .0365), 'z' if b > 0 else '-z', .009)
    # Struts from corner to corner, tied where they cross.
    for turn in range(4):
        with s.place((0, 0, 0), (0, turn * PI / 2, 0)):
            for k in (-1, 1):
                s.rod((-.17, -.17 * k, .2 + k * .009), (.17, .17 * k, .2 + k * .009), .0115, 'bamboo', 7)
            s.box((0, 0, .2), (.03, .03, .052), 'cord', .008, (0, 0, PI / 4))


@model
def rudder__blade(s):
    """Tiller above, blade below, both on the stock that turns. The holes make it light to turn, and it steers nearly as well."""
    s.cyl((0, -.3, -.02), .036, 1.3, 'wood', 'y', 14, .008)
    for y in (-.3, -.62, -.93):
        band(s, (0, y, -.02), 'y', .036, .034, 'm_cast2', 14, False, .007)
    s.lathe((0, 0, -.02), [(0, -.985), (.014, -.98), (.02, -.95), (.034, -.945)], 'm_zinc', 12)
    edge = (-.058, -.206, -.352, -.498)
    tops = (-.3, -.312, -.342, -.4)
    lows = (-.945, -.952, -.93, -.82)
    holes = {1: (-.46, -.63, -.8), 2: (-.545, -.715)}
    for i in range(3):
        a, b = edge[i] - .0022, edge[i + 1] + .0022
        line = [(a, tops[i])]
        for y in holes.get(i, ()):
            line += [(a, y + .05), (a - .034, y), (a, y - .05)]
        line += [(a, lows[i])]
        line += [(b, lows[i + 1])] if i < 2 else [(b + .06, lows[2] + .012), (b + .018, lows[3] - .035), (b, lows[3])]
        for y in holes.get(i + 1, ())[::-1]:
            line += [(b, y - .05), (b + .034, y), (b, y + .05)]
        line += [(b, tops[i + 1])]
        across(s, line, -.022, .022, 'wood' if i % 2 else 'wood2', .005)
    # Straps of iron through all three planks, copper along the foot.
    for y, l in ((-.385, .43), (-.875, .4)):
        for x in (-.0235, .0235):
            s.box((x, y, -.02 - l / 2), (.008, .034, l), 'm_cast2', .002)
            for z in (-.09, -.17, -.24, -.32, -.39):
                rivet(s, (x * 1.17, y, z), 'x' if x > 0 else '-x', .0095)
    across(s, [(-.03, -.93), (-.03, -.962), (-.35, -.955), (-.45, -.935), (-.452, -.905), (-.35, -.92)], -.026, .026, 'copper', .003)
    # The tiller sits in an iron cap and is wound with rope where the hand lies.
    s.box((0, .335, -.02), (.088, .07, .1), 'm_enamel', .012)
    s.box((0, .335, -.02), (.094, .024, .106), 'm_cast2', .003)
    bolt(s, (0, .37, -.02), 'y', .017)
    s.limb([(0, .335, .02), (0, .345, .14), (0, .39, .3), (0, .44, .44), (0, .455, .53)], .026, .0165, 'wood2', 11, 4, 0)
    for i in range(9):
        t = i / 8
        s.torus((0, .4035 + .045 * t - .006 * t * t, .335 + .135 * t), .021 - .003 * t, .0062, 'rope', 'z', 12, 5, 1, (-.32 + .12 * t, 0, 0))
    s.ball((0, .457, .545), .027, 'brass', seg=12)


# --------------------------------------------------------------- balloons
def tank(s, at, r, l, body, shoulder):
    """A gas bottle that lies with its valve towards the front."""
    with s.place(at, (PI / 2, 0, 0)):
        s.lathe((0, 0, 0), [(0, -l / 2), (r * .72, -l / 2), (r, -l / 2 + r * .3), (r, l / 2 - r * 1.3)], body, 20)
        s.lathe((0, 0, 0), [(r, l / 2 - r * 1.3), (r * .93, l / 2 - r * .85), (r * .66, l / 2 - r * .4), (r * .38, l / 2 - r * .16), (r * .34, l / 2)], shoulder, 20)
        s.cyl((0, l / 2 + .011, 0), r * .27, .026, 'brass', 'y', 10, .003)
    x, y, z = at
    s.torus((x, y + .017, z + l / 2 + .016), .017, .0048, 'm_red', 'y', 12, 5)
    s.rod((x, y, z + l / 2 + .016), (x, y + .02, z + l / 2 + .016), .0055, 'brass', 6)
    for k in (-.24, .22):
        s.torus((x, y, z + l * k), r + .0015, .0058, 'm_cast2', 'z', 22, 5)
        s.box((x, y - r * .78, z + l * k), (r * 1.7, r * .5, .026), 'm_cast2', .003)


def anchor(s, body, shoulder, words, full):
    """What a balloon is made fast to: a post with a swivel, two bottles of gas and a gauge."""
    feet(s, .47)
    s.lathe((0, 0, 0), [(.092, -.224), (.092, -.212), (.058, -.196), (.045, -.16), (.042, -.122), (.054, -.114), (.056, -.098), (.036, -.092)], 'm_cast', 22)
    s.torus((0, -.106, 0), .055, .0085, 'm_enamel', 'y', 22, 6)
    s.ball((0, -.08, 0), .029, 'm_chrome', seg=14)
    for x in (-.15, .15):
        tank(s, (x, -.166, -.012), .052, .31, body, shoulder)
        hose(s, [(x, -.166, .185), (x * .8, -.15, .222), (x * .42, -.15, .16), (x * .3, -.158, .05)], .0105, steps=5)
    with s.place((0, -.205, .16), (-.5, 0, 0)):
        s.box((0, .018, -.004), (.012, .05, .012), 'm_cast2', .002)
    with s.place((0, -.146, .168), (-.42, 0, 0)):
        s.cyl((0, 0, -.008), .042, .02, 'm_black', 'z', 18, .004)
        gauge(s, (0, 0, .002), 'z', .037, full)
    label(s, (0, -.223, .205), 'y', .13, .04, words, size=.024)


class Bag(Skin):
    """A gas bag of `n` gores that puff between their seams. One of them looks forward. line(t): radius and height at a seam.
    first: the gore at which it was cut open. No print may lie across that."""

    def __init__(self, s, n, line, ts, puff, first=0):
        self.n, self.line, self.puff = n, line, puff
        k = 2 if s.speck else 4
        step = TAU / n
        super().__init__(self.spot, ts, [(first + i - .5 + j / k) * step for i in range(n) for j in range(k + 1)])

    def place(self, t, a):
        r, y = self.line(t)
        u = (a / TAU * self.n + .5) % 1
        r *= 1 + self.puff * (1 - (2 * u - 1) ** 2)
        return Vector((math.sin(a) * r, y, math.cos(a) * r))

    def spot(self, t, a):
        e = 1e-4
        # Never across a seam.
        u = (a / TAU * self.n + .5) % 1
        a0, a1 = (a, a + e) if u < .5 else (a - e, a)
        n = (self.place(t, a1) - self.place(t, a0)).cross(self.place(t + e, a) - self.place(t - e, a))
        return self.place(t, a), n.normalized()

    def seam(self, i, ts, lift=0):
        """A line along the valley between two gores."""
        a = (i - .5) * TAU / self.n
        out = Vector((math.sin(a), 0, math.cos(a)))
        line = []
        for t in ts:
            e = 1e-3
            (r0, y0), (r1, y1) = self.line(t - e), self.line(t + e)
            n = (out * (y1 - y0) + Vector((0, r0 - r1, 0))).normalized()
            line.append((self.place(t, a) + n * lift, n))
        return line


def ball_line(r, high):
    return lambda t: (r * math.cos(t), high + r * math.sin(t))


def drop_line(r, high, low, mouth, foot):
    """A ball above the latitude -low; below it the skin runs together to a mouth of radius `mouth` at the height `foot`. One step of t is as long as a radian on the ball."""
    a = Vector((r * math.cos(low), high - r * math.sin(low)))
    d = Vector((mouth, foot))
    b = a + Vector((-math.sin(low), -math.cos(low))) * .8
    c = d + Vector((0, .42))
    long = 1.7 / r

    def line(t):
        if t >= -low:
            return r * math.cos(t), high + r * math.sin(t)
        k = min(1.02, (-low - t) / long)
        q = a * (1 - k) ** 3 + b * 3 * k * (1 - k) ** 2 + c * 3 * k * k * (1 - k) + d * k ** 3
        return q.x, q.y
    return line, -low - long


def leaf(s, turn, l, w, rise):
    """A leaf of cloth that stands on its stalk, seen from both sides."""
    n = 3 if s.speck else 6
    rows = []
    for i in range(n + 1):
        t = i / n
        mid = Vector((l * (t - .1 * t * t), l * rise * (t - .62 * t * t) * 1.5, 0))
        wide = w * math.sin(PI * min(1, t * .93 + .07)) ** .75
        rows.append([mid + Vector((0, wide * .3, -wide)), mid, mid + Vector((0, wide * .3, wide))])
    c, d = math.cos(turn), math.sin(turn)
    rows = [[Vector((p.x * c + p.z * d, p.y, p.z * c - p.x * d)) for p in row] for row in rows]
    cards = []
    for a, b in zip(rows, rows[1:]):
        for j, surf in ((0, 'a_leaf'), (1, 'a_leaf2')):
            quad = [a[j], a[j + 1], b[j + 1], b[j]]
            cards += [(quad, surf), (quad[::-1], surf)]
    return cards


@model
def balloon(s):
    """Helium: a brown shoulder is its colour on gas bottles."""
    anchor(s, 'm_ivory', 'm_brown', 'HELI', .72)


@model
def balloon__bag(s):
    """A giant bean on a string. Its origin is the swivel; the middle of the bag is 3.7 m above it."""
    far = s.speck > 0
    r, high, low = 2.1, 3.72, .84
    line, last = drop_line(r, high, low, .085, 1.02)
    ball = [1.5, 1.2, .8, .4, 0, -.4, -low] if far else [1.5, 1.34, 1.14, .92, .7, .48, .26, .04, -.18, -.4, -.62, -low]
    cone = 3 if far else 7
    ts = (ball + [-low + (last + low) * i / cone for i in range(1, cone + 1)])[::-1]
    bag = Bag(s, 12, line, ts, .047)
    # Four stripes of cream, two on each side of the face.
    bag.draw(s, lambda t, a: 'a_cream' if round(a / TAU * 12) % 12 in (2, 4, 8, 10) else 'a_silk')
    # The same face before and behind: one always sees it coming.
    for turn, skin in ((0, Bag(s, 12, line, ts, .047, -6)), (PI, bag)):
        put = lambda out, surf, layer, turn=turn, skin=skin: skin.stamp(s, out, surf, lambda p, t, a: ((a - turn) * r, (t + .06) * r), (1,), .006 + layer * .005)  # noqa: E731
        k = 1.24
        put(oval(0, 0, k * 1.05, k * .79, 20 if far else 52), 'a_hem', 0)
        put(oval(0, 0, k, k * .74, 20 if far else 52), 'a_cream', 1)
        face(put, k, far)
    if not far:
        for i in range(12):
            # The patches are sewn over the seams.
            x = math.remainder((i - .5) * TAU / 12, PI) * r / k
            if abs(x) < 1:
                h = k * .755 * math.sqrt(1 - x * x) / r
                for part in ([t for t in ts if t < -.06 - h] + [-.06 - h], [-.06 + h] + [t for t in ts if t > -.06 + h]):
                    cord(s, bag.seam(i, part, .002), .0085, 'a_silk2')
            else:
                cord(s, bag.seam(i, ts, .002), .0085, 'a_silk2')
        # The name of the town on both cheeks.
        for side in (-1, 1):
            for words, t in (('PHỐ', .14), ('ĐẬU', -.03)):
                for ch, x in spaced(words):
                    a = side * PI / 2 + x * .33 / r
                    p, n = bag.spot(t, a)
                    with s.place(p + n * .012, (0, a, 0)):
                        s.text((0, 0, 0), ch, .29, 'a_white', (-t, 0, 0))
    # The mouth: gathered, tied, and turned out like that of any balloon at the fair.
    s.lathe((0, 0, 0), [(0, .925), (.05, .905), (.147, .824), (.156, .832), (.15, .846), (.075, .9), (.054, .945), (.062, .985), (.088, 1.03)], 'a_silk', 24, .1)
    for i in range(3):
        s.torus((0, .93 + i * .016, 0), .056, .0095, 'rope', 'y', 16, 5, 1, (.06, 0, .05))
    # A bow tie, for the occasion.
    for x in (-1, 1):
        s.ball((x * .115, .95, .085), .085, 'a_red', (1.15, .82, .42), 14, (0, 0, x * .16))
        s.prism([(x * .01, .94), (x * .055, .925), (x * .1, .775), (x * .065, .79), (x * .035, .765)][::x], .075, .087, 'a_red', .003)
    s.box((0, .95, .096), (.052, .066, .058), 'a_red', .014)
    # Its string, down to the ring that goes round the swivel.
    s.limb([(0, .94, 0), (.004, .6, .003), (-.004, .3, -.003), (0, .075, 0)], .0135, .0135, 'rope', 7, 3, 0)
    for y in (.052, .07, .088):
        s.torus((0, y, 0), .0165, .0065, 'cord', 'y', 12, 5)
    s.torus((0, .012, 0), .034, .0085, 'm_zinc', 'z', 18, 6)
    # On its crown a sprout has opened.
    top = high + r * math.sin(1.5)
    s.lathe((0, 0, 0), [(.19, top - .035), (.17, top + .012), (.075, top + .035), (.05, top + .12), (.036, top + .15), (0, top + .155)], 'a_leaf', 18)
    leaves = [(pts, surf) for turn, l in ((.35, .62), (PI + .15, .54)) for pts, surf in leaf(s, turn, l, .17, .85)]
    s._cards([([p + Vector((0, top + .12, 0)) for p in pts], surf) for pts, surf in leaves], lambda p: Vector((p.x * .3, 1, p.z * .8)))


@model
def hydro(s):
    """Hydrogen: red all over is its colour on gas bottles. A cable leads sparks into the ground."""
    anchor(s, 'm_red', 'm_red', 'HYDRO', .8)
    s.limb([(.05, -.2, -.03), (.09, -.2, -.1), (.16, -.196, -.15), (.2, -.205, -.2)], .0075, .0075, 'm_green', 6, 5, 0)
    s.box((.2, -.206, -.205), (.034, .022, .034), 'copper', .004)


def flame(k):
    """The outline of a flame, `k` metres high, its foot at the origin."""
    return [(x * k, y * k) for x, y in ((0, 0), (.2, .04), (.32, .2), (.3, .42), (.2, .58), (.19, .42), (.1, .56), (.06, .82), (-.1, 1), (-.06, .74), (-.2, .56), (-.31, .34), (-.27, .12), (-.14, .02))]


@model
def hydro__bag(s):
    """A gas balloon as they were first built: a net over the bag, a hoop below it, sand for ballast. The middle of the bag is 3.55 m above the swivel."""
    far = s.speck > 0
    r, high, n = 2.12, 3.55, 16
    hoop, down = .5, .96
    ball = [1.5, 1.2, .8, .4, 0, -.4, -.8, -1.2, -1.48] if far else [1.5, 1.36, 1.18, .98, .74, .5, .24, 0, -.24, -.48, -.72, -.95, -1.15, -1.33, -1.48]
    bag = Bag(s, n, ball_line(r, high), ball[::-1], .045)
    bag.draw(s, lambda t, a: 'a_silk' if round(a / TAU * n) % 2 else 'a_cream')
    # Lines from the hoop touch the bag at this latitude and lie on it from there.
    away = math.hypot(hoop, high - down)
    touch = -(math.atan2(high - down, hoop) - math.acos(r / away))
    if not far:
        # The net: meshes that hang from a ring at the crown, knotted where they cross, and end in one line for every seam.
        rows = [1.26, 1.0, .74, .47, .19]
        k = PI / n
        knots = []

        def strand(t0, a0, t1, a1, m):
            # It begins and ends a hair beside the seam, where it is clear which way the bag looks.
            a0, a1 = a0 + math.copysign(1e-3, a1 - a0), a1 - math.copysign(1e-3, a1 - a0)
            cord(s, [bag.spot(t0 + (t1 - t0) * i / m, a0 + (a1 - a0) * i / m) for i in range(m + 1)], .0105, 'rope')
        for i in range(n):
            a = (2 * i + 1) * k
            strand(1.47, a, rows[0], a + 1e-5, 2)
            for j, (t0, t1) in enumerate(zip(rows, rows[1:])):
                b = a + (j % 2) * k
                for side in (-1, 1):
                    strand(t0, b, t1, b + side * k, 3)
                    if side > 0:
                        knots.append((t0, b))
            knots.append((rows[-1], a))
            cord(s, bag.seam(i, [rows[-1] + (touch - rows[-1]) * j / 6 for j in range(7)], .001), .0105, 'rope')
        for t, a in knots:
            p, way = bag.spot(t, a + 1e-4)
            u = way.cross(Vector((0, 1, 0))).normalized() * .026
            v = u.cross(way)
            tip = p + way * .024
            s.faces([[x, y, tip] for x, y in ((p + u, p - v), (p - v, p - u), (p - u, p + v), (p + v, p + u))], 'cord')
    # A belt round the middle warns everybody.
    wide, h = r * 1.045 + .016, .23
    seg = 24 if far else 48
    ring = lambda y, q=wide: [(math.sin(a) * q, high + y, math.cos(a) * q) for a in around(seg)]  # noqa: E731
    for y0, y1, surf in ((-h, h, 'a_red'), (h, h + .07, 'a_yellow'), (-h - .07, -h, 'a_yellow')):
        lo, hi = ring(y0), ring(y1)
        s.faces([[lo[i], lo[(i + 1) % seg], hi[(i + 1) % seg], hi[i]] for i in range(seg)], surf)
        lo, hi = ring(y0, wide - .012), ring(y1, wide - .012)
        s.faces([[hi[i], hi[(i + 1) % seg], lo[(i + 1) % seg], lo[i]] for i in range(seg)], 'a_hem')
    for y0, y1 in ((h, h + .07), (-h - .07, -h)):
        if far:
            break
        # Stripes that slant, cut where the belt has its corners.
        q = wide + .003
        p = lambda a, y: (math.sin(a) * q, high + y, math.cos(a) * q)  # noqa: E731
        w = TAU / seg / 2
        s.faces([[p(2 * i * w, y0), p((2 * i + .9) * w, y0), p((2 * i + 1.6) * w, y1), p((2 * i + .7) * w, y1)] for i in range(seg)], 'a_ink')
    for words, turn in (('HYDRO', 0), ('HYDRO', PI), ('CẤM LỬA', PI / 2), ('CẤM LỬA', -PI / 2)):
        for ch, x in spaced(words):
            a = turn + x * .3 * 1.12 / wide
            s.text((math.sin(a) * (wide + .006), high - .02, math.cos(a) * (wide + .006)), ch, .3, 'a_white', (0, a, 0))
    for a in around(4, PI / 4):
        # The sign for what burns easily.
        with s.place((math.sin(a) * (wide + .004), high, math.cos(a) * (wide + .004)), (0, a, 0)):
            s.faces([[(0, -.2, .003), (.2, 0, .003), (0, .2, .003), (-.2, 0, .003)]], 'a_white')
            if not far:
                line = flame(.23)
                s.faces([[(x, y - .1, .006) for x, y in line]], 'a_red')
                s.box((0, -.118, .007), (.15, .012, .001), 'a_red', 0)
    # Crown: a wooden ring with the brass lid that lets gas out.
    top = high + r * math.sin(1.47)
    s.lathe((0, 0, 0), [(.235, top - .02), (.24, top + .012), (.215, top + .03), (.16, top + .03)], 'wood', 24)
    s.lathe((0, 0, 0), [(.17, top + .022), (.165, top + .046), (.12, top + .075), (.04, top + .092), (.03, top + .13), (0, top + .135)], 'brass', 22)
    # Below, the sleeve through which it was filled, tied shut.
    foot = high - r
    s.lathe((0, 0, 0), [(0, .82), (.045, .8), (.112, .726), (.12, .735), (.06, .8), (.045, .83), (.06, .87), (.11, .93), (.135, 1.1), (.15, 1.3), (.22, foot + .02)], 'a_silk2', 20, .09)
    for i in range(3):
        s.torus((0, .82 + i * .014, 0), .049, .008, 'rope', 'y', 14, 5)
    # Hoop, the lines that end at it, and those that go on to the swivel.
    s.torus((0, down, 0), hoop, .024, 'wood', 'y', 36, 8)
    for i in range(n):
        a = (i - .5) * TAU / n
        out = Vector((math.sin(a), 0, math.cos(a)))
        s.rod(bag.seam(i, [touch], .006)[0][0], out * hoop + Vector((0, down, 0)), .0085, 'rope', 5)
        if not far:
            with s.place(out * hoop + Vector((0, down, 0)), (0, a + PI / 2, 0)):
                s.lathe((0, 0, 0), [(.024, -.02), (.0325, -.015), (.0325, .015), (.024, .02)], 'cord', 7, 0, (0, 0, PI / 2))
    for i in range(8):
        a = i / 8 * TAU
        s.rod((math.sin(a) * hoop, down, math.cos(a) * hoop), (math.sin(a) * .012, .09, math.cos(a) * .012), .0078, 'rope', 5)
    for y in (.052, .07, .088):
        s.torus((0, y, 0), .021, .0075, 'cord', 'y', 12, 5)
    s.torus((0, .012, 0), .034, .0085, 'm_zinc', 'z', 18, 6)
    # Bags of sand. Whoever wants to go higher throws one out.
    for i in range(6):
        a = (i + .5) / 6 * TAU
        with s.place((math.sin(a) * (hoop + .03), down - .02, math.cos(a) * (hoop + .03)), (0, a, 0)):
            s.rod((0, .035, -.02), (0, -.085, .012), .0062, 'rope', 5)
            s.lathe((0, 0, .012), [(0, -.292), (.05, -.288), (.069, -.262), (.071, -.215), (.058, -.16), (.032, -.125), (.021, -.112), (.034, -.088), (.03, -.082), (0, -.09)], 'sack', 14, .05)
            s.torus((0, -.112, .012), .0225, .0065, 'rope', 'y', 12, 5)
    # The red line opens the lid.
    if not far:
        s.limb([(.03, .8, .02), (.09, .74, .08), (.13, .6, .12), (.135, .44, .125)], .0055, .0055, 'm_red', 5, 4, 0)
        s.cyl((.135, .42, .125), .013, .07, 'wood2', 'x', 8, .004)
