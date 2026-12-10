"""Replaces the spindly trunk of a scanned conifer with a tapered cylinder of the same material.

The scanned trunk (`*_trunk_*` material) is a ribbon of 60-odd triangles about 3 percent as wide as the tree is tall, which
looks like a stick under a crown. Import the GLB in Blender, run `fatten(object_name)`, export it as GLB (Y up), then
`gltf-transform optimize in.glb out.glb --texture-compress webp --texture-size 512 --compress meshopt` into
packages/runtime/src/nature/tree_real_*.glb. Done for pine_tree_01_a (a trunk of radius 1.1 m under a 19.8 m tree), pine_tree_01_b and fir_tree_01_a.
"""
import math

import bmesh
import bpy
from mathutils import Vector


def fatten(name, base_frac=0.055, taper=0.2):
    ob = bpy.data.objects[name]
    me = ob.data
    mw = ob.matrix_world
    mwi = mw.inverted()
    bm = bmesh.new()
    bm.from_mesh(me)
    tidx = [i for i, m in enumerate(me.materials) if m and 'trunk' in m.name.lower()]
    tm = tidx[0]
    old = [f for f in bm.faces if f.material_index in tidx]
    height = max((mw @ v.co).z for v in bm.verts)
    pts = [mw @ v.co for f in old for v in f.verts]
    low = [p for p in pts if p.z < 0.12 * height]
    cx = sum(p.x for p in low) / max(1, len(low))
    cy = sum(p.y for p in low) / max(1, len(low))
    trunk_top = max(p.z for p in pts)
    bmesh.ops.delete(bm, geom=old, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    uv = bm.loops.layers.uv.verify()
    seg = 10
    r0 = base_frac * height
    rings = [(0.0, r0 * 1.12), (0.035 * height, r0), (0.15 * height, r0 * 0.82), (0.35 * height, r0 * 0.55), (trunk_top, r0 * taper * 1.4)]
    vr = [[bm.verts.new(mwi @ Vector((cx + r * math.cos(2 * math.pi * i / seg), cy + r * math.sin(2 * math.pi * i / seg), z))) for i in range(seg + 1)] for z, r in rings]
    new = []
    for k in range(len(rings) - 1):
        for i in range(seg):
            f = bm.faces.new((vr[k][i], vr[k][i + 1], vr[k + 1][i + 1], vr[k + 1][i]))
            f.material_index = tm
            new.append(f)
            for lp, (u, v) in zip(f.loops, ((i / seg, rings[k][0] / 4), ((i + 1) / seg, rings[k][0] / 4), ((i + 1) / seg, rings[k + 1][0] / 4), (i / seg, rings[k + 1][0] / 4))):
                lp[uv].uv = (u * 2, v)
    bmesh.ops.recalc_face_normals(bm, faces=new)
    bm.to_mesh(me)
    bm.free()
    me.update()
