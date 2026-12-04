"""
Builds the monster and boss set in Blender: mesh, rig, weights and hand-keyed clips.

Run inside Blender 5.x (Blender MCP or Scripting), or headless with the `bpy` module from PyPI:

    exec(open('<repo>/blender/build_monsters.py').read())
    build()                    # all monsters, or build(['Slime'])

    FCP_ROOT=<repo> python blender/build_monsters.py [Name ...]    # with `pip install bpy==5.3.0`

Each monster gets its own skeleton, so nothing depends on assets/output. Humanoid monsters
(Goblin, StoneGolem) use Mixamo bone names, a T-pose bind pose and the 7 equipment sockets,
so Mixamo clips retarget onto them like onto the NPCs. Beasts (Slime, Wolf) use their own bones.
Output: assets/output-monsters/raw/<Name>.glb; then `npm run optimize:monsters`.

Frame: Z up, the monster faces -Y, its left is +X (same as build_characters.py).
Clip poses are written as rotations about armature axes, in degrees, on top of a base pose:
  +X pitches a bone forward (spine bows, a hanging leg or arm swings back), -X swings a hanging limb forward;
  +Z turns left; +Y leans an upright bone to the monster's left.
"""

import math
import os
import random
import sys

import bpy  # first: with the PyPI bpy module, bmesh and mathutils load after it
import bmesh
from mathutils import Euler, Matrix, Quaternion, Vector

ROOT = os.environ.get('FCP_ROOT') or (os.path.dirname(os.path.dirname(os.path.abspath(__file__))) if '__file__' in globals() else os.getcwd())
OUT = os.path.join(ROOT, 'assets', 'output-monsters', 'raw')
FPS = 30
ALL = ['Slime', 'Goblin', 'Wolf', 'StoneGolem']

# Shared modelling helpers (srgb, Materials, ellipsoid, cone, box, torus, blob, ...) from the NPC script.
_helpers = {'__name__': 'fcp_helpers'}
exec(open(os.path.join(ROOT, 'blender', 'build_characters.py')).read(), _helpers)
srgb = _helpers['srgb']
Materials = _helpers['Materials']
ellipsoid = _helpers['ellipsoid']
cone = _helpers['cone']
box = _helpers['box']
torus = _helpers['torus']
blob = _helpers['blob']
mesh_object = _helpers['mesh_object']
transform_bm = _helpers['transform_bm']
placement = _helpers['placement']
clear_scene = _helpers['clear_scene']
paint_by_height = _helpers['paint_by_height']

# --------------------------------------------------------------------------------------------
# Rig, weights, clips
# --------------------------------------------------------------------------------------------


def make_armature(name, bones):
    """bones: list of (name, head, tail, parent). Roll 0 everywhere, so an upright bone's axes match the armature's."""
    data = bpy.data.armatures.new(name)
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')

    for bone_name, head, tail, parent in bones:
        eb = data.edit_bones.new(bone_name)
        eb.head = head
        eb.tail = tail
        eb.roll = 0.0
        eb.use_connect = False
        eb.use_deform = not bone_name.startswith('Socket_')

        if parent:
            eb.parent = data.edit_bones[parent]

    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


def gltf_to_blender(v):
    """Bind-pose frame of SOCKET_SPECS (+Y up, +Z forward, +X left) to this file's frame."""
    return Vector((v[0], -v[2], v[1]))


# SOCKET_SPECS from src/config/equipment-slots.ts: (socket, Mixamo bone, offset in metres, glTF frame).
SOCKETS = [
    ('Socket_Head', 'Head', (0, 0.12, 0.01)),
    ('Socket_Body', 'Spine2', (0, 0, 0)),
    ('Socket_Hands', 'RightHand', (-0.04, 0, 0)),
    ('Socket_Feet', 'RightFoot', (0, 0, 0)),
    ('Socket_Back', 'Spine2', (0, 0, -0.15)),
    ('Socket_MainHand', 'RightHand', (-0.08, -0.02, 0)),
    ('Socket_OffHand', 'LeftHand', (0.08, -0.02, 0)),
]


def humanoid_bones(j):
    """Mixamo-named T-pose skeleton plus the 7 sockets. j maps joint name to its head position."""
    chain = [
        ('Hips', None, 'Spine'), ('Spine', 'Hips', 'Spine1'), ('Spine1', 'Spine', 'Spine2'), ('Spine2', 'Spine1', 'Neck'),
        ('Neck', 'Spine2', 'Head'), ('Head', 'Neck', 'HeadTop'),
    ]

    for side in ('Left', 'Right'):
        chain += [
            (f'{side}Shoulder', 'Spine2', f'{side}Arm'), (f'{side}Arm', f'{side}Shoulder', f'{side}ForeArm'),
            (f'{side}ForeArm', f'{side}Arm', f'{side}Hand'), (f'{side}Hand', f'{side}ForeArm', f'{side}HandEnd'),
            (f'{side}UpLeg', 'Hips', f'{side}Leg'), (f'{side}Leg', f'{side}UpLeg', f'{side}Foot'),
            (f'{side}Foot', f'{side}Leg', f'{side}ToeBase'), (f'{side}ToeBase', f'{side}Foot', f'{side}ToeEnd'),
        ]

    bones = [(n, j[n], j[t], p) for n, p, t in chain]
    heads = {n: Vector(j[n]) for n, _, _ in chain}

    for socket, bone, offset in SOCKETS:
        head = heads[bone] + gltf_to_blender(offset)
        bones.append((socket, head, head + Vector((0, 0, 0.05)), bone))

    return bones


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (a + ab * t - p).length


class Binder:
    """Parts and how each follows the skeleton: ('bone', name) rigidly, or ('near', [bones], power) by distance to bone segments."""

    def __init__(self, armature):
        self.armature = armature
        self.parts = []
        self.segments = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in armature.data.bones}

    def add(self, obj, binding):
        self.parts.append((obj, binding))
        return obj

    def weights_for(self, binding, co):
        if binding[0] == 'bone':
            return {binding[1]: 1.0}

        power = binding[2] if len(binding) > 2 else 4
        scored = sorted(((b, 1.0 / max(seg_dist(co, *self.segments[b]), 1e-3) ** power) for b in binding[1]), key=lambda x: -x[1])[:3]
        total = sum(w for _, w in scored)
        kept = [(b, w / total) for b, w in scored if w / total > 0.04]
        total = sum(w for _, w in kept)
        return {b: w / total for b, w in kept}

    def build(self, name):
        for obj, binding in self.parts:
            groups = {}

            for v in obj.data.vertices:
                for bone, w in self.weights_for(binding, obj.matrix_world @ v.co).items():
                    if bone not in groups:
                        groups[bone] = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)

                    groups[bone].add([v.index], w, 'REPLACE')

        objects = [obj for obj, _ in self.parts]
        target = objects[0]

        with bpy.context.temp_override(active_object=target, object=target, selected_objects=objects, selected_editable_objects=objects):
            bpy.ops.object.join()

        target.name = f'{name}_body'
        target.data.name = f'{name}_body'
        target.parent = None
        mod = target.modifiers.new('Armature', 'ARMATURE')
        mod.object = self.armature
        return target


def rot(r):
    return Euler([math.radians(a) for a in r], 'XYZ').to_quaternion()


def add_pose(*poses):
    """Sums pose dicts: rotations and locations add component-wise, squash factors multiply."""
    out = {}

    for pose in poses:
        for k, v in pose.items():
            if k not in out:
                out[k] = tuple(v)
            elif k.startswith('sq:'):
                out[k] = tuple(a * b for a, b in zip(out[k], v))
            else:
                out[k] = tuple(a + b for a, b in zip(out[k], v))

    return out


