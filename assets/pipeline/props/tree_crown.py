"""Softer tree crowns for the scanned trees.

Two tools, both run inside Blender after importing the source GLB (game_assets/fantasy-today-2026-12-03/assets/standard/props):

* `soften(image_name, r)`: rounds the cut-out shapes of a leaf-card texture. The alpha is blurred (three box blurs of radius r
  pixels) and cut again at the level that keeps the share of leaf, so thin spikes go and lobes stay; colour is flowed out
  into what the blur adds. Used on the cards of the five broadleaf and fruit trees (r = 7 on a 1024 x 512 texture).
* `recrown(name, base, top, rmax)`: for the three conifers (pine_tree_01_a/b, fir_tree_01_a), removes the leaf cards and crown
  twigs and builds twelve tiered skirts with leaning, scalloped rims in three muted greens (smooth shading). The crown base,
  top and radius were read from the cards: pine a 5.4 / 19.4 / 4.56 m, pine b 4.1 / 13.8 / 3.95 m, fir a 5.3 / 18.2 / 3.43 m.
  The trunk is the one from tree_trunk.py (run that first: it finds the centre line from the trunk's feet).

Then export GLB (Y up) and `gltf-transform optimize in.glb out.glb --texture-compress webp --texture-size 512 --compress meshopt`
into packages/runtime/src/nature/tree_real_*.glb. treeModels.ts lifts every PBR material of a tree by 2.1, so the crown colours
here are divided by 2.1.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector


def _box(a, r, axis):
    n = a.shape[axis]
    pad = [(0, 0)] * a.ndim
    pad[axis] = (r + 1, r)
    c = np.cumsum(np.pad(a, pad, mode='edge'), axis=axis, dtype=np.float64)
    hi = [slice(None)] * a.ndim
    lo = [slice(None)] * a.ndim
    hi[axis] = slice(2 * r + 1, 2 * r + 1 + n)
    lo[axis] = slice(0, n)
    return (c[tuple(hi)] - c[tuple(lo)]) / (2 * r + 1)


def _blur(a, r):
    for _ in range(3):
        a = _box(_box(a, r, 0), r, 1)
    return a


def soften(name, r=7):
    im = bpy.data.images[name]
    h, w = im.size[1], im.size[0]
    px = np.empty(h * w * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    p = px.reshape(h, w, 4).astype(np.float64)
    a = p[..., 3]
    ab = _blur(a, r)
    rgb = np.stack([_blur(p[..., i] * a, r) for i in range(3)], axis=-1) / np.maximum(_blur(a, r), 1e-4)[..., None]
    rgb = np.where((a > 0.5)[..., None], p[..., :3], rgb)
    cov0 = float((a > 0.5).mean())
    mid = min(np.linspace(0.15, 0.6, 31), key=lambda c: abs(float((ab > c).mean()) - cov0 * 1.05))
    na = np.clip((ab - (mid - 0.12)) / 0.24, 0, 1)
    na = na * na * (3 - 2 * na)
    out = np.concatenate([np.clip(rgb, 0, 1), na[..., None]], axis=-1).astype(np.float32)
    im.pixels.foreach_set(out.reshape(-1))
    im.update()


def _mat(name, rgb, k=2.1):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*(((x / 255.0) ** 2.2) / k for x in rgb), 1)
    b.inputs['Roughness'].default_value = 1.0
    b.inputs['Metallic'].default_value = 0.0
    return m


def _hash(a, b):
    x = math.sin(a * 127.1 + b * 311.7) * 43758.5453
    return x - math.floor(x)


def recrown(name, base, top, rmax, tiers=12, seed=0.0):
    ob = bpy.data.objects[name]
    me = ob.data
    mw = ob.matrix_world
    mwi = mw.inverted()
    bm = bmesh.new()
    bm.from_mesh(me)
    trunk_idx = [i for i, m in enumerate(me.materials) if m and 'trunk' in m.name.lower()]
    kill_idx = [i for i, m in enumerate(me.materials) if m and ('cards' in m.name.lower() or '_crown_' in m.name or ('bark' in m.name.lower() and 'trunk' not in m.name.lower()))]
    low = [mw @ v.co for f in bm.faces if f.material_index in trunk_idx for v in f.verts if (mw @ v.co).z < 0.5]
    cx = sum(p.x for p in low) / len(low)
    cy = sum(p.y for p in low) / len(low)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in kill_idx], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    ids = {}
    for key, col in {'dark': (46, 76, 42), 'mid': (62, 96, 50), 'light': (84, 116, 58)}.items():
        m = _mat(name + '_crown_' + key, col)
        if m.name not in [x.name for x in me.materials if x]:
            me.materials.append(m)
        ids[key] = [i for i, mm in enumerate(me.materials) if mm and mm.name == m.name][0]
    hc = top - base
    seg = 22
    for t in range(tiers):
        f0 = t / tiers
        ox = (_hash(t, seed) - 0.5) * rmax * 0.12
        oy = (_hash(t, seed + 5) - 0.5) * rmax * 0.12
        zt = base + hc * 0.94 * f0 + (_hash(t, seed + 9) - 0.5) * hc * 0.015
        r = rmax * (1.0 - 0.94 * f0) ** 0.82 * (0.88 + 0.16 * _hash(t, seed + 2)) * (0.97 if t else 1.0)
        dz = hc / tiers * 2.2
        prof = [(zt + dz, r * 0.12), (zt + dz * 0.55, r * 0.58), (zt + dz * 0.22, r * 0.9), (zt, r), (zt + dz * 0.1, r * 0.74), (zt + dz * 0.2, r * 0.28)]
        ph = [_hash(t, seed + 20 + q) * 6.28 for q in range(3)]
        rings = []
        for z, rr in prof:
            row = []
            for i in range(seg):
                a = 2 * math.pi * i / seg
                mod = 1 + 0.10 * math.cos(3 * a + ph[0]) + 0.07 * math.cos(7 * a + ph[1]) + 0.045 * math.cos(13 * a + ph[2])
                row.append(bm.verts.new(mwi @ Vector((cx + ox + rr * mod * math.cos(a), cy + oy + rr * mod * math.sin(a), z))))
            rings.append(row)
        tone = 'dark' if t % 3 == 0 else ('mid' if t % 3 == 1 else 'light')
        faces = []
        for k in range(len(prof) - 1):
            for i in range(seg):
                j = (i + 1) % seg
                f = bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
                f.material_index = ids[tone] if k < 3 else ids['dark']
                f.smooth = True
                faces.append(f)
        cap = bm.faces.new(rings[0])
        cap.material_index = ids['light']
        cap.smooth = True
        faces.append(cap)
        bmesh.ops.recalc_face_normals(bm, faces=faces)
    bm.to_mesh(me)
    bm.free()
    me.update()
