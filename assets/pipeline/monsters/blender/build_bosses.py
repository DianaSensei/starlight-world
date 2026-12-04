"""
Bosses, guardians, villains and soldiers, on top of blender/build_monsters.py.

    FCP_ROOT=<repo> python blender/build_bosses.py [Name ...]      # headless, `pip install bpy==5.3.0`
    exec(open('<repo>/blender/build_bosses.py').read()); build(['BoneKing'])   # inside Blender

Humanoids come from one factory: adult_joints() places a Mixamo T-pose skeleton for any height,
humanoid_clips() writes the shared clip set (idle, walk, run, attack, cast, hit, death) in one of
a few attack styles plus boss extras (roar, slam, summon, enrage, spawn, block), and each monster
only adds its own mesh. Output goes to assets/output-monsters/raw like the first four monsters.
"""

import math
import os
import sys

import bpy  # noqa: F401  (first, so bmesh and mathutils load with the PyPI module)
import bmesh
from mathutils import Matrix, Vector

ROOT = os.environ.get('FCP_ROOT') or (os.path.dirname(os.path.dirname(os.path.abspath(__file__))) if '__file__' in globals() else os.getcwd())
_m = {'__name__': 'fcp_monsters'}
exec(open(os.path.join(ROOT, 'blender', 'build_monsters.py')).read(), _m)
globals().update({k: v for k, v in _m.items() if not k.startswith('__')})
shell = _m['_helpers']['shell']
V = Vector

BOSSES = ['SlimeKing', 'BogMatron', 'BoneKing', 'SpearSoldier', 'SkeletonSoldier']

# --------------------------------------------------------------------------------------------
# Humanoid factory
# --------------------------------------------------------------------------------------------

# Joint heights and offsets for a 1 m adult; x is to the left, y backward, z up.
ADULT = {
    'Hips': (0, 0, 0.52), 'Spine': (0, 0, 0.58), 'Spine1': (0, 0, 0.65), 'Spine2': (0, 0, 0.72), 'Neck': (0, 0, 0.83),
    'Head': (0, 0, 0.87), 'HeadTop': (0, 0, 1.0),
    'Shoulder': (0.03, 0, 0.8), 'Arm': (0.1, 0, 0.81), 'ForeArm': (0.26, 0, 0.81), 'Hand': (0.4, 0, 0.81), 'HandEnd': (0.46, 0, 0.81),
    'UpLeg': (0.06, 0, 0.5), 'Leg': (0.065, 0, 0.275), 'Foot': (0.07, 0, 0.045), 'ToeBase': (0.07, -0.06, 0.012), 'ToeEnd': (0.07, -0.11, 0.012),
}


def adult_joints(height, width=1.0, arm=1.0):
    """T-pose joints for a humanoid `height` metres tall; width scales shoulders and hips, arm the arm length."""
    j = {}

    for name, (x, y, z) in ADULT.items():
        if name in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop'):
            j[name] = (0, y * height, z * height)
            continue

        for side, s in (('Left', 1), ('Right', -1)):
            xx = x * width

            if name in ('ForeArm', 'Hand', 'HandEnd'):
                xx = ADULT['Arm'][0] * width + (x - ADULT['Arm'][0]) * arm

            j[f'{side}{name}'] = (xx * s * height, y * height, z * height)

    return j


def jv(j, name):
    return V(j[name])


