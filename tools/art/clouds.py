"""Bakes apps/web/public/clouds-a.webp and clouds-b.webp: eight heaped clouds, seen from the side.
Each cloud is a real block of vapour. Light is sent through it along the axes and what reaches the eye is kept, so the
game can light the picture again from any side: A holds light from the right, from the left and from above, B holds light
from the front, open sky, and how much of the sky the cloud hides.
Run: Blender -b --factory-startup --python-exit-code 1 -P tools/art/clouds.py [-- --preview out.png]"""
import os
import sys

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../apps/web/public')
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
W, H, D = 512, 256, 248
# The picture is 3.2 wide and 1.6 high; the floor of the cloud lies .2 above its lower edge.
UNIT = 3.2 / W
rng = np.random.default_rng(12)


def cells(n, size=128):
    """Distance to the nearest of n^3 scattered points on a cube that repeats, 0 at a point."""
    pts = rng.random((n, n, n, 3)).astype(np.float32)
    g = (np.arange(size, dtype=np.float32) + .5) / size * n
    x, y, z = np.meshgrid(g, g, g, indexing='ij')
    ix, iy, iz = (np.floor(a).astype(int) for a in (x, y, z))
    best = np.full(x.shape, 9, np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                p = pts[(ix + a) % n, (iy + b) % n, (iz + c) % n]
                d = (ix + a + p[..., 0] - x) ** 2 + (iy + b + p[..., 1] - y) ** 2 + (iz + c + p[..., 2] - z) ** 2
                np.minimum(best, d, out=best)
    return np.sqrt(best)


def pick(vol, x, y, z):
    """Reads the repeating cube between its points."""
    n = vol.shape[0]
    out = 0
    fl = [np.floor(a).astype(np.int32) for a in (x, y, z)]
    fr = [a - f for a, f in zip((x, y, z), fl)]
    for i in (0, 1):
        for j in (0, 1):
            for k in (0, 1):
                w = (fr[0] if i else 1 - fr[0]) * (fr[1] if j else 1 - fr[1]) * (fr[2] if k else 1 - fr[2])
                out = out + w * vol[(fl[0] + i) % n, (fl[1] + j) % n, (fl[2] + k) % n]
    return out


# Heads of a cauliflower: high in the middle of a cell, sharp valleys in between.
BILLOW = [1 - cells(n) / .9 for n in (4, 8, 16)]


def cloud(seed, wide, tall, heads):
    """Density on a grid: a flat floor, a heap of balls, and balls upon the balls."""
    r = np.random.default_rng(seed)
    x = (np.arange(W, dtype=np.float32) + .5) * UNIT - 1.6
    y = (np.arange(H, dtype=np.float32) + .5) * UNIT - .2
    z = (np.arange(D, dtype=np.float32) + .5) * UNIT - D * UNIT / 2
    balls = []
    for i in range(heads):
        u = (i + .5) / heads * 2 - 1 + r.uniform(-.09, .09)
        k = np.exp(-u * u * 1.35) * r.uniform(.7, 1.15)
        rad = max(.2, .47 * k * tall)
        balls.append((u * wide, rad * .5 + k * tall * r.uniform(.05, .34), r.uniform(-.14, .14), rad))
    big = list(balls)
    for bx, by, bz, br in big:
        for _ in range(7):
            v = r.normal(size=3)
            v /= np.linalg.norm(v)
            v[1] = abs(v[1]) * .9 - .1
            rr = br * r.uniform(.32, .6)
            balls.append((bx + v[0] * br * .9, max(rr * .3, by + v[1] * br * .9), bz + v[2] * br * .8, rr))
    f = np.full((W, H, D), -9, np.float32)
    for bx, by, bz, br in balls:
        d = np.sqrt((x - bx)[:, None, None] ** 2 + ((y - by) * 1.06)[None, :, None] ** 2 + ((z - bz) * 1.3)[None, None, :] ** 2)
        np.maximum(f, (br - d), out=f)
    X, Y, Z = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32), np.arange(D, dtype=np.float32), indexing='ij')
    o = r.uniform(0, 128, 3)
    near = f > -.16
    px, py, pz = X[near], Y[near], Z[near]
    # Swirls bend the billows, so they do not look like a pile of balls.
    wob = 5 * np.sin(px * .045 + py * .031 + seed), 5 * np.sin(py * .05 + pz * .04 + seed * 2)
    n = np.zeros(px.shape, np.float32)
    for vol, k, w in zip(BILLOW, (.55, .8, 1.15), (.105, .06, .032)):
        n += w * (pick(vol, px * k + wob[0] + o[0], py * k + wob[1] + o[1], pz * k + o[2]) - .5)
    v = f[near] + n
    # The floor is flat with a few hanging rags.
    fl = py * UNIT - .2
    v = np.minimum(v, (fl + .015 + n * .8) * 1.6)
    out = np.zeros((W, H, D), np.float32)
    out[near] = np.clip(v / .075, 0, 1) ** 1.4
    return out


