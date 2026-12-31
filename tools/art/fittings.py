"""Small fittings that the machines of Phố Đậu share: hex bolts, name plates, gauges, louvres, hoses, cooling fins, gears, tins.
Each is drawn lying on the ground and looking up, then set on the face it belongs to with `on`: 'y', '-y', 'x', '-x', 'z' or '-z'."""
import math

from mathutils import Matrix, Vector

from kit import SURF

PI, TAU = math.pi, math.tau
SURF.update({
    # Castings, bright bolts, bakelite, and gloss paint in the colour of whoever built it.
    'm_cast': ('5b6472', .6, .3, 0, 0), 'm_cast2': ('404754', .64, .25, 0, 0), 'm_zinc': ('b9c2cd', .36, .7, 0, 0), 'm_chrome': ('e4eaf0', .16, .95, 0, 0), 'm_black': ('24262d', .5, .1, 0, 0),
    'm_enamel': ('ffffff', .4, 0, 0, 1), 'm_seam': ('77777c', .44, 0, 0, 1), 'm_ivory': ('f3ead6', .42, 0, 0, 0), 'm_coil': ('ff5a34', .86, 0, .9, 0), 'm_red': ('d8392f', .38, 0, 0, 0), 'm_yellow': ('ffc021', .4, 0, 0, 0), 'm_green': ('3f9c6b', .4, 0, 0, 0), 'm_blue': ('3a6fc4', .4, 0, 0, 0),
    'm_tyre': ('2b2b32', .83, 0, 0, 0), 'm_lug': ('232329', .83, 0, 0, 0), 'm_chalk': ('d9d4c8', .7, 0, 0, 0), 'm_hose': ('2a2b31', .7, 0, 0, 0),
    'm_wire': ('c9713a', .36, .85, 0, 0), 'm_wire2': ('8d4a26', .5, .7, 0, 0), 'm_dial': ('fbf7ea', .5, 0, .06, 0), 'm_hollow': ('15161b', .8, 0, 0, 0), 'm_soot': ('322e2f', .8, .1, 0, 0),
})


def _lean(x, y):
    """Turned about its own Y first, then leant forward."""
    return tuple((Matrix.Rotation(x, 3, 'X') @ Matrix.Rotation(y, 3, 'Y')).to_euler('XYZ'))


# Where the pieces of a part that move on their own sit while it rests: place, turn and how far they are stretched along Y, once for every copy.
# This goes into kit.bin with the models, where the game finds it, and it is how the icons are taken.
REST = {
    **{n: [((0, 0, 0), (0, 0, 0))] for n in ('fan.spin', 'prop.spin', 'drill.spin', 'rotor.top', 'belt.top', 'plate.top', 'firework.cap', 'winch.drum', 'rudder.blade', 'packer.press')},
    'sail.cloth': [((0, .64, 0), (0, 0, 0))], 'sail.tell': [((0, 3.42, 0), (0, 0, 0))], 'sail.gear': [((0, 0, 0), (0, 0, 0))], 'sail.lift': [((0, 3.12, 0), (0, 0, 0), .29)],
    **{n: [((0, -.06, 0), (0, 0, 0))] for n in ('balloon.bag', 'hydro.bag')},
    'hinge.leaf': [((0, .25, 0), (0, 0, 0))], 'rotor.pinion': [((.176, 0, .176), (0, 0, 0))], 'piston.head': [((0, .25, 0), (0, 0, 0))],
    'gyro.spin': [((0, .01, 0), (0, 0, 0))], 'turbine.spin': [((0, .22, .16), (0, 0, 0))], 'lever.arm': [((0, -.11, 0), (-.6, 0, 0))],
    'memory.flap': [((0, -.095, .115), (.5, 0, 0))], 'timer.glass': [((0, .022, 0), (0, 0, 0))], 'pulse.arm': [((0, -.13, .073), (0, 0, .3))],
    'eye.lid': [((0, 0, 0), (-.62, 0, 0)), ((0, 0, 0), (-.62, PI, 0))], 'autopilot.head': [((0, -.1, 0), (0, 0, 0))], 'seat.wheel': [((0, .14, .26), (.7, 0, 0))],
    'altimeter.hand': [((0, -.0026, .0145), _lean(.42, PI * .3))], 'altimeter.mark': [((0, -.0026, .0145), _lean(.42, PI * .45))],
    'thermo.column': [((0, -.1, .012), (0, 0, 0), .15)], 'thermo.mark': [((0, .06, 0), (0, 0, 0))],
    'cooler.spin': [((-.06, .035, .2), (0, 0, 0))], 'horn.cone': [((0, -.045, 0), (0, 0, 0))],
    **{n: [((side * k * .13 / 3, .2125, z + .025 * (1 - k)), (0, 0, 0)) for z in (-.125, .125) for k in range(3)] for n, side in (('belt.rib', 1), ('belt.rib2', -1))},
    'c_fish_den.lamp': [((0, .262, .52), (0, 0, 0))],
    'clamp.jaw': [((math.cos(a) * .195, -.03, math.sin(a) * .195), (0, -a, 0)) for a in (0, PI / 2, PI, PI * 1.5)],
}

