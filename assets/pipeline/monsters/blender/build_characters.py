"""
Builds the 12 NPC bodies in Blender and skins them to the existing pipeline rig.

Run inside Blender (Blender 5.x), e.g. through Blender MCP:

    exec(open('<repo>/blender/build_characters.py').read())
    build(['Adventurer'])            # or build() for all 12

For each NPC it imports assets/output/<Name>.glb (skeleton, 7 sockets and 28 clips made by
`npm run build:blockout`), removes the blockout mesh, models a new stylised body from the
concept sheet (one smooth body, head, face, hair, clothes, hats), weights it to the same bones
and exports assets/output-blender/raw/<Name>.glb; `npm run optimize:blender` then compresses,
validates and writes assets/output-blender/ with its manifest. Skeleton, socket and clip names do not change,
so the PixiJS runtime, items and manifest work unchanged.

Frame inside Blender after the glTF import: Z up, the character faces -Y, its left is +X.
Nothing in assets/output is written.
"""

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.environ.get('FCP_ROOT', os.getcwd())
SRC = os.path.join(ROOT, 'assets', 'output')
OUT = os.path.join(ROOT, 'assets', 'output-blender', 'raw')  # then `npm run optimize:blender`
FPS = 50  # every blockout clip lasts a multiple of 0.02 s; other rates cut loop end frames (sprint is 0.52 s)

ALL = ['Adventurer', 'Knight', 'Mage', 'Archer', 'Rogue', 'Dwarf', 'Elf', 'Merchant', 'Healer', 'VillageGuard', 'Alchemist', 'Innkeeper']

# --------------------------------------------------------------------------------------------
# Looks per NPC, from the concept sheet. Colours are sRGB hex.
# --------------------------------------------------------------------------------------------

BASE = {
    'skin': 0xF2C6A0, 'hair': 0x6B3F22, 'shirt': 0xE8D9B5, 'sleeve': 0xE8D9B5, 'forearm': 'skin',
    'hand': 'skin', 'pants': 0x5D6B3A, 'boots': 0x6B4226, 'belt': 0x4A2F1B, 'buckle': 0xC9A43B,
    'hairStyle': 'spiky', 'hat': None, 'extras': [], 'ears': 'round', 'build': 1.0, 'sleeveEnd': 0.86,
}

LOOKS = {
    'Adventurer': {'hand': 0x7A4A28, 'forearm': 'skin', 'extras': ['belt', 'pouch']},
    'Knight': {
        'shirt': 0x3A5AA8, 'sleeve': 0x9AA3AE, 'forearm': 0x9AA3AE, 'hand': 0x6B4A2F, 'pants': 0x2E3F7A, 'boots': 0x9AA3AE,
        'hair': 0x5A3A22, 'hat': 'helmet', 'plume': 0x2F5FD0, 'extras': ['armor', 'pauldrons', 'cape', 'tabard', 'belt'], 'cape': 0x2F4FB0,
    },
    'Mage': {
        'shirt': 0x5B3A9A, 'sleeve': 0x5B3A9A, 'forearm': 0x5B3A9A, 'pants': 0x3F2A6B, 'boots': 0x3B2A1F, 'hair': 0x3B2A20,
        'hairStyle': 'bob', 'hat': 'wizard', 'hatColor': 0x5B3A9A, 'band': 0xC9A43B, 'extras': ['robe', 'belt'], 'robe': 0x5B3A9A, 'buckle': 0xC9A43B,
    },
    'Archer': {
        'shirt': 0x4F7A34, 'sleeve': 0x4F7A34, 'hand': 0x6B4226, 'pants': 0x5C4A2E, 'boots': 0x5A3A22, 'hair': 0xB5652A,
        'hat': 'feather', 'hatColor': 0x4F7A34, 'ears': 'pointy', 'extras': ['quiver', 'tunic', 'belt'], 'tunic': 0x4F7A34,
    },
    'Rogue': {
        'shirt': 0x3A3A44, 'sleeve': 0x2C2C33, 'forearm': 0x2C2C33, 'hand': 0x2A221D, 'pants': 0x3D4A66, 'boots': 0x2A221D,
        'hair': 0x2A1D17, 'hat': 'hood', 'hatColor': 0x3A3A44, 'extras': ['scarf', 'mask', 'belt'], 'scarf': 0x9A2A2A,
    },
    'Dwarf': {
        'shirt': 0x8A5A30, 'sleeve': 0x6B4226, 'forearm': 'skin', 'hand': 0x4A2F1B, 'pants': 0x5A4A3A, 'boots': 0x4A2F1B,
        'hair': 0xC0602A, 'hairStyle': 'bald', 'hat': 'goggles', 'extras': ['beard', 'apron', 'belt'], 'apron': 0x7A4A24, 'build': 1.22,
    },
    'Elf': {
        'shirt': 0x5A7A3A, 'sleeve': 0x5A7A3A, 'hand': 0x5A3A22, 'pants': 0x4A5A2A, 'boots': 0x5A3A22, 'hair': 0xE8C36A,
        'hairStyle': 'ponytail', 'ears': 'pointy', 'extras': ['quiver', 'tunic', 'belt'], 'tunic': 0x5A7A3A,
    },
    'Merchant': {
        'shirt': 0xE8D9B5, 'sleeve': 0xE8D9B5, 'hand': 'skin', 'pants': 0x4A3A2A, 'boots': 0x5A3A22, 'hair': 0x6B3F22,
        'hat': 'wide', 'hatColor': 0x7A4A24, 'extras': ['vest', 'belt', 'pouch'], 'vest': 0x7A4A24,
    },
    'Healer': {
        'shirt': 0xEDE3CC, 'sleeve': 0xEDE3CC, 'forearm': 0xEDE3CC, 'pants': 0xD8CCB0, 'boots': 0x8A6A4A, 'hair': 0x7A4A2A,
        'hairStyle': 'bun', 'extras': ['robe', 'belt'], 'robe': 0xEDE3CC, 'belt': 0x8A5A30,
    },
    'VillageGuard': {
        'shirt': 0x2F4F9A, 'sleeve': 0x9AA3AE, 'forearm': 0x9AA3AE, 'hand': 0x6B4A2F, 'pants': 0x2E3F7A, 'boots': 0x6B4A2F,
        'hair': 0x4A3020, 'hat': 'helmet', 'plume': 0x2F5FD0, 'extras': ['armor', 'pauldrons', 'tabard', 'belt'],
    },
    'Alchemist': {
        'shirt': 0xE8D9B5, 'sleeve': 0xE8D9B5, 'hand': 'skin', 'pants': 0x5A4A3A, 'boots': 0x5A3A22, 'hair': 0x6B4A2A,
        'hat': 'goggles', 'extras': ['vest', 'glasses', 'belt', 'pouch'], 'vest': 0x4F6A34,
    },
    'Innkeeper': {
        'shirt': 0xEDE3CC, 'sleeve': 0xEDE3CC, 'pants': 0x5A3A6A, 'boots': 0x5A3A22, 'hair': 0x7A3F22,
        'hairStyle': 'bun', 'extras': ['skirt', 'apron', 'belt'], 'skirt': 0x6A3A6A, 'apron': 0xF4F0E6, 'belt': 0x6A3A6A,
    },
}