def key_clip(armature, name, duration, keys, base, loop):
    """
    keys: list of (time s, pose). A pose maps a bone to (rx, ry, rz) degrees about armature axes,
    'loc:<bone>' to an offset in metres (armature axes), 'sq:<bone>' to (across, along) scale.
    Every deform bone is keyed at every key time; a bone missing from a pose returns to the base pose.
    """
    rest = {b.name: b.matrix_local.to_quaternion() for b in armature.data.bones}
    bones = [pb for pb in armature.pose.bones if not pb.name.startswith('Socket_')]
    moved = {k.split(':')[1] for _, pose in keys for k in list(pose) + list(base) if k.startswith('loc:')}
    squashed = {k.split(':')[1] for _, pose in keys for k in pose if k.startswith('sq:')}

    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    ad = armature.animation_data or armature.animation_data_create()
    ad.action = action
    last = {}

    for t, pose in keys:
        frame = round(t * FPS)

        for pb in bones:
            n = pb.name
            r = rest[n]
            q = r.inverted() @ (rot(pose.get(n, (0, 0, 0))) @ rot(base.get(n, (0, 0, 0)))) @ r

            if n in last and last[n].dot(q) < 0:
                q.negate()

            last[n] = q
            pb.rotation_mode = 'QUATERNION'
            pb.rotation_quaternion = q
            pb.keyframe_insert('rotation_quaternion', frame=frame, group=n)

            if n in moved:
                offset = Vector(base.get(f'loc:{n}', (0, 0, 0))) + Vector(pose.get(f'loc:{n}', (0, 0, 0)))
                pb.location = r.inverted() @ offset
                pb.keyframe_insert('location', frame=frame, group=n)

            if n in squashed:
                across, along = pose.get(f'sq:{n}', (1, 1))
                pb.scale = (across, along, across)
                pb.keyframe_insert('scale', frame=frame, group=n)

    from bpy_extras import anim_utils

    bag = anim_utils.action_get_channelbag_for_slot(action, ad.action_slot)

    for fc in bag.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'BEZIER'
            kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'

        if loop:
            fc.modifiers.new('CYCLES')

        fc.update()

    action.frame_range = (0, round(duration * FPS))
    action.use_frame_range = True
    action.use_cyclic = loop
    return action


def cycle(period, steps, fn):
    """Keys for a looping clip: fn(phase in [0, 1)) -> pose, sampled at `steps` points plus the closing key."""
    return [(period * i / steps, fn((i % steps) / steps)) for i in range(steps + 1)]


def rock(name, loc, radii, mat, seed, rot_deg=(0, 0, 0), subdiv=2, jitter=0.16):
    """Faceted boulder: an icosphere with jittered vertices, flat shaded."""
    rnd = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)

    for v in bm.verts:
        v.co *= 1.0 + rnd.uniform(-jitter, jitter)

    # Flatten a little top and bottom, so stacked rocks read as cut stone, not balls.
    for v in bm.verts:
        v.co.z = math.copysign(min(abs(v.co.z), 0.82), v.co.z)

    transform_bm(bm, placement(loc, radii, rot_deg))
    return mesh_object(name, bm, mat, smooth=False)


def glow(mats, name, color, strength):
    mat = mats.get(name, color, 0.4, 0.0, emission=color)
    mat.node_tree.nodes.get('Principled BSDF').inputs['Emission Strength'].default_value = strength
    return mat


# --------------------------------------------------------------------------------------------
# Slime: small hopping blob. Bones Root > Body > Top; squash and stretch through bone scale.
# --------------------------------------------------------------------------------------------


def build_slime():
    arm = make_armature('Slime', [
        ('Root', (0, 0, 0), (0, 0, 0.1), None),
        ('Body', (0, 0, 0.1), (0, 0, 0.3), 'Root'),
        ('Top', (0, 0, 0.3), (0, 0, 0.55), 'Body'),
    ])
    mats = Materials('Slime')
    jelly = mats.get('jelly', 0x56C95A, 0.18)
    binder = Binder(arm)
    body = blob('Slime_body', [('ellipsoid', (0, 0, 0.22), (0.34, 0.34, 0.22)), ('ball', (0, 0, 0.36), 0.2), ('ball', (0, 0, 0.47), 0.09)], jelly, voxel=0.012, faces=1600)
    paint_by_height(body, [(0.06, jelly), (-1, mats.get('jellyBase', 0x3E9E45, 0.25))])
    binder.add(body, ('near', ['Root', 'Body', 'Top'], 3))
    white = mats.get('eyeWhite', 0xFFFFFF, 0.3)
    black = mats.get('pupil', 0x16181C, 0.3)

    for side in (1, -1):
        binder.add(ellipsoid(f'Slime_eye{side}', (0.1 * side, -0.27, 0.31), (0.065, 0.04, 0.08), white, seg=16, rings=10), ('bone', 'Body'))
        binder.add(ellipsoid(f'Slime_pupil{side}', (0.095 * side, -0.303, 0.3), (0.035, 0.015, 0.048), black, seg=12, rings=8), ('bone', 'Body'))
        binder.add(ellipsoid(f'Slime_glint{side}', (0.08 * side, -0.316, 0.325), (0.012, 0.006, 0.014), white, seg=8, rings=6), ('bone', 'Body'))

    binder.add(torus('Slime_mouth', (0, -0.3, 0.215), 0.035, 0.009, black, scale=(1, 0.5, 0.6), seg=16, ring=6, rot=(90, 0, 0)), ('bone', 'Body'))
    binder.build('Slime')

    base = {}
    clips = [
        ('idle', 1.2, True, [(0, {}), (0.6, {'sq:Body': (1.06, 0.92), 'Top': (4, 0, 0)}), (1.2, {})]),
        ('walk', 0.8, True, [
            (0, {'sq:Body': (1.14, 0.84)}),
            (0.15, {'sq:Body': (0.9, 1.14), 'loc:Root': (0, 0, 0.04)}),
            (0.4, {'sq:Body': (0.96, 1.06), 'loc:Root': (0, 0, 0.16), 'Body': (6, 0, 0)}),
            (0.65, {'sq:Body': (0.94, 1.08), 'loc:Root': (0, 0, 0.02)}),
            (0.8, {'sq:Body': (1.14, 0.84)}),
        ]),
        ('run', 0.5, True, [
            (0, {'sq:Body': (1.18, 0.8), 'Body': (10, 0, 0)}),
            (0.08, {'sq:Body': (0.86, 1.2), 'loc:Root': (0, 0, 0.05), 'Body': (14, 0, 0)}),
            (0.25, {'sq:Body': (0.94, 1.08), 'loc:Root': (0, 0, 0.22), 'Body': (12, 0, 0)}),
            (0.42, {'sq:Body': (0.92, 1.1), 'loc:Root': (0, 0, 0.03), 'Body': (8, 0, 0)}),
            (0.5, {'sq:Body': (1.18, 0.8), 'Body': (10, 0, 0)}),
        ]),
        ('attack', 0.9, False, [
            (0, {}),
            (0.3, {'sq:Body': (1.2, 0.76), 'Body': (-14, 0, 0), 'loc:Root': (0, 0.06, 0)}),
            (0.42, {'sq:Body': (0.84, 1.22), 'Body': (22, 0, 0), 'loc:Root': (0, -0.32, 0.14)}),
            (0.55, {'sq:Body': (1.18, 0.84), 'Body': (10, 0, 0), 'loc:Root': (0, -0.34, 0)}),
            (0.9, {}),
        ]),
        ('hit', 0.45, False, [
            (0, {}),
            (0.08, {'sq:Body': (1.16, 0.8), 'Body': (-16, 0, 0), 'loc:Root': (0, 0.08, 0)}),
            (0.25, {'sq:Body': (0.94, 1.08), 'Body': (-5, 0, 0), 'loc:Root': (0, 0.05, 0)}),
            (0.45, {}),
        ]),
        ('death', 1.2, False, [
            (0, {}),
            (0.15, {'sq:Body': (0.88, 1.16), 'loc:Root': (0, 0, 0.05)}),
            (0.4, {'sq:Body': (1.3, 0.6), 'sq:Top': (1.1, 0.8)}),
            (0.8, {'sq:Body': (1.6, 0.26), 'sq:Top': (1.2, 0.5)}),
            (1.2, {'sq:Body': (1.75, 0.12), 'sq:Top': (1.25, 0.4)}),
        ]),
        ('spawn', 1.0, False, [
            (0, {'sq:Body': (1.75, 0.12), 'sq:Top': (1.25, 0.4)}),
            (0.45, {'sq:Body': (0.84, 1.26), 'loc:Root': (0, 0, 0.06)}),
            (0.7, {'sq:Body': (1.12, 0.88)}),
            (1.0, {}),
        ]),
    ]
    return arm, base, clips


# --------------------------------------------------------------------------------------------
# Humanoid locomotion, shared by Goblin and StoneGolem
# --------------------------------------------------------------------------------------------