# Pieces of so few triangles that a light model for far away would save nothing.
TINY = {'sail.tell', 'sail.lift', 'rotor.pinion', 'piston.rod', 'belt.rib', 'belt.rib2', 'belt.top', 'memory.flap', 'pulse.arm', 'lever.arm', 'altimeter.hand', 'altimeter.mark', 'thermo.column', 'thermo.mark', 'cooler.spin'}


def _euler(x, y, z):
    return tuple(Matrix((x, y, z)).transposed().to_euler('XYZ'))


# What lies flat with its writing upright, as seen from outside: to the right, out of the face, and down.
TO = {
    'y': (0, 0, 0), '-y': _euler((1, 0, 0), (0, -1, 0), (0, 0, -1)),
    'z': _euler((1, 0, 0), (0, 0, 1), (0, -1, 0)), '-z': _euler((-1, 0, 0), (0, 0, -1), (0, -1, 0)),
    'x': _euler((0, 0, -1), (1, 0, 0), (0, -1, 0)), '-x': _euler((0, 0, 1), (-1, 0, 0), (0, -1, 0)),
}
FLAT = (-PI / 2, 0, 0)


def aim(a):
    """Turns what lies flat so that it looks away from the Y axis at the angle `a`."""
    c, d = math.cos(a), math.sin(a)
    return _euler((d, 0, -c), (c, 0, d), (0, -1, 0))


def on(s, at, to='y', k=1):
    return s.place(at, TO[to] if isinstance(to, str) else to, k)


def around(n, start=0):
    """Angles of `n` things that stand in a circle."""
    return [start + i / n * TAU for i in range(n)]


def outward(polys, c):
    """The same polygons, each turned to look away from the point `c`."""
    c = Vector(c)
    out = []
    for p in polys:
        v = [Vector(q) for q in p]
        n = sum((v[i - 1].cross(v[i]) for i in range(len(v))), Vector())
        out.append(p if n.dot(sum(v, Vector()) / len(v) - c) > 0 else p[::-1])
    return out


def decal(s, polys, surf):
    """Flat pieces that lie on something and look up."""
    return s.faces(outward(polys, (0, -9, 0)), surf)


def bolt(s, at, to='y', r=.017, surf='m_zinc', washer=True):
    """A hex bolt with a rounded head. No two are tightened to the same angle."""
    t = math.sin(at[0] * 91 + at[1] * 57 + at[2] * 33) * 3
    with on(s, at, to):
        y = 0
        if washer and not s.speck:
            y = r * .3
            s.lathe((0, 0, 0), [(r * 1.6, 0), (r * 1.55, y), (r * .9, y)], surf, 10)
        s.lathe((0, 0, 0), [(r, y), (r, y + r * .72), (r * .78, y + r), (0, y + r)], surf, 6, 0, (0, t, 0))


def rivet(s, at, to='y', r=.011, surf='m_zinc'):
    with on(s, at, to):
        s.lathe((0, 0, 0), [(r, 0), (r * .74, r * .55), (0, r * .75)], surf, 7)


