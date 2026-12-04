"""Helpers for building special characters on top of an existing rigged body (headless Blender)."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix, Quaternion


def material(name, rgb, rough=0.5, metal=0.0, emit=None, emit_strength=0.0, alpha=1.0, transmission=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = (*emit, 1)
        b.inputs["Emission Strength"].default_value = emit_strength
    if transmission:
        b.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    return m


def recolor(body, mapping, prefix=None):
    """mapping: material-suffix -> rgb (or dict of principled inputs)."""
    for slot in body.material_slots:
        m = slot.material
        suffix = m.name.split("_", 1)[-1].split(".")[0]
        if prefix:
            m.name = prefix + "_" + suffix
        if suffix in mapping:
            v = mapping[suffix]
            b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
            if isinstance(v, dict):
                for k, val in v.items():
                    b.inputs[k].default_value = val
            else:
                b.inputs["Base Color"].default_value = (*v, 1)


def bone_head(arm, name):
    return arm.matrix_world @ arm.data.bones[name].head_local


def bone_tail(arm, name):
    return arm.matrix_world @ arm.data.bones[name].tail_local


def new_mesh_obj(name, bm, mat):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    return o


def crystal(name, mat, length, radius, sides=6, base=Vector((0, 0, 0)), direction=Vector((0, 0, 1)), twist=0.0):
    bm = bmesh.new()
    ring = []
    mid = 0.35
    for i in range(sides):
        a = 2 * math.pi * i / sides + twist
        ring.append(bm.verts.new((radius * math.cos(a), radius * math.sin(a), length * mid)))
    top = bm.verts.new((0, 0, length)); bot = bm.verts.new((0, 0, 0))
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((ring[i], ring[j], top))
        bm.faces.new((ring[j], ring[i], bot))
    rot = Vector((0, 0, 1)).rotation_difference(direction.normalized()).to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=Matrix.Translation(base) @ rot, verts=bm.verts)
    return new_mesh_obj(name, bm, mat)


def cone(name, mat, length, radius, base, direction, sides=8, curve=0.0, segments=4):
    """Curved horn / spike: tapered tube along direction, bending toward +Z by `curve` radians."""
    bm = bmesh.new()
    d = direction.normalized()
    side = d.cross(Vector((0, 0, 1)))
    if side.length < 1e-4:
        side = Vector((1, 0, 0))
    side.normalize()
    up = side.cross(d).normalized()
    rings = []
    pos = base.copy(); dirc = d.copy()
    for s in range(segments + 1):
        t = s / segments
        r = radius * (1 - t) + 0.0005
        ring = []
        for i in range(sides):
            a = 2 * math.pi * i / sides
            off = side * math.cos(a) * r + up * math.sin(a) * r
            ring.append(bm.verts.new(pos + off))
        rings.append(ring)
        dirc = Quaternion(side, curve / segments) @ dirc
        pos = pos + dirc * (length / segments)
    for s in range(segments):
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((rings[s][i], rings[s][j], rings[s + 1][j], rings[s + 1][i]))
    tip = bm.verts.new(pos)
    for i in range(sides):
        bm.faces.new((rings[-1][i], rings[-1][(i + 1) % sides], tip))
    bm.faces.new(list(reversed(rings[0])))
    return new_mesh_obj(name, bm, mat)


def attach(body, parts, bone_of):
    """Join accessory objects into the skinned body; each part fully weighted to bone_of[part.name]
    (or a callable vertex->[(bone,w)])."""
    for p in parts:
        b = bone_of[p.name]
        for g in body.vertex_groups.keys():
            pass
        vg_names = set(body.vertex_groups.keys())
        if callable(b):
            for v in p.data.vertices:
                for bn, w in b(p.matrix_world @ v.co):
                    vg = p.vertex_groups.get(bn) or p.vertex_groups.new(name=bn)
                    vg.add([v.index], w, 'REPLACE')
        else:
            vg = p.vertex_groups.new(name=b)
            vg.add([v.index for v in p.data.vertices], 1.0, 'REPLACE')
        for poly in p.data.polygons:
            poly.use_smooth = False
    for o in bpy.context.scene.objects:
        o.select_set(o in parts or o is body)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()


def add_chain_bones(arm, names, start, direction, seg_len, parent):
    """Append a bone chain (e.g. a tail) to the armature in edit mode."""
    bpy.context.view_layer.objects.active = arm
    for o in bpy.context.scene.objects:
        o.select_set(o is arm)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm.data.edit_bones
    inv = arm.matrix_world.inverted()
    p = eb[parent]
    pos = inv @ start
    d = (inv.to_3x3() @ direction).normalized()
    for n in names:
        b = eb.new(n)
        b.head = pos; b.tail = pos + d * seg_len
        b.parent = p; b.use_connect = p.name != parent
        p = b; pos = b.tail.copy()
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
