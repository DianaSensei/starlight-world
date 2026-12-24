"""Bakes apps/web/public/clouds-a.webp and clouds-b.webp: eight heaped clouds, seen from the side.
Each cloud is a real block of vapour. Light is sent through it along the axes and what reaches the eye is kept, so the
game can light the picture again from any side: A holds light from the right, from the left and from above, B holds light
from the front, open sky, and how much vapour lies behind a point (see VEIL). From the last one the game knows how much
of the sky is hidden and how much of a low sun shines through from behind.
Run: Blender -b --factory-startup --python-exit-code 1 -P tools/art/clouds.py [-- --preview out.png] [--quick]
Clouds are baked by a few processes side by side; --quick bakes them at half size, to judge a shape."""
import os
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../apps/web/public')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
FINE = 1 if '--quick' in args else 2
W, H, D = 384 * FINE, 192 * FINE, 100 * FINE
# The picture is 3.2 wide and 1.6 high; the floor of the cloud lies .2 above its lower edge. Along the view steps are twice as long.
UNIT = 3.2 / W
DEEP = UNIT * 2
# How dark a full block of vapour is per unit of way.
THICK = 34
# The picture keeps 1 - exp(-VEIL * depth): unlike the share of hidden sky it still tells a thick cloud from a thin one.
VEIL = .35
SIDE = 4

# Seed, half width, height, heads in a row, how torn it is.
SHAPES = [(3, 1.2, 1.1, 5, .5), (11, .95, 1.32, 3, .45), (23, 1.36, .62, 7, .8), (31, .8, .7, 3, 1),
          (47, 1.25, 1.2, 5, .5), (59, 1.36, .85, 7, .7), (72, 1.05, .95, 4, .6), (83, 1.3, .46, 5, 1.2)]