def bake(rho):
    tau = rho * UNIT * 30

    def through(a, axis, back):
        """Optical depth between the light and every point."""
        a = np.flip(a, axis) if back else a
        c = np.cumsum(a, axis, dtype=np.float32) - a * .5
        return np.flip(c, axis) if back else c

    # Light that was scattered many times goes deeper than light that comes straight.
    lit = lambda t: .46 * np.exp(-t * .7) + .33 * np.exp(-t * .15) + .21 * np.exp(-t * .03)  # noqa: E731
    seen = np.exp(-through(tau, 2, True)) * (1 - np.exp(-tau))
    alpha = 1 - np.exp(-tau.sum(2))
    keep = np.maximum(seen.sum(2), 1e-4)
    of = lambda light: (seen * light).sum(2) / keep  # noqa: E731
    right, left = of(lit(through(tau, 0, True))), of(lit(through(tau, 0, False)))
    top, front = of(lit(through(tau, 1, True))), of(lit(through(tau, 2, True)))
    small = tau
    # Open sky: how little vapour is around, by a blur over a ball of about .16.
    for axis in range(3):
        k = 25
        c = np.cumsum(np.pad(small, [(k, k) if i == axis else (0, 0) for i in range(3)]), axis, dtype=np.float32)
        n = c.shape[axis]
        small = (np.take(c, range(2 * k, n), axis) - np.take(c, range(0, n - 2 * k), axis)) / (2 * k)
    sky = of(np.exp(-small * 26))
    return [np.clip(a, 0, 1) for a in (right, left, top, front, sky, alpha)]


SHAPES = [(3, 1.15, 1.1, 8), (11, .85, 1.35, 5), (23, 1.2, .85, 9), (31, .7, .95, 5), (47, 1.1, 1.25, 7), (59, 1.2, 1.0, 9), (72, .95, 1.1, 6), (83, 1.0, .8, 7)]


def spread(ch, alpha):
    """Colours run on outside the cloud, so that nothing dark is mixed in at its edge."""
    w = np.clip(alpha * 6, 0, 1)
    a, b = ch * w, w.copy()
    for k in (2, 4, 8, 16, 32):
        for axis in (0, 1):
            a = a + np.roll(a, k, axis) + np.roll(a, -k, axis)
            b = b + np.roll(b, k, axis) + np.roll(b, -k, axis)
        m = np.maximum(b.max(), 1e-6)
        a, b = a / m, b / m
        a, b = np.where(w > .5, ch, a), np.where(w > .5, 1, b)
    return np.where(w > .5, ch, a / np.maximum(b, 1e-5))


a = np.zeros((H * 4, W * 2, 3), np.float32)
b = np.zeros_like(a)
for i, s in enumerate(SHAPES):
    right, left, top, front, sky, alpha = bake(cloud(*s))
    r0, c0 = (i // 2) * H, (i % 2) * W
    for tex, chans in ((a, (right, left, top)), (b, (front, sky))):
        for k, ch in enumerate(chans):
            tex[r0:r0 + H, c0:c0 + W, k] = np.clip(spread(ch, alpha), 0, 1).T
    b[r0:r0 + H, c0:c0 + W, 2] = alpha.T
    print('@@ cloud', i, 'covers', round(float((alpha > .5).mean()), 2), 'top', round(float(top[alpha > .5].min()), 2), round(float(top[alpha > .5].max()), 2))


def save(rgb, path, kind):
    h, w, _ = rgb.shape
    im = bpy.data.images.new('c', w, h, alpha=False)
    im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.dstack([rgb, np.ones((h, w))]).astype(np.float32).ravel())
    sc = bpy.context.scene
    sc.view_settings.view_transform = 'Raw' if kind == 'PNG' else sc.view_settings.view_transform
    im.file_format = kind
    im.filepath_raw = path
    im.save(quality=90)
    print('@@', path, os.path.getsize(path) // 1024, 'KB')


if '--preview' in args:
    # Evening sun from the upper right, a little behind the eye.
    s = np.array([.62, .5, .6])
    wt = s * s / (s * s).sum()
    light = a[..., 0] * wt[0] + a[..., 2] * wt[1] + b[..., 0] * wt[2]
    col = light[..., None] * np.array([1, .86, .7]) * 1.15 + b[..., 1:2] * np.array([.24, .38, .62]) * .6
    al = b[..., 2:3]
    out = col * al + np.array([.2, .42, .78]) * (1 - al)
    save(np.clip(out, 0, 1) ** (1 / 2.2), args[args.index('--preview') + 1], 'PNG')
else:
    save(a, os.path.join(OUT, 'clouds-a.webp'), 'WEBP')
    save(b, os.path.join(OUT, 'clouds-b.webp'), 'WEBP')