def biped_gait(stride, knee, arm_swing, bob, lean, sway=0.0, twist=0.0, foot_extra=0.0):
    def pose(phase):
        a = 2 * math.pi * phase
        out = {'loc:Hips': (sway * math.sin(a), 0, bob * (0.5 - 0.5 * math.cos(2 * a)) - bob * 0.5), 'Spine': (lean, sway * 60 * math.sin(a), twist * math.cos(a))}
        out['Spine2'] = (0, 0, -twist * 1.5 * math.cos(a))

        for side, off in (('Left', 0.0), ('Right', math.pi)):
            s = a + off
            swing = -stride * math.cos(s)  # forward (negative) at phase 0 for the left leg
            bend = knee * max(0.0, -math.sin(s)) + 6
            out[f'{side}UpLeg'] = (swing - bend * 0.35, 0, 0)
            out[f'{side}Leg'] = (bend, 0, 0)
            out[f'{side}Foot'] = (-(swing * 0.5) - bend * 0.45 + foot_extra * max(0.0, math.sin(s)), 0, 0)
            out[f'{side}Arm'] = (-arm_swing * math.cos(s + math.pi), 0, 0)

        return out

    return pose


def humanoid_base(arm_down, elbow, spine=(0, 0, 0), spine2=(0, 0, 0), neck=(0, 0, 0), head=(0, 0, 0), crouch=0.0, hips_drop=0.0):
    return {
        'LeftArm': (0, arm_down, 0), 'RightArm': (0, -arm_down, 0),
        'LeftForeArm': (0, 0, -elbow), 'RightForeArm': (0, 0, elbow),
        'Spine': spine, 'Spine2': spine2, 'Neck': neck, 'Head': head,
        'LeftUpLeg': (-crouch, 0, 0), 'RightUpLeg': (-crouch, 0, 0),
        'LeftLeg': (crouch * 1.9, 0, 0), 'RightLeg': (crouch * 1.9, 0, 0),
        'LeftFoot': (-crouch * 0.9, 0, 0), 'RightFoot': (-crouch * 0.9, 0, 0),
        'loc:Hips': (0, 0, -hips_drop),
    }


def mirror(pose):
    """Left/right mirror of a pose: swap sides, negate Y and Z rotations and X offsets."""
    out = {}

    for k, v in pose.items():
        name = k.replace('Left', '#').replace('Right', 'Left').replace('#', 'Right')

        if k.startswith('loc:'):
            out[name] = (-v[0], v[1], v[2])
        elif k.startswith('sq:'):
            out[name] = v
        else:
            out[name] = (v[0], -v[1], -v[2])

    return out


# --------------------------------------------------------------------------------------------
# Goblin: small hunched humanoid with a dagger. Mixamo skeleton, about 1.05 m.
# --------------------------------------------------------------------------------------------


def goblin_joints():
    j = {
        'Hips': (0, 0, 0.42), 'Spine': (0, 0, 0.48), 'Spine1': (0, 0, 0.55), 'Spine2': (0, 0, 0.61), 'Neck': (0, 0, 0.68),
        'Head': (0, 0, 0.72), 'HeadTop': (0, 0, 1.02),
    }

    for side, s in (('Left', 1), ('Right', -1)):
        j.update({
            f'{side}Shoulder': (0.04 * s, 0, 0.64), f'{side}Arm': (0.12 * s, 0, 0.645), f'{side}ForeArm': (0.27 * s, 0, 0.645),
            f'{side}Hand': (0.4 * s, 0, 0.645), f'{side}HandEnd': (0.47 * s, 0, 0.645),
            f'{side}UpLeg': (0.08 * s, 0, 0.4), f'{side}Leg': (0.085 * s, 0, 0.22), f'{side}Foot': (0.09 * s, 0, 0.055),
            f'{side}ToeBase': (0.09 * s, -0.08, 0.015), f'{side}ToeEnd': (0.09 * s, -0.14, 0.015),
        })

    return j