# --------------------------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------------------------


def srgb(hex_color):
    def lin(c):
        c /= 255.0
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (lin((hex_color >> 16) & 255), lin((hex_color >> 8) & 255), lin(hex_color & 255), 1.0)


class Materials:
    """One material per (name, colour) for the current character."""

    def __init__(self, prefix):
        self.prefix = prefix
        self.cache = {}

    def get(self, name, color, roughness=0.8, metallic=0.0, emission=None):
        key = (name, color, roughness, metallic, emission)

        if key in self.cache:
            return self.cache[key]

        mat = bpy.data.materials.new(f'{self.prefix}_{name}')
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = srgb(color)
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Metallic'].default_value = metallic

        if emission is not None:
            bsdf.inputs['Emission Color'].default_value = srgb(emission)
            bsdf.inputs['Emission Strength'].default_value = 1.5

        self.cache[key] = mat
        return mat


def ctx():
    window = bpy.context.window_manager.windows[0]
    return bpy.context.temp_override(window=window, screen=window.screen, scene=bpy.context.scene, view_layer=bpy.context.view_layer)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_object(name, bm, mat, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)

    for poly in me.polygons:
        poly.use_smooth = smooth

    return link(bpy.data.objects.new(name, me))


def transform_bm(bm, matrix):
    bmesh.ops.transform(bm, matrix=matrix, verts=bm.verts)


def placement(loc, scale=(1, 1, 1), rot=(0, 0, 0)):
    """Matrix for scale, then XYZ rotation in degrees, then translation."""
    r = Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
    s = Matrix.Diagonal((scale[0], scale[1], scale[2], 1))
    return Matrix.Translation(loc) @ r @ s