def screw(s, at, to='y', r=.013, surf='m_zinc'):
    """A flat head with a slot across it."""
    t = math.sin(at[0] * 71 + at[1] * 37 + at[2] * 53) * 3
    with on(s, at, to):
        s.lathe((0, 0, 0), [(r, 0), (r * .82, r * .4), (0, r * .4)], surf, 9)
        s.box((0, r * .4, 0), (r * 1.5, .001, r * .34), 'm_hollow', 0, (0, t, 0))


def feet(s, w=.47, d=None, y=-.25, t=.026, surf='m_cast2', r=.018, inset=.042):
    """The flange every machine stands on, its corners cut, held down by four bolts."""
    d = d or w
    c = .045
    x, z = w / 2, d / 2
    s.prism_y([(-x + c, -z), (x - c, -z), (x, -z + c), (x, z - c), (x - c, z), (-x + c, z), (-x, z - c), (-x, -z + c)], y, y + t, surf, .006)
    for i in (-1, 1):
        for j in (-1, 1):
            bolt(s, (i * (x - inset), y + t, j * (z - inset)), 'y', r)


def panel(s, at, to, w, h, surf='m_enamel', t=.012, screws=True):
    """A cover plate with a sloping rim and a screw in every corner."""
    with on(s, at, to):
        x, z, e = w / 2, h / 2, min(.012, t)
        top = [(-x + e, t, z - e), (x - e, t, z - e), (x - e, t, -z + e), (-x + e, t, -z + e)]
        low = [(-x, 0, z), (x, 0, z), (x, 0, -z), (-x, 0, -z)]
        s.faces([top] + [[low[i], low[(i + 1) % 4], top[(i + 1) % 4], top[i]] for i in range(4)], surf)
        if screws:
            for i in (-1, 1):
                for j in (-1, 1):
                    screw(s, (i * (x - .024), t, j * (z - .024)), 'y', .009)


def label(s, at, to, w, h, words, surf='brass', ink='ink', size=None, rivets=True):
    """A small plate with writing on it, held by two rivets."""
    with on(s, at, to):
        s.box((0, .002, 0), (w, .005, h), surf, .002)
        s.text((0, .0052, 0), words, size or h * .5, ink, FLAT, w * (.7 if rivets else .88))
        if rivets:
            for x in (-w / 2 + h * .16, w / 2 - h * .16):
                rivet(s, (x, .004, 0), 'y', min(.007, h * .1), surf)


def spaced(words):
    """Where each letter of a line stands, in heights of a letter, the middle of the line at 0."""
    wide = [{'I': .4, '1': .55, 'J': .6, 'M': .98, 'W': 1.12, ' ': .45}.get(ch, .74) for ch in words]
    x = -sum(wide) / 2
    out = []
    for ch, w in zip(words, wide):
        if ch != ' ':
            out.append((ch, x + w / 2))
        x += w
    return out


def wrap(s, words, r, y, h, surf, start=0, gap=1.1):
    """Writing around a drum that stands upright, letter by letter, its middle looking along +z."""
    for ch, x in spaced(words):
        a = start + x * h * gap / r
        s.text((math.sin(a) * r, y, math.cos(a) * r), ch, h, surf, (0, a, 0))


def louvre(s, at, to, w, h, n=5, surf='m_cast', back='m_hollow', frame=.012):
    """Slanting slats over a dark hole."""
    with on(s, at, to):
        s.box((0, .001, 0), (w, .002, h), back, 0)
        for x in (-1, 1):
            s.box((x * w / 2, .005, 0), (frame, .014, h + frame), surf, .003)
            s.box((0, .005, x * h / 2), (w - frame, .014, frame), surf, .003)
        k = h / n
        for i in range(n):
            s.box((0, .006, -h / 2 + (i + .5) * k), (w - frame, .003, k * .95), surf, 0, (.62, 0, 0))