def build_goblin():
    j = goblin_joints()
    arm = make_armature('Goblin', humanoid_bones(j))
    mats = Materials('Goblin')
    skin = mats.get('skin', 0x7FA346, 0.75)
    dark = mats.get('skinDark', 0x5E7E30, 0.8)
    leather = mats.get('leather', 0x6B4A2A, 0.85)
    cloth = mats.get('cloth', 0x8A6E4A, 0.9)
    binder = Binder(arm)
    V = Vector
    spine = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck']

    binder.add(blob('Goblin_torso', [('capsule', (0, 0, 0.43), (0, 0, 0.63), 0.12), ('ball', (0, -0.035, 0.47), 0.125), ('ellipsoid', (0, 0, 0.64), (0.15, 0.1, 0.06))], skin, faces=1200), ('near', spine, 4))
    head = blob('Goblin_head', [
        ('ellipsoid', (0, -0.01, 0.85), (0.165, 0.15, 0.145)), ('ellipsoid', (0, -0.06, 0.77), (0.12, 0.1, 0.06)),
        ('capsule', (0, -0.13, 0.86), (0, -0.21, 0.81), 0.035),
    ], skin, faces=1600)
    binder.add(head, ('bone', 'Head'))

    for side, s in (('Left', 1), ('Right', -1)):
        ear = cone(f'Goblin_ear{side}', (0.13 * s, 0.0, 0.88), 0.055, 0.004, 0.24, skin, seg=12, rot=(0, 72 * s, -8 * s))
        ear.scale = (1, 0.35, 1)
        binder.add(ear, ('bone', 'Head'))
        binder.add(ellipsoid(f'Goblin_eye{side}', (0.062 * s, -0.128, 0.885), (0.034, 0.02, 0.03), mats.get('eye', 0xF2D33A, 0.3), seg=12, rings=8), ('bone', 'Head'))
        binder.add(ellipsoid(f'Goblin_pupil{side}', (0.062 * s, -0.146, 0.885), (0.007, 0.006, 0.022), mats.get('pupil', 0x161616, 0.3), seg=8, rings=6), ('bone', 'Head'))
        binder.add(box(f'Goblin_brow{side}', (0.062 * s, -0.135, 0.925), (0.06, 0.02, 0.016), dark, bevel=0.005, rot=(0, -18 * s, 0)), ('bone', 'Head'))
        binder.add(cone(f'Goblin_tooth{side}', (0.035 * s, -0.142, 0.76), 0.012, 0.002, 0.03, mats.get('tooth', 0xF1EBD6, 0.5), seg=6, rot=(180, 0, 0)), ('bone', 'Head'))

        a, f, h = V(j[f'{side}Arm']), V(j[f'{side}ForeArm']), V(j[f'{side}Hand'])
        binder.add(blob(f'Goblin_arm{side}', [('capsule', a, f, 0.045), ('capsule', f, h, 0.04), ('ball', h + V((0.03 * s, 0, 0)), 0.05)], skin, faces=700),
                   ('near', [f'{side}Shoulder', f'{side}Arm', f'{side}ForeArm', f'{side}Hand'], 4))
        binder.add(torus(f'Goblin_bracer{side}', h - V((0.04 * s, 0, 0)), 0.042, 0.016, leather, seg=14, ring=6, rot=(0, 90, 0)), ('bone', f'{side}ForeArm'))

        u, k, ft = V(j[f'{side}UpLeg']), V(j[f'{side}Leg']), V(j[f'{side}Foot'])
        binder.add(blob(f'Goblin_leg{side}', [('capsule', u, k, 0.055), ('capsule', k, ft, 0.042)], skin, faces=600), ('near', [f'{side}UpLeg', f'{side}Leg', f'{side}Foot'], 4))
        binder.add(ellipsoid(f'Goblin_foot{side}', (0.09 * s, -0.045, 0.03), (0.05, 0.095, 0.035), dark, seg=14, rings=8), ('bone', f'{side}Foot'))

    binder.add(torus('Goblin_belt', (0, 0, 0.43), 0.128, 0.02, leather, scale=(1, 0.95, 1), seg=20, ring=6), ('bone', 'Hips'))
    binder.add(box('Goblin_loinFront', (0, -0.125, 0.35), (0.15, 0.012, 0.16), cloth, bevel=0.004), ('bone', 'Hips'))
    binder.add(box('Goblin_loinBack', (0, 0.12, 0.35), (0.17, 0.012, 0.15), cloth, bevel=0.004), ('bone', 'Hips'))
    binder.add(box('Goblin_strap', (0, -0.005, 0.56), (0.03, 0.27, 0.012), leather, bevel=0.003, rot=(0, 38, 90)), ('bone', 'Spine1'))
    binder.add(ellipsoid('Goblin_pad', (0.13, 0, 0.665), (0.07, 0.07, 0.04), leather, seg=14, rings=8, rot=(0, -20, 0)), ('bone', 'LeftShoulder'))

    # Dagger in the right hand; blade points forward (-Y) with the arm hanging.
    hand = V(j['RightHand']) + V((-0.035, 0, 0))
    steel = mats.get('steel', 0xB8BEC6, 0.35, 0.8)
    binder.add(cone('Goblin_grip', hand + V((0, 0.04, 0)), 0.014, 0.014, 0.09, leather, seg=8, rot=(90, 0, 0)), ('bone', 'RightHand'))
    binder.add(box('Goblin_guard', hand + V((0, -0.055, 0)), (0.016, 0.014, 0.07), steel, bevel=0.003), ('bone', 'RightHand'))
    blade = cone('Goblin_blade', hand + V((0, -0.06, 0)), 0.026, 0.002, 0.2, steel, seg=4, rot=(90, 0, 0), smooth=False)
    blade.scale = (0.3, 1, 1)
    binder.add(blade, ('bone', 'RightHand'))

    bake_object_scales(binder)
    binder.build('Goblin')

    base = humanoid_base(70, 18, spine=(14, 0, 0), spine2=(6, 0, 0), neck=(-10, 0, 0), head=(-10, 0, 0), crouch=14, hips_drop=0.03)
    base['RightHand'] = (0, 0, 0)
    walk = biped_gait(stride=24, knee=40, arm_swing=22, bob=0.02, lean=4, twist=6)
    run = biped_gait(stride=38, knee=70, arm_swing=40, bob=0.045, lean=16, twist=10, foot_extra=20)
    clips = [
        ('idle', 1.6, True, [(0, {}), (0.8, {'Spine': (4, 0, 0), 'loc:Hips': (0, 0, -0.008), 'Head': (-4, 0, 10), 'LeftArm': (-4, 0, 0), 'RightArm': (-6, 0, 0)}), (1.6, {})]),
        ('walk', 0.8, True, cycle(0.8, 8, walk)),
        ('run', 0.5, True, cycle(0.5, 8, run)),
        ('attack', 0.7, False, [
            (0, {}),
            (0.25, {'RightArm': (45, 0, 0), 'RightForeArm': (0, 0, 70), 'Spine': (-6, 0, -20), 'Head': (0, 0, 10), 'LeftArm': (-20, 0, 0)}),
            (0.37, {'RightArm': (-78, 0, 0), 'RightForeArm': (0, 0, 5), 'RightHand': (40, 0, 0), 'Spine': (18, 0, 16), 'LeftArm': (30, 0, 0),
                    'LeftUpLeg': (-26, 0, 0), 'LeftLeg': (18, 0, 0), 'RightUpLeg': (14, 0, 0), 'loc:Hips': (0, -0.06, -0.02)}),
            (0.47, {'RightArm': (-70, 0, 0), 'RightForeArm': (0, 0, 8), 'RightHand': (35, 0, 0), 'Spine': (16, 0, 14), 'LeftArm': (26, 0, 0),
                    'LeftUpLeg': (-24, 0, 0), 'LeftLeg': (18, 0, 0), 'RightUpLeg': (12, 0, 0), 'loc:Hips': (0, -0.05, -0.02)}),
            (0.7, {}),
        ]),
        ('hit', 0.4, False, [
            (0, {}),
            (0.1, {'Spine': (-16, 0, 8), 'Head': (-16, 0, -10), 'loc:Hips': (0, 0.05, 0), 'LeftArm': (0, -25, 0), 'RightArm': (0, 25, 0)}),
            (0.4, {}),
        ]),
        ('death', 1.1, False, [
            (0, {}),
            (0.2, {'Spine': (-18, 0, 10), 'Head': (-20, 0, 0), 'loc:Hips': (0, 0.05, 0), 'LeftArm': (0, -30, 0), 'RightArm': (0, 30, 0)}),
            (0.55, {'Spine': (25, 0, 0), 'Head': (15, 0, 0), 'loc:Hips': (0, 0, -0.2), 'LeftUpLeg': (-60, 0, 0), 'RightUpLeg': (-55, 0, 0),
                    'LeftLeg': (95, 0, 0), 'RightLeg': (95, 0, 0), 'LeftFoot': (-10, 0, 0), 'RightFoot': (-10, 0, 0), 'LeftArm': (-10, 0, 0), 'RightArm': (-10, 0, 0)}),
            (0.9, {'Hips': (80, 0, 0), 'Spine': (10, 0, 0), 'loc:Hips': (0, -0.22, -0.3), 'LeftUpLeg': (-10, 0, 0), 'RightUpLeg': (-15, 0, 0),
                   'LeftLeg': (30, 0, 0), 'RightLeg': (25, 0, 0), 'LeftArm': (-40, -10, 0), 'RightArm': (-40, 10, 0), 'Head': (-20, 0, 25)}),
            (1.1, {'Hips': (86, 0, 0), 'Spine': (4, 0, 0), 'loc:Hips': (0, -0.24, -0.33), 'LeftUpLeg': (-6, 0, 0), 'RightUpLeg': (-12, 0, 0),
                   'LeftLeg': (20, 0, 0), 'RightLeg': (15, 0, 0), 'LeftArm': (-50, -10, 0), 'RightArm': (-45, 10, 0), 'Head': (-25, 0, 30)}),
        ]),
        ('taunt', 1.2, False, [
            (0, {}),
            (0.2, {'loc:Hips': (0, 0, -0.04), 'LeftUpLeg': (-20, 0, 0), 'RightUpLeg': (-20, 0, 0), 'LeftLeg': (38, 0, 0), 'RightLeg': (38, 0, 0), 'LeftFoot': (-18, 0, 0), 'RightFoot': (-18, 0, 0)}),
            (0.4, {'loc:Hips': (0, 0, 0.1), 'RightArm': (-150, 0, 0), 'RightForeArm': (0, 0, 30), 'LeftArm': (0, -60, 0), 'Head': (-20, 0, 0), 'Spine': (-10, 0, 0)}),
            (0.6, {'loc:Hips': (0, 0, -0.03), 'RightArm': (-140, 0, 0), 'RightForeArm': (0, 0, 50), 'LeftArm': (0, -50, 0), 'LeftLeg': (25, 0, 0), 'RightLeg': (25, 0, 0)}),
            (0.8, {'loc:Hips': (0, 0, 0.08), 'RightArm': (-155, 0, 0), 'RightForeArm': (0, 0, 20), 'LeftArm': (0, -65, 0), 'Head': (-24, 0, 0), 'Spine': (-12, 0, 0)}),
            (1.2, {}),
        ]),
    ]
    return arm, base, clips


def bake_object_scales(binder):
    """Bakes any object scale set after creation (ears, blades) into the mesh."""
    for obj, _ in binder.parts:
        if tuple(obj.scale) != (1.0, 1.0, 1.0):
            centre = sum((v.co for v in obj.data.vertices), Vector()) / len(obj.data.vertices)
            m = Matrix.Translation(centre) @ Matrix.Diagonal((*obj.scale, 1)) @ Matrix.Translation(-centre)
            obj.data.transform(m)
            obj.scale = (1, 1, 1)


# --------------------------------------------------------------------------------------------
# Wolf: quadruped melee monster. Own bones; legs named Left/Right Front/Hind.
# --------------------------------------------------------------------------------------------


WOLF_LEGS = ['LeftFront', 'RightFront', 'LeftHind', 'RightHind']