def ellipsoid(name, loc, radii, mat, seg=20, rings=12, rot=(0, 0, 0), smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    transform_bm(bm, placement(loc, radii, rot))
    return mesh_object(name, bm, mat, smooth)


def cone(name, loc, r1, r2, depth, mat, seg=20, rot=(0, 0, 0), caps=True, smooth=True):
    """Along local +Z from loc: radius r1 at the bottom, r2 at the top."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=depth)
    transform_bm(bm, Matrix.Translation((0, 0, depth / 2)))
    transform_bm(bm, placement(loc, (1, 1, 1), rot))
    return mesh_object(name, bm, mat, smooth)


def box(name, loc, size, mat, bevel=0.0, rot=(0, 0, 0), smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    transform_bm(bm, Matrix.Diagonal((size[0], size[1], size[2], 1)))

    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.verts) + list(bm.edges), offset=bevel, segments=2, affect='EDGES', profile=0.5)

    transform_bm(bm, placement(loc, (1, 1, 1), rot))
    return mesh_object(name, bm, mat, smooth or bevel > 0)


def torus(name, loc, major, minor, mat, scale=(1, 1, 1), seg=24, ring=8, rot=(0, 0, 0)):
    bm = bmesh.new()
    grid = []

    for i in range(seg):
        a = 2 * math.pi * i / seg
        row = []

        for j in range(ring):
            b = 2 * math.pi * j / ring
            r = major + minor * math.cos(b)
            row.append(bm.verts.new((r * math.cos(a), r * math.sin(a), minor * math.sin(b))))

        grid.append(row)

    for i in range(seg):
        for j in range(ring):
            bm.faces.new((grid[i][j], grid[(i + 1) % seg][j], grid[(i + 1) % seg][(j + 1) % ring], grid[i][(j + 1) % ring]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    transform_bm(bm, placement(loc, scale, rot))
    return mesh_object(name, bm, mat)


def shell(name, loc, radii, mat, keep, seg=24, rings=16, thickness=0.012):
    """Part of an ellipsoid surface: faces whose centre passes keep(x, y, z) in world space."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    transform_bm(bm, placement(loc, radii))
    drop = [f for f in bm.faces if not keep(*f.calc_center_median())]
    bmesh.ops.delete(bm, geom=drop, context='FACES')
    obj = mesh_object(name, bm, mat)

    if thickness > 0:
        mod = obj.modifiers.new('solidify', 'SOLIDIFY')
        mod.thickness = thickness
        mod.offset = 1.0
        apply_modifiers(obj)

    return obj


def apply_modifiers(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(depsgraph)
    me = bpy.data.meshes.new_from_object(evaluated)
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    bpy.data.meshes.remove(old)


def blob(name, elements, mat, voxel=0.011, faces=1400):
    """
    Smooth organic shape from metaball elements, remeshed to even quads and decimated.
    elements: list of ('ball', loc, radius) | ('capsule', a, b, radius) | ('ellipsoid', loc, radii).
    """
    # A Blender metaball surface sits at about 0.574 x the element radius (threshold 0.6, measured),
    # so radii are scaled up to make `radius` mean the visible size. Overlaps still add a little.
    k = 1.68
    mb = bpy.data.metaballs.new(name)
    mb.resolution = 0.012
    mb.threshold = 0.6
    obj = link(bpy.data.objects.new(name, mb))

    for element in elements:
        kind = element[0]
        el = mb.elements.new()

        if kind == 'ball':
            el.type = 'BALL'
            el.co = element[1]
            el.radius = element[2] * k
        elif kind == 'ellipsoid':
            el.type = 'ELLIPSOID'
            el.co = element[1]
            el.radius = k
            el.size_x, el.size_y, el.size_z = element[2]
        else:
            a, b, radius = Vector(element[1]), Vector(element[2]), element[3]
            el.type = 'CAPSULE'
            el.co = (a + b) / 2
            el.radius = radius * k
            el.size_x = max(0.0, (b - a).length / 2 - radius * 0.6)
            el.rotation = Vector((1, 0, 0)).rotation_difference((b - a).normalized())

    depsgraph = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
    bpy.data.objects.remove(obj)
    bpy.data.metaballs.remove(mb)
    result = link(bpy.data.objects.new(name, me))

    remesh = result.modifiers.new('remesh', 'REMESH')
    remesh.mode = 'VOXEL'
    remesh.voxel_size = voxel
    apply_modifiers(result)

    current = len(result.data.polygons)

    if current > faces:
        dec = result.modifiers.new('decimate', 'DECIMATE')
        dec.ratio = faces / current
        apply_modifiers(result)

    smooth = result.modifiers.new('smooth', 'CORRECTIVE_SMOOTH')
    smooth.iterations = 4
    smooth.use_only_smooth = True
    apply_modifiers(result)
    result.data.materials.append(mat)

    for poly in result.data.polygons:
        poly.use_smooth = True

    return result


def paint_by_height(obj, rules):
    """rules: list of (min_z, material), highest first; a face takes the first rule with centre z >= min_z."""
    me = obj.data
    me.materials.clear()
    index = {}

    for _, mat in rules:
        if mat.name not in index:
            me.materials.append(mat)
            index[mat.name] = len(me.materials) - 1

    for poly in me.polygons:
        z = poly.center.z

        for min_z, mat in rules:
            if z >= min_z:
                poly.material_index = index[mat.name]
                break


# --------------------------------------------------------------------------------------------
# Weights
# --------------------------------------------------------------------------------------------


def smoothstep(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def chain_weights(z, bones, cuts):
    """bones bottom to top; cuts[i] = (z, half_width) between bones[i] and bones[i+1]."""
    ts = [smoothstep(c - h, c + h, z) for c, h in cuts]
    weights = {bones[0]: 1 - ts[0]}

    for k in range(1, len(bones) - 1):
        weights[bones[k]] = ts[k - 1] - ts[k]

    weights[bones[-1]] = ts[-1]
    return {b: w for b, w in weights.items() if w > 1e-3}


class Binder:
    """Collects parts and how each follows the skeleton, then joins and weights them."""

    def __init__(self, joints):
        self.j = joints
        self.parts = []

    def add(self, obj, binding):
        self.parts.append((obj, binding))
        return obj

    def weights_for(self, binding, co):
        j = self.j
        kind = binding[0]

        if kind == 'bone':
            return {binding[1]: 1.0}

        if kind == 'torso':
            return chain_weights(co.z, ['Hips', 'Spine', 'Spine1', 'Neck', 'Head'], [((j['Hips'] + j['Spine']) / 2 + 0.03, 0.05), (j['Spine1'], 0.05), (j['Neck'] - 0.01, 0.025), (j['Head'] + 0.015, 0.015)])

        if kind == 'arm':
            side = binding[1]
            return chain_weights(co.z, [f'{side}Hand', f'{side}ForeArm', f'{side}Arm'], [(j[f'{side}Hand'] - 0.005, 0.02), (j[f'{side}ForeArm'], 0.035)])

        if kind == 'leg':
            side = binding[1]
            return chain_weights(co.z, [f'{side}Foot', f'{side}Leg', f'{side}UpLeg', 'Hips'], [(j[f'{side}Foot'] + 0.01, 0.03), (j[f'{side}Leg'], 0.045), (j[f'{side}UpLeg'] + 0.02, 0.025)])

        if kind == 'skirt':
            # Hips at the waist, sharing with the thigh on the same side further down,
            # so a long robe swings with the legs instead of being pierced by them.
            hips_z = j['Hips']
            down = smoothstep(0.0, 0.45, hips_z - co.z)
            side = 'Left' if co.x > 0 else 'Right'
            share = down * min(1.0, abs(co.x) / 0.12) * 0.75
            out = {'Hips': 1 - share}

            if share > 1e-3:
                out[f'{side}UpLeg'] = share

            return out

        if kind == 'back':
            return chain_weights(co.z, ['Hips', 'Spine', 'Spine1'], [(j['Spine'], 0.06), (j['Spine1'], 0.05)])

        raise ValueError(binding)

    def build(self, name, armature):
        for obj, binding in self.parts:
            me = obj.data
            groups = {}

            for v in me.vertices:
                for bone, w in self.weights_for(binding, obj.matrix_world @ v.co).items():
                    if bone not in groups:
                        groups[bone] = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)

                    groups[bone].add([v.index], w, 'REPLACE')

        objects = [obj for obj, _ in self.parts]
        target = objects[0]

        with ctx():
            with bpy.context.temp_override(active_object=target, object=target, selected_objects=objects, selected_editable_objects=objects):
                bpy.ops.object.join()

        target.name = f'{name}_body'
        target.data.name = f'{name}_body'
        # Not parented: glTF wants skinned meshes at the scene root (the armature modifier is enough).
        target.parent = None
        mod = target.modifiers.new('Armature', 'ARMATURE')
        mod.object = armature
        return target


# --------------------------------------------------------------------------------------------
# The character
# --------------------------------------------------------------------------------------------


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj)

    for collection in (bpy.data.meshes, bpy.data.materials, bpy.data.actions, bpy.data.armatures, bpy.data.metaballs, bpy.data.images):
        for block in list(collection):
            collection.remove(block)

    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def import_rig(name):
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0

    with ctx():
        bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, f'{name}.glb'))

    armature = next(o for o in bpy.data.objects if o.type == 'ARMATURE')

    for obj in list(bpy.data.objects):
        if obj.type != 'ARMATURE':
            bpy.data.objects.remove(obj)

    for bone in armature.data.bones:
        bone.use_deform = not bone.name.startswith('Socket_')

    joints = {b.name: b.head_local.z for b in armature.data.bones}
    return armature, joints


