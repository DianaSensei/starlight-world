"""tool_strokes.py model.glb... : writes the two-handed tool strokes (mine, chop) into a hero GLB (arms and legs solved by IK)."""
import json, struct, sys, math

def add(a, b): return [x + y for x, y in zip(a, b)]
def sub(a, b): return [x - y for x, y in zip(a, b)]
def mul(a, s): return [x * s for x in a]
def dot(a, b): return sum(x * y for x, y in zip(a, b))
def cross(a, b): return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
def norm(a):
    l = math.sqrt(dot(a, a)) or 1
    return [x / l for x in a]
def qm(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return [aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx, aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz]
def inv(q): return [-q[0], -q[1], -q[2], q[3]]
def rot(q, v): return qm(qm(q, [*v, 0]), inv(q))[:3]
def axis(v, ang):
    v = norm(v); s = math.sin(ang / 2)
    return [v[0]*s, v[1]*s, v[2]*s, math.cos(ang / 2)]
def between(a, b):
    a, b = norm(a), norm(b)
    q = [*cross(a, b), 1 + dot(a, b)]
    return norm(q) if q[3] > 1e-6 else axis([1, 0, 0], math.pi)
def frame_quat(x, y, z):
    """quaternion of the rotation whose columns are x, y, z"""
    m00, m10, m20 = x; m01, m11, m21 = y; m02, m12, m22 = z
    t = m00 + m11 + m22
    if t > 0:
        s = math.sqrt(t + 1) * 2
        return [(m21-m12)/s, (m02-m20)/s, (m10-m01)/s, s/4]
    if m00 > m11 and m00 > m22:
        s = math.sqrt(1+m00-m11-m22)*2
        return [s/4, (m01+m10)/s, (m02+m20)/s, (m21-m12)/s]
    if m11 > m22:
        s = math.sqrt(1+m11-m00-m22)*2
        return [(m01+m10)/s, s/4, (m12+m21)/s, (m02-m20)/s]
    s = math.sqrt(1+m22-m00-m11)*2
    return [(m02+m20)/s, (m12+m21)/s, s/4, (m10-m01)/s]

# time(0..1), grip point, shaft direction, torso lean (rad), hip drop, twist
KEYS = [
    (0.00, [-0.08, 0.46, 0.17], [0.05, -0.20, 1.0], 0.08, 0.005, 0.0),
    (0.34, [-0.07, 0.69, 0.13], [-0.10, 0.95, -0.15], -0.12, 0.000, -0.15),
    (0.54, [-0.04, 0.41, 0.19], [0.03, -0.66, 0.75], 0.55, 0.050, 0.10),
    (0.72, [-0.05, 0.42, 0.14], [0.03, -0.72, 0.69], 0.48, 0.045, 0.06),
    (1.00, [-0.08, 0.46, 0.17], [0.05, -0.20, 1.0], 0.08, 0.005, 0.0),
]
DUR, FRAMES = 0.9, 28

# pickaxe: shaft along the slot's +Z, head across +Y. Loops: ready, high behind, strike, bounce, ready.
MINE = [
    (0.00, [-0.07, 0.54, 0.18], [0.0, 0.55, 0.83], 0.10, 0.010, 0.0),
    (0.40, [-0.06, 0.72, 0.08], [-0.10, 0.75, -0.65], -0.18, 0.000, -0.20),
    (0.58, [-0.04, 0.45, 0.20], [0.03, -0.50, 0.87], 0.55, 0.055, 0.10),
    (0.70, [-0.05, 0.48, 0.18], [0.02, -0.30, 0.95], 0.45, 0.045, 0.06),
    (1.00, [-0.07, 0.54, 0.18], [0.0, 0.55, 0.83], 0.10, 0.010, 0.0),
]
# axe: a level swing into a trunk. Shaft along the slot's +Y, blade along +Z (the way it is moving).
CHOP = [
    (0.00, [-0.09, 0.50, 0.16], [-0.50, 0.30, 0.80], 0.08, 0.015, -0.05),
    (0.40, [-0.15, 0.56, 0.04], [-0.75, 0.45, -0.48], -0.02, 0.020, -0.55),
    (0.58, [-0.01, 0.47, 0.20], [0.30, -0.08, 0.95], 0.22, 0.040, 0.35),
    (0.70, [-0.03, 0.48, 0.19], [0.18, -0.02, 0.98], 0.20, 0.035, 0.28),
    (1.00, [-0.09, 0.50, 0.16], [-0.50, 0.30, 0.80], 0.08, 0.015, -0.05),
]

def sample(u, keys):
    for a, b in zip(keys, keys[1:]):
        if a[0] <= u <= b[0]:
            k = (u - a[0]) / (b[0] - a[0])
            # the downstroke speeds up into the ground; everything else eases
            k = k * k if a[0] in (0.34, 0.40) else k * k * (3 - 2 * k)
            lerp = lambda p, q: [x + (y - x) * k for x, y in zip(p, q)]
            return (lerp(a[1], b[1]), norm(lerp(a[2], b[2])), a[3]+(b[3]-a[3])*k, a[4]+(b[4]-a[4])*k, a[5]+(b[5]-a[5])*k)

def write(path):
    data = open(path, 'rb').read()
    n = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20+n])
    rest_bin = data[20+n:]
    blen = struct.unpack('<I', rest_bin[:4])[0]
    bin_ = bytearray(rest_bin[8:8+blen])
    N = j['nodes']; name = {x.get('name'): i for i, x in enumerate(N)}
    par = {c: i for i, x in enumerate(N) for c in x.get('children', [])}
    joints = j['skins'][0]['joints']
    rest_r = {i: list(x.get('rotation', [0, 0, 0, 1])) for i, x in enumerate(N)}
    rest_t = {i: list(x.get('translation', [0, 0, 0])) for i, x in enumerate(N)}

    def solve(u, keys, tool):
        grip, d, lean, drop, twist = sample(u, keys)
        r = {i: list(q) for i, q in rest_r.items()}
        t = {i: list(v) for i, v in rest_t.items()}
        def glob(i):
            if i not in par: return t[i], r[i]
            pt, pr = glob(par[i])
            return add(pt, rot(pr, t[i])), qm(pr, r[i])
        def set_global(i, q):
            r[i] = norm(qm(inv(glob(par[i])[1]), q)) if i in par else q
        def turn(i, q):
            set_global(i, qm(q, glob(i)[1]))
        rest_foot = {s: glob(name[s + 'Foot']) for s in ('Left', 'Right')}
        hips = name['Hips']
        t[hips] = add(t[hips], [0, -drop, -drop * 0.5])
        turn(name['Spine'], qm(axis([0, 1, 0], twist), axis([1, 0, 0], lean * 0.5)))
        turn(name['Spine1'], axis([1, 0, 0], lean * 0.3))
        turn(name['Spine2'], axis([1, 0, 0], lean * 0.2))
        if 'Head' in name: turn(name['Head'], axis([1, 0, 0], -lean * 0.35))

        def ik(a, b, c, target, pole):
            pa = glob(a)[0]; pb = glob(b)[0]; pc = glob(c)[0]
            l1 = math.dist(pa, pb); l2 = math.dist(pb, pc)
            v = sub(target, pa); dist = max(abs(l1-l2)+1e-4, min(l1+l2-1e-4, math.sqrt(dot(v, v))))
            v = norm(v)
            side = norm(sub(pole, mul(v, dot(pole, v))))
            ca = (l1*l1 + dist*dist - l2*l2) / (2*l1*dist)
            elbow = add(pa, add(mul(v, l1*ca), mul(side, l1*math.sqrt(max(0, 1-ca*ca)))))
            turn(a, between(sub(pb, pa), sub(elbow, pa)))
            pb = glob(b)[0]; pc = glob(c)[0]
            turn(b, between(sub(pc, pb), sub(add(pa, mul(v, dist)), pb)))

        # the hand slot holds the shaft along its +Z, the blade along its +Y (see world3d/held.ts)
        if tool == 'chop':
            blade = norm(cross([0, 1, 0], d))
            slot_q = frame_quat(cross(d, blade), d, blade)
        else:
            by = norm([0, -d[2], d[1]]); by = norm(sub(by, mul(d, dot(by, d))))
            slot_q = frame_quat(cross(by, d), by, d)
        for side, s, back, out in (('Right', 'r', 0.0, -1), ('Left', 'l', 0.10, 1)):
            slot = name['handslot.' + s]; hand = name[side + 'Hand']
            hq = norm(qm(slot_q, inv(rest_r[slot])))
            target = sub(sub(grip, mul(d, back)), rot(hq, rest_t[slot]))
            ik(name[side + 'Arm'], name[side + 'ForeArm'], hand, target, [out, -0.55, -0.35])
            set_global(hand, hq)
            for i in joints:
                nm = N[i].get('name', '')
                if nm.startswith(side + 'Hand') and nm != side + 'Hand' and 'Thumb' not in nm:
                    r[i] = qm(rest_r[i], axis([1, 0, 0], 0.9))
        for side in ('Left', 'Right'):
            pos, q = rest_foot[side]
            ik(name[side + 'UpLeg'], name[side + 'Leg'], name[side + 'Foot'], pos, [0, 0, 1])
            set_global(name[side + 'Foot'], q)
        return r, t


    def accessor(rows, kind, minmax=False):
        while len(bin_) % 4: bin_.append(0)
        flat = [v for row in rows for v in row]
        off = len(bin_)
        bin_.extend(struct.pack('<%df' % len(flat), *flat))
        j['bufferViews'].append({'buffer': 0, 'byteOffset': off, 'byteLength': len(flat) * 4})
        a = {'bufferView': len(j['bufferViews']) - 1, 'componentType': 5126, 'count': len(rows), 'type': kind}
        if minmax: a['min'] = [min(r[0] for r in rows)]; a['max'] = [max(r[0] for r in rows)]
        j['accessors'].append(a)
        return len(j['accessors']) - 1

    def add_clip(clip, keys):
        frames = [solve(i / (FRAMES - 1), keys, clip) for i in range(FRAMES)]
        times = accessor([[DUR * i / (FRAMES - 1)] for i in range(FRAMES)], 'SCALAR', True)
        anim = {'name': clip, 'samplers': [], 'channels': []}
        def channel(node, path_, rows, kind):
            anim['samplers'].append({'input': times, 'output': accessor(rows, kind), 'interpolation': 'LINEAR'})
            anim['channels'].append({'sampler': len(anim['samplers']) - 1, 'target': {'node': node, 'path': path_}})
        for i in joints:
            rows, prev = [], None
            for r, _ in frames:
                q = r[i]
                if prev and dot(q, prev) < 0: q = [-v for v in q]
                rows.append(q); prev = q
            if N[i].get('name', '').startswith('handslot'): continue
            channel(i, 'rotation', rows, 'VEC4')
        channel(name['Hips'], 'translation', [t[name['Hips']] for _, t in frames], 'VEC3')
        j['animations'] = [a for a in j['animations'] if a['name'] != clip] + [anim]
    for clip, keys in (('mine', MINE), ('chop', CHOP)):
        add_clip(clip, keys)
    j['animations'].sort(key=lambda a: a['name'])

    while len(bin_) % 4: bin_.append(0)
    j['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    out = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(bin_)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bin_), b'BIN\0') + bytes(bin_)
    open(path, 'wb').write(out)
    print(path, len(data), '->', len(out))

for p in sys.argv[1:]: write(p)