def build_wolf():
    bones = [
        ('Hips', (0, 0.3, 0.62), (0, 0.05, 0.64), None),
        ('Spine', (0, 0.05, 0.64), (0, -0.2, 0.66), 'Hips'),
        ('Spine1', (0, -0.2, 0.66), (0, -0.36, 0.7), 'Spine'),
        ('Neck', (0, -0.36, 0.7), (0, -0.48, 0.84), 'Spine1'),
        ('Head', (0, -0.48, 0.84), (0, -0.64, 0.86), 'Neck'),
        ('Jaw', (0, -0.53, 0.8), (0, -0.73, 0.77), 'Head'),
        ('Tail', (0, 0.34, 0.66), (0, 0.52, 0.63), 'Hips'),
        ('Tail1', (0, 0.52, 0.63), (0, 0.68, 0.55), 'Tail'),
        ('Tail2', (0, 0.68, 0.55), (0, 0.8, 0.45), 'Tail1'),
    ]

    for side, s in (('Left', 1), ('Right', -1)):
        x = 0.12 * s
        bones += [
            (f'{side}FrontUpper', (x, -0.3, 0.62), (x, -0.28, 0.37), 'Spine1'),
            (f'{side}FrontLower', (x, -0.28, 0.37), (x, -0.3, 0.08), f'{side}FrontUpper'),
            (f'{side}FrontPaw', (x, -0.3, 0.08), (x, -0.38, 0.02), f'{side}FrontLower'),
            (f'{side}HindUpper', (x, 0.3, 0.6), (x, 0.22, 0.36), 'Hips'),
            (f'{side}HindLower', (x, 0.22, 0.36), (x, 0.33, 0.11), f'{side}HindUpper'),
            (f'{side}HindPaw', (x, 0.33, 0.11), (x, 0.28, 0.02), f'{side}HindLower'),
        ]

    arm = make_armature('Wolf', bones)
    mats = Materials('Wolf')
    fur = mats.get('fur', 0x7A7E88, 0.95)
    back = mats.get('furDark', 0x4C5059, 0.95)
    belly = mats.get('furLight', 0xCFC8B8, 0.95)
    binder = Binder(arm)
    V = Vector

    body = blob('Wolf_body', [('capsule', (0, 0.3, 0.62), (0, -0.22, 0.66), 0.15), ('ellipsoid', (0, -0.27, 0.65), (0.165, 0.2, 0.2)), ('ellipsoid', (0, 0.28, 0.62), (0.15, 0.14, 0.15))], fur, faces=1800)
    paint_by_height(body, [(0.74, back), (0.52, fur), (-1, belly)])
    binder.add(body, ('near', ['Hips', 'Spine', 'Spine1'], 4))
    neck = blob('Wolf_neck', [('capsule', (0, -0.36, 0.72), (0, -0.5, 0.86), 0.11), ('ellipsoid', (0, -0.4, 0.73), (0.16, 0.12, 0.17))], fur, faces=900)
    paint_by_height(neck, [(0.82, back), (0.64, fur), (-1, belly)])
    binder.add(neck, ('near', ['Spine1', 'Neck', 'Head'], 4))
    head = blob('Wolf_head', [('ellipsoid', (0, -0.55, 0.87), (0.11, 0.12, 0.1)), ('capsule', (0, -0.6, 0.85), (0, -0.77, 0.81), 0.05)], fur, faces=1200)
    paint_by_height(head, [(0.9, back), (-1, fur)])
    binder.add(head, ('bone', 'Head'))
    binder.add(blob('Wolf_jaw', [('capsule', (0, -0.57, 0.79), (0, -0.74, 0.775), 0.034)], belly, faces=300), ('bone', 'Jaw'))
    binder.add(ellipsoid('Wolf_nose', (0, -0.8, 0.82), (0.028, 0.022, 0.022), mats.get('nose', 0x15161A, 0.4), seg=12, rings=8), ('bone', 'Head'))
    tooth = mats.get('tooth', 0xF1EBD6, 0.5)

    for side, s in (('Left', 1), ('Right', -1)):
        binder.add(ellipsoid(f'Wolf_eye{side}', (0.055 * s, -0.645, 0.89), (0.02, 0.014, 0.016), mats.get('eye', 0xF0A62A, 0.3, emission=0xF0A62A), seg=10, rings=6), ('bone', 'Head'))
        binder.add(ellipsoid(f'Wolf_pupil{side}', (0.058 * s, -0.657, 0.89), (0.008, 0.006, 0.012), mats.get('pupil', 0x101010, 0.3), seg=8, rings=6), ('bone', 'Head'))
        ear = cone(f'Wolf_ear{side}', (0.065 * s, -0.51, 0.93), 0.045, 0.005, 0.11, back, seg=10, rot=(-12, 14 * s, 0))
        ear.scale = (1, 0.5, 1)
        binder.add(ear, ('bone', 'Head'))
        binder.add(cone(f'Wolf_fang{side}', (0.03 * s, -0.74, 0.8), 0.009, 0.001, 0.035, tooth, seg=6, rot=(180, 0, 0)), ('bone', 'Head'))

    for leg in WOLF_LEGS:
        names = [f'{leg}Upper', f'{leg}Lower', f'{leg}Paw']
        segs = [binder.segments[n] for n in names]
        a, k, p, toe = segs[0][0], segs[1][0], segs[2][0], segs[2][1]
        top = 0.075 if 'Hind' in leg else 0.065
        binder.add(blob(f'Wolf_{leg}', [('capsule', a, k, top), ('capsule', k, p, 0.04), ('ellipsoid', (p + toe) / 2 + V((0, 0, -0.01)), (0.045, 0.06, 0.03))], fur, faces=600), ('near', names, 4))

    binder.add(blob('Wolf_tail', [('capsule', (0, 0.36, 0.66), (0, 0.52, 0.63), 0.05), ('capsule', (0, 0.52, 0.63), (0, 0.68, 0.55), 0.075), ('capsule', (0, 0.68, 0.55), (0, 0.8, 0.45), 0.05)], back, faces=700),
               ('near', ['Tail', 'Tail1', 'Tail2'], 3))
    bake_object_scales(binder)
    binder.build('Wolf')

    base = {'Tail': (-10, 0, 0)}
    # Positive X swings a leg's foot backward. Front knees fold backward, hocks fold forward.
    phases = {'LeftHind': 0.0, 'LeftFront': 0.25, 'RightHind': 0.5, 'RightFront': 0.75}
    gallop = {'LeftHind': 0.0, 'RightHind': 0.08, 'LeftFront': 0.5, 'RightFront': 0.6}

    def legs(phase, table, amp, lift, flex=0.0):
        out = {}

        for leg, off in table.items():
            a = 2 * math.pi * (phase - off)
            swing = -amp * math.cos(a)
            up = lift * max(0.0, math.sin(a))
            fold = 1 if 'Front' in leg else -1
            out[f'{leg}Upper'] = (swing - (up * 0.3 if 'Front' in leg else -up * 0.2), 0, 0)
            out[f'{leg}Lower'] = (fold * up, 0, 0)
            out[f'{leg}Paw'] = (-swing * 0.4 + fold * up * 0.6, 0, 0)

        return out

    def walk(phase):
        a = 2 * math.pi * phase
        return add_pose(legs(phase, phases, 20, 35), {
            'loc:Hips': (0, 0, 0.012 * math.cos(4 * math.pi * phase)), 'Spine': (0, 0, 3 * math.sin(a)), 'Neck': (2 * math.cos(2 * a), 0, -2 * math.sin(a)),
            'Tail': (0, 0, 10 * math.sin(a)), 'Tail1': (0, 0, 8 * math.sin(a - 0.6)),
        })

    def run(phase):
        a = 2 * math.pi * phase
        return add_pose(legs(phase, gallop, 38, 55), {
            'loc:Hips': (0, 0, 0.05 * math.sin(a)), 'Hips': (6 * math.cos(a), 0, 0), 'Spine': (-8 * math.cos(a), 0, 0), 'Spine1': (-5 * math.cos(a), 0, 0),
            'Neck': (8 * math.cos(a), 0, 0), 'Tail': (10, 0, 0), 'Tail1': (8 * math.sin(a), 0, 0),
        })

    def idle(phase):
        a = 2 * math.pi * phase
        return {'Spine1': (1.5 * math.sin(a), 0, 0), 'Neck': (2 * math.sin(a), 0, 4 * math.sin(a)), 'Head': (0, 0, 6 * math.sin(a)), 'Tail': (0, 0, 14 * math.sin(2 * a)), 'Tail1': (0, 0, 12 * math.sin(2 * a - 0.8)), 'Tail2': (0, 0, 10 * math.sin(2 * a - 1.6))}

    crouch = {'loc:Hips': (0, 0.06, -0.1), 'LeftHindUpper': (-25, 0, 0), 'RightHindUpper': (-25, 0, 0), 'LeftHindLower': (-25, 0, 0), 'RightHindLower': (-25, 0, 0),
              'LeftFrontUpper': (20, 0, 0), 'RightFrontUpper': (20, 0, 0), 'LeftFrontLower': (25, 0, 0), 'RightFrontLower': (25, 0, 0), 'LeftFrontPaw': (-25, 0, 0), 'RightFrontPaw': (-25, 0, 0)}
    clips = [
        ('idle', 2.0, True, cycle(2.0, 8, idle)),
        ('walk', 1.0, True, cycle(1.0, 8, walk)),
        ('run', 0.5, True, cycle(0.5, 8, run)),
        ('attack', 0.8, False, [
            (0, {}),
            (0.25, add_pose(crouch, {'Neck': (25, 0, 0), 'Head': (-15, 0, 0), 'Tail': (10, 0, 0)})),
            (0.36, {'loc:Hips': (0, -0.18, 0.02), 'Neck': (8, 0, 0), 'Head': (-6, 0, 0), 'Jaw': (34, 0, 0), 'LeftFrontUpper': (-30, 0, 0), 'RightFrontUpper': (-20, 0, 0), 'LeftHindUpper': (20, 0, 0), 'RightHindUpper': (16, 0, 0)}),
            (0.44, {'loc:Hips': (0, -0.2, 0), 'Neck': (14, 0, 0), 'Head': (4, 0, 0), 'Jaw': (2, 0, 0), 'LeftFrontUpper': (-24, 0, 0), 'RightFrontUpper': (-16, 0, 0), 'LeftHindUpper': (18, 0, 0), 'RightHindUpper': (14, 0, 0)}),
            (0.8, {}),
        ]),
        ('pounce', 1.2, False, [
            (0, {}),
            (0.3, add_pose(crouch, crouch, {'Neck': (15, 0, 0), 'Tail': (15, 0, 0)})),
            (0.5, {'loc:Hips': (0, -0.35, 0.32), 'Hips': (-14, 0, 0), 'LeftFrontUpper': (-65, 0, 0), 'RightFrontUpper': (-60, 0, 0), 'LeftFrontLower': (30, 0, 0), 'RightFrontLower': (30, 0, 0),
                   'LeftHindUpper': (55, 0, 0), 'RightHindUpper': (50, 0, 0), 'LeftHindLower': (20, 0, 0), 'RightHindLower': (20, 0, 0), 'Jaw': (35, 0, 0), 'Neck': (-10, 0, 0), 'Tail': (25, 0, 0)}),
            (0.7, add_pose(crouch, {'loc:Hips': (0, -0.5, -0.02), 'Neck': (20, 0, 0), 'Jaw': (5, 0, 0)})),
            (1.2, {}),
        ]),
        ('howl', 2.4, False, [
            (0, {}),
            (0.5, {'Hips': (-18, 0, 0), 'loc:Hips': (0, 0.05, -0.12), 'LeftHindUpper': (-40, 0, 0), 'RightHindUpper': (-40, 0, 0), 'LeftHindLower': (-30, 0, 0), 'RightHindLower': (-30, 0, 0),
                   'LeftFrontUpper': (18, 0, 0), 'RightFrontUpper': (18, 0, 0), 'Neck': (-40, 0, 0), 'Head': (-35, 0, 0), 'Jaw': (28, 0, 0), 'Tail': (20, 0, 0)}),
            (1.4, {'Hips': (-18, 0, 0), 'loc:Hips': (0, 0.05, -0.12), 'LeftHindUpper': (-40, 0, 0), 'RightHindUpper': (-40, 0, 0), 'LeftHindLower': (-30, 0, 0), 'RightHindLower': (-30, 0, 0),
                   'LeftFrontUpper': (18, 0, 0), 'RightFrontUpper': (18, 0, 0), 'Neck': (-46, 0, 0), 'Head': (-38, 0, 0), 'Jaw': (32, 0, 0), 'Tail': (20, 0, 0)}),
            (1.9, {'Hips': (-14, 0, 0), 'loc:Hips': (0, 0.04, -0.1), 'LeftHindUpper': (-32, 0, 0), 'RightHindUpper': (-32, 0, 0), 'LeftHindLower': (-24, 0, 0), 'RightHindLower': (-24, 0, 0),
                   'Neck': (-30, 0, 0), 'Head': (-20, 0, 0), 'Jaw': (8, 0, 0)}),
            (2.4, {}),
        ]),
        ('hit', 0.4, False, [
            (0, {}),
            (0.1, {'loc:Hips': (0, 0.07, 0), 'Spine': (-6, 0, 6), 'Neck': (-18, 0, 12), 'Head': (0, 0, 10), 'Jaw': (14, 0, 0), 'Tail': (25, 0, 0)}),
            (0.4, {}),
        ]),
        ('death', 1.4, False, [
            (0, {}),
            (0.3, {'loc:Hips': (0, 0.06, 0), 'Neck': (-20, 0, 15), 'Jaw': (20, 0, 0), 'Spine': (0, 0, 8)}),
            (0.8, {'Hips': (0, 60, 0), 'loc:Hips': (0.1, 0, -0.3), 'Neck': (10, 0, 0), 'LeftFrontUpper': (-20, 0, 0), 'RightFrontUpper': (10, 0, 0), 'LeftHindUpper': (-15, 0, 0), 'Tail': (30, 0, 0)}),
            (1.15, {'Hips': (0, 88, 0), 'loc:Hips': (0.16, 0, -0.42), 'Neck': (14, 0, -10), 'Head': (0, 0, -10), 'Jaw': (12, 0, 0), 'LeftFrontUpper': (-30, 0, 0), 'RightFrontUpper': (-10, 0, 0),
                    'LeftHindUpper': (-20, 0, 0), 'RightHindUpper': (-5, 0, 0), 'Tail': (5, 0, 0)}),
            (1.4, {'Hips': (0, 86, 0), 'loc:Hips': (0.16, 0, -0.42), 'Neck': (16, 0, -12), 'Head': (0, 0, -12), 'Jaw': (10, 0, 0), 'LeftFrontUpper': (-28, 0, 0), 'RightFrontUpper': (-8, 0, 0),
                   'LeftHindUpper': (-18, 0, 0), 'RightHindUpper': (-4, 0, 0), 'Tail': (5, 0, 0)}),
        ]),
    ]
    return arm, base, clips