def build_body(name, look, mats, binder, j):
    b = look['build']  # width factor: the dwarf is stocky
    skin = mats.get('skin', look['skin'], 0.65)

    def color(key, roughness=0.85, metallic=0.0):
        value = look[key]

        if value == 'skin':
            return skin

        is_metal = value in (0x9AA3AE, 0xB8C0CC)
        return mats.get(key, value, 0.35 if is_metal else roughness, 0.85 if is_metal else metallic)

    shirt, sleeve, forearm, hand, pants, boots = color('shirt'), color('sleeve'), color('forearm'), color('hand', 0.7), color('pants'), color('boots', 0.6)

    # Torso: pelvis, belly, chest and neck as one smooth shape.
    hips, chest = j['Hips'], j['Spine1']
    torso = blob(f'{name}_torso', [
        ('ellipsoid', (0, 0, hips + 0.035), (0.135 * b, 0.1, 0.1)),
        ('ellipsoid', (0, 0.0, (hips + chest) / 2), (0.135 * b, 0.1, 0.13)),
        ('ellipsoid', (0, 0.0, chest + 0.01), (0.152 * b, 0.105, 0.1)),
        ('capsule', (0, 0.005, j['Neck'] - 0.06), (0, 0.005, j['Head'] + 0.05), 0.048),
    ], shirt, faces=1300)
    paint_by_height(torso, [(j['Neck'] - 0.02, skin), (hips + 0.05, shirt), (-1, pants)])
    binder.add(torso, ('torso',))
    binder.add(torus(f'{name}_collar', (0, 0.004, j['Neck'] - 0.035), 0.06, 0.016, shirt, scale=(1.05, 0.95, 1), seg=20, ring=6), ('torso',))

    for side, sx in (('Left', 1), ('Right', -1)):
        x = 0.214 * sx * (1 + (b - 1) * 0.6)
        sh, el, wr = j[f'{side}Arm'], j[f'{side}ForeArm'], j[f'{side}Hand']
        arm = blob(f'{name}_arm{side}', [
            ('ball', (x - 0.012 * sx, 0, sh - 0.005), 0.062 * b),
            ('capsule', (x, 0, sh - 0.01), (x, 0, el), 0.047 * b),
            ('capsule', (x, 0, el), (x, -0.004, wr + 0.01), 0.042 * b),
            ('ellipsoid', (x + 0.004 * sx, -0.006, wr - 0.05), (0.05 * b, 0.042, 0.064)),
        ], sleeve, faces=520)
        paint_by_height(arm, [(look['sleeveEnd'], sleeve), (wr + 0.005, forearm), (-1, hand)])
        binder.add(arm, ('arm', side))

        if look['forearm'] != look['sleeve']:
            # Rolled sleeve where the sleeve colour ends.
            binder.add(torus(f'{name}_sleevecuff{side}', (x, 0, look['sleeveEnd']), 0.046 * b, 0.014, sleeve, seg=16, ring=6), ('arm', side))

        lx = 0.107 * sx * (1 + (b - 1) * 0.5)
        hip, knee, ankle = j[f'{side}UpLeg'], j[f'{side}Leg'], j[f'{side}Foot']
        leg = blob(f'{name}_leg{side}', [
            ('capsule', (lx, 0, hip + 0.02), (lx, 0, knee), 0.07 * b),
            ('capsule', (lx, 0, knee), (lx, 0, ankle + 0.02), 0.056 * b),
        ], pants, faces=480)
        binder.add(leg, ('leg', side))

        # Boot: a chunky rounded shoe and a cuff, rigid on the foot.
        binder.add(box(f'{name}_boot{side}', (lx, -0.035, 0.055), (0.12 * b, 0.2, 0.11), boots, bevel=0.035), ('bone', f'{side}Foot'))
        binder.add(cone(f'{name}_cuff{side}', (lx, 0, 0.09), 0.066 * b, 0.07 * b, ankle + 0.08 - 0.09, boots, seg=16), ('bone', f'{side}Foot'))
        binder.add(torus(f'{name}_cufftop{side}', (lx, 0, ankle + 0.08), 0.068 * b, 0.014, boots, seg=16, ring=6), ('bone', f'{side}Foot'))

    return skin