def gauge(s, at, to, r=.045, turn=.5, red=True, rim='brass'):
    """A round dial with ticks, a red end to its scale, and a needle that stands at `turn`, 0..1."""
    with on(s, at, to):
        s.lathe((0, 0, 0), [(r * 1.08, 0), (r * 1.12, r * .3), (r, r * .42), (r * .9, r * .34)], rim, 20)
        s.lathe((0, 0, 0), [(r * .92, r * .3), (0, r * .3)], 'm_dial', 20)
        way = lambda u: PI * (1.25 - 1.5 * u)  # noqa: E731
        at_ = lambda u, d, y=.32: (math.cos(way(u)) * r * d, r * y, -math.sin(way(u)) * r * d)  # noqa: E731
        for i in range(7):
            u = i / 6
            a, b = way(u) + .05, way(u) - .05
            q = lambda x, d: (math.cos(x) * r * d, r * .32, -math.sin(x) * r * d)  # noqa: E731
            decal(s, [[q(b, .66), q(b, .84), q(a, .84), q(a, .66)]], 'm_red' if red and i > 4 else 'ink')
        x, _, z = at_(turn, .74)
        n = Vector((-z, 0, x)).normalized() * r * .07
        decal(s, [[(x, r * .37, z), (-x * .25 - n.x, r * .37, -z * .25 - n.z), (-x * .25 + n.x, r * .37, -z * .25 + n.z)]], 'm_red')
        s.lathe((0, 0, 0), [(r * .13, r * .32), (r * .1, r * .44), (0, r * .46)], 'm_black', 8)


def gland(s, at, to, r=.013, surf='m_black'):
    """Where a cable goes in: a nut and a rubber cone."""
    with on(s, at, to):
        s.lathe((0, 0, 0), [(r * 1.7, 0), (r * 1.7, r * .9), (r * 1.4, r * 1.2), (r * 1.1, r * 1.3)], surf, 6)
        s.lathe((0, 0, 0), [(r * 1.15, r * 1.2), (r * .7, r * 2.6)], surf, 8)


def cable(s, pts, r=.009, surf='m_black', steps=5):
    s.limb(pts, r, r, surf, 6, steps, 0)


def hose(s, pts, r=.016, surf='m_hose', ends='m_zinc', steps=6):
    """A rubber hose with a clip round each end."""
    s.limb(pts, r, r, surf, 8, steps, 0)
    for a, b in ((pts[0], pts[1]), (pts[-1], pts[-2])):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        s.rod(a - d * .002, a + d * r * 1.7, r * 1.28, ends, 8)


def fins(s, at, to, r0, r1, h, n, surf='m_cast', seg=24, cap=True):
    """A drum with `n` cooling fins round it."""
    prof = [(0, 0)] if cap else []
    if h / (n * 2 - 1) < s.speck * 2:
        n = (n + 1) // 2
    k = h / (n * 2 - 1)
    for i in range(n):
        y = i * 2 * k
        prof += [(r0 if i else r1, y), (r1, y), (r1, y + k), (r0, y + k)][0 if i else 1:]
    prof[-1] = (0, h) if cap else prof[-1]
    with on(s, at, to):
        s.lathe((0, 0, 0), prof, surf, seg)


def coil(s, at, to, r, h, turns, surf='m_wire', seg=20):
    """Copper wire wound round a core, turn by turn."""
    while h / turns < s.speck * 2 and turns > 3:
        turns = (turns + 1) // 2
    k = h / turns
    prof = []
    for i in range(turns):
        prof += [(r - k * .42, i * k), (r, i * k + k * .5)]
    with on(s, at, to):
        s.lathe((0, 0, 0), prof + [(r - k * .42, h)], surf, seg)


def gear(s, at, to, r, h, n, surf='m_zinc', deep=.18, hole=0):
    """A toothed wheel; `deep`: height of its teeth, as a share of the space between two of them. hole: radius of what is cut out of the middle."""
    d = TAU * r / n * (.5 + deep)
    line = []
    for a in around(n):
        k = TAU / n
        if d < s.speck:
            line += [(math.cos(a) * (r - d / 2), math.sin(a) * (r - d / 2))]
            continue
        line += [(math.cos(a + k * o) * q, math.sin(a + k * o) * q) for o, q in ((-.3, r - d), (-.16, r), (.16, r), (.3, r - d))]
    line = s.plain(line, True)
    m = len(line)
    ring = lambda y: [(x, y, -z) for x, z in line]  # noqa: E731
    lo, hi = ring(0), ring(h)
    polys = [[lo[i], lo[(i + 1) % m], hi[(i + 1) % m], hi[i]] for i in range(m)]
    if hole:
        rim = [(x / math.hypot(x, z) * hole, h, -z / math.hypot(x, z) * hole) for x, z in line]
        polys += [[hi[i], hi[(i + 1) % m], rim[(i + 1) % m], rim[i]] for i in range(m)]
    else:
        polys += [hi]
    with on(s, at, to):
        s.faces(polys, surf)