# --------------------------------------------------------------------------------------------
# Stone Golem: boss, about 3 m. Mixamo skeleton; body is rigid rock chunks plus a glowing core.
# --------------------------------------------------------------------------------------------


def golem_joints():
    j = {
        'Hips': (0, 0, 1.15), 'Spine': (0, 0, 1.35), 'Spine1': (0, 0, 1.6), 'Spine2': (0, 0, 1.9), 'Neck': (0, 0, 2.3),
        'Head': (0, -0.05, 2.42), 'HeadTop': (0, -0.05, 2.85),
    }

    for side, s in (('Left', 1), ('Right', -1)):
        j.update({
            f'{side}Shoulder': (0.15 * s, 0, 2.2), f'{side}Arm': (0.62 * s, 0, 2.25), f'{side}ForeArm': (1.22 * s, 0, 2.2),
            f'{side}Hand': (1.78 * s, 0, 2.18), f'{side}HandEnd': (2.12 * s, 0, 2.18),
            f'{side}UpLeg': (0.32 * s, 0, 1.08), f'{side}Leg': (0.36 * s, 0, 0.6), f'{side}Foot': (0.37 * s, 0, 0.15),
            f'{side}ToeBase': (0.37 * s, -0.26, 0.06), f'{side}ToeEnd': (0.37 * s, -0.44, 0.06),
        })

    return j


