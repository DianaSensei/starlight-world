"""Stone that broke and then stood out in the weather: `block` for a boulder or a ledge, `shards` for what lies around it.

A block is worn down on a fine mesh: split along flat planes, its edges rubbed round, beds of harder and softer stone
standing out along its sides, cracks run through it. Then it is made light again, and its corners keep the normals of the
fine one. Colour, grain, moss and snow come from the shader (`crag` in apps/web/src/gfx/crag.ts), the same as on the rock
faces of the land: 'rock' has a little moss, 'rockmoss' much, 'rocksnow' lies under snow, 'rockdark' is cinder."""
import math
import random

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc

TAU = math.tau


def noise(p, seed, freq):
    """Smooth noise -1..1 at the points `p`."""
    q = p * freq + np.array([seed * 7.13, seed * 3.77, seed * 5.31])
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = np.zeros(len(p))
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                k = (i[:, 0] + a) * 73856093 ^ (i[:, 1] + b) * 19349663 ^ (i[:, 2] + c) * 83492791
                h = ((k ^ (k >> 13)) * 1274126177 & 0xffffff) / 0xffffff * 2 - 1
                out += h * np.where(a, f[:, 0], 1 - f[:, 0]) * np.where(b, f[:, 1], 1 - f[:, 1]) * np.where(c, f[:, 2], 1 - f[:, 2])
    return out


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def block(s, at, size, surf, seed, tris, cuts=12, lie=(.12, 1, .2), beds=.05, cracks=2, worn=.035, sub=5):
    """One boulder. `lie`: which way its beds are stacked, `beds`: how far hard ones stand out, `worn`: how round its edges are.
    Returns the planes of its cracks as (point, direction)."""
    rnd = random.Random(seed)
    t = bmesh.new()
    bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1.25)
    p = np.array([v.co for v in t.verts])
    planes = []
    for _ in range(cuts):
        d = np.array([rnd.gauss(0, 1), rnd.gauss(.15, .8), rnd.gauss(0, 1)])
        planes.append((d / np.linalg.norm(d), rnd.uniform(.62, .98)))
    for _ in range(2):
        for d, k in planes:
            over = (p @ d - k) / worn
            p -= np.outer(worn * np.logaddexp(0, np.clip(over, -30, 60)), d)
    out = p / np.linalg.norm(p, axis=1, keepdims=True)
    # Beds of stone: each has its own thickness and stands out or lies back; the joint between two is a small ledge.
    lie = np.array(lie, float) / np.linalg.norm(lie)
    h = p @ lie + .05 * noise(p, seed, 1.3)
    side = 1 - np.abs(out @ lie) ** 3
    level, last, push = -1.3, 0, np.zeros(len(p))
    while level < 1.3:
        now = rnd.uniform(-1, 1)
        push += (now - last) * step(-.022, .022, h - level)
        # Water has washed out the joint.
        push -= .7 * np.exp(-((h - level) / .02) ** 2)
        last = now
        level += rnd.choice((.09, .15, .24, .36))
    p += out * (push * beds * side)[:, None]
    splits = []
    for i in range(cracks):
        a = rnd.uniform(0, math.pi)
        d = np.array([math.cos(a), rnd.uniform(-.25, .25), math.sin(a)])
        d /= np.linalg.norm(d)
        k = rnd.uniform(-.45, .45)
        far = p @ d - k + .07 * noise(p, seed + i, 2.1) + .025 * noise(p, seed + i, 6)
        p -= out * (.11 * np.exp(-(far / .028) ** 2) + .03 * np.exp(-(far / .09) ** 2))[:, None]
        # The two halves have moved against each other.
        p += out * (.03 * rnd.choice((-1, 1)) * step(-.01, .01, far))[:, None]
        splits.append((Vector(d * k * np.array(size)) + Vector(at), Vector(d / np.array(size)).normalized()))
    # Chips and dents.
    p += out * (.016 * noise(p, seed, 4.7) + .009 * noise(p, seed, 11))[:, None]
    p *= np.array(size)
    for v, q in zip(t.verts, p):
        v.co = q
    t.normal_update()
    nor = [v.normal.copy() for v in t.verts]
    me = bpy.data.meshes.new('block')
    t.to_mesh(me)
    faces = [tuple(v.index for v in f.verts) for f in t.faces]
    pts = [v.co.copy() for v in t.verts]
    tree = BVHTree.FromPolygons(pts, faces)
    ob = bpy.data.objects.new('block', me)
    bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('light', 'DECIMATE')
    m.ratio = tris / len(faces)
    low = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    t.clear()
    t.from_mesh(low)
    bpy.data.objects.remove(ob)
    for m in (me, low):
        bpy.data.meshes.remove(m)
    n = len(s.bm.verts)
    s._add(t, surf, at, (0, 0, 0), 0)
    s.bm.verts.ensure_lookup_table()
    turn = s.frame
    for v in s.bm.verts[n:]:
        q = Vector((turn.inverted() @ v.co if turn else v.co)) - Vector(at)
        near, _, k, _ = tree.find_nearest(q)
        w = poly_3d_calc([pts[i] for i in faces[k]], near)
        m = sum((nor[i] * a for i, a in zip(faces[k], w)), Vector())
        v[s.nrm] = (turn.to_3x3() @ m if turn else m).normalized()
    return splits


def shards(s, n, r0, r1, surf, rnd, size=(.04, .1), y=0.0, half=False):
    """Pieces that have broken off and lie about; `half`: only down the slope."""
    for _ in range(n):
        a, r = rnd.uniform(0, math.pi if half else TAU), rnd.uniform(r0, r1)
        k = rnd.uniform(*size)
        block(s, (math.cos(a) * r, y + k * .25, math.sin(a) * r), (k * 1.2, k * .75, k), surf, rnd.randrange(999), 44, 8, cracks=0, beds=0, worn=.06, sub=3)
