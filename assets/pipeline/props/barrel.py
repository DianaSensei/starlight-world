"""Wooden barrel for the village: 16 bulged staves in two tones, four iron hoops, a recessed lid.

Run inside Blender (bpy), then export the object `Barrel` as GLB (Y up, no textures) to
packages/runtime/src/nature/prop_barrel.glb. About 300 triangles, 1 unit tall, origin at the middle of the bottom.
"""
import math

import bmesh
import bpy


def mat(name, rgb, rough=0.8, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def lin(c):
    return tuple((x / 255.0) ** 2.2 for x in c)


SEG = 16
PROFILE = [(0.02, 0.33), (0.12, 0.375), (0.5, 0.42), (0.88, 0.375), (0.98, 0.33)]  # (height, radius)
HOOPS = (0.13, 0.30, 0.70, 0.87)


def radius_at(z):
    for (z0, r0), (z1, r1) in zip(PROFILE, PROFILE[1:]):
        if z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return PROFILE[-1][1]


def ring(bm, r, z):
    return [bm.verts.new((r * math.cos(2 * math.pi * i / SEG), r * math.sin(2 * math.pi * i / SEG), z)) for i in range(SEG)]


def build():
    old = bpy.data.objects.get('Barrel')
    if old:
        bpy.data.objects.remove(old, do_unlink=True)
    mats = [
        mat('barrel_wood_a', lin((168, 108, 58)), 0.85),
        mat('barrel_wood_b', lin((146, 92, 48)), 0.85),
        mat('barrel_lid', lin((190, 128, 70)), 0.85),
        mat('barrel_iron', lin((70, 74, 82)), 0.5, 0.6),
    ]
    bm = bmesh.new()
    rings = [ring(bm, r, z) for z, r in PROFILE]
    for k in range(len(rings) - 1):
        for i in range(SEG):
            j = (i + 1) % SEG
            bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i])).material_index = i % 2
    top = ring(bm, 0.30, 0.93)
    for i in range(SEG):
        j = (i + 1) % SEG
        bm.faces.new((rings[-1][i], rings[-1][j], top[j], top[i])).material_index = 2
    bm.faces.new(top).material_index = 2
    bm.faces.new(list(reversed(rings[0]))).material_index = 0
    for zc in HOOPS:
        z0, z1 = zc - 0.03, zc + 0.03
        lo, hi = ring(bm, radius_at(z0) + 0.014, z0), ring(bm, radius_at(z1) + 0.014, z1)
        for i in range(SEG):
            j = (i + 1) % SEG
            bm.faces.new((lo[i], lo[j], hi[j], hi[i])).material_index = 3
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Barrel')
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new('Barrel', me)
    bpy.context.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = False
    return ob


build()