def build_golem():
    j = golem_joints()
    arm = make_armature('StoneGolem', humanoid_bones(j))
    mats = Materials('StoneGolem')
    stone = mats.get('stone', 0x8A8174, 0.95)
    stone2 = mats.get('stoneDark', 0x625A50, 0.95)
    moss = mats.get('moss', 0x5E7F34, 1.0)
    core = glow(mats, 'core', 0xFF7A1A, 6.0)
    crystal = glow(mats, 'crystal', 0x5CC8FF, 3.0)
    binder = Binder(arm)
    V = Vector
    seed = [0]

    def r(name, loc, radii, bone, mat=None, rot_deg=(0, 0, 0)):
        seed[0] += 1
        return binder.add(rock(f'Golem_{name}', loc, radii, mat or (stone if seed[0] % 3 else stone2), seed[0], rot_deg), ('bone', bone))

    r('pelvis', (0, 0.02, 1.12), (0.44, 0.32, 0.22), 'Hips')
    r('belly', (0, -0.02, 1.45), (0.36, 0.3, 0.2), 'Spine')
    r('ribs', (0, 0.02, 1.66), (0.52, 0.38, 0.2), 'Spine1')
    r('chest', (0, 0.06, 1.98), (0.74, 0.5, 0.42), 'Spine2')
    r('back', (0, 0.32, 2.12), (0.5, 0.26, 0.32), 'Spine2', stone2)
    binder.add(ellipsoid('Golem_core', (0, -0.4, 1.92), (0.15, 0.08, 0.15), core, seg=16, rings=10), ('bone', 'Spine2'))
    binder.add(torus('Golem_coreRim', (0, -0.42, 1.92), 0.17, 0.035, stone2, seg=16, ring=6, rot=(90, 0, 0)), ('bone', 'Spine2'))

    for i, (x, z, tilt) in enumerate(((-0.25, 2.3, -20), (0.0, 2.4, 0), (0.25, 2.3, 20), (-0.12, 2.0, -10), (0.14, 2.05, 12))):
        binder.add(cone(f'Golem_crystal{i}', (x, 0.42, z), 0.07, 0.0, 0.32 if i < 3 else 0.22, crystal, seg=5, rot=(-50, tilt, 0), smooth=False), ('bone', 'Spine2'))

    r('head', (0, -0.12, 2.56), (0.28, 0.27, 0.24), 'Head')
    r('brow', (0, -0.33, 2.64), (0.27, 0.08, 0.06), 'Head', stone2)
    r('jaw', (0, -0.22, 2.4), (0.22, 0.2, 0.1), 'Head', stone2)
    eye = glow(mats, 'eye', 0xFFB43A, 8.0)

    for side, s in (('Left', 1), ('Right', -1)):
        binder.add(ellipsoid(f'Golem_eye{side}', (0.11 * s, -0.37, 2.57), (0.05, 0.02, 0.03), eye, seg=10, rings=6), ('bone', 'Head'))
        sh, a, f, h = V(j[f'{side}Shoulder']), V(j[f'{side}Arm']), V(j[f'{side}ForeArm']), V(j[f'{side}Hand'])
        r(f'shoulder{side}', (0.66 * s, 0.02, 2.36), (0.38, 0.38, 0.32), f'{side}Shoulder')
        binder.add(ellipsoid(f'Golem_moss{side}', (0.66 * s, 0.0, 2.62), (0.3, 0.28, 0.07), moss, seg=14, rings=8), ('bone', f'{side}Shoulder'))
        r(f'upperArm{side}', (a + f) / 2, (0.3, 0.27, 0.26), f'{side}Arm')
        r(f'elbow{side}', f, (0.17, 0.17, 0.17), f'{side}ForeArm', stone2)
        r(f'foreArm{side}', f.lerp(h, 0.55), (0.34, 0.33, 0.32), f'{side}ForeArm')
        r(f'fist{side}', h + V((0.16 * s, -0.02, 0)), (0.3, 0.35, 0.33), f'{side}Hand')

        for k in range(3):
            r(f'knuckle{side}{k}', h + V((0.38 * s, -0.17 + 0.17 * k, 0.05)), (0.09, 0.08, 0.09), f'{side}Hand', stone2)

        u, k_, ft, toe = V(j[f'{side}UpLeg']), V(j[f'{side}Leg']), V(j[f'{side}Foot']), V(j[f'{side}ToeBase'])
        r(f'thigh{side}', u.lerp(k_, 0.45), (0.27, 0.27, 0.3), f'{side}UpLeg')
        r(f'knee{side}', k_ + V((0, -0.06, 0)), (0.16, 0.15, 0.15), f'{side}Leg', stone2)
        r(f'shin{side}', k_.lerp(ft, 0.55), (0.24, 0.24, 0.26), f'{side}Leg')
        r(f'foot{side}', (ft + toe) / 2 + V((0, 0, -0.02)), (0.25, 0.3, 0.12), f'{side}Foot')
        r(f'toe{side}', toe + V((0, -0.08, -0.01)), (0.22, 0.14, 0.08), f'{side}ToeBase', stone2)

    binder.build('StoneGolem')

    base = humanoid_base(62, 16, spine=(8, 0, 0), spine2=(6, 0, 0), neck=(-12, 0, 0), head=(-6, 0, 0), crouch=10, hips_drop=0.04)
    walk = biped_gait(stride=18, knee=34, arm_swing=12, bob=0.05, lean=4, sway=0.05, twist=8)
    charge = biped_gait(stride=30, knee=60, arm_swing=26, bob=0.09, lean=22, sway=0.04, twist=12, foot_extra=10)
    kneel = {'loc:Hips': (0, 0.05, -0.48), 'RightUpLeg': (12, 0, 0), 'RightLeg': (100, 0, 0), 'RightFoot': (30, 0, 0), 'LeftUpLeg': (-78, 0, 0), 'LeftLeg': (82, 0, 0), 'LeftFoot': (-4, 0, 0)}

    def breathe(phase):
        a = math.sin(2 * math.pi * phase)
        return {'Spine2': (-2 * a, 0, 0), 'LeftShoulder': (0, -3 * a, 0), 'RightShoulder': (0, 3 * a, 0), 'loc:Hips': (0, 0, -0.015 * (1 + a)), 'Head': (2 * a, 0, 4 * math.sin(math.pi * phase))}

    clips = [
        ('idle', 2.4, True, cycle(2.4, 6, breathe)),
        ('walk', 1.6, True, cycle(1.6, 8, walk)),
        ('run', 0.9, True, cycle(0.9, 8, charge)),
        ('attack', 1.4, False, [
            (0, {}),
            (0.45, {'Spine': (-4, 0, -32), 'Spine2': (0, 0, -12), 'RightArm': (30, 50, 0), 'RightForeArm': (0, 0, 40), 'LeftArm': (-20, 0, 0), 'Head': (0, 0, 20), 'RightUpLeg': (10, 0, 0), 'LeftUpLeg': (-8, 0, 0)}),
            (0.68, {'Spine': (12, 0, 34), 'Spine2': (4, 0, 12), 'RightArm': (-62, 40, 0), 'RightForeArm': (0, 0, 15), 'LeftArm': (20, 0, 0), 'Head': (0, 0, -10),
                    'LeftUpLeg': (-28, 0, 0), 'LeftLeg': (22, 0, 0), 'RightUpLeg': (16, 0, 0), 'loc:Hips': (0, -0.12, -0.08)}),
            (0.85, {'Spine': (14, 0, 44), 'Spine2': (4, 0, 14), 'RightArm': (-50, 20, 30), 'RightForeArm': (0, 0, 20), 'LeftArm': (24, 0, 0), 'Head': (0, 0, -14),
                    'LeftUpLeg': (-28, 0, 0), 'LeftLeg': (22, 0, 0), 'RightUpLeg': (16, 0, 0), 'loc:Hips': (0, -0.12, -0.08)}),
            (1.4, {}),
        ]),
        ('slam', 2.0, False, [
            (0, {}),
            (0.7, {'LeftArm': (-150, -40, 0), 'RightArm': (-150, 40, 0), 'LeftForeArm': (0, 0, -40), 'RightForeArm': (0, 0, 40), 'Spine': (-16, 0, 0), 'Spine2': (-8, 0, 0), 'Head': (-15, 0, 0), 'loc:Hips': (0, 0.04, 0.04)}),
            (0.95, {'LeftArm': (-58, -25, 0), 'RightArm': (-58, 25, 0), 'LeftForeArm': (0, 0, -8), 'RightForeArm': (0, 0, 8), 'Spine': (36, 0, 0), 'Spine2': (12, 0, 0), 'Head': (-20, 0, 0),
                    'loc:Hips': (0, 0.1, -0.32), 'LeftUpLeg': (-45, 0, 0), 'RightUpLeg': (-45, 0, 0), 'LeftLeg': (70, 0, 0), 'RightLeg': (70, 0, 0), 'LeftFoot': (-25, 0, 0), 'RightFoot': (-25, 0, 0)}),
            (1.3, {'LeftArm': (-55, -25, 0), 'RightArm': (-55, 25, 0), 'LeftForeArm': (0, 0, -10), 'RightForeArm': (0, 0, 10), 'Spine': (34, 0, 0), 'Spine2': (12, 0, 0), 'Head': (-22, 0, 0),
                   'loc:Hips': (0, 0.1, -0.3), 'LeftUpLeg': (-43, 0, 0), 'RightUpLeg': (-43, 0, 0), 'LeftLeg': (66, 0, 0), 'RightLeg': (66, 0, 0), 'LeftFoot': (-23, 0, 0), 'RightFoot': (-23, 0, 0)}),
            (2.0, {}),
        ]),
        ('stomp', 1.4, False, [
            (0, {}),
            (0.5, {'RightUpLeg': (-62, 0, 0), 'RightLeg': (55, 0, 0), 'RightFoot': (-10, 0, 0), 'Spine': (-8, 14, 0), 'loc:Hips': (0.06, 0, 0.04), 'LeftArm': (0, -30, 0), 'RightArm': (0, 30, 0)}),
            (0.64, {'RightUpLeg': (-14, 0, 0), 'RightLeg': (14, 0, 0), 'Spine': (16, 0, 0), 'loc:Hips': (0, 0, -0.12), 'LeftUpLeg': (-12, 0, 0), 'LeftLeg': (22, 0, 0), 'LeftArm': (0, -10, 0), 'RightArm': (0, 10, 0)}),
            (0.85, {'RightUpLeg': (-14, 0, 0), 'RightLeg': (16, 0, 0), 'Spine': (12, 0, 0), 'loc:Hips': (0, 0, -0.1), 'LeftUpLeg': (-10, 0, 0), 'LeftLeg': (20, 0, 0)}),
            (1.4, {}),
        ]),
        ('roar', 2.4, False, [(0, {})] + [
            (0.5 + 0.2 * i, {'Spine': (-10, 0, (-3 if i % 2 else 3) if 0 < i < 6 else 0), 'Spine2': (-14, 0, 0), 'Neck': (-10, 0, 0), 'Head': (-24 + (4 if i % 2 else 0), 0, 0),
                             'LeftArm': (30, -32, 0), 'RightArm': (30, 32, 0), 'LeftForeArm': (0, 0, -30), 'RightForeArm': (0, 0, 30), 'loc:Hips': (0, 0.06, -0.04)}) for i in range(7)
        ] + [(2.4, {})]),
        ('hit', 0.6, False, [(0, {}), (0.15, {'Spine': (-12, 0, 8), 'Spine2': (-6, 0, 0), 'Head': (-16, 0, -8), 'loc:Hips': (0, 0.1, 0), 'LeftArm': (0, -18, 0), 'RightArm': (0, 18, 0)}), (0.6, {})]),
        ('stagger', 1.8, False, [
            (0, {}),
            (0.3, {'Spine': (-15, 0, 0), 'Head': (-18, 0, 0), 'loc:Hips': (0, 0.12, 0), 'LeftArm': (0, -28, 0), 'RightArm': (0, 28, 0)}),
            (0.7, add_pose(kneel, {'Spine': (26, 0, 0), 'Head': (12, 0, 0), 'LeftArm': (-10, 0, 0), 'RightArm': (-14, 0, 0)})),
            (1.3, add_pose(kneel, {'Spine': (28, 0, 0), 'Head': (16, 0, 0), 'LeftArm': (-8, 0, 0), 'RightArm': (-12, 0, 0)})),
            (1.8, {}),
        ]),
        ('enrage', 2.6, False, [
            (0, {}),
            (0.5, {'Spine': (22, 0, 0), 'Head': (12, 0, 0), 'LeftArm': (-55, 15, 0), 'RightArm': (-55, -15, 0), 'LeftForeArm': (0, 0, -95), 'RightForeArm': (0, 0, 95), 'loc:Hips': (0, 0, -0.18),
                   'LeftUpLeg': (-25, 0, 0), 'RightUpLeg': (-25, 0, 0), 'LeftLeg': (40, 0, 0), 'RightLeg': (40, 0, 0), 'LeftFoot': (-15, 0, 0), 'RightFoot': (-15, 0, 0)}),
        ] + [
            (1.0 + 0.2 * i, {'Spine': (-14, 0, 0), 'Spine2': (-10, 0, 0), 'Head': (-30 + (5 if i % 2 else 0), 0, 0), 'LeftArm': (-10, -95 + (6 if i % 2 else 0), 0), 'RightArm': (-10, 95 - (6 if i % 2 else 0), 0),
                             'LeftForeArm': (0, 0, -20), 'RightForeArm': (0, 0, 20), 'loc:Hips': (0, 0, 0.03)}) for i in range(6)
        ] + [(2.6, {})]),
        ('spawn', 2.4, False, [
            (0, {'loc:Hips': (0, 0.1, -0.62), 'Spine': (55, 0, 0), 'Spine2': (15, 0, 0), 'Head': (20, 0, 0), 'LeftUpLeg': (-95, 0, 0), 'RightUpLeg': (-95, 0, 0), 'LeftLeg': (130, 0, 0), 'RightLeg': (130, 0, 0),
                 'LeftFoot': (-30, 0, 0), 'RightFoot': (-30, 0, 0), 'LeftArm': (-40, 0, 0), 'RightArm': (-40, 0, 0), 'LeftForeArm': (0, 0, -60), 'RightForeArm': (0, 0, 60)}),
            (1.2, {'loc:Hips': (0, 0.06, -0.35), 'Spine': (30, 0, 0), 'Head': (0, 0, 0), 'LeftUpLeg': (-50, 0, 0), 'RightUpLeg': (-50, 0, 0), 'LeftLeg': (75, 0, 0), 'RightLeg': (75, 0, 0),
                   'LeftFoot': (-25, 0, 0), 'RightFoot': (-25, 0, 0), 'LeftArm': (-20, 0, 0), 'RightArm': (-20, 0, 0)}),
            (1.8, {'Spine': (-10, 0, 0), 'Spine2': (-10, 0, 0), 'Head': (-24, 0, 0), 'LeftArm': (20, -30, 0), 'RightArm': (20, 30, 0), 'LeftForeArm': (0, 0, -30), 'RightForeArm': (0, 0, 30)}),
            (2.4, {}),
        ]),
        ('death', 2.8, False, [
            (0, {}),
            (0.4, {'Spine': (-16, 0, 6), 'Head': (-20, 0, 0), 'loc:Hips': (0, 0.14, 0), 'LeftArm': (0, -30, 0), 'RightArm': (0, 30, 0)}),
            (1.0, {'loc:Hips': (0, 0.08, -0.5), 'LeftUpLeg': (-8, 0, 0), 'RightUpLeg': (-8, 0, 0), 'LeftLeg': (100, 0, 0), 'RightLeg': (100, 0, 0), 'LeftFoot': (30, 0, 0), 'RightFoot': (30, 0, 0),
                   'Spine': (22, 0, 0), 'Head': (20, 0, 0), 'LeftArm': (-5, 0, 0), 'RightArm': (-5, 0, 0)}),
            (1.6, {'loc:Hips': (0, 0.08, -0.52), 'LeftUpLeg': (-6, 0, 0), 'RightUpLeg': (-6, 0, 0), 'LeftLeg': (102, 0, 0), 'RightLeg': (102, 0, 0), 'LeftFoot': (30, 0, 0), 'RightFoot': (30, 0, 0),
                   'Spine': (26, 0, 4), 'Head': (26, 0, 0), 'LeftArm': (-3, 0, 0), 'RightArm': (-3, 0, 0)}),
            (2.4, {'Hips': (78, 0, 0), 'loc:Hips': (0, -0.6, -0.72), 'LeftUpLeg': (10, 0, 0), 'RightUpLeg': (10, 0, 0), 'LeftLeg': (60, 0, 0), 'RightLeg': (60, 0, 0),
                   'Spine': (6, 0, 0), 'Head': (-10, 0, 20), 'LeftArm': (-60, -20, 0), 'RightArm': (-60, 20, 0)}),
            (2.8, {'Hips': (84, 0, 0), 'loc:Hips': (0, -0.66, -0.78), 'LeftUpLeg': (8, 0, 0), 'RightUpLeg': (8, 0, 0), 'LeftLeg': (55, 0, 0), 'RightLeg': (55, 0, 0),
                   'Spine': (4, 0, 0), 'Head': (-12, 0, 24), 'LeftArm': (-70, -20, 0), 'RightArm': (-70, 20, 0)}),
        ]),
    ]
    return arm, base, clips