def cells(rng, n, size=128):
    """Distance to the nearest of n^3 scattered points on a cube that repeats, 0 at a point."""
    pts = rng.random((n, n, n, 3)).astype(np.float32)
    g = (np.arange(size, dtype=np.float32) + .5) / size * n
    x, y, z = np.meshgrid(g, g, g, indexing='ij', sparse=True)
    ix, iy, iz = (np.floor(a).astype(int) for a in (x, y, z))
    best = np.full((size, size, size), 9, np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                p = pts[(ix + a) % n, (iy + b) % n, (iz + c) % n]
                d = (ix + a + p[..., 0] - x) ** 2 + (iy + b + p[..., 1] - y) ** 2 + (iz + c + p[..., 2] - z) ** 2
                np.minimum(best, d, out=best)
    return np.sqrt(best)


def grain(rng, low, high, size=128):
    """Smooth noise on a cube that repeats, with waves of low to high to a side; about -1..1."""
    k = np.fft.fftfreq(size) * size
    r = np.sqrt(k[:, None, None] ** 2 + k[None, :, None] ** 2 + (np.fft.rfftfreq(size) * size)[None, None, :] ** 2)
    f = np.fft.rfftn(rng.normal(size=(size, size, size))) * np.where((r >= low) & (r <= high), np.maximum(r, 1) ** -2.6, 0)
    a = np.fft.irfftn(f, s=(size, size, size), axes=(0, 1, 2)).astype(np.float32)
    return a / (a.std() * 2.2)


def pick(vol, x, y, z):
    """Reads the repeating cube (one unit to a side) between its points."""
    n = vol.shape[0]
    flat = vol.ravel()
    lo, fr = [], []
    for a in (x, y, z):
        a = a * n
        i = np.floor(a)
        fr.append((a - i).astype(np.float32))
        lo.append(i.astype(np.int32) % n)
    out = np.zeros(x.shape, np.float32)
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                w = (fr[0] if i else 1 - fr[0]) * (fr[1] if j else 1 - fr[1]) * (fr[2] if k else 1 - fr[2])
                out += w * flat[(((lo[0] + i) % n) * n + (lo[1] + j) % n) * n + (lo[2] + k) % n]
    return out


def heap(r, wide, tall, heads):
    """Balls: a low bank, heads that climb out of it, heads upon the heads, and small ones upon those, mostly upwards."""
    lean = r.uniform(-.35, .35)
    first = []
    steps = max(4, round(wide * 11))
    for i in range(steps):
        u = (i + .5) / steps * 2 - 1 + r.uniform(-.4, .4) / steps
        rad = (.07 + .13 * np.exp(-(u - lean) ** 2 * 2)) * r.uniform(.75, 1.25) * min(1, .5 + tall * .6)
        first.append((u * wide, rad * .5, r.uniform(-.1, .1), rad))
    for i in range(heads):
        u = ((i + .5) / heads * 2 - 1) * .74 + r.uniform(-.35, .35) / heads
        k = np.exp(-(u - lean) ** 2 * 2.6) * r.uniform(.6, 1.12)
        x, y, rr = u * wide, 0, max(.12, .33 * k * tall)
        y = rr * .45
        first.append((x, y, r.uniform(-.12, .12), rr))
        # A tower climbs from the strong ones, every storey a little smaller and out of line.
        while y + rr < k * tall * .9 and rr > .1:
            y += rr * r.uniform(.6, .85)
            x += rr * r.uniform(-.4, .4)
            rr *= r.uniform(.7, .9)
            first.append((x, y, r.uniform(-.12, .12), rr))
    out = list(first)
    level = first
    for count, small, large in ((9, .34, .58), (7, .3, .5)):
        upper = []
        for bx, by, bz, br in level:
            for _ in range(count):
                v = r.normal(size=3)
                v /= np.linalg.norm(v)
                v[1] = v[1] * .75 + .3
                rr = br * r.uniform(small, large)
                y = by + v[1] * br * .92
                if rr > .022 and y > rr * .2:
                    upper.append((bx + v[0] * br * .92, y, bz + v[2] * br * .8, rr))
        out += upper
        level = upper
    return out


def cloud(seed, wide, tall, heads, torn):
    """Density on a grid, 0..1."""
    r = np.random.default_rng(seed)
    x = (np.arange(W, dtype=np.float32) + .5) * UNIT - 1.6
    y = (np.arange(H, dtype=np.float32) + .5) * UNIT - .2
    z = (np.arange(D, dtype=np.float32) + .5) * DEEP - D * DEEP / 2
    f = np.full((W, H, D), -9, np.float32)
    reach = .2
    for bx, by, bz, br in heap(r, wide, tall, heads):
        s = tuple(slice(*np.searchsorted(a, (c - (br + reach) / k, c + (br + reach) / k))) for a, c, k in ((x, bx, 1), (y, by, 1.05), (z, bz, 1.2)))
        d = (x[s[0]] - bx)[:, None, None] ** 2 + ((y[s[1]] - by) * 1.05)[None, :, None] ** 2 + ((z[s[2]] - bz) * 1.2)[None, None, :] ** 2
        np.maximum(f[s], br - np.sqrt(d, dtype=np.float32), out=f[s])
    near = np.nonzero(f > -reach)
    v = f[near]
    p = [a[i] for a, i in zip((x, y, z), near)]
    del f
    noise = np.random.default_rng(12)
    soft, fine = grain(noise, 2, 40), grain(noise, 6, 60)
    o = r.uniform(0, 1, 3).astype(np.float32)
    # Air stirs the vapour: everything below is read at a place that was pushed about a little.
    stir = [pick(soft, p[0] * .5 + o[i], p[1] * .5 + o[(i + 1) % 3], p[2] * .5 + i * .31) for i in range(2)]
    q = [p[0] + stir[0] * .05, p[1] + stir[1] * .05, p[2]]
    # Heads of a cauliflower: high in the middle of a cell, sharp valleys in between. (Cells to a cube, size of the cube, height.)
    n = np.zeros(v.shape, np.float32)
    for k, size, high in ((4, 1.2, .1), (8, 1.2, .062), (8, .62, .034), (12, .5, .018)):
        n += high * (.55 - pick(cells(noise, k), q[0] / size + o[0], q[1] / size + o[1], q[2] / size + o[2]))
    mesh = pick(fine, q[0] * 1.1 + o[2], q[1] * 1.5 + o[0], q[2] * 1.1 + o[1])
    v = v + n
    # The floor is flat with a few hanging rags.
    v = np.minimum(v, (p[1] + .03 + n * .7 + stir[0] * .045 + mesh * .02) * .75)
    # Firm on top where the vapour boils up, torn low down and at the ends.
    low = np.clip(1 - p[1] / (.55 * tall), 0, 1)
    rag = torn * (.25 + .75 * low)
    skin = np.clip(1 - v / .1, 0, 1)
    dens = np.clip(v / (.035 + .05 * rag) - np.clip(mesh * .9 + .25, 0, 1.4) * skin * rag * 1.6, 0, 1) ** 1.3
    # A veil of torn vapour hangs around it.
    veil = np.clip(1 + (v - .02) / .17, 0, 1) ** 2 * np.clip(mesh * .8 + stir[1] * .9 - .12, 0, 1) * np.clip((p[1] + .1) / .12, 0, 1)
    out = np.zeros((W, H, D), np.float32)
    out[near] = np.maximum(dens, veil * .075 * (.5 + torn))
    return out


def bake(rho):
    def through(a, axis, back):
        """Depth of vapour between the light and every point."""
        a = np.flip(a, axis) if back else a
        c = np.cumsum(a, axis, dtype=np.float32)
        c -= a * .5
        return np.flip(c, axis) if back else c

    def lit(t):
        """Light that was scattered many times goes deeper than light that comes straight."""
        return .5 * np.exp(-t * .75) + .31 * np.exp(-t * .15) + .19 * np.exp(-t * .03)

    tau = rho * THICK * UNIT
    del rho
    deep = tau * (DEEP / UNIT)
    seen = np.exp(-through(deep, 2, True)) * (1 - np.exp(-deep))
    whole = deep.sum(2)
    keep = np.maximum(seen.sum(2), 1e-5)
    front = (seen * lit(through(deep, 2, True))).sum(2) / keep
    del deep
    right, left, top = ((seen * lit(through(tau, a, b))).sum(2) / keep for a, b in ((0, True), (0, False), (1, True)))
    # Open sky: how little vapour is around, by a blur over a ball of about .16.
    small = tau
    for axis in range(3):
        k = 12 * FINE // (2 if axis == 2 else 1)
        c = np.cumsum(np.pad(small, [(k + 1, k) if i == axis else (0, 0) for i in range(3)]), axis, dtype=np.float32)
        m = c.shape[axis]
        small = (np.take(c, range(2 * k + 1, m), axis) - np.take(c, range(0, m - 2 * k - 1), axis)) / (2 * k + 1)
    sky = (seen * np.exp(-small * 12 * FINE)).sum(2) / keep
    return np.stack([np.clip(a, 0, 1) for a in (right, left, top, front, sky, 1 - np.exp(-whole * VEIL))])


def spread(ch, held):
    """Colours run on outside the cloud, ever smoother, so that nothing dark is mixed in at its edge."""
    layers = [(ch * held, held)]
    while min(layers[-1][1].shape) > 3:
        a, b = (t.reshape(t.shape[0] // 2, 2, t.shape[1] // 2, 2).mean((1, 3)) for t in layers[-1])
        layers.append((a, b))
    a, b = layers[-1]
    full = np.where(b > 1e-6, a / np.maximum(b, 1e-6), (a.sum() / max(b.sum(), 1e-6)))
    for a, b in reversed(layers[:-1]):
        full = np.repeat(np.repeat(full, 2, 0), 2, 1)
        for axis in (0, 1):
            pad = np.pad(full, [(1, 1) if i == axis else (0, 0) for i in (0, 1)], mode='edge')
            n = pad.shape[axis]
            full = (np.take(pad, range(0, n - 2), axis) + 2 * full + np.take(pad, range(2, n), axis)) / 4
        w = np.clip(b, 0, 1)
        full = np.where(b > 1e-6, a / np.maximum(b, 1e-6), 0) * w + full * (1 - w)
    return full


def save(rgb, path, kind):
    import bpy
    h, w, _ = rgb.shape
    im = bpy.data.images.new('c', w, h, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel())
    if kind == 'PNG':
        bpy.context.scene.view_settings.view_transform = 'Raw'
    im.file_format = kind
    im.filepath_raw = path
    im.save(quality=95)
    print('@@', path, os.path.getsize(path) // 1024, 'KB')


def bake_all():
    """Every cloud in a process of its own, a few at a time: numpy keeps to one core and a cloud needs about 1 GB."""
    py = os.path.join(sys.prefix, 'bin', f'python{sys.version_info.major}.{sys.version_info.minor}')
    with tempfile.TemporaryDirectory() as tmp:
        files = [os.path.join(tmp, f'{i}.npy') for i in range(len(SHAPES))]
        todo, busy = list(enumerate(files)), []
        while todo or busy:
            while todo and len(busy) < SIDE:
                i, path = todo.pop(0)
                busy.append(subprocess.Popen([py, os.path.abspath(__file__), '--', '--one', str(i), path] + (['--quick'] if FINE == 1 else [])))
            if busy.pop(0).wait():
                sys.exit('a cloud failed')
        return [np.load(f) for f in files]


if '--one' in args:
    k = args.index('--one')
    np.save(args[k + 2], bake(cloud(*SHAPES[int(args[k + 1])])).astype(np.float32))
    sys.exit(0)

a = np.zeros((H * 4, W * 2, 3), np.float32)
b = np.zeros_like(a)
for i, (right, left, top, front, sky, veil) in enumerate(bake_all()):
    r0, c0 = (i // 2) * H, (i % 2) * W
    held = np.clip(veil * 5, 0, 1)
    for tex, chans in ((a, (right, left, top)), (b, (front, sky))):
        for k, ch in enumerate(chans):
            tex[r0:r0 + H, c0:c0 + W, k] = np.clip(spread(ch, held), 0, 1).T
    b[r0:r0 + H, c0:c0 + W, 2] = veil.T
    rim = max(veil[0].max(), veil[-1].max(), veil[:, 0].max(), veil[:, -1].max())
    print('@@ cloud', i, 'covers', round(float((veil > .3).mean()), 2), 'top', round(float(top[veil > .3].min()), 2), round(float(top[veil > .3].max()), 2), 'at the edge of its picture', round(float(rim), 3))

if '--preview' in args:
    # Above: a sun high on the right, a little behind the eye. Below: a low sun behind the cloud.
    share = 1 - (1 - b[..., 2:3]) ** (1 / VEIL)
    s = np.array([.5, .62, .6])
    wt = s * s / (s * s).sum()
    light = a[..., 0] * wt[0] + a[..., 2] * wt[1] + b[..., 0] * wt[2]
    col = light[..., None] * np.array([1, .95, .88]) * 1.1 + b[..., 1:2] * np.array([.3, .42, .62]) * .5
    day = col * share + np.array([.12, .32, .72]) * (1 - share)
    glow = (1 - b[..., 2:3]) ** 1.5
    col = glow * np.array([1, .62, .3]) * 1.2 + b[..., 1:2] * np.array([.36, .28, .42]) * .5
    eve = col * share + np.array([.75, .42, .3]) * (1 - share)
    save(np.clip(np.hstack([day, eve]), 0, 1) ** (1 / 2.2), args[args.index('--preview') + 1], 'PNG')
else:
    save(a, os.path.join(OUT, 'clouds-a.webp'), 'WEBP')
    save(b, os.path.join(OUT, 'clouds-b.webp'), 'WEBP')