def led(s, at, to, surf='cyan', r=.012, rim='m_zinc'):
    """A little signal lamp in its socket."""
    with on(s, at, to):
        s.lathe((0, 0, 0), [(r * 1.5, 0), (r * 1.35, r * .5), (r, r * .5)], rim, 10)
        s.lathe((0, 0, 0), [(r, r * .4), (r * .72, r * 1.05), (0, r * 1.3)], surf, 10)


def stripes(s, at, to, w, h, n=6, a='m_yellow', b='m_black', t=.003):
    """A band of slanting warning stripes."""
    with on(s, at, to):
        s.box((0, t / 2, 0), (w, t, h), a, 0)
        k = w / n
        lean = min(k * .5, h * .5)
        for i in range(n):
            x = -w / 2 + i * k
            cut = lambda v: max(-w / 2, min(w / 2, v))  # noqa: E731
            decal(s, [[(cut(x), t + .0006, h / 2), (cut(x + k * .5), t + .0006, h / 2), (cut(x + k * .5 + lean), t + .0006, -h / 2), (cut(x + lean), t + .0006, -h / 2)]], b)


def spark(s, at, to, h=.06, surf='m_yellow', ink='ink', plate=True):
    """The sign for current: a bolt of lightning, on a triangle if it warns."""
    with on(s, at, to):
        y = .001
        if plate:
            r = h * .74
            tri = [(math.sin(a) * r, y, -math.cos(a) * r) for a in (TAU / 3 * 2, TAU / 3, 0)]
            decal(s, [[(x * 1.18, .0005, z * 1.18) for x, _, z in tri]], ink)
            decal(s, [tri], surf)
            y, h = .0016, h * .62
        k = h / 2
        pts = [(.25, -1), (-.55, .16), (-.06, .16), (-.25, 1), (.55, -.2), (.08, -.2)]
        for part in ((0, 1, 2, 5), (5, 2, 3, 4)):
            decal(s, [[(pts[i][0] * k, y, pts[i][1] * k) for i in part]], ink if plate else surf)


def knob(s, at, to, r=.026, surf='m_black', mark='m_ivory', turn=.6):
    """A grip to turn, with a white line that shows where it stands."""
    with on(s, at, to):
        s.lathe((0, 0, 0), [(r * 1.25, 0), (r * 1.2, r * .22), (r, r * .3), (r * .92, r * .95), (r * .7, r * 1.08), (0, r * 1.08)], surf, 12, .07)
        s.box((math.sin(turn) * r * .5, r * 1.09, -math.cos(turn) * r * .5), (r * .16, .001, r * .8), mark, 0, (0, -turn, 0))


def band(s, at, to, r, h, surf='m_zinc', seg=24, clasp=True, t=.006, sink=.001):
    """A strap of steel round a drum, pulled tight by a screw. sink: how deep it lies in the drum."""
    with on(s, at, to):
        s.lathe((0, 0, 0), [(r - sink, -h / 2), (r + t, -h / 2 + t * .4), (r + t, h / 2 - t * .4), (r - sink, h / 2)], surf, seg)
        if clasp:
            for x in (-.011, .011):
                s.box((x, 0, r + t + .008), (.007, h, .02), surf, .002)
            s.rod((-.024, 0, r + t + .01), (.024, 0, r + t + .01), .0045, 'm_zinc', 6)


def girdle(s, y, w, d, h, r, surf, t=.004):
    """A strip that runs round a box with round corners, `t` proud of it."""
    x, z = w / 2 - r, d / 2 - r
    pts = [(i * x + math.cos(a) * (r + t), j * z + math.sin(a) * (r + t)) for i, j, a0 in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, PI * 1.5)) for a in (a0 + k * PI / 6 for k in range(4))]
    s.prism_y(pts[::-1], y - h / 2, y + h / 2, surf, 0)