BUILDERS = {'Slime': build_slime, 'Goblin': build_goblin, 'Wolf': build_wolf, 'StoneGolem': build_golem}


def export(name, armature):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.glb')

    for obj in bpy.data.objects:
        obj.select_set(obj == armature or any(m.type == 'ARMATURE' and m.object == armature for m in getattr(obj, 'modifiers', [])))

    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='ACTIONS',
        export_skins=True, export_yup=True, export_apply=False, export_force_sampling=True, export_frame_step=1,
        export_def_bones=False, export_optimize_animation_size=True, export_extras=False, export_materials='EXPORT',
    )
    return path


def build_one(name):
    clear_scene()
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0
    armature, base, clips = BUILDERS[name]()

    for clip_name, duration, loop, keys in clips:
        key_clip(armature, clip_name, duration, keys, base, loop)

    armature.animation_data.action = bpy.data.actions['idle']
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    path = export(name, armature)
    return {'name': name, 'triangles': tris, 'bones': len(armature.data.bones), 'clips': [c[0] for c in clips], 'file': path, 'bytes': os.path.getsize(path)}


def build(names=None):
    results = []

    for name in names or ALL:
        results.append(build_one(name))
        print(results[-1])

    return results


if __name__ == '__main__':
    build(sys.argv[1:] or None)