def rod(name, a, b, r, mat, seg=8, r2=None, smooth=True):
    """Cylinder (or frustum with r2) from a to b."""
    a, b = V(a), V(b)
    d = b - a
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=d.length)
    transform_bm(bm, Matrix.Translation((0, 0, d.length / 2)))
    transform_bm(bm, Matrix.Translation(a) @ V((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4())
    return mesh_object(name, bm, mat, smooth)


class BossBinder(Binder):
    """Binder plus ('skirt', hips_z, depth): long robes follow Hips and blend into the thighs lower down."""

    def weights_for(self, binding, co):
        if binding[0] != 'skirt':
            return super().weights_for(binding, co)

        _, hips_z, depth = binding
        down = min(1.0, max(0.0, (hips_z - co.z) / depth))
        side = 'Left' if co.x > 0 else 'Right'
        share = down * min(1.0, abs(co.x) / (depth * 0.25)) * 0.6
        out = {'Hips': 1 - share}

        if share > 1e-3:
            out[f'{side}UpLeg'] = share

        return out

    def build(self, name):
        bake_object_scales(self)
        return super().build(name)


def flesh_body(binder, j, skin, torso=0.12, arm_r=0.045, leg_r=0.06, belly=0.0, chest=1.0, hands=None, feet=None, legs=True, faces=1400, prefix='B'):
    """Torso, neck, arms and legs as smooth blobs, scaled by the joint layout."""
    h = jv(j, 'HeadTop').z
    spine = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck']
    els = [('capsule', jv(j, 'Hips'), jv(j, 'Spine2'), torso), ('ellipsoid', jv(j, 'Spine2') + V((0, 0.01 * h, 0)), (abs(j['LeftArm'][0]) * 0.95 * chest, torso * 0.95, torso * 0.9)),
           ('capsule', jv(j, 'Spine2'), jv(j, 'Head'), torso * 0.42)]

    if belly:
        els.append(('ball', jv(j, 'Spine') + V((0, -belly * 0.4, 0)), belly))

    binder.add(blob(f'{prefix}_torso', els, skin, voxel=0.011 * max(1.0, h / 1.6), faces=faces), ('near', spine, 4))

    for side, s in (('Left', 1), ('Right', -1)):
        a, f, hd = jv(j, f'{side}Arm'), jv(j, f'{side}ForeArm'), jv(j, f'{side}Hand')
        binder.add(blob(f'{prefix}_arm{side}', [('capsule', jv(j, f'{side}Shoulder'), a, arm_r * 1.1), ('capsule', a, f, arm_r), ('capsule', f, hd, arm_r * 0.85)], skin, voxel=0.011 * max(1.0, h / 1.6), faces=700),
                   ('near', [f'{side}Shoulder', f'{side}Arm', f'{side}ForeArm', f'{side}Hand', 'Spine2'], 4))
        binder.add(ellipsoid(f'{prefix}_hand{side}', hd + V((0.03 * s * h, 0, 0)), (0.032 * h, 0.022 * h, 0.018 * h), hands or skin, seg=12, rings=8), ('bone', f'{side}Hand'))

        if legs:
            u, k, ft = jv(j, f'{side}UpLeg'), jv(j, f'{side}Leg'), jv(j, f'{side}Foot')
            binder.add(blob(f'{prefix}_leg{side}', [('capsule', u, k, leg_r), ('capsule', k, ft, leg_r * 0.78)], skin, voxel=0.011 * max(1.0, h / 1.6), faces=700),
                       ('near', [f'{side}UpLeg', f'{side}Leg', f'{side}Foot', 'Hips'], 4))
            binder.add(ellipsoid(f'{prefix}_foot{side}', (ft + jv(j, f'{side}ToeBase')) / 2 + V((0, 0, -0.01 * h)), (0.03 * h, 0.052 * h, 0.02 * h), feet or skin, seg=14, rings=8), ('bone', f'{side}Foot'))


def skeleton_body(binder, j, bone, eye, prefix='Sk', dark=None):
    """Bony body: skull, spine, ribcage, pelvis and limb rods, each rigid on its bone."""
    h = jv(j, 'HeadTop').z
    k = h / 1.6
    dark = dark or bone
    head, top = jv(j, 'Head'), jv(j, 'HeadTop')
    skull_c = head + V((0, -0.01 * k, (top.z - head.z) * 0.5))
    binder.add(blob(f'{prefix}_skull', [('ellipsoid', skull_c, (0.1 * k, 0.12 * k, 0.11 * k)), ('ellipsoid', skull_c + V((0, -0.06 * k, -0.07 * k)), (0.075 * k, 0.07 * k, 0.05 * k))], bone, faces=900), ('bone', 'Head'))
    binder.add(box(f'{prefix}_jaw', skull_c + V((0, -0.075 * k, -0.115 * k)), (0.11 * k, 0.07 * k, 0.03 * k), bone, bevel=0.01 * k), ('bone', 'Head'))

    for s in (1, -1):
        binder.add(ellipsoid(f'{prefix}_socket{s}', skull_c + V((0.042 * s * k, -0.105 * k, 0.0)), (0.03 * k, 0.02 * k, 0.03 * k), mats_dark(dark), seg=10, rings=6), ('bone', 'Head'))
        binder.add(ellipsoid(f'{prefix}_eye{s}', skull_c + V((0.042 * s * k, -0.118 * k, 0.0)), (0.013 * k, 0.008 * k, 0.013 * k), eye, seg=8, rings=6), ('bone', 'Head'))

    binder.add(ellipsoid(f'{prefix}_nose', skull_c + V((0, -0.12 * k, -0.045 * k)), (0.012 * k, 0.01 * k, 0.018 * k), mats_dark(dark), seg=8, rings=6), ('bone', 'Head'))

    for i, name in enumerate(['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck']):
        a, b = jv(j, name), jv(j, ['Spine', 'Spine1', 'Spine2', 'Neck', 'Head'][i])

        for t in (0.25, 0.75):
            binder.add(ellipsoid(f'{prefix}_vert{i}{t}', a.lerp(b, t) + V((0, 0.03 * k, 0)), (0.022 * k, 0.022 * k, 0.016 * k), bone, seg=8, rings=6), ('bone', name))

    s1, s2 = jv(j, 'Spine1'), jv(j, 'Spine2')

    for i in range(4):
        z = s1.z + (s2.z - s1.z + 0.07 * k) * i / 3
        r = (0.105 - 0.012 * abs(i - 1.5)) * k
        binder.add(torus(f'{prefix}_rib{i}', (0, 0, z), r, 0.011 * k, bone, scale=(1, 0.78, 0.7), seg=18, ring=6), ('bone', 'Spine2' if i >= 2 else 'Spine1'))

    binder.add(box(f'{prefix}_sternum', (0, -0.085 * k, (s1.z + s2.z) / 2 + 0.03 * k), (0.03 * k, 0.015 * k, 0.16 * k), bone, bevel=0.006 * k), ('bone', 'Spine2'))
    hips = jv(j, 'Hips')
    binder.add(torus(f'{prefix}_pelvis', hips + V((0, 0, -0.02 * k)), 0.075 * k, 0.025 * k, bone, scale=(1.2, 0.8, 1.2), seg=16, ring=6), ('bone', 'Hips'))

    for side, sgn in (('Left', 1), ('Right', -1)):
        binder.add(rod(f'{prefix}_clav{side}', jv(j, f'{side}Shoulder') + V((0, -0.03 * k, 0)), jv(j, f'{side}Arm'), 0.012 * k, bone, 6), ('bone', f'{side}Shoulder'))

        for a_name, b_name, r in ((f'{side}Arm', f'{side}ForeArm', 0.018), (f'{side}ForeArm', f'{side}Hand', 0.015), (f'{side}UpLeg', f'{side}Leg', 0.024), (f'{side}Leg', f'{side}Foot', 0.02)):
            a, b = jv(j, a_name), jv(j, b_name)
            binder.add(rod(f'{prefix}_{a_name}', a, b, r * k, bone, 8), ('bone', a_name))
            binder.add(ellipsoid(f'{prefix}_knob{a_name}', b, (r * 1.6 * k,) * 3, bone, seg=10, rings=6), ('bone', b_name))

        hd = jv(j, f'{side}Hand')
        binder.add(box(f'{prefix}_palm{side}', hd + V((0.035 * sgn * k, 0, 0)), (0.06 * k, 0.05 * k, 0.018 * k), bone, bevel=0.006 * k), ('bone', f'{side}Hand'))

        for f in range(3):
            binder.add(rod(f'{prefix}_finger{side}{f}', hd + V((0.06 * sgn * k, (-0.018 + 0.018 * f) * k, 0)), hd + V((0.11 * sgn * k, (-0.02 + 0.02 * f) * k, -0.01 * k)), 0.006 * k, bone, 5), ('bone', f'{side}Hand'))

        ft, toe = jv(j, f'{side}Foot'), jv(j, f'{side}ToeBase')
        binder.add(box(f'{prefix}_foot{side}', (ft + toe) / 2 + V((0, -0.01 * k, -0.01 * k)), (0.05 * k, 0.11 * k, 0.025 * k), bone, bevel=0.008 * k), ('bone', f'{side}Foot'))


_DARK = {}


def mats_dark(_ref):
    try:
        _DARK['m'].name
    except (KeyError, ReferenceError):
        _DARK['m'] = Materials('shared').get('void', 0x0E0C10, 0.9)

    return _DARK['m']


# --------------------------------------------------------------------------------------------
# Shared humanoid clips
# --------------------------------------------------------------------------------------------


def humanoid_clips(height, style='slash', heavy=1.0, extras=(), floating=False):
    """
    Clip list for a Mixamo-named humanoid. Durations scale with `heavy` (bosses 1.3-1.6).
    style: slash (one hand, right), thrust (spear, two hands), greatsword (two-hand overhead), claw, cast, punch.
    """
    T = heavy
    b = height / 1.6  # metres scale for offsets
    clips = []

    def breathe(phase):
        a = math.sin(2 * math.pi * phase)
        out = {'Spine2': (-2 * a, 0, 0), 'LeftShoulder': (0, -2 * a, 0), 'RightShoulder': (0, 2 * a, 0), 'Head': (1.5 * a, 0, 5 * math.sin(math.pi * phase)), 'LeftArm': (-2 * a, 0, 0), 'RightArm': (-2 * a, 0, 0)}
        out['loc:Hips'] = (0, 0, (0.03 * a if floating else -0.006 * (1 + a)) * b)
        return out

    clips.append(('idle', round(2.0 * T, 2), True, cycle(round(2.0 * T, 2), 8, breathe)))

    if floating:
        def glide(speed):
            def pose(phase):
                a = 2 * math.pi * phase
                return {'loc:Hips': (0, 0, 0.04 * b * math.sin(a)), 'Spine': (6 + 8 * speed, 0, 0), 'LeftArm': (15 + 20 * speed + 4 * math.sin(a), 0, 0), 'RightArm': (15 + 20 * speed + 4 * math.sin(a), 0, 0),
                        'LeftUpLeg': (10 + 15 * speed, 0, 0), 'RightUpLeg': (14 + 15 * speed, 0, 0), 'LeftLeg': (20, 0, 0), 'RightLeg': (25, 0, 0), 'Head': (-6 - 6 * speed, 0, 0)}
            return pose

        clips.append(('walk', round(1.2 * T, 2), True, cycle(round(1.2 * T, 2), 4, glide(0.3))))
        clips.append(('run', round(0.8 * T, 2), True, cycle(round(0.8 * T, 2), 4, glide(1.0))))
    else:
        clips.append(('walk', round(1.0 * T, 2), True, cycle(round(1.0 * T, 2), 8, biped_gait(stride=24, knee=40, arm_swing=18, bob=0.025 * b, lean=4, twist=6))))
        clips.append(('run', round(0.6 * T, 2), True, cycle(round(0.6 * T, 2), 8, biped_gait(stride=36, knee=70, arm_swing=34, bob=0.05 * b, lean=14, twist=10, foot_extra=20))))

    step = {} if floating else {'LeftUpLeg': (-24, 0, 0), 'LeftLeg': (20, 0, 0), 'RightUpLeg': (14, 0, 0), 'loc:Hips': (0, -0.06 * b, -0.03 * b)}

    if style in ('slash', 'claw'):
        wind = {'RightArm': (20, 70, 0), 'RightForeArm': (0, 0, 60), 'Spine': (-4, 0, -28), 'LeftArm': (-25, 0, 0), 'Head': (0, 0, 18)}
        hit_ = add_pose(step, {'RightArm': (-72, 25, 0), 'RightForeArm': (0, 0, 12), 'Spine': (14, 0, 28), 'LeftArm': (22, 0, 0), 'Head': (0, 0, -10)})
        keys = [(0, {}), (0.38 * T, wind), (0.52 * T, hit_), (0.66 * T, add_pose(hit_, {'Spine': (2, 0, 8)}))]

        if style == 'claw':
            keys += [(0.82 * T, add_pose(step, {'LeftArm': (-72, -25, 0), 'LeftForeArm': (0, 0, -12), 'Spine': (14, 0, -26), 'RightArm': (20, 0, 0)}))]

        keys.append((round((1.2 if style == 'claw' else 1.0) * T, 2), {}))
        clips.append(('attack', keys[-1][0], False, keys))
    elif style == 'thrust':
        guard = {'RightArm': (30, 10, 0), 'RightForeArm': (0, 0, 85), 'LeftArm': (-45, -10, 0), 'LeftForeArm': (0, 0, -40), 'Spine': (0, 0, -20)}
        stab = add_pose(step, {'RightArm': (-62, 0, 0), 'RightForeArm': (0, 0, 15), 'LeftArm': (-70, -8, 0), 'LeftForeArm': (0, 0, -20), 'Spine': (16, 0, 12)})
        clips.append(('attack', round(0.9 * T, 2), False, [(0, {}), (0.3 * T, guard), (0.42 * T, stab), (0.55 * T, stab), (round(0.9 * T, 2), {})]))
    elif style == 'greatsword':
        up = {'LeftArm': (-160, -55, 0), 'RightArm': (-160, 55, 0), 'LeftForeArm': (0, 0, -30), 'RightForeArm': (0, 0, 30), 'Spine': (-14, 0, 0), 'Head': (-8, 0, 0)}
        chop = add_pose(step, {'LeftArm': (-45, -50, 0), 'RightArm': (-45, 50, 0), 'LeftForeArm': (0, 0, -15), 'RightForeArm': (0, 0, 15), 'Spine': (30, 0, 0)})
        clips.append(('attack', round(1.3 * T, 2), False, [(0, {}), (0.5 * T, up), (0.66 * T, chop), (0.85 * T, chop), (round(1.3 * T, 2), {})]))
    elif style == 'punch':
        clips.append(('attack', round(0.8 * T, 2), False, [(0, {}), (0.28 * T, {'RightArm': (30, 0, 0), 'RightForeArm': (0, 0, 110), 'Spine': (0, 0, -25)}),
                                                            (0.4 * T, add_pose(step, {'RightArm': (-85, 15, 0), 'RightForeArm': (0, 0, 5), 'Spine': (12, 0, 22), 'LeftArm': (20, 0, 0)})), (round(0.8 * T, 2), {})]))
    else:  # cast: point the staff hand forward
        clips.append(('attack', round(1.0 * T, 2), False, [(0, {}), (0.35 * T, {'RightArm': (-150, 20, 0), 'RightForeArm': (0, 0, 40), 'Spine': (-10, 0, -10), 'Head': (-10, 0, 0)}),
                                                            (0.5 * T, add_pose(step, {'RightArm': (-80, 10, 0), 'RightForeArm': (0, 0, 5), 'Spine': (14, 0, 8)})), (0.65 * T, add_pose(step, {'RightArm': (-78, 10, 0), 'Spine': (12, 0, 8)})), (round(1.0 * T, 2), {})]))

    gather = {'LeftArm': (-50, -20, 0), 'RightArm': (-50, 20, 0), 'LeftForeArm': (0, 0, -100), 'RightForeArm': (0, 0, 100), 'Spine': (-6, 0, 0), 'Head': (6, 0, 0)}
    push = add_pose(step, {'LeftArm': (-85, -25, 0), 'RightArm': (-85, 25, 0), 'LeftForeArm': (0, 0, -8), 'RightForeArm': (0, 0, 8), 'Spine': (12, 0, 0)})
    clips.append(('cast', round(1.4 * T, 2), False, [(0, {}), (0.5 * T, gather), (0.75 * T, add_pose(gather, {'Spine2': (-4, 0, 0)})), (0.9 * T, push), (1.1 * T, push), (round(1.4 * T, 2), {})]))
    clips.append(('hit', round(0.45 * T, 2), False, [(0, {}), (0.12 * T, {'Spine': (-14, 0, 8), 'Head': (-14, 0, -10), 'loc:Hips': (0, 0.06 * b, 0), 'LeftArm': (0, -22, 0), 'RightArm': (0, 22, 0)}), (round(0.45 * T, 2), {})]))

    knees = {'loc:Hips': (0, 0.02 * b, -0.36 * b), 'LeftUpLeg': (-50, 0, 0), 'RightUpLeg': (-45, 0, 0), 'LeftLeg': (110, 0, 0), 'RightLeg': (110, 0, 0), 'LeftFoot': (-40, 0, 0), 'RightFoot': (-40, 0, 0)}
    ground = -(jv_global_hips(height)) * 0.78
    clips.append(('death', round(1.6 * T, 2), False, [
        (0, {}),
        (0.25 * T, {'Spine': (-16, 0, 8), 'Head': (-18, 0, 0), 'loc:Hips': (0, 0.06 * b, 0), 'LeftArm': (0, -28, 0), 'RightArm': (0, 28, 0)}),
        (0.7 * T, add_pose(knees, {'Spine': (24, 0, 0), 'Head': (18, 0, 0), 'LeftArm': (-10, 0, 0), 'RightArm': (-10, 0, 0)})),
        (1.25 * T, {'Hips': (80, 0, 0), 'loc:Hips': (0, -0.3 * b, ground), 'LeftUpLeg': (-8, 0, 0), 'RightUpLeg': (-12, 0, 0), 'LeftLeg': (25, 0, 0), 'RightLeg': (20, 0, 0),
                    'LeftArm': (-45, -10, 0), 'RightArm': (-40, 10, 0), 'Head': (-20, 0, 25)}),
        (round(1.6 * T, 2), {'Hips': (86, 0, 0), 'loc:Hips': (0, -0.32 * b, ground - 0.02 * b), 'LeftUpLeg': (-4, 0, 0), 'RightUpLeg': (-10, 0, 0), 'LeftLeg': (18, 0, 0), 'RightLeg': (14, 0, 0),
                             'LeftArm': (-50, -10, 0), 'RightArm': (-45, 10, 0), 'Head': (-24, 0, 28)}),
    ]))

    if 'block' in extras:
        guard = {'LeftArm': (-65, -10, 0), 'LeftForeArm': (0, 0, -95), 'Spine': (4, 0, 10), 'loc:Hips': (0, 0.02 * b, -0.03 * b), 'LeftUpLeg': (-12, 0, 0), 'LeftLeg': (18, 0, 0)}
        clips.append(('block', round(0.9 * T, 2), False, [(0, {}), (0.2 * T, guard), (0.65 * T, guard), (round(0.9 * T, 2), {})]))

    if 'roar' in extras:
        roar = {'Spine': (-10, 0, 0), 'Spine2': (-14, 0, 0), 'Neck': (-10, 0, 0), 'Head': (-24, 0, 0), 'LeftArm': (30, -35, 0), 'RightArm': (30, 35, 0), 'LeftForeArm': (0, 0, -30), 'RightForeArm': (0, 0, 30), 'loc:Hips': (0, 0.05 * b, -0.03 * b)}
        keys = [(0, {})] + [(0.5 * T + 0.2 * T * i, add_pose(roar, {'Head': (4 if i % 2 else 0, 0, 0), 'Spine': (0, 0, (3 if i % 2 else -3) if 0 < i < 5 else 0)})) for i in range(6)] + [(round(2.2 * T, 2), {})]
        clips.append(('roar', round(2.2 * T, 2), False, keys))

    if 'slam' in extras:
        up = {'LeftArm': (-150, -40, 0), 'RightArm': (-150, 40, 0), 'LeftForeArm': (0, 0, -40), 'RightForeArm': (0, 0, 40), 'Spine': (-16, 0, 0), 'Head': (-15, 0, 0)}
        down = {'LeftArm': (-58, -25, 0), 'RightArm': (-58, 25, 0), 'Spine': (36, 0, 0), 'Head': (-20, 0, 0), 'loc:Hips': (0, 0.08 * b, -0.25 * b),
                'LeftUpLeg': (-40, 0, 0), 'RightUpLeg': (-40, 0, 0), 'LeftLeg': (64, 0, 0), 'RightLeg': (64, 0, 0), 'LeftFoot': (-24, 0, 0), 'RightFoot': (-24, 0, 0)}
        clips.append(('slam', round(1.9 * T, 2), False, [(0, {}), (0.7 * T, up), (0.92 * T, down), (1.25 * T, down), (round(1.9 * T, 2), {})]))

    if 'summon' in extras:
        sky = {'LeftArm': (-20, -150, 0), 'RightArm': (-20, 150, 0), 'LeftForeArm': (0, 0, -10), 'RightForeArm': (0, 0, 10), 'Spine': (-12, 0, 0), 'Head': (-28, 0, 0), 'loc:Hips': (0, 0, 0.04 * b)}
        keys = [(0, {}), (0.4 * T, gather)] + [(0.8 * T + 0.25 * T * i, add_pose(sky, {'Spine2': (2 if i % 2 else -2, 0, 0)})) for i in range(5)] + [(round(2.4 * T, 2), {})]
        clips.append(('summon', round(2.4 * T, 2), False, keys))

    if 'enrage' in extras:
        coil = {'Spine': (22, 0, 0), 'Head': (12, 0, 0), 'LeftArm': (-55, 15, 0), 'RightArm': (-55, -15, 0), 'LeftForeArm': (0, 0, -95), 'RightForeArm': (0, 0, 95), 'loc:Hips': (0, 0, -0.15 * b),
                'LeftUpLeg': (-25, 0, 0), 'RightUpLeg': (-25, 0, 0), 'LeftLeg': (40, 0, 0), 'RightLeg': (40, 0, 0), 'LeftFoot': (-15, 0, 0), 'RightFoot': (-15, 0, 0)}
        burst = {'Spine': (-14, 0, 0), 'Spine2': (-10, 0, 0), 'Head': (-28, 0, 0), 'LeftArm': (-10, -95, 0), 'RightArm': (-10, 95, 0), 'LeftForeArm': (0, 0, -20), 'RightForeArm': (0, 0, 20), 'loc:Hips': (0, 0, 0.03 * b)}
        keys = [(0, {}), (0.5 * T, coil)] + [(1.0 * T + 0.2 * T * i, add_pose(burst, {'Head': (5 if i % 2 else 0, 0, 0), 'LeftArm': (0, 6 if i % 2 else 0, 0), 'RightArm': (0, -6 if i % 2 else 0, 0)})) for i in range(6)] + [(round(2.6 * T, 2), {})]
        clips.append(('enrage', round(2.6 * T, 2), False, keys))

    if 'spawn' in extras:
        curl = {'loc:Hips': (0, 0.06 * b, -0.5 * b), 'Spine': (55, 0, 0), 'Spine2': (15, 0, 0), 'Head': (20, 0, 0), 'LeftUpLeg': (-95, 0, 0), 'RightUpLeg': (-95, 0, 0), 'LeftLeg': (130, 0, 0), 'RightLeg': (130, 0, 0),
                'LeftFoot': (-30, 0, 0), 'RightFoot': (-30, 0, 0), 'LeftArm': (-40, 0, 0), 'RightArm': (-40, 0, 0), 'LeftForeArm': (0, 0, -60), 'RightForeArm': (0, 0, 60)}
        clips.append(('spawn', round(2.2 * T, 2), False, [(0, curl), (1.1 * T, add_pose(knees, {'Spine': (30, 0, 0)})), (1.7 * T, {'Spine': (-10, 0, 0), 'Head': (-22, 0, 0), 'LeftArm': (20, -30, 0), 'RightArm': (20, 30, 0)}), (round(2.2 * T, 2), {})]))

    return clips


_HIPS = {}


def jv_global_hips(height):
    return ADULT['Hips'][2] * height


# --------------------------------------------------------------------------------------------
# Batch 1
# --------------------------------------------------------------------------------------------


def build_slime_king():
    """Big crowned slime, about 1.7 m. Same three-bone rig as Slime, plus a crown and swallowed loot."""
    s = 3.0
    arm = make_armature('SlimeKing', [('Root', (0, 0, 0), (0, 0, 0.1 * s), None), ('Body', (0, 0, 0.1 * s), (0, 0, 0.3 * s), 'Root'), ('Top', (0, 0, 0.3 * s), (0, 0, 0.55 * s), 'Body')])
    mats = Materials('SlimeKing')
    jelly = mats.get('jelly', 0x4FB8E8, 0.15)
    binder = BossBinder(arm)
    body = blob('SlimeKing_body', [('ellipsoid', (0, 0, 0.22 * s), (0.36 * s, 0.36 * s, 0.22 * s)), ('ball', (0, 0, 0.36 * s), 0.2 * s), ('ball', (0, 0, 0.46 * s), 0.1 * s)], jelly, voxel=0.03, faces=2400)
    paint_by_height(body, [(0.06 * s, jelly), (-1, mats.get('jellyBase', 0x2F86B8, 0.2))])
    binder.add(body, ('near', ['Root', 'Body', 'Top'], 3))
    white, black = mats.get('eyeWhite', 0xFFFFFF, 0.3), mats.get('pupil', 0x16181C, 0.3)

    for side in (1, -1):
        binder.add(ellipsoid(f'SK_eye{side}', (0.11 * side * s, -0.27 * s, 0.32 * s), (0.07 * s, 0.04 * s, 0.075 * s), white, seg=16, rings=10), ('bone', 'Body'))
        binder.add(ellipsoid(f'SK_pupil{side}', (0.1 * side * s, -0.305 * s, 0.315 * s), (0.035 * s, 0.015 * s, 0.04 * s), black, seg=12, rings=8), ('bone', 'Body'))
        binder.add(box(f'SK_brow{side}', (0.11 * side * s, -0.29 * s, 0.39 * s), (0.08 * s, 0.015 * s, 0.018 * s), black, bevel=0.006, rot=(0, -20 * side, 0)), ('bone', 'Body'))

    binder.add(torus('SK_mouth', (0, -0.31 * s, 0.22 * s), 0.05 * s, 0.01 * s, black, scale=(1.2, 0.5, 0.6), seg=16, ring=6, rot=(90, 0, 0)), ('bone', 'Body'))
    gold = mats.get('gold', 0xE8B931, 0.3, 0.9)
    ruby = glow(mats, 'ruby', 0xE0303A, 1.5)
    binder.add(torus('SK_crownBand', (0, 0, 0.5 * s), 0.11 * s, 0.022 * s, gold, scale=(1, 1, 1.8), seg=20, ring=6), ('bone', 'Top'))

    for i in range(5):
        a = 2 * math.pi * i / 5 + math.pi / 2
        binder.add(cone(f'SK_spike{i}', (0.11 * s * math.cos(a), 0.11 * s * math.sin(a), 0.52 * s), 0.03 * s, 0.003, 0.1 * s, gold, seg=6, smooth=False), ('bone', 'Top'))
        binder.add(ellipsoid(f'SK_gem{i}', (0.125 * s * math.cos(a), 0.125 * s * math.sin(a), 0.505 * s), (0.016 * s,) * 3, ruby, seg=8, rings=6), ('bone', 'Top'))

    # Swallowed loot floating inside the jelly reads through the gloss: a sword hilt and coins.
    binder.add(rod('SK_loot', (0.15 * s, 0.1 * s, 0.12 * s), (-0.05 * s, 0.12 * s, 0.3 * s), 0.012 * s, mats.get('steel', 0xB8BEC6, 0.35, 0.8)), ('bone', 'Body'))
    binder.build('SlimeKing')

    sq = lambda a, v: {'sq:Body': (a, v)}  # noqa: E731
    z = lambda h: {'loc:Root': (0, 0, h)}  # noqa: E731
    clips = [
        ('idle', 1.8, True, [(0, {}), (0.9, add_pose(sq(1.05, 0.93), {'Top': (3, 0, 0)})), (1.8, {})]),
        ('walk', 1.2, True, [(0, sq(1.12, 0.86)), (0.25, add_pose(sq(0.92, 1.1), z(0.08))), (0.6, add_pose(sq(0.97, 1.05), z(0.3), {'Body': (5, 0, 0)})), (0.95, add_pose(sq(0.94, 1.08), z(0.04))), (1.2, sq(1.12, 0.86))]),
        ('run', 0.8, True, [(0, add_pose(sq(1.16, 0.82), {'Body': (8, 0, 0)})), (0.14, add_pose(sq(0.88, 1.16), z(0.1), {'Body': (12, 0, 0)})), (0.4, add_pose(sq(0.95, 1.06), z(0.45), {'Body': (10, 0, 0)})),
                            (0.66, add_pose(sq(0.92, 1.1), z(0.05), {'Body': (8, 0, 0)})), (0.8, add_pose(sq(1.16, 0.82), {'Body': (8, 0, 0)}))]),
        ('attack', 1.6, False, [(0, {}), (0.45, add_pose(sq(1.25, 0.72), {'Body': (-10, 0, 0)})), (0.75, add_pose(sq(0.85, 1.22), {'loc:Root': (0, -0.4, 0.9)})), (0.95, add_pose(sq(1.4, 0.6), {'loc:Root': (0, -0.6, 0)})),
                                (1.1, add_pose(sq(1.1, 0.9), {'loc:Root': (0, -0.6, 0)})), (1.6, {})]),
        ('hit', 0.5, False, [(0, {}), (0.1, add_pose(sq(1.15, 0.82), {'Body': (-12, 0, 0), 'loc:Root': (0, 0.1, 0)})), (0.3, add_pose(sq(0.95, 1.07), {'Body': (-4, 0, 0)})), (0.5, {})]),
        ('split', 2.0, False, [(0, {})] + [(0.3 + 0.15 * i, add_pose(sq(1.12 if i % 2 else 0.95, 0.9 if i % 2 else 1.08), {'Body': (0, 6 if i % 2 else -6, 0)})) for i in range(8)] + [(1.6, sq(1.35, 0.7)), (2.0, {})]),
        ('roar', 1.8, False, [(0, {}), (0.4, sq(1.2, 0.8)), (0.7, add_pose(sq(0.8, 1.3), {'Top': (-12, 0, 0)})), (1.4, add_pose(sq(0.82, 1.28), {'Top': (-10, 0, 0)})), (1.8, {})]),
        ('death', 1.8, False, [(0, {}), (0.2, add_pose(sq(0.88, 1.18), z(0.08))), (0.6, {'sq:Body': (1.3, 0.62), 'sq:Top': (1.1, 0.8)}), (1.2, {'sq:Body': (1.65, 0.24), 'sq:Top': (1.2, 0.5)}), (1.8, {'sq:Body': (1.8, 0.12), 'sq:Top': (1.25, 0.4)})]),
        ('spawn', 1.6, False, [(0, {'sq:Body': (1.8, 0.12), 'sq:Top': (1.25, 0.4)}), (0.8, add_pose(sq(0.84, 1.26), z(0.1))), (1.15, sq(1.12, 0.88)), (1.6, {})]),
    ]
    return arm, {}, clips


def build_bog_matron():
    """Swamp hag boss, about 2.3 m: hunched, long clawed arms, moss hair, ragged dress, lantern staff."""
    H = 2.3
    j = adult_joints(H, width=0.95, arm=1.15)
    arm = make_armature('BogMatron', humanoid_bones(j))
    mats = Materials('BogMatron')
    skin = mats.get('skin', 0x7E8F5A, 0.85)
    rag = mats.get('rag', 0x3E4A2E, 0.95)
    moss = mats.get('moss', 0x56702E, 1.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, skin, torso=0.13, arm_r=0.05, leg_r=0.07, belly=0.1, legs=True, hands=mats.get('claw', 0x3A3A2A, 0.6), prefix='BM')
    head, top = jv(j, 'Head'), jv(j, 'HeadTop')
    c = head + V((0, -0.04, (top.z - head.z) * 0.45))
    binder.add(blob('BM_head', [('ellipsoid', c, (0.13, 0.14, 0.15)), ('capsule', c + V((0, -0.11, 0.0)), c + V((0, -0.2, -0.06)), 0.04), ('ellipsoid', c + V((0, -0.1, -0.12)), (0.07, 0.05, 0.04))], skin, faces=1200), ('bone', 'Head'))
    eye = glow(mats, 'eye', 0xD8F04A, 4.0)

    for s in (1, -1):
        binder.add(ellipsoid(f'BM_eye{s}', c + V((0.05 * s, -0.125, 0.03)), (0.025, 0.012, 0.018), eye, seg=10, rings=6), ('bone', 'Head'))
        binder.add(cone(f'BM_wart{s}', c + V((0.07 * s, -0.11, -0.05)), 0.012, 0.004, 0.02, moss, seg=6, rot=(90, 0, 0)), ('bone', 'Head'))

        for k in range(3):
            hd = jv(j, f'{"Left" if s > 0 else "Right"}Hand')
            binder.add(cone(f'BM_claw{s}{k}', hd + V((0.11 * s, -0.03 + 0.03 * k, 0)), 0.012, 0.001, 0.12, mats.get('claw', 0x3A3A2A, 0.6), seg=6, rot=(0, 90 * s, 0)), ('bone', f'{"Left" if s > 0 else "Right"}Hand'))

    # Moss hair hanging down the back, rigid on the head and neck.
    for i in range(7):
        a = math.pi * (0.15 + 0.7 * i / 6)
        x, y = 0.13 * math.cos(a), 0.08 + 0.06 * math.sin(a)
        binder.add(cone(f'BM_hair{i}', c + V((x, y, 0.08)), 0.035, 0.012, 0.55, moss, seg=6, rot=(170, 0, 0)), ('bone', 'Head' if i % 2 else 'Neck'))

    hips_z = jv(j, 'Hips').z
    binder.add(cone('BM_dress', (0, 0.02, 0.02), 0.42, 0.17, hips_z + 0.12, rag, seg=14, caps=True, smooth=False), ('skirt', hips_z + 0.1, hips_z))
    binder.add(shell('BM_shawl', jv(j, 'Spine2') + V((0, 0.02, 0.02)), (0.3, 0.2, 0.2), moss, lambda x, y, z: z > jv(j, 'Spine2').z - 0.08, thickness=0.02), ('near', ['Spine2', 'LeftShoulder', 'RightShoulder', 'Neck'], 3))

    # Lantern staff in the right hand: shaft along -Z/+Z through the fist (arm hangs, so it stands upright).
    hand = jv(j, 'RightHand') + V((-0.05, 0, 0))
    wood = mats.get('wood', 0x4A3420, 0.9)
    binder.add(rod('BM_staff', hand + V((-1.1, 0, 0)), hand + V((0.75, 0, 0)), 0.025, wood, 8), ('bone', 'RightHand'))
    binder.add(ellipsoid('BM_lantern', hand + V((0.86, 0, 0)), (0.08, 0.08, 0.1), glow(mats, 'wisp', 0x9CFF6A, 5.0), seg=12, rings=8), ('bone', 'RightHand'))
    binder.add(blob('BM_skull', [('ellipsoid', hand + V((0.72, 0, 0)), (0.07, 0.08, 0.07))], mats.get('bone', 0xE6DCC0, 0.7), faces=300), ('bone', 'RightHand'))
    binder.build('BogMatron')

    base = humanoid_base(70, 20, spine=(22, 0, 0), spine2=(10, 0, 0), neck=(-18, 0, 0), head=(-14, 0, 0), crouch=10, hips_drop=0.03)
    return arm, base, humanoid_clips(H, style='claw', heavy=1.35, extras=('roar', 'summon', 'spawn'))


def build_bone_king():
    """Skeleton king boss, about 2.3 m: crown, tattered cape, glowing eyes, greatsword."""
    H = 2.3
    j = adult_joints(H, width=1.05)
    arm = make_armature('BoneKing', humanoid_bones(j))
    mats = Materials('BoneKing')
    bone = mats.get('bone', 0xE3D8BC, 0.7)
    eye = glow(mats, 'soul', 0x56E0FF, 8.0)
    binder = BossBinder(arm)
    skeleton_body(binder, j, bone, eye, prefix='BK')
    gold = mats.get('gold', 0xC9A43B, 0.35, 0.9)
    head, top = jv(j, 'Head'), jv(j, 'HeadTop')
    crown_z = head.z + (top.z - head.z) * 0.8
    k = H / 1.6
    binder.add(torus('BK_crown', (0, -0.01 * k, crown_z), 0.1 * k, 0.018 * k, gold, scale=(1, 1.1, 1.6), seg=20, ring=6), ('bone', 'Head'))

    for i in range(6):
        a = 2 * math.pi * i / 6
        binder.add(cone(f'BK_crownSpike{i}', (0.1 * k * math.cos(a), -0.01 * k + 0.11 * k * math.sin(a), crown_z + 0.02 * k), 0.022 * k, 0.003, 0.09 * k, gold, seg=5, smooth=False), ('bone', 'Head'))

    armor = mats.get('armor', 0x3A3F4A, 0.45, 0.8)

    for side, s in (('Left', 1), ('Right', -1)):
        binder.add(shell(f'BK_pauldron{side}', jv(j, f'{side}Arm') + V((0, 0, 0.03 * k)), (0.12 * k, 0.11 * k, 0.09 * k), armor, lambda x, y, z, zz=jv(j, f'{side}Arm').z: z > zz - 0.01, thickness=0.012), ('bone', f'{side}Shoulder'))

    binder.add(box('BK_belt', jv(j, 'Hips') + V((0, 0, 0.03 * k)), (0.24 * k, 0.16 * k, 0.05 * k), armor, bevel=0.01), ('bone', 'Hips'))
    cape = mats.get('cape', 0x4A1E3A, 0.9)
    s2 = jv(j, 'Spine2')
    bm = bmesh.new()
    rows, cols = 8, 6
    grid = []

    for r_ in range(rows + 1):
        t = r_ / rows
        z = s2.z + 0.12 * k - t * (s2.z + 0.05 * k)
        width = (0.16 + 0.12 * t) * k
        grid.append([bm.verts.new((((c_ / cols) * 2 - 1) * width, (0.1 + 0.08 * t) * k + 0.02 * k * (1 - ((c_ / cols) * 2 - 1) ** 2), z + (0.06 * k * (c_ % 2) * t if r_ == rows else 0))) for c_ in range(cols + 1)])

    for r_ in range(rows):
        for c_ in range(cols):
            bm.faces.new((grid[r_][c_], grid[r_][c_ + 1], grid[r_ + 1][c_ + 1], grid[r_ + 1][c_]))

    cape_obj = mesh_object('BK_cape', bm, cape)
    mod = cape_obj.modifiers.new('solidify', 'SOLIDIFY')
    mod.thickness = 0.012
    _m['_helpers']['apply_modifiers'](cape_obj)
    binder.add(cape_obj, ('near', ['Spine2', 'Spine1', 'Spine', 'Hips'], 2))

    # Greatsword in the right hand, blade forward along -Y with the arm hanging.
    hand = jv(j, 'RightHand') + V((-0.05 * k, 0, 0))
    steel = mats.get('steel', 0x8A9099, 0.35, 0.85)
    binder.add(rod('BK_grip', hand + V((0, 0.12 * k, 0)), hand + V((0, -0.05 * k, 0)), 0.014 * k, mats.get('leather', 0x2A1E1A, 0.8), 8), ('bone', 'RightHand'))
    binder.add(box('BK_guard', hand + V((0, -0.06 * k, 0)), (0.025 * k, 0.025 * k, 0.2 * k), gold, bevel=0.005), ('bone', 'RightHand'))
    binder.add(box('BK_blade', hand + V((0, -0.47 * k, 0)), (0.012 * k, 0.8 * k, 0.07 * k), steel, bevel=0.003), ('bone', 'RightHand'))
    binder.add(ellipsoid('BK_rune', hand + V((0, -0.3 * k, 0)), (0.014 * k, 0.12 * k, 0.012 * k), eye, seg=8, rings=6), ('bone', 'RightHand'))
    binder.build('BoneKing')

    base = humanoid_base(72, 15, spine=(6, 0, 0), neck=(-6, 0, 0), crouch=6, hips_drop=0.02)
    return arm, base, humanoid_clips(H, style='slash', heavy=1.3, extras=('roar', 'slam', 'summon', 'spawn', 'enrage'))


def soldier_spear_shield(binder, mats, j, k, prefix, spear=True):
    hand = jv(j, 'RightHand') + V((-0.05 * k, 0, 0))
    wood = mats.get('shaft', 0x5A4028, 0.85)
    steel = mats.get('steel', 0x9AA1AA, 0.35, 0.8)

    if spear:
        binder.add(rod(f'{prefix}_shaft', hand + V((0, 0.5 * k, 0)), hand + V((0, -0.7 * k, 0)), 0.015 * k, wood, 8), ('bone', 'RightHand'))
        tip = cone(f'{prefix}_tip', hand + V((0, -0.7 * k, 0)), 0.035 * k, 0.002, 0.18 * k, steel, seg=4, rot=(90, 0, 0), smooth=False)
        tip.scale = (1, 1, 0.35)
        binder.add(tip, ('bone', 'RightHand'))
    else:
        binder.add(rod(f'{prefix}_grip', hand + V((0, 0.05 * k, 0)), hand + V((0, -0.04 * k, 0)), 0.013 * k, wood, 8), ('bone', 'RightHand'))
        binder.add(box(f'{prefix}_guard', hand + V((0, -0.05 * k, 0)), (0.02 * k, 0.02 * k, 0.12 * k), steel, bevel=0.004), ('bone', 'RightHand'))
        binder.add(box(f'{prefix}_blade', hand + V((0, -0.3 * k, 0)), (0.008 * k, 0.48 * k, 0.05 * k), steel, bevel=0.002), ('bone', 'RightHand'))

    lh = jv(j, 'LeftHand') + V((0.03 * k, 0, 0))
    return lh


def build_spear_soldier():
    """Enemy soldier, 1.75 m: dark plate armour, closed helmet, spear and kite shield."""
    H = 1.75
    j = adult_joints(H, width=1.05)
    k = H / 1.6
    arm = make_armature('SpearSoldier', humanoid_bones(j))
    mats = Materials('SpearSoldier')
    plate = mats.get('plate', 0x3B404C, 0.4, 0.85)
    trim = mats.get('trim', 0x9A2A2A, 0.8)
    under = mats.get('under', 0x2A2420, 0.9)
    binder = BossBinder(arm)
    flesh_body(binder, j, under, torso=0.12 * k, arm_r=0.045 * k, leg_r=0.058 * k, hands=plate, feet=plate, prefix='SS')
    s2, hips = jv(j, 'Spine2'), jv(j, 'Hips')
    binder.add(shell('SS_cuirass', s2 + V((0, 0, -0.04 * k)), (0.17 * k, 0.13 * k, 0.2 * k), plate, lambda x, y, z: hips.z + 0.04 < z < s2.z + 0.1 * k, thickness=0.015), ('near', ['Spine', 'Spine1', 'Spine2'], 4))
    binder.add(cone('SS_skirt', (0, 0, hips.z - 0.2 * k), 0.17 * k, 0.15 * k, 0.24 * k, trim, seg=12, smooth=False), ('skirt', hips.z, 0.3 * k))
    head, top = jv(j, 'Head'), jv(j, 'HeadTop')
    hc = head + V((0, 0, (top.z - head.z) * 0.48))
    binder.add(ellipsoid('SS_helm', hc, (0.115 * k, 0.125 * k, 0.13 * k), plate, seg=20, rings=12), ('bone', 'Head'))
    binder.add(box('SS_visor', hc + V((0, -0.118 * k, 0.01 * k)), (0.12 * k, 0.012 * k, 0.018 * k), mats_dark(None), bevel=0.004), ('bone', 'Head'))
    binder.add(cone('SS_crest', hc + V((0, 0.0, 0.1 * k)), 0.02 * k, 0.005, 0.1 * k, trim, seg=6), ('bone', 'Head'))

    for side, s in (('Left', 1), ('Right', -1)):
        binder.add(shell(f'SS_pauldron{side}', jv(j, f'{side}Arm') + V((0, 0, 0.02 * k)), (0.09 * k, 0.09 * k, 0.07 * k), plate, lambda x, y, z, zz=jv(j, f'{side}Arm').z: z > zz - 0.015, thickness=0.01), ('bone', f'{side}Shoulder'))
        binder.add(rod(f'SS_greave{side}', jv(j, f'{side}Leg') + V((0, -0.01, 0.03 * k)), jv(j, f'{side}Foot') + V((0, -0.005, 0.03 * k)), 0.05 * k, plate, 10, r2=0.044 * k), ('bone', f'{side}Leg'))

    lh = soldier_spear_shield(binder, mats, j, k, 'SS', spear=True)
    # Rest pose is a T-pose: what faces outward once the arm hangs points up (+Z) here, and the arm's length runs along X.
    sh = shell('SS_shield', lh + V((0.02 * k, 0, 0.0)), (0.28 * k, 0.2 * k, 0.06 * k), trim, lambda x, y, z: z > lh.z + 0.03 * k, thickness=0.02)
    binder.add(sh, ('bone', 'LeftHand'))
    binder.build('SpearSoldier')

    base = humanoid_base(72, 25, spine=(4, 0, 0), crouch=6, hips_drop=0.01)
    return arm, base, humanoid_clips(H, style='thrust', heavy=1.0, extras=('block',))


def build_skeleton_soldier():
    """Skeleton soldier, 1.6 m: rusty helmet, short sword and round shield."""
    H = 1.6
    j = adult_joints(H)
    arm = make_armature('SkeletonSoldier', humanoid_bones(j))
    mats = Materials('SkeletonSoldier')
    bone = mats.get('bone', 0xDCCFAE, 0.75)
    binder = BossBinder(arm)
    skeleton_body(binder, j, bone, glow(mats, 'soul', 0xFF5A3A, 6.0), prefix='SKS')
    rust = mats.get('rust', 0x6B4A34, 0.7, 0.5)
    head, top = jv(j, 'Head'), jv(j, 'HeadTop')
    hc = head + V((0, -0.01, (top.z - head.z) * 0.62))
    binder.add(shell('SKS_helm', hc, (0.115, 0.13, 0.11), rust, lambda x, y, z: z > hc.z - 0.02, thickness=0.01), ('bone', 'Head'))
    lh = soldier_spear_shield(binder, mats, j, 1.0, 'SKS', spear=False)
    binder.add(cone('SKS_shield', lh + V((0.0, 0, 0.04)), 0.2, 0.17, 0.035, mats.get('wood', 0x5A4028, 0.85), seg=16, smooth=False), ('bone', 'LeftHand'))
    binder.add(ellipsoid('SKS_boss', lh + V((0.0, 0, 0.085)), (0.05, 0.05, 0.025), rust, seg=10, rings=6), ('bone', 'LeftHand'))
    binder.build('SkeletonSoldier')

    base = humanoid_base(74, 18, spine=(8, 0, 0), neck=(-6, 0, 0), crouch=8, hips_drop=0.02)
    return arm, base, humanoid_clips(H, style='slash', heavy=1.0, extras=('block', 'spawn'))


BUILDERS.update({'SlimeKing': build_slime_king, 'BogMatron': build_bog_matron, 'BoneKing': build_bone_king, 'SpearSoldier': build_spear_soldier, 'SkeletonSoldier': build_skeleton_soldier})


# --------------------------------------------------------------------------------------------
# Batch 2: villains, void shade, ice queen
# --------------------------------------------------------------------------------------------


def head_centre(j, up=0.48):
    head, top = jv(j, 'Head'), jv(j, 'HeadTop')
    return head + V((0, -0.01, (top.z - head.z) * up))


def face(binder, mats, c, k, skin, eye_mat, prefix, eye_y=-0.105, eye_x=0.04, eye_z=0.01, ears=False):
    binder.add(blob(f'{prefix}_head', [('ellipsoid', c, (0.095 * k, 0.105 * k, 0.12 * k)), ('ellipsoid', c + V((0, -0.035 * k, -0.07 * k)), (0.07 * k, 0.07 * k, 0.06 * k))], skin, faces=1000), ('bone', 'Head'))
    binder.add(cone(f'{prefix}_nose', c + V((0, -0.1 * k, -0.02 * k)), 0.016 * k, 0.004 * k, 0.03 * k, skin, seg=8, rot=(90, 0, 0)), ('bone', 'Head'))

    for s in (1, -1):
        binder.add(ellipsoid(f'{prefix}_eye{s}', c + V((eye_x * s * k, eye_y * k, eye_z * k)), (0.018 * k, 0.01 * k, 0.012 * k), eye_mat, seg=10, rings=6), ('bone', 'Head'))

        if ears:
            binder.add(cone(f'{prefix}_ear{s}', c + V((0.09 * s * k, 0.0, 0.0)), 0.03 * k, 0.003, 0.12 * k, skin, seg=8, rot=(0, 70 * s, 0)), ('bone', 'Head'))


def hood(binder, mats, c, k, cloth, prefix, back=0.05):
    binder.add(shell(f'{prefix}_hood', c + V((0, 0.01 * k, 0.01 * k)), (0.13 * k, 0.14 * k, 0.15 * k), cloth, lambda x, y, z: y > c.y - 0.06 * k or z > c.z + 0.1 * k, thickness=0.012), ('bone', 'Head'))
    binder.add(cone(f'{prefix}_hoodTip', c + V((0, 0.1 * k, 0.06 * k)), 0.06 * k, 0.005, 0.18 * k, cloth, seg=10, rot=(-120, 0, 0)), ('bone', 'Head'))


def robe(binder, j, cloth, prefix, bottom=0.42, waist=0.16, k=1.0, sleeves=True, floor=0.02):
    hips_z = jv(j, 'Hips').z
    binder.add(cone(f'{prefix}_robe', (0, 0.01, floor), bottom * k, waist * k, hips_z + 0.1 * k - floor, cloth, seg=16, smooth=False), ('skirt', hips_z + 0.08 * k, hips_z))

    if sleeves:
        for side, s in (('Left', 1), ('Right', -1)):
            f, h = jv(j, f'{side}ForeArm'), jv(j, f'{side}Hand')
            binder.add(rod(f'{prefix}_sleeve{side}', f, h - V((0.01 * s, 0, 0)), 0.05 * k, cloth, 10, r2=0.08 * k), ('bone', f'{side}ForeArm'))


def cape(binder, j, mat, prefix, k, length=1.0, width=1.0):
    s2 = jv(j, 'Spine2')
    bm = bmesh.new()
    rows, cols = 8, 6
    grid = []

    for r_ in range(rows + 1):
        t = r_ / rows
        z = s2.z + 0.12 * k - t * (s2.z + 0.05 * k) * length
        w = (0.16 + 0.14 * t) * k * width
        grid.append([bm.verts.new((((c_ / cols) * 2 - 1) * w, (0.11 + 0.1 * t) * k + 0.02 * k * (1 - ((c_ / cols) * 2 - 1) ** 2), z)) for c_ in range(cols + 1)])

    for r_ in range(rows):
        for c_ in range(cols):
            bm.faces.new((grid[r_][c_], grid[r_][c_ + 1], grid[r_ + 1][c_ + 1], grid[r_ + 1][c_]))

    obj = mesh_object(f'{prefix}_cape', bm, mat)
    mod = obj.modifiers.new('solidify', 'SOLIDIFY')
    mod.thickness = 0.012
    _m['_helpers']['apply_modifiers'](obj)
    binder.add(obj, ('near', ['Spine2', 'Spine1', 'Spine', 'Hips'], 2))


def plate_armor(binder, mats, j, k, plate, prefix, pauldron=1.0, horns=None):
    s2, hips = jv(j, 'Spine2'), jv(j, 'Hips')
    binder.add(shell(f'{prefix}_cuirass', s2 + V((0, 0, -0.04 * k)), (0.17 * k, 0.13 * k, 0.21 * k), plate, lambda x, y, z: hips.z + 0.03 < z < s2.z + 0.11 * k, thickness=0.016), ('near', ['Spine', 'Spine1', 'Spine2'], 4))

    for side, s in (('Left', 1), ('Right', -1)):
        a = jv(j, f'{side}Arm')
        binder.add(shell(f'{prefix}_pauldron{side}', a + V((0, 0, 0.025 * k)), (0.1 * k * pauldron, 0.1 * k * pauldron, 0.08 * k * pauldron), plate, lambda x, y, z, zz=a.z: z > zz - 0.015, thickness=0.012), ('bone', f'{side}Shoulder'))
        binder.add(rod(f'{prefix}_vambrace{side}', jv(j, f'{side}ForeArm').lerp(jv(j, f'{side}Hand'), 0.15), jv(j, f'{side}Hand') - V((0.01 * s, 0, 0)), 0.042 * k, plate, 10, r2=0.038 * k), ('bone', f'{side}ForeArm'))
        binder.add(rod(f'{prefix}_greave{side}', jv(j, f'{side}Leg') + V((0, -0.01, 0.03 * k)), jv(j, f'{side}Foot') + V((0, -0.005, 0.03 * k)), 0.052 * k, plate, 10, r2=0.045 * k), ('bone', f'{side}Leg'))
        binder.add(rod(f'{prefix}_cuisse{side}', jv(j, f'{side}UpLeg') + V((0, 0, -0.05 * k)), jv(j, f'{side}Leg') + V((0, 0, 0.04 * k)), 0.064 * k, plate, 10, r2=0.056 * k), ('bone', f'{side}UpLeg'))


def build_dark_knight():
    """Fallen knight villain, 2.0 m: black plate, horned helm with a burning visor, cape, greatsword."""
    H = 2.0
    j = adult_joints(H, width=1.12)
    k = H / 1.6
    arm = make_armature('DarkKnight', humanoid_bones(j))
    mats = Materials('DarkKnight')
    plate = mats.get('plate', 0x24262E, 0.35, 0.9)
    under = mats.get('under', 0x1A1618, 0.9)
    ember = glow(mats, 'ember', 0xFF3A20, 8.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, under, torso=0.12 * k, arm_r=0.046 * k, leg_r=0.06 * k, hands=plate, feet=plate, prefix='DK')
    plate_armor(binder, mats, j, k, plate, 'DK', pauldron=1.35)
    c = head_centre(j)
    binder.add(ellipsoid('DK_helm', c, (0.115 * k, 0.125 * k, 0.135 * k), plate, seg=20, rings=12), ('bone', 'Head'))
    binder.add(box('DK_visor', c + V((0, -0.12 * k, 0.01 * k)), (0.11 * k, 0.012 * k, 0.014 * k), ember, bevel=0.003), ('bone', 'Head'))

    for s in (1, -1):
        binder.add(cone(f'DK_horn{s}', c + V((0.09 * s * k, 0, 0.06 * k)), 0.035 * k, 0.003, 0.22 * k, mats.get('horn', 0x1A1410, 0.6), seg=8, rot=(-20, 50 * s, 0)), ('bone', 'Head'))
        binder.add(cone(f'DK_spike{s}', jv(j, 'LeftArm' if s > 0 else 'RightArm') + V((0, 0, 0.1 * k)), 0.03 * k, 0.002, 0.12 * k, plate, seg=6, smooth=False), ('bone', 'LeftShoulder' if s > 0 else 'RightShoulder'))

    binder.add(ellipsoid('DK_core', jv(j, 'Spine2') + V((0, -0.135 * k, -0.02 * k)), (0.035 * k, 0.012 * k, 0.035 * k), ember, seg=10, rings=6), ('bone', 'Spine2'))
    binder.add(cone('DK_tasset', (0, 0, jv(j, 'Hips').z - 0.25 * k), 0.2 * k, 0.16 * k, 0.3 * k, plate, seg=12, smooth=False), ('skirt', jv(j, 'Hips').z, 0.35 * k))
    cape(binder, j, mats.get('cape', 0x5A0E14, 0.85), 'DK', k)
    hand = jv(j, 'RightHand') + V((-0.05 * k, 0, 0))
    binder.add(rod('DK_grip', hand + V((0, 0.15 * k, 0)), hand + V((0, -0.05 * k, 0)), 0.015 * k, under, 8), ('bone', 'RightHand'))
    binder.add(box('DK_guard', hand + V((0, -0.06 * k, 0)), (0.03 * k, 0.03 * k, 0.24 * k), plate, bevel=0.006), ('bone', 'RightHand'))
    binder.add(box('DK_blade', hand + V((0, -0.52 * k, 0)), (0.014 * k, 0.9 * k, 0.085 * k), mats.get('blade', 0x3A3C44, 0.3, 0.9), bevel=0.003), ('bone', 'RightHand'))
    binder.add(box('DK_bladeGlow', hand + V((0, -0.52 * k, 0)), (0.016 * k, 0.8 * k, 0.012 * k), ember, bevel=0.002), ('bone', 'RightHand'))
    binder.build('DarkKnight')
    base = humanoid_base(70, 18, spine=(4, 0, 0), crouch=6, hips_drop=0.015)
    return arm, base, humanoid_clips(H, style='greatsword', heavy=1.2, extras=('roar', 'slam', 'block', 'enrage'))


def build_necromancer():
    """Necromancer villain, 1.85 m: hooded robe, pale gaunt face, green eyes, bone staff with a soul orb."""
    H = 1.85
    j = adult_joints(H, width=0.95)
    k = H / 1.6
    arm = make_armature('Necromancer', humanoid_bones(j))
    mats = Materials('Necromancer')
    skin = mats.get('skin', 0xB8B0A4, 0.8)
    cloth = mats.get('robe', 0x2E1F3A, 0.9)
    trim = mats.get('trim', 0x6A9A3A, 0.6)
    soul = glow(mats, 'soul', 0x7CFF5A, 7.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, cloth, torso=0.11 * k, arm_r=0.045 * k, leg_r=0.055 * k, hands=skin, feet=cloth, prefix='NC')
    c = head_centre(j)
    face(binder, mats, c, k, skin, soul, 'NC')
    hood(binder, mats, c, k, cloth, 'NC')
    robe(binder, j, cloth, 'NC', bottom=0.36, waist=0.15, k=k)
    binder.add(torus('NC_belt', jv(j, 'Hips') + V((0, 0, 0.05 * k)), 0.14 * k, 0.015 * k, trim, scale=(1, 0.85, 1), seg=18, ring=6), ('bone', 'Hips'))
    binder.add(shell('NC_mantle', jv(j, 'Spine2') + V((0, 0.01, 0.03 * k)), (0.21 * k, 0.15 * k, 0.12 * k), mats.get('mantle', 0x1A1222, 0.9), lambda x, y, z: z > jv(j, 'Spine2').z, thickness=0.015), ('near', ['Spine2', 'LeftShoulder', 'RightShoulder'], 3))
    bone = mats.get('bone', 0xE3D8BC, 0.7)
    hand = jv(j, 'RightHand') + V((-0.045 * k, 0, 0))
    binder.add(rod('NC_staff', hand + V((-0.95 * k, 0, 0)), hand + V((0.55 * k, 0, 0)), 0.018 * k, bone, 8), ('bone', 'RightHand'))
    binder.add(blob('NC_staffSkull', [('ellipsoid', hand + V((0.62 * k, 0, 0)), (0.055 * k, 0.06 * k, 0.05 * k))], bone, faces=300), ('bone', 'RightHand'))
    binder.add(ellipsoid('NC_orb', hand + V((0.74 * k, 0, 0)), (0.05 * k,) * 3, soul, seg=12, rings=8), ('bone', 'RightHand'))

    for s in (1, -1):
        binder.add(cone(f'NC_prong{s}', hand + V((0.6 * k, 0.04 * s * k, 0)), 0.012 * k, 0.002, 0.2 * k, bone, seg=6, rot=(0, -90, 20 * s)), ('bone', 'RightHand'))

    binder.build('Necromancer')
    base = humanoid_base(70, 22, spine=(10, 0, 0), neck=(-8, 0, 0), head=(-4, 0, 0), crouch=4)
    return arm, base, humanoid_clips(H, style='cast', heavy=1.1, extras=('summon', 'spawn'))


def build_bandit_chief():
    """Bandit leader villain, 1.85 m: leather coat, red scarf mask, wide hat, twin daggers."""
    H = 1.85
    j = adult_joints(H, width=1.05)
    k = H / 1.6
    arm = make_armature('BanditChief', humanoid_bones(j))
    mats = Materials('BanditChief')
    skin = mats.get('skin', 0xC8946A, 0.8)
    leather = mats.get('leather', 0x5A3A22, 0.8)
    coat = mats.get('coat', 0x3A2E26, 0.9)
    red = mats.get('scarf', 0xA8282A, 0.85)
    binder = BossBinder(arm)
    flesh_body(binder, j, coat, torso=0.12 * k, arm_r=0.046 * k, leg_r=0.058 * k, hands=leather, feet=leather, prefix='BC')
    c = head_centre(j)
    face(binder, mats, c, k, skin, mats.get('eye', 0x1A1A1A, 0.4), 'BC')
    binder.add(shell('BC_mask', c, (0.1 * k, 0.112 * k, 0.125 * k), red, lambda x, y, z: z < c.z - 0.015 * k and y < c.y + 0.02 * k, thickness=0.01), ('bone', 'Head'))
    binder.add(cone('BC_hatBrim', c + V((0, 0, 0.07 * k)), 0.22 * k, 0.2 * k, 0.02 * k, leather, seg=20, smooth=False), ('bone', 'Head'))
    binder.add(cone('BC_hatTop', c + V((0, 0, 0.085 * k)), 0.11 * k, 0.09 * k, 0.11 * k, leather, seg=16), ('bone', 'Head'))
    binder.add(cone('BC_coatTail', (0, 0.02, jv(j, 'Hips').z - 0.42 * k), 0.24 * k, 0.16 * k, 0.48 * k, coat, seg=14, smooth=False), ('skirt', jv(j, 'Hips').z, 0.45 * k))
    binder.add(box('BC_strap', jv(j, 'Spine1') + V((0, -0.005, 0.02 * k)), (0.035 * k, 0.29 * k, 0.012 * k), leather, bevel=0.003, rot=(0, 40, 90)), ('bone', 'Spine1'))
    steel = mats.get('steel', 0xB8BEC6, 0.35, 0.8)

    for side, s in (('Left', 1), ('Right', -1)):
        hand = jv(j, f'{side}Hand') + V((0.045 * s * k, 0, 0))
        binder.add(rod(f'BC_grip{side}', hand + V((0, 0.04 * k, 0)), hand + V((0, -0.05 * k, 0)), 0.012 * k, leather, 8), ('bone', f'{side}Hand'))
        blade = cone(f'BC_blade{side}', hand + V((0, -0.06 * k, 0)), 0.026 * k, 0.002, 0.26 * k, steel, seg=4, rot=(90, 0, 0), smooth=False)
        blade.scale = (0.3, 1, 1)
        binder.add(blade, ('bone', f'{side}Hand'))

    binder.build('BanditChief')
    base = humanoid_base(70, 30, spine=(10, 0, 0), crouch=12, hips_drop=0.03)
    return arm, base, humanoid_clips(H, style='claw', heavy=0.9, extras=('roar', 'block'))


def build_void_shade():
    """Floating wraith, 2.1 m: tattered void robe with no legs, violet eyes and core, long claws."""
    H = 2.1
    j = adult_joints(H, width=0.95, arm=1.2)
    k = H / 1.6
    arm = make_armature('VoidShade', humanoid_bones(j))
    mats = Materials('VoidShade')
    void = mats.get('void', 0x15101E, 0.95)
    rag = mats.get('rag', 0x2A1E3E, 0.95)
    violet = glow(mats, 'violet', 0xB060FF, 8.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, void, torso=0.11 * k, arm_r=0.04 * k, leg_r=0.05 * k, hands=void, legs=False, prefix='VS')
    c = head_centre(j)
    hood(binder, mats, c, k, rag, 'VS')
    binder.add(ellipsoid('VS_faceVoid', c + V((0, -0.02 * k, 0)), (0.09 * k, 0.09 * k, 0.11 * k), void, seg=16, rings=10), ('bone', 'Head'))

    for s in (1, -1):
        binder.add(ellipsoid(f'VS_eye{s}', c + V((0.035 * s * k, -0.105 * k, 0.01 * k)), (0.02 * k, 0.008 * k, 0.01 * k), violet, seg=10, rings=6), ('bone', 'Head'))

    binder.add(ellipsoid('VS_core', jv(j, 'Spine2') + V((0, -0.12 * k, -0.04 * k)), (0.05 * k, 0.02 * k, 0.05 * k), violet, seg=12, rings=8), ('bone', 'Spine2'))
    hips_z = jv(j, 'Hips').z
    # Robe tapering to tattered strips below the hips; the legs stay inside, so they can swing.
    binder.add(cone('VS_robe', (0, 0.02, hips_z - 0.55 * k), 0.12 * k, 0.17 * k, 0.65 * k, rag, seg=14, smooth=False), ('skirt', hips_z, 0.5 * k))

    for i in range(8):
        a = 2 * math.pi * i / 8
        binder.add(cone(f'VS_strip{i}', (0.13 * k * math.cos(a), 0.02 + 0.12 * k * math.sin(a), hips_z - 0.5 * k), 0.05 * k, 0.005, 0.45 * k, rag, seg=4, rot=(180 + 10 * math.sin(a), 10 * math.cos(a), 0), smooth=False), ('skirt', hips_z, 0.5 * k))

    for side, s in (('Left', 1), ('Right', -1)):
        hd = jv(j, f'{side}Hand')
        f = jv(j, f'{side}ForeArm')
        binder.add(rod(f'VS_sleeve{side}', f, hd - V((0.02 * s, 0, 0)), 0.045 * k, rag, 8, r2=0.09 * k), ('bone', f'{side}ForeArm'))

        for n in range(4):
            binder.add(cone(f'VS_claw{side}{n}', hd + V((0.06 * s * k, (-0.03 + 0.02 * n) * k, 0)), 0.01 * k, 0.001, 0.16 * k, violet if n == 0 else void, seg=5, rot=(0, 90 * s, 0)), ('bone', f'{side}Hand'))

    binder.build('VoidShade')
    base = humanoid_base(62, 25, spine=(12, 0, 0), neck=(-10, 0, 0), head=(-6, 0, 0), hips_drop=-0.3 * k)
    base.update({'LeftUpLeg': (14, 0, 0), 'RightUpLeg': (18, 0, 0), 'LeftLeg': (30, 0, 0), 'RightLeg': (35, 0, 0), 'LeftFoot': (40, 0, 0), 'RightFoot': (40, 0, 0)})
    return arm, base, humanoid_clips(H, style='claw', heavy=1.2, extras=('summon', 'spawn', 'roar'), floating=True)


def build_ice_queen():
    """Ice queen boss, 2.0 m: pale blue skin, white hair, crystal crown, long gown, ice scepter."""
    H = 2.0
    j = adult_joints(H, width=0.92)
    k = H / 1.6
    arm = make_armature('IceQueen', humanoid_bones(j))
    mats = Materials('IceQueen')
    skin = mats.get('skin', 0xCFE4F2, 0.6)
    gown = mats.get('gown', 0x6FA8D8, 0.5)
    white = mats.get('hair', 0xF2F6FA, 0.7)
    ice = glow(mats, 'ice', 0x8FE0FF, 3.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, gown, torso=0.1 * k, arm_r=0.036 * k, leg_r=0.05 * k, hands=skin, feet=gown, chest=0.9, prefix='IQ')
    c = head_centre(j)
    face(binder, mats, c, k, skin, glow(mats, 'eye', 0x5AD8FF, 6.0), 'IQ')
    binder.add(shell('IQ_hair', c + V((0, 0.012 * k, 0.012 * k)), (0.105 * k, 0.115 * k, 0.13 * k), white, lambda x, y, z: z > c.z + 0.02 * k or y > c.y + 0.0, thickness=0.02), ('bone', 'Head'))
    binder.add(cone('IQ_hairBack', c + V((0, 0.07 * k, -0.02 * k)), 0.08 * k, 0.03 * k, 0.5 * k, white, seg=10, rot=(165, 0, 0)), ('near', ['Head', 'Neck', 'Spine2'], 2))

    for i in range(7):
        a = math.pi * (0.1 + 0.8 * i / 6)
        tall = 0.18 * k if i == 3 else (0.12 * k if i in (2, 4) else 0.08 * k)
        binder.add(cone(f'IQ_crown{i}', c + V((0.095 * k * math.cos(a), -0.06 * k * math.sin(a), 0.08 * k)), 0.018 * k, 0.001, tall, ice, seg=4, rot=(-10 * math.sin(a), -20 * math.cos(a), 0), smooth=False), ('bone', 'Head'))

    robe(binder, j, gown, 'IQ', bottom=0.48, waist=0.13, k=k, sleeves=False)
    binder.add(shell('IQ_collar', jv(j, 'Neck') + V((0, 0.03 * k, 0.05 * k)), (0.2 * k, 0.12 * k, 0.2 * k), ice, lambda x, y, z: y > jv(j, 'Neck').y - 0.02 and z > jv(j, 'Neck').z - 0.03, thickness=0.01), ('bone', 'Spine2'))
    cape(binder, j, mats.get('cape', 0xEAF4FF, 0.6), 'IQ', k, length=1.1, width=1.1)
    hand = jv(j, 'RightHand') + V((-0.045 * k, 0, 0))
    binder.add(rod('IQ_scepter', hand + V((-0.5 * k, 0, 0)), hand + V((0.45 * k, 0, 0)), 0.014 * k, mats.get('silver', 0xD8E2EC, 0.3, 0.9), 8), ('bone', 'RightHand'))
    binder.add(cone('IQ_scepterGem', hand + V((0.45 * k, 0, 0)), 0.05 * k, 0.001, 0.2 * k, ice, seg=5, rot=(0, -90, 0), smooth=False), ('bone', 'RightHand'))
    binder.build('IceQueen')
    base = humanoid_base(68, 24, spine=(-2, 0, 0), neck=(-2, 0, 0), crouch=3)
    return arm, base, humanoid_clips(H, style='cast', heavy=1.2, extras=('summon', 'enrage', 'spawn'))


BUILDERS.update({'DarkKnight': build_dark_knight, 'Necromancer': build_necromancer, 'BanditChief': build_bandit_chief, 'VoidShade': build_void_shade, 'IceQueen': build_ice_queen})
BOSSES += ['DarkKnight', 'Necromancer', 'BanditChief', 'VoidShade', 'IceQueen']


# --------------------------------------------------------------------------------------------
# Batch 3: dragons and guardians
# --------------------------------------------------------------------------------------------

QUAD_LEGS = ['LeftFront', 'RightFront', 'LeftHind', 'RightHind']


def quad_rig(name, s=1.0, zf=1.0, wings=False, neck_up=1.0):
    """Long-necked quadruped (drake template, about 1 m at the shoulder for s=1); zf squashes heights."""
    def P(x, y, z):
        return (x * s, y * s, z * s * zf)

    def N(x, y, z):  # neck and head: neck_up < 1 lowers them toward the body line
        base = 1.2
        return (x * s, y * s, (base + (z - base) * neck_up) * s * zf)

    bones = [
        ('Hips', P(0, 0.6, 1.0), P(0, 0.1, 1.05), None), ('Spine', P(0, 0.1, 1.05), P(0, -0.35, 1.1), 'Hips'), ('Spine1', P(0, -0.35, 1.1), P(0, -0.6, 1.2), 'Spine'),
        ('Neck', N(0, -0.6, 1.2), N(0, -0.8, 1.45), 'Spine1'), ('Neck1', N(0, -0.8, 1.45), N(0, -0.95, 1.7), 'Neck'), ('Neck2', N(0, -0.95, 1.7), N(0, -1.1, 1.9), 'Neck1'),
        ('Head', N(0, -1.1, 1.9), N(0, -1.45, 1.9), 'Neck2'), ('Jaw', N(0, -1.15, 1.82), N(0, -1.5, 1.76), 'Head'),
    ]
    tail = [P(0, 0.65, 1.0), P(0, 1.1, 0.9), P(0, 1.55, 0.75), P(0, 2.0, 0.6), P(0, 2.45, 0.45), P(0, 2.9, 0.35)]

    for i in range(5):
        bones.append((['Tail', 'Tail1', 'Tail2', 'Tail3', 'Tail4'][i], tail[i], tail[i + 1], 'Hips' if i == 0 else ['Tail', 'Tail1', 'Tail2', 'Tail3'][i - 1]))

    for side, sg in (('Left', 1), ('Right', -1)):
        x = 0.28 * sg
        bones += [
            (f'{side}FrontUpper', P(x, -0.5, 1.0), P(x, -0.45, 0.55), 'Spine1'), (f'{side}FrontLower', P(x, -0.45, 0.55), P(x, -0.5, 0.12), f'{side}FrontUpper'),
            (f'{side}FrontPaw', P(x, -0.5, 0.12), P(x, -0.66, 0.02), f'{side}FrontLower'),
            (f'{side}HindUpper', P(x, 0.55, 0.95), P(x, 0.4, 0.55), 'Hips'), (f'{side}HindLower', P(x, 0.4, 0.55), P(x, 0.6, 0.18), f'{side}HindUpper'),
            (f'{side}HindPaw', P(x, 0.6, 0.18), P(x, 0.46, 0.02), f'{side}HindLower'),
        ]

        if wings:
            bones += [
                (f'{side}Wing', P(0.2 * sg, -0.4, 1.35), P(0.9 * sg, -0.3, 1.9), 'Spine1'), (f'{side}Wing1', P(0.9 * sg, -0.3, 1.9), P(1.8 * sg, 0.0, 1.7), f'{side}Wing'),
                (f'{side}Wing2', P(1.8 * sg, 0.0, 1.7), P(2.6 * sg, 0.45, 1.35), f'{side}Wing1'),
            ]

    return make_armature(name, bones)


def quad_legs(phase, table, amp, lift):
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


WALK_TABLE = {'LeftHind': 0.0, 'LeftFront': 0.25, 'RightHind': 0.5, 'RightFront': 0.75}
RUN_TABLE = {'LeftHind': 0.0, 'RightHind': 0.08, 'LeftFront': 0.5, 'RightFront': 0.6}
TAIL = ['Tail', 'Tail1', 'Tail2', 'Tail3', 'Tail4']
NECK = ['Neck', 'Neck1', 'Neck2']


def tail_wave(a, amp, lag=0.7, axis=2):
    out = {}

    for i, t in enumerate(TAIL):
        r = [0, 0, 0]
        r[axis] = amp * math.sin(a - lag * i)
        out[t] = tuple(r)

    return out


def quad_clips(s, T=1.0, extras=(), wings=False):
    """Shared clip set for quad_rig monsters; s is the rig scale (metres per template unit)."""
    def idle(phase):
        a = 2 * math.pi * phase
        return add_pose(tail_wave(a, 6), {'Spine1': (1.5 * math.sin(a), 0, 0), 'Neck': (2 * math.sin(a), 0, 3 * math.sin(a)), 'Neck2': (-2 * math.sin(a), 0, 3 * math.sin(a)), 'Head': (0, 0, 5 * math.sin(a))})

    def walk(phase):
        a = 2 * math.pi * phase
        return add_pose(quad_legs(phase, WALK_TABLE, 18, 32), tail_wave(a, 10), {'loc:Hips': (0, 0, 0.015 * s * math.cos(2 * a)), 'Spine': (0, 0, 3 * math.sin(a)), 'Neck': (0, 0, -3 * math.sin(a)), 'Head': (2 * math.cos(2 * a), 0, 0)})

    def run(phase):
        a = 2 * math.pi * phase
        return add_pose(quad_legs(phase, RUN_TABLE, 32, 50), tail_wave(a, 6, axis=0), {'loc:Hips': (0, 0, 0.05 * s * math.sin(a)), 'Hips': (5 * math.cos(a), 0, 0), 'Spine': (-6 * math.cos(a), 0, 0), 'Neck': (6 * math.cos(a) + 10, 0, 0), 'Head': (-8, 0, 0)})

    crouch = {'loc:Hips': (0, 0.05 * s, -0.1 * s), 'LeftHindUpper': (-20, 0, 0), 'RightHindUpper': (-20, 0, 0), 'LeftHindLower': (-20, 0, 0), 'RightHindLower': (-20, 0, 0),
              'LeftFrontUpper': (16, 0, 0), 'RightFrontUpper': (16, 0, 0), 'LeftFrontLower': (20, 0, 0), 'RightFrontLower': (20, 0, 0), 'LeftFrontPaw': (-20, 0, 0), 'RightFrontPaw': (-20, 0, 0)}
    rear = {'Neck': (-25, 0, 0), 'Neck1': (-15, 0, 0), 'Neck2': (10, 0, 0), 'Head': (10, 0, 0), 'Jaw': (10, 0, 0), 'loc:Hips': (0, 0.06 * s, 0)}
    clips = [
        ('idle', round(2.4 * T, 2), True, cycle(round(2.4 * T, 2), 8, idle)),
        ('walk', round(1.3 * T, 2), True, cycle(round(1.3 * T, 2), 8, walk)),
        ('run', round(0.7 * T, 2), True, cycle(round(0.7 * T, 2), 8, run)),
        ('attack', round(1.1 * T, 2), False, [(0, {}), (0.4 * T, add_pose(crouch, rear)),
                                             (0.55 * T, {'loc:Hips': (0, -0.2 * s, 0), 'Neck': (30, 0, 0), 'Neck1': (10, 0, 0), 'Neck2': (-15, 0, 0), 'Head': (-10, 0, 0), 'Jaw': (35, 0, 0), 'LeftFrontUpper': (-20, 0, 0)}),
                                             (0.65 * T, {'loc:Hips': (0, -0.2 * s, 0), 'Neck': (32, 0, 0), 'Neck1': (12, 0, 0), 'Neck2': (-12, 0, 0), 'Head': (-5, 0, 0), 'Jaw': (2, 0, 0), 'LeftFrontUpper': (-18, 0, 0)}),
                                             (round(1.1 * T, 2), {})]),
        ('hit', round(0.5 * T, 2), False, [(0, {}), (0.12 * T, add_pose(tail_wave(1.0, 12), {'loc:Hips': (0, 0.06 * s, 0), 'Neck': (-12, 0, 15), 'Neck2': (-8, 0, 10), 'Jaw': (20, 0, 0)})), (round(0.5 * T, 2), {})]),
        ('death', round(2.0 * T, 2), False, [(0, {}), (0.4 * T, {'Neck': (-25, 0, 10), 'Neck2': (-10, 0, 0), 'Jaw': (25, 0, 0), 'loc:Hips': (0, 0.05 * s, 0)}),
                                            (1.1 * T, {'Hips': (0, 60, 0), 'loc:Hips': (0.15 * s, 0, -0.45 * s), 'Neck': (10, 0, 20), 'Neck1': (10, 0, 15), 'LeftFrontUpper': (-20, 0, 0), 'LeftHindUpper': (-15, 0, 0), 'Tail': (0, 0, 20)}),
                                            (1.6 * T, {'Hips': (0, 85, 0), 'loc:Hips': (0.25 * s, 0, -0.62 * s), 'Neck': (20, 0, 25), 'Neck1': (15, 0, 20), 'Neck2': (10, 0, 10), 'Jaw': (15, 0, 0), 'LeftFrontUpper': (-30, 0, 0), 'LeftHindUpper': (-20, 0, 0), 'Tail': (0, 0, 25), 'Tail1': (0, 0, 15)}),
                                            (round(2.0 * T, 2), {'Hips': (0, 84, 0), 'loc:Hips': (0.25 * s, 0, -0.62 * s), 'Neck': (22, 0, 26), 'Neck1': (16, 0, 20), 'Neck2': (10, 0, 10), 'Jaw': (12, 0, 0), 'LeftFrontUpper': (-30, 0, 0), 'LeftHindUpper': (-20, 0, 0), 'Tail': (0, 0, 25), 'Tail1': (0, 0, 15)})]),
    ]

    if 'breath' in extras:
        sweep = lambda z: {'Neck': (5, 0, z * 0.4), 'Neck1': (10, 0, z * 0.3), 'Neck2': (0, 0, z * 0.3), 'Head': (5, 0, 0), 'Jaw': (40, 0, 0), 'loc:Hips': (0, -0.05 * s, 0)}  # noqa: E731
        clips.append(('breath', round(2.6 * T, 2), False, [(0, {}), (0.6 * T, add_pose(rear, {'Neck': (-20, 0, 0), 'Jaw': (5, 0, 0)})), (0.85 * T, sweep(-30)), (1.4 * T, sweep(0)), (1.95 * T, sweep(30)), (round(2.6 * T, 2), {})]))

    if 'tailSwipe' in extras:
        clips.append(('tailSwipe', round(1.4 * T, 2), False, [(0, {}), (0.45 * T, add_pose({'Spine': (0, 0, -15), 'Hips': (0, 0, -10)}, {t: (0, 0, -20 - 4 * i) for i, t in enumerate(TAIL)})),
                                                             (0.7 * T, add_pose({'Spine': (0, 0, 20), 'Hips': (0, 0, 15)}, {t: (-6, 0, 28 + 6 * i) for i, t in enumerate(TAIL)})), (round(1.4 * T, 2), {})]))

    if 'roar' in extras:
        roar = add_pose(rear, {'Neck': (-15, 0, 0), 'Head': (-20, 0, 0), 'Jaw': (40, 0, 0)})
        clips.append(('roar', round(2.2 * T, 2), False, [(0, {})] + [(0.5 * T + 0.25 * T * i, add_pose(roar, {'Head': (0, 0, 4 if i % 2 else -4)})) for i in range(5)] + [(round(2.2 * T, 2), {})]))

    if 'devour' in extras:
        gape = {'Neck': (25, 0, 0), 'Head': (-25, 0, 0), 'Jaw': (55, 0, 0), 'loc:Hips': (0, -0.05 * s, -0.05 * s)}
        gulp = {'Neck': (-10, 0, 0), 'Head': (-10, 0, 0), 'Jaw': (0, 0, 0), 'Spine1': (-4, 0, 0)}
        clips.append(('devour', round(2.2 * T, 2), False, [(0, {}), (0.5 * T, gape), (0.9 * T, gape), (1.1 * T, gulp), (1.5 * T, add_pose(gulp, {'Spine': (-4, 0, 0)})), (round(2.2 * T, 2), {})]))

    if wings:
        def flap(phase):
            a = 2 * math.pi * phase
            up = math.sin(a)
            return {'loc:Hips': (0, 0, (0.9 + 0.08 * math.sin(a - 1.2)) * s), 'Hips': (-10, 0, 0), 'Neck': (8, 0, 0),
                    'LeftWing': (0, -40 * up, -60), 'RightWing': (0, 40 * up, 60), 'LeftWing1': (0, -20 * math.sin(a - 0.6), 140), 'RightWing1': (0, 20 * math.sin(a - 0.6), -140),
                    'LeftWing2': (0, -15 * math.sin(a - 1.2), -110), 'RightWing2': (0, 15 * math.sin(a - 1.2), 110),
                    'LeftFrontUpper': (30, 0, 0), 'RightFrontUpper': (30, 0, 0), 'LeftFrontLower': (40, 0, 0), 'RightFrontLower': (40, 0, 0), 'LeftHindUpper': (40, 0, 0), 'RightHindUpper': (40, 0, 0), 'Tail': (8, 0, 0)}

        clips.append(('fly', round(1.0 * T, 2), True, cycle(round(1.0 * T, 2), 8, flap)))
        spread = {'LeftWing': (0, -30, -60), 'RightWing': (0, 30, -(-60)), 'LeftWing1': (0, 0, 140), 'RightWing1': (0, 0, -140), 'LeftWing2': (0, 0, -110), 'RightWing2': (0, 0, 110)}
        clips.append(('wingBuffet', round(1.8 * T, 2), False, [(0, {}), (0.5 * T, add_pose(spread, rear, {'LeftWing': (0, -30, 0), 'RightWing': (0, 30, 0)})),
                                                               (0.75 * T, add_pose(spread, {'LeftWing': (0, 70, 0), 'RightWing': (0, -70, 0), 'loc:Hips': (0, 0, 0.08 * s)})),
                                                               (1.0 * T, add_pose(spread, {'LeftWing': (0, -20, 0), 'RightWing': (0, 20, 0)})), (round(1.8 * T, 2), {})]))

    return clips


def membrane(name, pts, mat):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]

    for i in range(1, len(vs) - 1):
        bm.faces.new((vs[0], vs[i], vs[i + 1]))

    obj = mesh_object(name, bm, mat, smooth=False)
    mod = obj.modifiers.new('solidify', 'SOLIDIFY')
    mod.thickness = 0.02
    _m['_helpers']['apply_modifiers'](obj)
    return obj


def seg_of(binder, name):
    a, b = binder.segments[name]
    return a.copy(), b.copy()


def build_ember_drake():
    """Fire dragon boss: about 2.4 m to the head, 4 m long, wings, glowing belly seams."""
    s = 1.25
    arm = quad_rig('EmberDrake', s=s, wings=True)
    mats = Materials('EmberDrake')
    scale_m = mats.get('scales', 0x8A2A1E, 0.6)
    belly = mats.get('belly', 0xD99A3E, 0.7)
    horn = mats.get('horn', 0x2A1E18, 0.5)
    fire = glow(mats, 'fire', 0xFF7A1A, 6.0)
    wing_m = mats.get('membrane', 0x5A1A16, 0.8)
    binder = BossBinder(arm)
    S = lambda n: seg_of(binder, n)  # noqa: E731
    hip, chest = S('Hips')[0], S('Spine1')[1]
    body = blob('ED_body', [('capsule', hip, S('Spine')[1], 0.33 * s), ('ellipsoid', S('Spine1')[0], (0.36 * s, 0.4 * s, 0.38 * s)), ('ellipsoid', hip, (0.32 * s, 0.3 * s, 0.32 * s))], scale_m, voxel=0.025, faces=2200)
    paint_by_height(body, [(hip.z - 0.12 * s, scale_m), (-1, belly)])
    binder.add(body, ('near', ['Hips', 'Spine', 'Spine1'], 4))
    neck_els = [('capsule', S(n)[0], S(n)[1], (0.2 - 0.03 * i) * s) for i, n in enumerate(NECK)]
    neck = blob('ED_neck', neck_els, scale_m, voxel=0.02, faces=1200)
    binder.add(neck, ('near', ['Spine1'] + NECK + ['Head'], 4))
    h0, h1 = S('Head')
    binder.add(blob('ED_head', [('ellipsoid', h0 + (h1 - h0) * 0.25, (0.17 * s, 0.2 * s, 0.15 * s)), ('capsule', h0 + (h1 - h0) * 0.3, h1 + V((0, -0.05 * s, -0.02 * s)), 0.09 * s)], scale_m, voxel=0.018, faces=1200), ('bone', 'Head'))
    j0, j1 = S('Jaw')
    binder.add(blob('ED_jaw', [('capsule', j0, j1, 0.06 * s)], belly, voxel=0.015, faces=400), ('bone', 'Jaw'))

    for sg in (1, -1):
        binder.add(cone(f'ED_horn{sg}', h0 + V((0.1 * sg * s, 0.05 * s, 0.1 * s)), 0.05 * s, 0.004, 0.4 * s, horn, seg=8, rot=(-60, 25 * sg, 0)), ('bone', 'Head'))
        binder.add(ellipsoid(f'ED_eye{sg}', h0 + V((0.12 * sg * s, -0.12 * s, 0.06 * s)), (0.03 * s, 0.03 * s, 0.02 * s), glow(mats, 'eye', 0xFFD23A, 8.0), seg=10, rings=6), ('bone', 'Head'))
        binder.add(ellipsoid(f'ED_nostril{sg}', h1 + V((0.04 * sg * s, -0.02 * s, 0.03 * s)), (0.015 * s,) * 3, fire, seg=8, rings=6), ('bone', 'Head'))

    tail_els = [('capsule', S(t)[0], S(t)[1], (0.25 - 0.045 * i) * s) for i, t in enumerate(TAIL)]
    binder.add(blob('ED_tail', tail_els, scale_m, voxel=0.02, faces=1400), ('near', ['Hips'] + TAIL, 3))
    t4 = S('Tail4')[1]
    binder.add(cone('ED_tailBlade', t4 - V((0, 0.05 * s, 0)), 0.12 * s, 0.002, 0.35 * s, horn, seg=4, rot=(-100, 0, 0), smooth=False), ('bone', 'Tail4'))

    # Back spikes along spine, neck and tail.
    spikes = [('Spine', 0.3), ('Spine', 0.8), ('Spine1', 0.5), ('Hips', 0.3), ('Hips', 0.8), ('Neck', 0.5), ('Neck1', 0.5), ('Neck2', 0.5), ('Tail', 0.5), ('Tail1', 0.5), ('Tail2', 0.5), ('Tail3', 0.5)]

    for i, (bn, t) in enumerate(spikes):
        a, b = S(bn)
        p = a.lerp(b, t)
        r = {'Hips': 0.33, 'Spine': 0.33, 'Spine1': 0.36}.get(bn, 0.15 if 'Neck' in bn else 0.2 - 0.02 * i / 3)
        binder.add(cone(f'ED_spike{i}', p + V((0, 0, r * s * 0.85)), 0.05 * s, 0.003, 0.2 * s, horn, seg=4, rot=(-25, 0, 0), smooth=False), ('bone', bn))

    for i in range(4):
        binder.add(box(f'ED_seam{i}', V((0, -0.2 * s + 0.25 * s * i, hip.z - 0.3 * s)), (0.25 * s, 0.025 * s, 0.02 * s), fire, bevel=0.005), ('near', ['Hips', 'Spine', 'Spine1'], 4))

    for leg in QUAD_LEGS:
        names = [f'{leg}Upper', f'{leg}Lower', f'{leg}Paw']
        a, k_ = S(names[0])[0], S(names[1])[0]
        p, toe = S(names[2])
        binder.add(blob(f'ED_{leg}', [('capsule', a, k_, 0.13 * s), ('capsule', k_, p, 0.08 * s), ('ellipsoid', (p + toe) / 2, (0.09 * s, 0.12 * s, 0.05 * s))], scale_m, voxel=0.018, faces=700), ('near', names, 4))

        for c_ in (-1, 0, 1):
            binder.add(cone(f'ED_claw{leg}{c_}', toe + V((0.04 * c_ * s, -0.03 * s, 0.02 * s)), 0.02 * s, 0.002, 0.08 * s, horn, seg=5, rot=(100, 0, 0)), ('bone', names[2]))

    for side, sg in (('Left', 1), ('Right', -1)):
        w0, w1 = S(f'{side}Wing')
        w2 = S(f'{side}Wing1')[1]
        w3 = S(f'{side}Wing2')[1]
        for n, (a, b) in ((f'{side}Wing', (w0, w1)), (f'{side}Wing1', (w1, w2)), (f'{side}Wing2', (w2, w3))):
            binder.add(rod(f'ED_wingbone{n}', a, b, 0.035 * s, scale_m, 8, r2=0.02 * s), ('bone', n))

        root_back = V((0.18 * sg * s, 0.35 * s, 1.1 * s))
        mid = w2.lerp(root_back, 0.5) + V((0, 0.3 * s, -0.2 * s))
        binder.add(membrane(f'ED_wingA{side}', [w0, w1, w2, mid, root_back], wing_m), ('near', [f'{side}Wing', f'{side}Wing1', 'Spine1', 'Spine'], 3))
        binder.add(membrane(f'ED_wingB{side}', [w2, w3, w3.lerp(mid, 0.4) + V((0, 0.25 * s, -0.1 * s)), mid], wing_m), ('near', [f'{side}Wing1', f'{side}Wing2'], 3))

    binder.build('EmberDrake')
    base = {'LeftWing': (0, 40, 70), 'RightWing': (0, -40, -70), 'LeftWing1': (0, 0, -140), 'RightWing1': (0, 0, 140), 'LeftWing2': (0, 0, 110), 'RightWing2': (0, 0, -110), 'Tail': (-6, 0, 0)}
    return arm, base, quad_clips(s, T=1.4, extras=('breath', 'tailSwipe', 'roar'), wings=True)


def build_ember_eater():
    """Lava salamander: low, long, basalt crust with glowing seams, huge mouth, flame tail tip."""
    s = 1.0
    arm = quad_rig('EmberEater', s=s, zf=0.55, neck_up=0.45)
    mats = Materials('EmberEater')
    basalt = mats.get('basalt', 0x2E2624, 0.85)
    skin = mats.get('skin', 0x5A2A1A, 0.7)
    fire = glow(mats, 'lava', 0xFF5A10, 7.0)
    binder = BossBinder(arm)
    S = lambda n: seg_of(binder, n)  # noqa: E731
    hip = S('Hips')[0]
    body = blob('EE_body', [('capsule', hip, S('Spine1')[1], 0.3 * s), ('ellipsoid', S('Spine')[0], (0.4 * s, 0.5 * s, 0.3 * s))], skin, voxel=0.02, faces=1800)
    binder.add(body, ('near', ['Hips', 'Spine', 'Spine1'], 4))
    binder.add(blob('EE_neck', [('capsule', S('Neck')[0], S('Neck2')[1], 0.22 * s)], skin, voxel=0.02, faces=800), ('near', ['Spine1'] + NECK + ['Head'], 4))
    h0, h1 = S('Head')
    binder.add(blob('EE_head', [('ellipsoid', h0.lerp(h1, 0.4), (0.24 * s, 0.26 * s, 0.13 * s))], skin, voxel=0.018, faces=900), ('bone', 'Head'))
    j0, j1 = S('Jaw')
    binder.add(blob('EE_jaw', [('ellipsoid', j0.lerp(j1, 0.5), (0.22 * s, 0.22 * s, 0.06 * s))], skin, voxel=0.018, faces=500), ('bone', 'Jaw'))
    binder.add(ellipsoid('EE_maw', j0.lerp(j1, 0.5) + V((0, 0, 0.05 * s)), (0.18 * s, 0.18 * s, 0.02 * s), fire, seg=14, rings=6), ('bone', 'Jaw'))

    for sg in (1, -1):
        binder.add(ellipsoid(f'EE_eye{sg}', h0 + V((0.14 * sg * s, -0.08 * s, 0.1 * s)), (0.04 * s, 0.035 * s, 0.035 * s), glow(mats, 'eye', 0xFFE04A, 8.0), seg=10, rings=6), ('bone', 'Head'))

    for i, (bn, t) in enumerate([('Hips', 0.2), ('Hips', 0.7), ('Spine', 0.3), ('Spine', 0.8), ('Spine1', 0.5), ('Neck1', 0.5), ('Tail', 0.4), ('Tail1', 0.5)]):
        a, b = S(bn)
        p = a.lerp(b, t)
        binder.add(rock(f'EE_crust{i}', p + V((0.05 * ((i % 3) - 1) * s, 0, 0.22 * s if 'Tail' not in bn and 'Neck' not in bn else 0.13 * s)), (0.18 * s, 0.16 * s, 0.09 * s), basalt, 100 + i), ('bone', bn))
        binder.add(box(f'EE_vein{i}', p + V((0, 0, 0.21 * s if 'Tail' not in bn and 'Neck' not in bn else 0.12 * s)), (0.3 * s, 0.02 * s, 0.03 * s), fire, bevel=0.004), ('bone', bn))

    binder.add(blob('EE_tail', [('capsule', S(t)[0], S(t)[1], (0.2 - 0.035 * i) * s) for i, t in enumerate(TAIL)], skin, voxel=0.018, faces=1000), ('near', ['Hips'] + TAIL, 3))
    binder.add(cone('EE_flame', S('Tail4')[1] - V((0, 0.05, 0)), 0.1 * s, 0.002, 0.4 * s, fire, seg=8, rot=(-60, 0, 0)), ('bone', 'Tail4'))

    for leg in QUAD_LEGS:
        names = [f'{leg}Upper', f'{leg}Lower', f'{leg}Paw']
        a, k_ = S(names[0])[0], S(names[1])[0]
        p, toe = S(names[2])
        binder.add(blob(f'EE_{leg}', [('capsule', a, k_, 0.11 * s), ('capsule', k_, p, 0.08 * s), ('ellipsoid', (p + toe) / 2, (0.1 * s, 0.12 * s, 0.04 * s))], skin, voxel=0.016, faces=600), ('near', names, 4))

    binder.build('EmberEater')
    base = {'LeftFrontUpper': (0, -20, 0), 'RightFrontUpper': (0, 20, 0), 'LeftHindUpper': (0, -20, 0), 'RightHindUpper': (0, 20, 0)}
    return arm, base, quad_clips(s * 0.6, T=1.2, extras=('devour', 'breath', 'tailSwipe'))


SEA = ['Spine', 'Spine1', 'Spine2', 'Neck']


def build_sea_dragon():
    """Hải long: sea serpent guardian rising about 2.7 m out of the water; tail lies along the surface."""
    s = 1.0
    bones = [('Root', (0, 0, 0.35), (0, 0, 0.55), None),
             ('Spine', (0, 0, 0.35), (0, -0.2, 0.95), 'Root'), ('Spine1', (0, -0.2, 0.95), (0, -0.3, 1.55), 'Spine'), ('Spine2', (0, -0.3, 1.55), (0, -0.3, 2.15), 'Spine1'),
             ('Neck', (0, -0.3, 2.15), (0, -0.45, 2.6), 'Spine2'), ('Head', (0, -0.45, 2.6), (0, -0.95, 2.62), 'Neck'), ('Jaw', (0, -0.5, 2.52), (0, -0.95, 2.44), 'Head')]
    pts = [(0, 0, 0.35), (0, 0.6, 0.3), (0, 1.2, 0.3), (0, 1.8, 0.28), (0, 2.4, 0.25), (0, 3.0, 0.2)]

    for i, t in enumerate(TAIL):
        bones.append((t, pts[i], pts[i + 1], 'Root' if i == 0 else TAIL[i - 1]))

    for side, sg in (('Left', 1), ('Right', -1)):
        bones.append((f'{side}Fin', (0.15 * sg, -0.25, 1.3), (0.6 * sg, -0.1, 1.15), 'Spine1'))

    arm = make_armature('SeaDragon', bones)
    mats = Materials('SeaDragon')
    teal = mats.get('scales', 0x2A7A8A, 0.4, 0.1)
    belly = mats.get('belly', 0xD8E8C0, 0.6)
    fin = mats.get('fin', 0x4AC0D0, 0.4, emission=0x1E7A8A)
    horn = mats.get('horn', 0xE8E0C8, 0.5)
    binder = BossBinder(arm)
    S = lambda n: seg_of(binder, n)  # noqa: E731
    body = blob('SD_body', [('capsule', S(n)[0], S(n)[1], (0.26 - 0.03 * i) * s) for i, n in enumerate(SEA)], teal, voxel=0.02, faces=1800)
    binder.add(body, ('near', ['Root'] + SEA + ['Head'], 4))
    binder.add(blob('SD_tail', [('capsule', S(t)[0], S(t)[1], (0.25 - 0.04 * i) * s) for i, t in enumerate(TAIL)], teal, voxel=0.02, faces=1400), ('near', ['Root'] + TAIL, 3))
    h0, h1 = S('Head')
    binder.add(blob('SD_head', [('ellipsoid', h0.lerp(h1, 0.3), (0.17, 0.2, 0.15)), ('capsule', h0.lerp(h1, 0.3), h1, 0.08)], teal, voxel=0.016, faces=1000), ('bone', 'Head'))
    j0, j1 = S('Jaw')
    binder.add(blob('SD_jaw', [('capsule', j0, j1, 0.055)], belly, voxel=0.014, faces=400), ('bone', 'Jaw'))

    for sg in (1, -1):
        binder.add(cone(f'SD_horn{sg}', h0 + V((0.08 * sg, 0.04, 0.1)), 0.035, 0.003, 0.35, horn, seg=8, rot=(-65, 20 * sg, 0)), ('bone', 'Head'))
        binder.add(ellipsoid(f'SD_eye{sg}', h0 + V((0.12 * sg, -0.14, 0.06)), (0.03, 0.03, 0.022), glow(mats, 'eye', 0x7CF0FF, 7.0), seg=10, rings=6), ('bone', 'Head'))
        binder.add(rod(f'SD_whisker{sg}', h1 + V((0.05 * sg, 0.05, -0.02)), h1 + V((0.35 * sg, 0.2, -0.3)), 0.008, fin, 5, r2=0.002), ('bone', 'Head'))
        f0, f1 = S('LeftFin' if sg > 0 else 'RightFin')
        binder.add(membrane(f'SD_fin{sg}', [f0, f1, f1 + V((0, 0.35, -0.15)), f0 + V((0, 0.3, -0.2))], fin), ('bone', 'LeftFin' if sg > 0 else 'RightFin'))

    for i, n in enumerate(SEA + TAIL[:4]):
        a, b = S(n)
        back = V((0, 0.25, 0.05)) if n in SEA else V((0, 0, 0.22 - 0.03 * TAIL.index(n)))
        binder.add(cone(f'SD_dorsal{i}', a.lerp(b, 0.5) + back, 0.1, 0.004, 0.25, fin, seg=3, rot=(-30 if n in SEA else -50, 0, 0), smooth=False), ('bone', n))

    binder.add(cone('SD_tailFin', S('Tail4')[1], 0.25, 0.002, 0.3, fin, seg=3, rot=(-90, 0, 0), smooth=False), ('bone', 'Tail4'))
    binder.build('SeaDragon')

    def sway(amp, speed):
        def pose(phase):
            a = 2 * math.pi * phase
            out = tail_wave(a, amp * 1.5, lag=0.9)
            out.update({'Spine': (2 * math.sin(a), 0, amp * 0.4 * math.sin(a + 1)), 'Spine1': (0, 0, -amp * 0.5 * math.sin(a + 0.5)), 'Spine2': (3 * speed, 0, amp * 0.4 * math.sin(a)), 'Neck': (-3 * speed, 0, -amp * 0.3 * math.sin(a - 0.5)),
                        'LeftFin': (0, 15 * math.sin(a), 0), 'RightFin': (0, -15 * math.sin(a), 0), 'loc:Root': (0, 0, 0.04 * math.sin(2 * a))})
            return out
        return pose

    coil = {'Spine': (-10, 0, 0), 'Spine1': (-15, 0, 0), 'Spine2': (-10, 0, 0), 'Neck': (-15, 0, 0), 'Head': (20, 0, 0)}
    strike = {'Spine': (15, 0, 0), 'Spine1': (25, 0, 0), 'Spine2': (20, 0, 0), 'Neck': (10, 0, 0), 'Head': (-25, 0, 0), 'Jaw': (40, 0, 0)}
    under = {'loc:Root': (0, 0, -2.8)}
    clips = [
        ('idle', 3.0, True, cycle(3.0, 8, sway(6, 0))),
        ('walk', 1.6, True, cycle(1.6, 8, sway(16, 0.5))),
        ('run', 0.9, True, cycle(0.9, 8, sway(24, 1.0))),
        ('attack', 1.2, False, [(0, {}), (0.45, add_pose(coil, {'Jaw': (15, 0, 0)})), (0.6, strike), (0.72, add_pose(strike, {'Jaw': (0, 0, 0)})), (1.2, {})]),
        ('breath', 2.6, False, [(0, {}), (0.6, add_pose(coil, {'Jaw': (10, 0, 0)})), (0.85, add_pose(strike, {'Spine2': (0, 0, -25), 'Jaw': (45, 0, 0)})), (1.6, add_pose(strike, {'Spine2': (0, 0, 25), 'Jaw': (45, 0, 0)})), (2.6, {})]),
        ('tailSlam', 1.6, False, [(0, {}), (0.6, {t: (-18 - 6 * i, 0, 0) for i, t in enumerate(TAIL)}), (0.8, {t: (12, 0, 0) for t in TAIL}), (1.0, {t: (6, 0, 0) for t in TAIL}), (1.6, {})]),
        ('roar', 2.2, False, [(0, {})] + [(0.5 + 0.25 * i, add_pose(coil, {'Head': (-10, 0, 4 if i % 2 else -4), 'Jaw': (45, 0, 0), 'LeftFin': (0, -40, 0), 'RightFin': (0, 40, 0)})) for i, _ in enumerate(range(5))] + [(2.2, {})]),
        ('hit', 0.5, False, [(0, {}), (0.12, {'Spine1': (-10, 0, 10), 'Neck': (-15, 0, 12), 'Jaw': (20, 0, 0)}), (0.5, {})]),
        ('dive', 1.8, False, [(0, {}), (0.5, add_pose(strike, {'Jaw': (0, 0, 0)})), (1.8, add_pose(strike, under, {'Jaw': (0, 0, 0)}))]),
        ('spawn', 2.2, False, [(0, add_pose(under, coil)), (1.2, add_pose(coil, {'loc:Root': (0, 0, -0.3)})), (1.7, add_pose(coil, {'Jaw': (40, 0, 0)})), (2.2, {})]),
        ('death', 2.4, False, [(0, {}), (0.4, {'Neck': (-25, 0, 10), 'Jaw': (30, 0, 0)}), (1.4, {'Spine': (40, 0, 20), 'Spine1': (30, 0, 10), 'Spine2': (15, 0, 0), 'Neck': (5, 0, 0), 'Jaw': (20, 0, 0)}),
                               (2.4, {'Spine': (75, 0, 25), 'Spine1': (10, 0, 10), 'Spine2': (5, 0, 0), 'Neck': (0, 0, 10), 'Jaw': (15, 0, 0), 'loc:Root': (0, 0, -0.2)})]),
    ]
    return arm, {}, clips


def chunk_body(binder, j, mats_cycle, k, thick=1.0, seed0=500):
    """Rigid stone chunks along each limb bone, like the golem, for any adult_joints layout."""
    n = [seed0]

    def piece(name, bone, a, b, r):
        n[0] += 1
        d = b - a
        q = V((0, 0, 1)).rotation_difference(d.normalized())
        e = q.to_euler('XYZ')
        binder.add(rock(f'{name}', a.lerp(b, 0.5), (r * thick, r * thick, d.length * 0.6), mats_cycle[n[0] % len(mats_cycle)], n[0], tuple(math.degrees(x) for x in e)), ('bone', bone))

    for side in ('Left', 'Right'):
        piece(f'CB_upArm{side}', f'{side}Arm', jv(j, f'{side}Arm'), jv(j, f'{side}ForeArm'), 0.075 * k)
        piece(f'CB_foreArm{side}', f'{side}ForeArm', jv(j, f'{side}ForeArm'), jv(j, f'{side}Hand'), 0.08 * k)
        piece(f'CB_thigh{side}', f'{side}UpLeg', jv(j, f'{side}UpLeg'), jv(j, f'{side}Leg'), 0.085 * k)
        piece(f'CB_shin{side}', f'{side}Leg', jv(j, f'{side}Leg'), jv(j, f'{side}Foot'), 0.075 * k)
        binder.add(rock(f'CB_fist{side}', jv(j, f'{side}Hand') + V((0.05 * k * (1 if side == 'Left' else -1), 0, 0)), (0.07 * k, 0.07 * k, 0.07 * k), mats_cycle[0], n[0] + 7), ('bone', f'{side}Hand'))
        ft, toe = jv(j, f'{side}Foot'), jv(j, f'{side}ToeBase')
        binder.add(rock(f'CB_foot{side}', (ft + toe) / 2 + V((0, 0, -0.01 * k)), (0.06 * k, 0.09 * k, 0.035 * k), mats_cycle[1 % len(mats_cycle)], n[0] + 9), ('bone', f'{side}Foot'))
        binder.add(rock(f'CB_shoulder{side}', jv(j, f'{side}Arm') + V((0, 0, 0.03 * k)), (0.09 * k, 0.09 * k, 0.08 * k), mats_cycle[0], n[0] + 11), ('bone', f'{side}Shoulder'))

    binder.add(rock('CB_pelvis', jv(j, 'Hips'), (0.13 * k, 0.1 * k, 0.07 * k), mats_cycle[0], n[0] + 13), ('bone', 'Hips'))
    binder.add(rock('CB_belly', jv(j, 'Spine').lerp(jv(j, 'Spine1'), 0.5), (0.11 * k, 0.09 * k, 0.07 * k), mats_cycle[1 % len(mats_cycle)], n[0] + 15), ('bone', 'Spine'))
    binder.add(rock('CB_chest', jv(j, 'Spine2') + V((0, 0.01 * k, -0.01 * k)), (0.17 * k, 0.12 * k, 0.12 * k), mats_cycle[0], n[0] + 17), ('bone', 'Spine2'))


def build_sand_guardian():
    """Thủ hộ cát: sandstone colossus, 3.2 m, gold bands, headdress, swirling sand ring, glowing glyphs."""
    H = 3.2
    j = adult_joints(H, width=1.2, arm=1.1)
    k = H / 1.6
    arm = make_armature('SandGuardian', humanoid_bones(j))
    mats = Materials('SandGuardian')
    sand1, sand2 = mats.get('sandstone', 0xD8B47A, 0.95), mats.get('sandstoneDark', 0xB08A55, 0.95)
    gold = mats.get('gold', 0xE0B23A, 0.3, 0.9)
    glyph = glow(mats, 'glyph', 0x4AD0FF, 5.0)
    binder = BossBinder(arm)
    chunk_body(binder, j, [sand1, sand2], k)
    c = head_centre(j, 0.45)
    binder.add(rock('SG_head', c, (0.1 * k, 0.11 * k, 0.12 * k), sand1, 900), ('bone', 'Head'))
    binder.add(shell('SG_headdress', c + V((0, 0.02 * k, 0.01 * k)), (0.13 * k, 0.13 * k, 0.14 * k), mats.get('cloth', 0x2A5A9A, 0.8), lambda x, y, z: (z > c.z + 0.02 * k) or (y > c.y + 0.01 * k), thickness=0.03), ('bone', 'Head'))
    binder.add(cone('SG_headdressBack', c + V((0, 0.08 * k, -0.02 * k)), 0.14 * k, 0.07 * k, 0.28 * k, mats.get('cloth', 0x2A5A9A, 0.8), seg=10, rot=(160, 0, 0)), ('near', ['Head', 'Neck', 'Spine2'], 2))

    for sg in (1, -1):
        binder.add(box(f'SG_eye{sg}', c + V((0.04 * sg * k, -0.105 * k, 0.01 * k)), (0.04 * k, 0.01 * k, 0.012 * k), glyph, bevel=0.003), ('bone', 'Head'))

    binder.add(box('SG_glyph', jv(j, 'Spine2') + V((0, -0.13 * k, -0.01 * k)), (0.08 * k, 0.012 * k, 0.1 * k), glyph, bevel=0.004), ('bone', 'Spine2'))

    for side in ('Left', 'Right'):
        for bn, t in ((f'{side}ForeArm', 0.3), (f'{side}Leg', 0.3)):
            nxt = jv(j, f'{side}Hand') if 'Fore' in bn else jv(j, f'{side}Foot')
            p = jv(j, bn).lerp(nxt, t)
            binder.add(torus(f'SG_band{bn}', p, 0.085 * k, 0.012 * k, gold, seg=16, ring=6, rot=(0, 90, 0) if 'Fore' in bn else (0, 0, 0)), ('bone', bn))

    binder.add(torus('SG_belt', jv(j, 'Hips') + V((0, 0, 0.03 * k)), 0.14 * k, 0.018 * k, gold, scale=(1, 0.8, 1), seg=18, ring=6), ('bone', 'Hips'))
    sand = mats.get('sandRing', 0xE8CC90, 1.0)

    for i in range(10):
        a = 2 * math.pi * i / 10
        binder.add(rock(f'SG_orbit{i}', (0.42 * k * math.cos(a), 0.42 * k * math.sin(a), jv(j, 'Spine').z + 0.05 * k * math.sin(3 * a)), (0.03 * k, 0.03 * k, 0.025 * k), sand, 950 + i), ('bone', 'Spine'))

    binder.build('SandGuardian')
    base = humanoid_base(62, 16, spine=(6, 0, 0), spine2=(4, 0, 0), neck=(-8, 0, 0), crouch=8, hips_drop=0.03)
    return arm, base, humanoid_clips(H, style='punch', heavy=1.5, extras=('roar', 'slam', 'summon', 'spawn', 'enrage'))


def build_flower_guardian():
    """Thủ hộ hoa: dryad guardian, 2.3 m: bark skin, petal crown, leaf gown, vine arms, blossom staff."""
    H = 2.3
    j = adult_joints(H, width=0.92)
    k = H / 1.6
    arm = make_armature('FlowerGuardian', humanoid_bones(j))
    mats = Materials('FlowerGuardian')
    bark = mats.get('bark', 0x8A6A44, 0.85)
    leaf = mats.get('leaf', 0x4F9A3A, 0.7)
    leaf2 = mats.get('leafLight', 0x7CC04A, 0.7)
    petal = mats.get('petal', 0xF08AB8, 0.6)
    pollen = glow(mats, 'pollen', 0xFFE45A, 4.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, bark, torso=0.095 * k, arm_r=0.034 * k, leg_r=0.048 * k, chest=0.88, prefix='FG')
    c = head_centre(j)
    face(binder, mats, c, k, bark, glow(mats, 'eye', 0xB8FF6A, 6.0), 'FG')

    for i in range(12):
        a = 2 * math.pi * i / 12
        binder.add(ellipsoid(f'FG_petal{i}', c + V((0.12 * k * math.cos(a), 0.12 * k * math.sin(a) + 0.02 * k, 0.09 * k)), (0.06 * k, 0.025 * k, 0.012 * k), petal, seg=10, rings=6, rot=(0, 25, math.degrees(a))), ('bone', 'Head'))

    binder.add(ellipsoid('FG_bloom', c + V((0, 0.02 * k, 0.12 * k)), (0.04 * k,) * 3, pollen, seg=10, rings=6), ('bone', 'Head'))
    hips_z = jv(j, 'Hips').z

    for i in range(14):
        a = 2 * math.pi * i / 14
        binder.add(ellipsoid(f'FG_gownLeaf{i}', (0.2 * k * math.cos(a), 0.2 * k * math.sin(a), hips_z * 0.5), (0.1 * k, 0.03 * k, hips_z * 0.52), leaf if i % 2 else leaf2, seg=10, rings=8, rot=(0, -8 * math.cos(a), math.degrees(a) + 90)), ('skirt', hips_z + 0.05 * k, hips_z))

    binder.add(shell('FG_bodice', jv(j, 'Spine1') + V((0, 0, 0.03 * k)), (0.13 * k, 0.1 * k, 0.17 * k), leaf, lambda x, y, z: hips_z < z < jv(j, 'Spine2').z + 0.05 * k, thickness=0.012), ('near', ['Spine', 'Spine1', 'Spine2'], 4))

    for side, sg in (('Left', 1), ('Right', -1)):
        a_, f_ = jv(j, f'{side}Arm'), jv(j, f'{side}Hand')

        for t in (0.2, 0.5, 0.8):
            binder.add(torus(f'FG_vine{side}{t}', a_.lerp(f_, t), 0.04 * k, 0.008 * k, leaf, seg=12, ring=5, rot=(0, 90, 20)), ('bone', f'{side}Arm' if t < 0.45 else f'{side}ForeArm'))

        binder.add(ellipsoid(f'FG_shoulderLeaf{side}', a_ + V((0, 0, 0.04 * k)), (0.1 * k, 0.07 * k, 0.025 * k), leaf2, seg=10, rings=6), ('bone', f'{side}Shoulder'))

    hand = jv(j, 'RightHand') + V((-0.045 * k, 0, 0))
    binder.add(rod('FG_staff', hand + V((-0.8 * k, 0, 0)), hand + V((0.55 * k, 0, 0)), 0.018 * k, bark, 8, r2=0.012 * k), ('bone', 'RightHand'))

    for i in range(6):
        a = 2 * math.pi * i / 6
        binder.add(ellipsoid(f'FG_staffPetal{i}', hand + V((0.6 * k, 0.05 * k * math.cos(a), 0.05 * k * math.sin(a))), (0.025 * k, 0.04 * k, 0.012 * k), petal, seg=8, rings=6, rot=(math.degrees(a), 0, 0)), ('bone', 'RightHand'))

    binder.add(ellipsoid('FG_staffCore', hand + V((0.6 * k, 0, 0)), (0.022 * k,) * 3, pollen, seg=8, rings=6), ('bone', 'RightHand'))
    binder.build('FlowerGuardian')
    base = humanoid_base(68, 22, spine=(-2, 0, 0), crouch=2)
    return arm, base, humanoid_clips(H, style='cast', heavy=1.25, extras=('summon', 'spawn', 'enrage'))


BUILDERS.update({'EmberDrake': build_ember_drake, 'EmberEater': build_ember_eater, 'SeaDragon': build_sea_dragon, 'SandGuardian': build_sand_guardian, 'FlowerGuardian': build_flower_guardian})
BOSSES += ['EmberDrake', 'EmberEater', 'SeaDragon', 'SandGuardian', 'FlowerGuardian']


# --------------------------------------------------------------------------------------------
# Batch 4: greed demon, season god, herald, demon lord, Seramis
# --------------------------------------------------------------------------------------------


def feather_wing(binder, root, sg, k, mat, tip_mat, prefix, span=1.0, bone='Spine2'):
    """Rigid fan of feathers on the back (no wing bones; the body motion carries it)."""
    for i in range(7):
        t = i / 6
        length = (0.55 + 0.45 * math.sin(math.pi * (0.25 + 0.6 * t))) * k * span
        ang = 25 + 95 * t
        binder.add(ellipsoid(f'{prefix}_feather{sg}{i}', root + V((sg * 0.5 * length * math.sin(math.radians(ang)), 0.12 * k + 0.05 * k * t, 0.5 * length * math.cos(math.radians(ang)))),
                             (0.07 * k, 0.015 * k, length * 0.5), tip_mat if i in (0, 6) else mat, seg=8, rings=8, rot=(0, sg * ang, 0)), ('bone', bone))


def halo(binder, c, k, mat, prefix, r=0.17):
    binder.add(torus(f'{prefix}_halo', c + V((0, 0.16 * k, 0.05 * k)), r * k, 0.01 * k, mat, seg=28, ring=6, rot=(90, 0, 0)), ('bone', 'Head'))


def build_greed_demon():
    """Quỷ tham: fat gold-hoarding demon, 2.6 m: big belly, curled horns, grin, coin chains, loot sack."""
    H = 2.6
    j = adult_joints(H, width=1.25, arm=1.1)
    k = H / 1.6
    arm = make_armature('GreedDemon', humanoid_bones(j))
    mats = Materials('GreedDemon')
    skin = mats.get('skin', 0x7A3A6A, 0.7)
    gold = mats.get('gold', 0xF0C040, 0.25, 0.95)
    gem = glow(mats, 'gem', 0x3AFF8A, 4.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, skin, torso=0.13 * k, arm_r=0.055 * k, leg_r=0.07 * k, belly=0.17 * k, chest=1.05, hands=skin, feet=mats.get('hoof', 0x2A1A1A, 0.6), prefix='GD')
    c = head_centre(j, 0.4)
    binder.add(blob('GD_head', [('ellipsoid', c, (0.11 * k, 0.11 * k, 0.1 * k)), ('ellipsoid', c + V((0, -0.05 * k, -0.06 * k)), (0.1 * k, 0.07 * k, 0.05 * k))], skin, faces=900), ('bone', 'Head'))
    binder.add(box('GD_grin', c + V((0, -0.108 * k, -0.06 * k)), (0.12 * k, 0.012 * k, 0.025 * k), gold, bevel=0.004), ('bone', 'Head'))

    for sg in (1, -1):
        binder.add(ellipsoid(f'GD_eye{sg}', c + V((0.045 * sg * k, -0.1 * k, 0.015 * k)), (0.02 * k, 0.01 * k, 0.012 * k), gem, seg=10, rings=6), ('bone', 'Head'))
        binder.add(torus(f'GD_horn{sg}', c + V((0.11 * sg * k, 0.0, 0.08 * k)), 0.06 * k, 0.022 * k, mats.get('horn', 0x2A1E18, 0.5), seg=14, ring=6, rot=(90, 0, 20 * sg)), ('bone', 'Head'))
        binder.add(torus(f'GD_ring{sg}', c + V((0.1 * sg * k, 0.0, -0.02 * k)), 0.022 * k, 0.005 * k, gold, seg=12, ring=5, rot=(0, 90, 0)), ('bone', 'Head'))

    binder.add(torus('GD_chain', jv(j, 'Spine2') + V((0, 0, -0.02 * k)), 0.17 * k, 0.015 * k, gold, scale=(1, 0.85, 1), seg=24, ring=6, rot=(15, 0, 0)), ('bone', 'Spine2'))
    binder.add(ellipsoid('GD_medal', jv(j, 'Spine2') + V((0, -0.17 * k, -0.08 * k)), (0.05 * k, 0.012 * k, 0.05 * k), gold, seg=12, rings=6), ('bone', 'Spine2'))
    binder.add(cone('GD_loin', (0, 0, jv(j, 'Hips').z - 0.18 * k), 0.17 * k, 0.15 * k, 0.24 * k, mats.get('cloth', 0x3A2A5A, 0.85), seg=12, smooth=False), ('skirt', jv(j, 'Hips').z, 0.3 * k))
    lh = jv(j, 'LeftHand') + V((0.06 * k, 0, 0))
    binder.add(blob('GD_sack', [('ellipsoid', lh + V((0.12 * k, 0.0, 0.0)), (0.14 * k, 0.12 * k, 0.12 * k))], mats.get('sack', 0x8A6A3A, 0.9), faces=400), ('bone', 'LeftHand'))

    for i in range(6):
        binder.add(cone(f'GD_coin{i}', lh + V((0.2 * k + 0.03 * k * (i % 3), -0.05 * k + 0.04 * k * (i // 3), 0.06 * k)), 0.03 * k, 0.03 * k, 0.008 * k, gold, seg=10, rot=(0, 90, 0)), ('bone', 'LeftHand'))

    binder.build('GreedDemon')
    base = humanoid_base(66, 25, spine=(10, 0, 0), neck=(-10, 0, 0), crouch=10, hips_drop=0.03)
    return arm, base, humanoid_clips(H, style='claw', heavy=1.4, extras=('roar', 'slam', 'summon', 'enrage'))


def build_season_god():
    """Thần mùa: antlered deity of the four seasons, 2.7 m: split robe, leaf and snow antlers, four season orbs."""
    H = 2.7
    j = adult_joints(H, width=1.0)
    k = H / 1.6
    arm = make_armature('SeasonGod', humanoid_bones(j))
    mats = Materials('SeasonGod')
    skin = mats.get('skin', 0xC8B89A, 0.7)
    spring, summer, autumn, winter = (mats.get('spring', 0x7CC04A, 0.7), mats.get('summer', 0xE8C040, 0.6), mats.get('autumn', 0xD06A2A, 0.7), mats.get('winter', 0xE8F2FA, 0.6))
    antler = mats.get('antler', 0xE6D6B4, 0.6)
    binder = BossBinder(arm)
    flesh_body(binder, j, skin, torso=0.11 * k, arm_r=0.04 * k, leg_r=0.055 * k, prefix='SG2')
    c = head_centre(j)
    face(binder, mats, c, k, skin, glow(mats, 'eye', 0xFFF2B0, 6.0), 'SG2')
    binder.add(shell('SG2_mask', c, (0.1 * k, 0.11 * k, 0.125 * k), mats.get('mask', 0xF4EEE0, 0.4), lambda x, y, z: y < c.y - 0.06 * k and z > c.z - 0.05 * k, thickness=0.01), ('bone', 'Head'))

    for sg in (1, -1):
        prev = c + V((0.06 * sg * k, 0.02 * k, 0.1 * k))
        tip_mats = [spring, summer] if sg > 0 else [autumn, winter]

        for n, d in enumerate([(0.08, 0.02, 0.16), (0.1, 0.04, 0.12), (0.06, 0.06, 0.12)]):
            nxt = prev + V((d[0] * sg * k, d[1] * k, d[2] * k))
            binder.add(rod(f'SG2_antler{sg}{n}', prev, nxt, 0.014 * k, antler, 6, r2=0.01 * k), ('bone', 'Head'))
            binder.add(rod(f'SG2_tine{sg}{n}', prev.lerp(nxt, 0.6), prev.lerp(nxt, 0.6) + V((0.03 * sg * k, -0.03 * k, 0.07 * k)), 0.008 * k, antler, 5, r2=0.003 * k), ('bone', 'Head'))
            binder.add(ellipsoid(f'SG2_leaf{sg}{n}', nxt, (0.035 * k, 0.012 * k, 0.025 * k), tip_mats[n % 2], seg=8, rings=6), ('bone', 'Head'))
            prev = nxt

    hips_z = jv(j, 'Hips').z

    for sg, mat_a, mat_b in ((1, spring, summer), (-1, autumn, winter)):
        binder.add(shell(f'SG2_robeTop{sg}', jv(j, 'Spine1') + V((0, 0, 0.04 * k)), (0.14 * k, 0.11 * k, 0.2 * k), mat_a, lambda x, y, z, sg=sg: x * sg >= -0.01 and hips_z < z, thickness=0.012), ('near', ['Spine', 'Spine1', 'Spine2'], 4))

    robe(binder, j, spring, 'SG2a', bottom=0.44, waist=0.16, k=k, sleeves=False)
    # Repaint the gown in four quarters, one per season.
    gown = next(o for o, _ in binder.parts if o.name == 'SG2a_robe')
    gown.data.materials.clear()

    for m_ in (spring, summer, autumn, winter):
        gown.data.materials.append(m_)

    for p in gown.data.polygons:
        x, y = p.center.x, p.center.y
        p.material_index = (0 if x >= 0 else 2) + (1 if y >= 0 else 0) if x >= 0 else (2 if y < 0 else 3)

    orbs = [(spring, 0x7CFF4A), (summer, 0xFFD23A), (autumn, 0xFF7A2A), (winter, 0x9AE8FF)]

    for i, (_, col) in enumerate(orbs):
        a = 2 * math.pi * i / 4 + math.pi / 4
        binder.add(ellipsoid(f'SG2_orb{i}', (0.45 * k * math.cos(a), 0.45 * k * math.sin(a), jv(j, 'Spine2').z + 0.1 * k), (0.06 * k,) * 3, glow(mats, f'orb{i}', col, 5.0), seg=12, rings=8), ('bone', 'Spine2'))

    hand = jv(j, 'RightHand') + V((-0.045 * k, 0, 0))
    binder.add(rod('SG2_staff', hand + V((-0.75 * k, 0, 0)), hand + V((0.5 * k, 0, 0)), 0.018 * k, mats.get('wood', 0x6A4A2A, 0.8), 8), ('bone', 'RightHand'))
    binder.add(torus('SG2_staffRing', hand + V((0.58 * k, 0, 0)), 0.07 * k, 0.012 * k, summer, seg=16, ring=6, rot=(90, 0, 0)), ('bone', 'RightHand'))
    binder.build('SeasonGod')
    base = humanoid_base(66, 22, spine=(-2, 0, 0), crouch=2)
    return arm, base, humanoid_clips(H, style='cast', heavy=1.4, extras=('summon', 'enrage', 'spawn', 'roar'))


def build_herald():
    """Sứ giả: floating masked messenger, 2.2 m: white mask, long layered robes, halo, horn staff and scroll."""
    H = 2.2
    j = adult_joints(H, width=0.92, arm=1.1)
    k = H / 1.6
    arm = make_armature('Herald', humanoid_bones(j))
    mats = Materials('Herald')
    robe_m = mats.get('robe', 0xEDE6D6, 0.8)
    trim = mats.get('trim', 0x2A3A6A, 0.7)
    gold = mats.get('gold', 0xD8B040, 0.3, 0.9)
    light = glow(mats, 'light', 0xFFF0B0, 5.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, robe_m, torso=0.105 * k, arm_r=0.04 * k, leg_r=0.05 * k, hands=mats.get('glove', 0x2A2A3A, 0.7), legs=False, prefix='HR')
    c = head_centre(j)
    hood(binder, mats, c, k, trim, 'HR')
    binder.add(ellipsoid('HR_mask', c + V((0, -0.035 * k, 0)), (0.085 * k, 0.08 * k, 0.11 * k), mats.get('mask', 0xF8F6F0, 0.3), seg=18, rings=12), ('bone', 'Head'))

    for sg in (1, -1):
        binder.add(box(f'HR_eyeSlit{sg}', c + V((0.035 * sg * k, -0.112 * k, 0.015 * k)), (0.04 * k, 0.008 * k, 0.008 * k), light, bevel=0.002), ('bone', 'Head'))

    halo(binder, c, k, gold, 'HR')
    hips_z = jv(j, 'Hips').z

    for n, (w, ln, m_) in enumerate(((0.2, 0.9, robe_m), (0.17, 0.7, trim), (0.15, 0.5, robe_m))):
        binder.add(cone(f'HR_layer{n}', (0, 0.01, hips_z - ln * k + 0.05 * k), w * k * 1.2, w * k * 0.8, ln * k, m_, seg=14, smooth=False), ('skirt', hips_z, 0.6 * k))

    for side, sg in (('Left', 1), ('Right', -1)):
        binder.add(rod(f'HR_sleeve{side}', jv(j, f'{side}ForeArm'), jv(j, f'{side}Hand') - V((0.02 * sg, 0, 0)), 0.045 * k, robe_m, 10, r2=0.1 * k), ('bone', f'{side}ForeArm'))

    hand = jv(j, 'RightHand') + V((-0.045 * k, 0, 0))
    binder.add(rod('HR_staff', hand + V((-0.6 * k, 0, 0)), hand + V((0.5 * k, 0, 0)), 0.015 * k, gold, 8), ('bone', 'RightHand'))
    binder.add(cone('HR_horn', hand + V((0.5 * k, 0, 0)), 0.02 * k, 0.09 * k, 0.22 * k, gold, seg=12, rot=(0, -90, 0)), ('bone', 'RightHand'))
    lh = jv(j, 'LeftHand') + V((0.05 * k, 0, 0))
    binder.add(rod('HR_scroll', lh + V((0, 0, -0.12 * k)), lh + V((0, 0, 0.12 * k)), 0.03 * k, mats.get('paper', 0xF0E2B8, 0.9), 10), ('bone', 'LeftHand'))
    binder.build('Herald')
    base = humanoid_base(66, 25, spine=(4, 0, 0), hips_drop=-0.28 * k)
    base.update({'LeftUpLeg': (10, 0, 0), 'RightUpLeg': (14, 0, 0), 'LeftLeg': (25, 0, 0), 'RightLeg': (30, 0, 0)})
    return arm, base, humanoid_clips(H, style='cast', heavy=1.2, extras=('summon', 'spawn'), floating=True)


def build_demon_lord():
    """Quỷ vương: final-tier demon, 3.3 m: red skin, black spiked armour, great horns, burning cape and greatsword."""
    H = 3.3
    j = adult_joints(H, width=1.2)
    k = H / 1.6
    arm = make_armature('DemonLord', humanoid_bones(j))
    mats = Materials('DemonLord')
    skin = mats.get('skin', 0x9A2A22, 0.6)
    plate = mats.get('plate', 0x1E1A1E, 0.35, 0.9)
    fire = glow(mats, 'hellfire', 0xFF4A10, 8.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, skin, torso=0.125 * k, arm_r=0.05 * k, leg_r=0.065 * k, hands=plate, feet=plate, prefix='DL')
    plate_armor(binder, mats, j, k, plate, 'DL', pauldron=1.5)
    c = head_centre(j, 0.42)
    binder.add(blob('DL_head', [('ellipsoid', c, (0.1 * k, 0.11 * k, 0.12 * k)), ('ellipsoid', c + V((0, -0.04 * k, -0.08 * k)), (0.08 * k, 0.07 * k, 0.05 * k))], skin, faces=900), ('bone', 'Head'))

    for sg in (1, -1):
        binder.add(ellipsoid(f'DL_eye{sg}', c + V((0.04 * sg * k, -0.1 * k, 0.015 * k)), (0.02 * k, 0.01 * k, 0.01 * k), fire, seg=10, rings=6), ('bone', 'Head'))
        binder.add(cone(f'DL_horn{sg}', c + V((0.08 * sg * k, 0.0, 0.08 * k)), 0.04 * k, 0.003, 0.38 * k, mats.get('horn', 0x141012, 0.5), seg=8, rot=(30, 55 * sg, 0)), ('bone', 'Head'))

        for n in range(3):
            binder.add(cone(f'DL_spike{sg}{n}', jv(j, 'LeftArm' if sg > 0 else 'RightArm') + V(((0.04 - 0.04 * n) * sg * k, 0.0, 0.12 * k)), 0.025 * k, 0.002, (0.18 - 0.04 * n) * k, plate, seg=6, smooth=False, rot=(0, 15 * sg, 0)), ('bone', 'LeftShoulder' if sg > 0 else 'RightShoulder'))

    binder.add(cone('DL_crownSpike', c + V((0, 0.02 * k, 0.12 * k)), 0.03 * k, 0.002, 0.14 * k, plate, seg=6, smooth=False), ('bone', 'Head'))
    binder.add(ellipsoid('DL_heart', jv(j, 'Spine2') + V((0, -0.135 * k, -0.02 * k)), (0.04 * k, 0.012 * k, 0.04 * k), fire, seg=10, rings=6), ('bone', 'Spine2'))
    binder.add(cone('DL_tasset', (0, 0, jv(j, 'Hips').z - 0.28 * k), 0.2 * k, 0.16 * k, 0.33 * k, plate, seg=12, smooth=False), ('skirt', jv(j, 'Hips').z, 0.35 * k))
    cape(binder, j, mats.get('cape', 0x2A0A0A, 0.85), 'DL', k, length=1.05, width=1.2)

    for i in range(5):
        binder.add(cone(f'DL_capeFlame{i}', V(((i - 2) * 0.06 * k, 0.22 * k, 0.1 * k)), 0.03 * k, 0.002, 0.12 * k, fire, seg=5, smooth=False), ('near', ['Hips', 'Spine'], 2))

    hand = jv(j, 'RightHand') + V((-0.05 * k, 0, 0))
    binder.add(rod('DL_grip', hand + V((0, 0.16 * k, 0)), hand + V((0, -0.05 * k, 0)), 0.016 * k, plate, 8), ('bone', 'RightHand'))
    binder.add(box('DL_guard', hand + V((0, -0.06 * k, 0)), (0.035 * k, 0.035 * k, 0.28 * k), plate, bevel=0.006), ('bone', 'RightHand'))
    binder.add(box('DL_blade', hand + V((0, -0.55 * k, 0)), (0.016 * k, 0.95 * k, 0.1 * k), mats.get('blade', 0x2A2228, 0.3, 0.9), bevel=0.003), ('bone', 'RightHand'))
    binder.add(box('DL_bladeFire', hand + V((0, -0.55 * k, 0)), (0.018 * k, 0.85 * k, 0.03 * k), fire, bevel=0.002), ('bone', 'RightHand'))
    binder.build('DemonLord')
    base = humanoid_base(66, 18, spine=(4, 0, 0), crouch=8, hips_drop=0.02)
    return arm, base, humanoid_clips(H, style='greatsword', heavy=1.5, extras=('roar', 'slam', 'summon', 'enrage', 'spawn'))


def build_seramis():
    """Seramis (placeholder until described): winged goddess guardian, 2.5 m, floating, halo, spear of light."""
    H = 2.5
    j = adult_joints(H, width=0.92)
    k = H / 1.6
    arm = make_armature('Seramis', humanoid_bones(j))
    mats = Materials('Seramis')
    skin = mats.get('skin', 0xF0DCC8, 0.6)
    robe_m = mats.get('robe', 0xF6F2EA, 0.6)
    gold = mats.get('gold', 0xE8C050, 0.25, 0.95)
    light = glow(mats, 'light', 0xFFF4C8, 6.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, robe_m, torso=0.1 * k, arm_r=0.035 * k, leg_r=0.05 * k, hands=skin, feet=gold, chest=0.88, prefix='SR')
    c = head_centre(j)
    face(binder, mats, c, k, skin, glow(mats, 'eye', 0xFFE08A, 6.0), 'SR')
    binder.add(shell('SR_hair', c + V((0, 0.012 * k, 0.012 * k)), (0.105 * k, 0.115 * k, 0.13 * k), gold, lambda x, y, z: z > c.z + 0.02 * k or y > c.y, thickness=0.02), ('bone', 'Head'))
    binder.add(cone('SR_hairBack', c + V((0, 0.07 * k, -0.02 * k)), 0.08 * k, 0.03 * k, 0.55 * k, gold, seg=10, rot=(165, 0, 0)), ('near', ['Head', 'Neck', 'Spine2'], 2))
    halo(binder, c, k, light, 'SR', r=0.2)
    binder.add(torus('SR_circlet', c + V((0, 0, 0.06 * k)), 0.1 * k, 0.008 * k, gold, scale=(1, 1.1, 1), seg=20, ring=5), ('bone', 'Head'))
    robe(binder, j, robe_m, 'SR', bottom=0.36, waist=0.13, k=k, sleeves=False, floor=0.15 * k)
    binder.add(torus('SR_belt', jv(j, 'Hips') + V((0, 0, 0.05 * k)), 0.12 * k, 0.012 * k, gold, scale=(1, 0.85, 1), seg=18, ring=5), ('bone', 'Hips'))
    root = jv(j, 'Spine2') + V((0, 0.08 * k, 0.05 * k))

    for sg in (1, -1):
        feather_wing(binder, root + V((0.05 * sg * k, 0, 0)), sg, k, mats.get('feather', 0xFAFAF6, 0.6), gold, 'SR', span=1.3)

    hand = jv(j, 'RightHand') + V((-0.045 * k, 0, 0))
    binder.add(rod('SR_spear', hand + V((0, 0.6 * k, 0)), hand + V((0, -0.8 * k, 0)), 0.014 * k, gold, 8), ('bone', 'RightHand'))
    tip = cone('SR_spearTip', hand + V((0, -0.8 * k, 0)), 0.04 * k, 0.002, 0.25 * k, light, seg=4, rot=(90, 0, 0), smooth=False)
    tip.scale = (1, 1, 0.4)
    binder.add(tip, ('bone', 'RightHand'))
    binder.build('Seramis')
    base = humanoid_base(66, 24, spine=(-2, 0, 0), hips_drop=-0.22 * k)
    base.update({'LeftUpLeg': (6, 0, 0), 'RightUpLeg': (10, 0, 0), 'LeftLeg': (12, 0, 0), 'RightLeg': (20, 0, 0), 'LeftFoot': (35, 0, 0), 'RightFoot': (35, 0, 0)})
    return arm, base, humanoid_clips(H, style='thrust', heavy=1.3, extras=('summon', 'enrage', 'spawn'), floating=True)


BUILDERS.update({'GreedDemon': build_greed_demon, 'SeasonGod': build_season_god, 'Herald': build_herald, 'DemonLord': build_demon_lord, 'Seramis': build_seramis})
BOSSES += ['GreedDemon', 'SeasonGod', 'Herald', 'DemonLord', 'Seramis']


def build(names=None):
    results = []

    for name in names or BOSSES:
        results.append(build_one(name))
        print(results[-1])

    return results


if __name__ == '__main__':
    build(sys.argv[1:] or None)