def build_head(name, look, mats, binder, j, skin):
    hc = Vector((0, 0, j['Head'] + 0.21))
    hair = mats.get('hair', look['hair'], 0.75)
    dark = mats.get('eye', 0x2A1D17, 0.3)
    white = mats.get('eyeShine', 0xFFFFFF, 0.2)
    head = lambda obj: binder.add(obj, ('bone', 'Head'))

    head(ellipsoid(f'{name}_head', hc, (0.205, 0.19, 0.2), skin, seg=28, rings=18))
    # Cheeks give the chibi face its round jaw.
    head(ellipsoid(f'{name}_jaw', hc + Vector((0, -0.02, -0.075)), (0.17, 0.155, 0.13), skin, seg=24, rings=14))

    for sx in (1, -1):
        head(ellipsoid(f'{name}_eye', hc + Vector((0.072 * sx, -0.172, -0.01)), (0.027, 0.014, 0.038), dark, seg=12, rings=8))
        head(ellipsoid(f'{name}_shine', hc + Vector((0.064 * sx, -0.184, 0.008)), (0.009, 0.005, 0.01), white, seg=8, rings=6))
        head(box(f'{name}_brow', hc + Vector((0.074 * sx, -0.176, 0.052)), (0.05, 0.012, 0.012), hair, bevel=0.004, rot=(0, -8 * sx, 0)))

        if look['ears'] == 'pointy':
            head(cone(f'{name}_ear', hc + Vector((0.19 * sx, 0.01, -0.005)), 0.03, 0.002, 0.11, skin, seg=10, rot=(0, 70 * sx, 0)))
        else:
            head(ellipsoid(f'{name}_ear', hc + Vector((0.198 * sx, 0.005, -0.015)), (0.025, 0.035, 0.045), skin, seg=10, rings=8))

    head(ellipsoid(f'{name}_nose', hc + Vector((0, -0.192, -0.045)), (0.02, 0.016, 0.016), skin, seg=10, rings=6))
    head(ellipsoid(f'{name}_mouth', hc + Vector((0, -0.165, -0.098)), (0.026, 0.008, 0.007), mats.get('mouth', 0x8A3A2A, 0.5), seg=10, rings=6))

    style = look['hairStyle']

    if style != 'bald':
        # Cap over the skull, open at the face.
        face_open = lambda x, y, z: not (y < -0.04 and z < hc.z + 0.06) and z > hc.z - (0.12 if style in ('bob', 'bun', 'ponytail') else 0.06)
        head(shell(f'{name}_hair', hc + Vector((0, 0.012, 0.012)), (0.218, 0.208, 0.214), hair, face_open, thickness=0.02))

    if style == 'spiky':
        # Tufts swept up and back from the forehead, as on the concept sheet.
        tufts = [(0.0, -0.17, 0.1, -75, 0, 0.05), (0.06, -0.165, 0.09, -75, 18, 0.045), (-0.06, -0.165, 0.09, -75, -18, 0.045),
                 (0.11, -0.13, 0.08, -60, 40, 0.04), (-0.11, -0.13, 0.08, -60, -40, 0.04), (0.03, -0.08, 0.19, -35, 10, 0.055),
                 (-0.05, -0.05, 0.2, -30, -12, 0.055), (0.08, 0.04, 0.19, 10, 30, 0.05), (-0.08, 0.05, 0.19, 10, -30, 0.05), (0.0, 0.12, 0.16, 50, 0, 0.055)]

        for i, (ax, ay, az, tilt_x, tilt_y, radius) in enumerate(tufts):
            head(cone(f'{name}_spike{i}', hc + Vector((ax, ay, az)), radius, 0.004, 0.085, hair, seg=8, rot=(tilt_x, tilt_y, 0)))
    elif style == 'bob':
        for sx in (1, -1):
            head(ellipsoid(f'{name}_lock', hc + Vector((0.16 * sx, -0.02, -0.08)), (0.06, 0.09, 0.11), hair, seg=14, rings=10))
    elif style == 'bun':
        head(ellipsoid(f'{name}_bun', hc + Vector((0, 0.17, 0.12)), (0.08, 0.075, 0.08), hair, seg=16, rings=10))
        head(ellipsoid(f'{name}_fringe', hc + Vector((0.05, -0.16, 0.11)), (0.11, 0.05, 0.05), hair, seg=14, rings=8, rot=(0, -15, 0)))
    elif style == 'ponytail':
        head(cone(f'{name}_tail', hc + Vector((0, 0.19, 0.06)), 0.055, 0.02, 0.3, hair, seg=14, rot=(155, 0, 0)))
        head(ellipsoid(f'{name}_fringe', hc + Vector((-0.05, -0.16, 0.11)), (0.12, 0.05, 0.05), hair, seg=14, rings=8, rot=(0, 15, 0)))

    hat = look['hat']

    if hat == 'helmet':
        steel = mats.get('steel', 0xB8C0CC, 0.3, 0.9)
        plume = mats.get('plume', look['plume'], 0.8)
        head(shell(f'{name}_helmet', hc + Vector((0, 0.01, 0.02)), (0.235, 0.228, 0.232), steel, lambda x, y, z: z > hc.z + 0.02 or (y > -0.06 and z > hc.z - 0.12), thickness=0.018))
        head(box(f'{name}_visor', hc + Vector((0, -0.215, 0.06)), (0.3, 0.03, 0.03), steel, bevel=0.01))
        head(ellipsoid(f'{name}_crest', hc + Vector((0, 0.0, 0.24)), (0.025, 0.16, 0.05), steel, seg=14, rings=8))
        head(ellipsoid(f'{name}_plume', hc + Vector((0, 0.06, 0.32)), (0.045, 0.16, 0.1), plume, seg=14, rings=10, rot=(-25, 0, 0)))
    elif hat == 'wizard':
        cloth = mats.get('hat', look['hatColor'], 0.85)
        band = mats.get('band', look['band'], 0.4, 0.6)
        head(cone(f'{name}_brim', hc + Vector((0, 0, 0.12)), 0.34, 0.3, 0.025, cloth, seg=28))
        head(cone(f'{name}_hatcone', hc + Vector((0, 0.01, 0.14)), 0.2, 0.012, 0.42, cloth, seg=24, rot=(-14, 0, 0)))
        head(torus(f'{name}_band', hc + Vector((0, 0.005, 0.17)), 0.19, 0.016, band, seg=24, ring=6, rot=(-4, 0, 0)))
    elif hat == 'feather':
        cloth = mats.get('hat', look['hatColor'], 0.85)
        head(ellipsoid(f'{name}_cap', hc + Vector((0, 0.02, 0.15)), (0.22, 0.24, 0.12), cloth, seg=22, rings=12, rot=(-10, 0, 0)))
        head(cone(f'{name}_tip', hc + Vector((0, 0.1, 0.2)), 0.08, 0.005, 0.22, cloth, seg=12, rot=(-70, 0, 0)))
        head(ellipsoid(f'{name}_feather', hc + Vector((0.17, 0.06, 0.22)), (0.02, 0.12, 0.03), mats.get('feather', 0xD04A2A, 0.8), seg=10, rings=6, rot=(30, 0, 20)))
    elif hat == 'hood':
        cloth = mats.get('hood', look['hatColor'], 0.9)
        head(shell(f'{name}_hood', hc + Vector((0, 0.025, 0.02)), (0.245, 0.24, 0.245), cloth, lambda x, y, z: not (y < -0.02 and abs(x) < 0.17 and z < hc.z + 0.13 and z > hc.z - 0.2), thickness=0.02))
        head(cone(f'{name}_hoodtip', hc + Vector((0, 0.2, 0.08)), 0.09, 0.01, 0.2, cloth, seg=12, rot=(120, 0, 0)))
    elif hat == 'wide':
        cloth = mats.get('hat', look['hatColor'], 0.8)
        head(cone(f'{name}_brim', hc + Vector((0, 0, 0.13)), 0.36, 0.34, 0.025, cloth, seg=32, rot=(-6, 0, 0)))
        head(cone(f'{name}_crown', hc + Vector((0, 0.01, 0.14)), 0.19, 0.16, 0.14, cloth, seg=24, rot=(-6, 0, 0)))
        head(torus(f'{name}_hatband', hc + Vector((0, 0.01, 0.17)), 0.185, 0.014, mats.get('hatband', 0x3A2416, 0.6), seg=24, ring=6, rot=(-6, 0, 0)))
        head(ellipsoid(f'{name}_feather', hc + Vector((0.16, 0.06, 0.26)), (0.018, 0.13, 0.03), mats.get('feather', 0xF4F0E6, 0.8), seg=10, rings=6, rot=(40, 0, 15)))
    elif hat == 'goggles':
        strap = mats.get('strap', 0x4A2F1B, 0.6)
        brass = mats.get('brass', 0xC9A43B, 0.35, 0.8)
        lens = mats.get('lens', 0x7FC8E8, 0.1, 0.0)
        head(torus(f'{name}_strap', hc + Vector((0, 0, 0.1)), 0.215, 0.014, strap, seg=28, ring=6))

        for sx in (1, -1):
            head(torus(f'{name}_goggle', hc + Vector((0.07 * sx, -0.19, 0.12)), 0.042, 0.013, brass, seg=16, ring=6, rot=(80, 0, 0)))
            head(ellipsoid(f'{name}_lens', hc + Vector((0.07 * sx, -0.192, 0.12)), (0.04, 0.012, 0.04), lens, seg=12, rings=8))

    extras = look['extras']

    if 'glasses' in extras:
        brass = mats.get('brass', 0xC9A43B, 0.35, 0.8)

        for sx in (1, -1):
            head(torus(f'{name}_glass', hc + Vector((0.072 * sx, -0.19, -0.01)), 0.038, 0.007, brass, seg=16, ring=5, rot=(85, 0, 0)))

    if 'beard' in extras:
        beard = mats.get('beard', look['hair'], 0.9)
        head(ellipsoid(f'{name}_beard', hc + Vector((0, -0.12, -0.15)), (0.17, 0.12, 0.17), beard, seg=20, rings=12))
        head(ellipsoid(f'{name}_moustache', hc + Vector((0, -0.18, -0.07)), (0.1, 0.04, 0.03), beard, seg=14, rings=8))

    if 'mask' in extras:
        head(shell(f'{name}_mask', hc, (0.212, 0.198, 0.208), mats.get('scarf', look['scarf'], 0.85), lambda x, y, z: y < -0.05 and hc.z - 0.17 < z < hc.z - 0.04, thickness=0.012))


def build_outfit(name, look, mats, binder, j):
    extras = look['extras']
    b = look['build']
    hips, chest = j['Hips'], j['Spine1']
    gold = mats.get('buckle', look['buckle'], 0.35, 0.8)
    steel = mats.get('steel', 0xB8C0CC, 0.3, 0.9)

    if 'belt' in extras:
        belt = mats.get('belt', look['belt'], 0.6)
        binder.add(torus(f'{name}_belt', (0, 0, hips + 0.06), 0.132 * b, 0.022, belt, scale=(1, 0.78, 1), seg=28, ring=6), ('bone', 'Hips'))
        binder.add(box(f'{name}_buckle', (0, -0.108, hips + 0.06), (0.06, 0.02, 0.05), gold, bevel=0.006), ('bone', 'Hips'))

    if 'pouch' in extras:
        binder.add(box(f'{name}_pouch', (-0.12 * b, -0.04, hips + 0.02), (0.06, 0.05, 0.07), mats.get('pouch', 0x7A4A28, 0.7), bevel=0.012), ('bone', 'Hips'))

    if 'robe' in extras:
        robe = mats.get('robe', look['robe'], 0.85)
        top = hips + 0.12
        binder.add(cone(f'{name}_robe', (0, 0.0, 0.05), 0.27 * b, 0.145 * b, top - 0.05, robe, seg=28, caps=False), ('skirt',))
        binder.add(shell(f'{name}_robetop', (0, 0, chest - 0.02), (0.175 * b, 0.128, 0.18), robe, lambda x, y, z: z > top - 0.02 and z < j['Neck'] - 0.02, thickness=0.008), ('torso',))

    if 'skirt' in extras:
        cloth = mats.get('skirt', look['skirt'], 0.85)
        binder.add(cone(f'{name}_skirt', (0, 0.0, 0.3), 0.23 * b, 0.145 * b, hips + 0.09 - 0.3, cloth, seg=28, caps=False), ('skirt',))

    if 'tunic' in extras:
        cloth = mats.get('tunic', look['tunic'], 0.85)
        binder.add(cone(f'{name}_tunic', (0, 0.0, hips - 0.14), 0.18 * b, 0.142 * b, 0.2, cloth, seg=24, caps=False), ('skirt',))

    if 'tabard' in extras:
        cloth = mats.get('tabard', look['shirt'], 0.85)
        binder.add(box(f'{name}_tabard', (0, -0.112, hips - 0.08), (0.17, 0.015, 0.26), cloth, bevel=0.005), ('skirt',))
        binder.add(box(f'{name}_emblem', (0, -0.122, chest - 0.02), (0.07, 0.01, 0.08), gold, bevel=0.01), ('torso',))

    if 'armor' in extras:
        binder.add(shell(f'{name}_breastplate', (0, -0.005, chest - 0.04), (0.18 * b, 0.135, 0.17), steel, lambda x, y, z: hips + 0.06 < z < j['Neck'] - 0.03, thickness=0.01), ('torso',))

    if 'pauldrons' in extras:
        for side, sx in (('Left', 1), ('Right', -1)):
            binder.add(shell(f'{name}_pauldron{side}', (0.215 * sx, 0, j[f'{side}Arm'] + 0.005), (0.085, 0.085, 0.075), steel, lambda x, y, z, s=j[f'{side}Arm']: z > s - 0.02, thickness=0.01), ('bone', f'{side}Arm'))

    if 'cape' in extras:
        cape = mats.get('cape', look['cape'], 0.85)
        bm = bmesh.new()
        rows, cols = 8, 7
        grid = []

        for r in range(rows + 1):
            t = r / rows
            z = j['Neck'] - 0.04 - t * (j['Neck'] - 0.04 - 0.3)
            width = 0.15 + 0.1 * t
            row = []

            for c in range(cols + 1):
                u = c / cols * 2 - 1
                row.append(bm.verts.new((u * width, 0.13 + 0.05 * t + 0.03 * (1 - u * u), z)))

            grid.append(row)

        for r in range(rows):
            for c in range(cols):
                bm.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))

        obj = mesh_object(f'{name}_cape', bm, cape)
        mod = obj.modifiers.new('solidify', 'SOLIDIFY')
        mod.thickness = 0.01
        apply_modifiers(obj)
        binder.add(obj, ('back',))

    if 'vest' in extras:
        vest = mats.get('vest', look['vest'], 0.8)
        binder.add(shell(f'{name}_vest', (0, 0, chest - 0.05), (0.172 * b, 0.126, 0.18), vest, lambda x, y, z: hips + 0.04 < z < j['Neck'] - 0.04 and not (y < 0 and abs(x) < 0.035), thickness=0.008), ('torso',))

    if 'apron' in extras:
        apron = mats.get('apron', look['apron'], 0.85)
        binder.add(box(f'{name}_apron', (0, -0.125 * (1 + (b - 1) * 0.5), hips - 0.08), (0.2 * b, 0.012, 0.42), apron, bevel=0.004), ('skirt',))

    if 'scarf' in extras:
        binder.add(torus(f'{name}_scarf', (0, 0, j['Neck'] - 0.01), 0.07, 0.03, mats.get('scarf', look['scarf'], 0.85), seg=20, ring=8), ('bone', 'Spine1'))

    if 'quiver' in extras:
        leather = mats.get('quiver', 0x6B4226, 0.7)
        binder.add(cone(f'{name}_quiver', (0.06, 0.15, chest - 0.2), 0.045, 0.05, 0.36, leather, seg=14, rot=(10, 0, -25)), ('bone', 'Spine1'))

        for i, dx in enumerate((-0.02, 0.0, 0.02)):
            binder.add(cone(f'{name}_fletch{i}', (0.06 - 0.16 + dx, 0.2, chest + 0.16), 0.015, 0.002, 0.06, mats.get('fletch', 0xEDE3CC, 0.8), seg=6, rot=(10, 0, -25)), ('bone', 'Spine1'))


def export(name, armature):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.glb')

    for obj in bpy.data.objects:
        obj.select_set(obj == armature or any(m.type == 'ARMATURE' and m.object == armature for m in getattr(obj, 'modifiers', [])))

    with ctx():
        bpy.ops.export_scene.gltf(
            filepath=path, export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='ACTIONS',
            export_skins=True, export_yup=True, export_apply=False, export_force_sampling=True, export_frame_step=1,
            export_def_bones=False, export_optimize_animation_size=True, export_extras=False, export_materials='EXPORT',
        )

    return path


def build_one(name):
    clear_scene()
    look = dict(BASE)
    look.update(LOOKS.get(name, {}))
    armature, joints = import_rig(name)
    mats = Materials(name)
    binder = Binder(joints)
    skin = build_body(name, look, mats, binder, joints)
    build_head(name, look, mats, binder, joints, skin)
    build_outfit(name, look, mats, binder, joints)
    body = binder.build(name, armature)
    tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    path = export(name, armature)
    return {'name': name, 'triangles': tris, 'vertices': len(body.data.vertices), 'file': path, 'bytes': os.path.getsize(path)}


def build(names=None):
    results = []

    for name in names or ALL:
        results.append(build_one(name))
        print(results[-1])

    return results
