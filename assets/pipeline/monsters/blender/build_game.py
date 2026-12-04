"""
Monsters for the village-rpg game, in the style of the game's characters (the chibi set of
fantasy-character-pipeline: Adventurer, Knight, Mage...), on top of build_bosses.py.

    FCP_ROOT=<repo> python blender/build_game.py [id ...]

Two kinds of output, both in assets/output-game/raw/<id>.glb (then `npm run optimize:game`):

- Humanoids are meshed on the character template rig itself (template/rig.json: 60 Mixamo bones and
  7 sockets, imported from assets/output-game/rig/Adventurer.glb, a decompressed copy of
  assets/output-soft/Adventurer.glb). Same bones, rest pose and axes as the characters, so they play the
  character clip library (assets/library/animations.glb). Each file carries the library clips it needs,
  under the game's names (idle, walk, chase, swing, slam, bolt, volley, summon, charge, pounce, stagger,
  dead, plus a few specials). The humanoid builders of build_bosses.py run unchanged: joints come from
  the template, parts bound to the head grow to the chibi head size.
- Beasts (slimes, wolves, golems, drakes, serpents, bats) keep their own rigs and clips, renamed to the
  game's names. They are built in metres, which matches the characters (a human is about 1.6 units).

History: an earlier pass meshed the humanoids on the KayKit Rig_Medium skeleton (the game's temporary
stand-in models). That was a stopgap and is dropped; the game's monsters follow the character style.
"""

import json
import math
import os
import sys

import bpy  # noqa: F401
import bmesh  # noqa: F401
from mathutils import Matrix, Vector

ROOT = os.environ.get('FCP_ROOT') or (os.path.dirname(os.path.dirname(os.path.abspath(__file__))) if '__file__' in globals() else os.getcwd())
RIG_DIR = os.environ.get('CHAR_RIG_DIR', os.path.join(ROOT, 'assets', 'output-game', 'rig'))
RIG_GLB = os.path.join(RIG_DIR, 'Adventurer.glb')  # uncompressed: Blender's importer has no meshopt decoder here
ANIM_GLB = os.path.join(RIG_DIR, 'animations.glb')
OUT_GAME = os.path.join(ROOT, 'assets', 'output-game', 'raw')

_SIZE = {}  # height in metres of the humanoid being built (the template rig is fixed, so the game scales it)
_TPL = {}  # template bone heads and tails, plus the derived factors below


def rig_template():
    """Bone heads and tails of the character template, read once from Adventurer.glb."""
    if _TPL:
        return _TPL

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)

    bpy.ops.import_scene.gltf(filepath=RIG_GLB)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')

    for b in arm.data.bones:
        _TPL[b.name] = (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local)

    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)

    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    # Builders size parts with k (1.0 = a 1.6 m adult, hips at 0.52 of the height): match the template's hips,
    # then grow head parts until an adult head (0.13 of the height) fills the chibi head.
    _TPL['_k'] = _TPL['Hips'][0].z / (1.6 * 0.52)
    _TPL['_head'] = (_TPL['Head'][1].z - _TPL['Head'][0].z) / (_TPL['_k'] * 1.6 * 0.13)
    return _TPL


def kscale(h):
    _SIZE['H'] = h
    return rig_template()['_k']


_b = {'__name__': 'fcp_bosses', '__file__': os.path.join(ROOT, 'blender', 'build_bosses.py'), 'kscale': kscale}
_src = open(os.path.join(ROOT, 'blender', 'build_bosses.py')).read().replace('k = H / 1.6', 'k = kscale(H)')
exec(compile(_src, 'build_bosses.py', 'exec'), _b)
globals().update({k: v for k, v in _b.items() if not k.startswith('__')})
V = Vector

# --------------------------------------------------------------------------------------------
# Character template rig
# --------------------------------------------------------------------------------------------


def tpl_rig(name):
    bpy.ops.import_scene.gltf(filepath=RIG_GLB)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')

    for o in list(bpy.data.objects):
        if o is not arm:
            bpy.data.objects.remove(o)

    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)

    arm.name = name
    arm.data.name = name
    arm['tpl'] = True

    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)

    return arm


def tpl_joints(height=None, width=1.0, arm=1.0):
    """Mixamo-keyed joint layout taken from the template (height, width, arm are ignored: the rig is fixed)."""
    t = rig_template()
    h = lambda n: tuple(t[n][0])  # noqa: E731
    j = {n: h(n) for n in ('Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head')}
    j['HeadTop'] = tuple(t['Head'][1])

    for s in ('Left', 'Right'):
        end = t.get(f'{s}HandMiddle3', t[f'{s}Hand'])[1]
        j.update({f'{s}{n}': h(f'{s}{n}') for n in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')})
        j[f'{s}HandEnd'] = tuple(end)
        j[f'{s}ToeEnd'] = tuple(t[f'{s}ToeBase'][1])

    return j


_make_armature = make_armature


def make_armature_tpl(name, bones):
    return tpl_rig(name) if bones == 'TPL' else _make_armature(name, bones)


class TplBinder(_b['BossBinder']):
    """BossBinder on the template rig: grows head parts to the chibi head, and caps the triangle count."""

    def __init__(self, armature):
        super().__init__(armature)
        self.tpl = bool(armature.get('tpl'))

    def build(self, name, faces=None):
        if self.tpl:
            t = rig_template()
            pivot = V(t['Head'][0])
            g = t['_head']
            grow = Matrix.Translation(pivot) @ Matrix.Diagonal((g, g, g, 1)) @ Matrix.Translation(-pivot)

            for obj, binding in self.parts:
                if binding[0] == 'bone' and binding[1] == 'Head':
                    obj.data.transform(obj.matrix_world.inverted() @ grow @ obj.matrix_world)

        body = super().build(name)
        target = faces or (16000 if self.tpl else 12000)  # the characters are 17k-22k triangles
        tris = sum(len(p.vertices) - 2 for p in body.data.polygons)

        if tris > target:
            dec = body.modifiers.new('decimate', 'DECIMATE')
            dec.ratio = target / tris
            # Decimate must run before the armature modifier when applied.
            with bpy.context.temp_override(object=body, active_object=body):
                bpy.ops.object.modifier_move_to_index(modifier='decimate', index=0)
                bpy.ops.object.modifier_apply(modifier='decimate')

        return body


def library_marker(height, style='slash', heavy=1.0, extras=(), floating=False):
    """Stands in for humanoid_clips(): humanoids take their clips from the character library instead."""
    return [('__library__', style, heavy, tuple(extras))]


LIMB = 1.9  # chibi legs are about twice as thick as adult ones, arms 1.4 times (measured on Adventurer.glb)
ARM = 1.4


def chibi_flesh_body(binder, j, skin, torso=0.12, arm_r=0.045, leg_r=0.06, belly=0.0, chest=1.0, hands=None, feet=None, legs=True, faces=1400, prefix='B'):
    """flesh_body() in the characters' proportions: stubby thick limbs, mitten hands, big boots on the ground."""
    _flesh_body(binder, j, skin, torso=torso * 1.15, arm_r=arm_r * ARM, leg_r=leg_r * LIMB, belly=belly, chest=chest, hands=hands, feet=feet, legs=False, faces=faces, prefix=prefix)

    if not legs:
        return

    for side, s in (('Left', 1), ('Right', -1)):
        u, k, ft, toe = jv(j, f'{side}UpLeg'), jv(j, f'{side}Leg'), jv(j, f'{side}Foot'), jv(j, f'{side}ToeBase')
        r = leg_r * LIMB
        binder.add(blob(f'{prefix}_leg{side}', [('capsule', u, k, r * 0.85), ('capsule', k, ft, r * 0.9)], skin, voxel=0.011, faces=700),
                   ('near', [f'{side}UpLeg', f'{side}Leg', f'{side}Foot', 'Hips'], 4))
        # Boot: from the ankle down to the ground, reaching forward past the toe joint.
        binder.add(blob(f'{prefix}_foot{side}', [('ellipsoid', V((ft.x, (ft.y + toe.y) / 2 - 0.01, 0.07)), (r * 1.05, 0.11, 0.07)), ('capsule', ft, V((ft.x, ft.y, 0.09)), r * 0.95)], feet or skin, voxel=0.01, faces=500),
                   ('bone', f'{side}Foot'))


_flesh_body = _b['flesh_body']

# Patch the builders' environment (their globals live in _b).
_b['flesh_body'] = chibi_flesh_body
_b['adult_joints'] = tpl_joints
_b['humanoid_bones'] = lambda j: 'TPL'
_b['make_armature'] = make_armature_tpl
_b['humanoid_clips'] = library_marker
_b['BossBinder'] = TplBinder
_b['_m']['Binder'] = TplBinder
# Builders written in this file see the patched helpers too.
globals().update({n: _b[n] for n in ('adult_joints', 'humanoid_bones', 'make_armature', 'humanoid_clips', 'flesh_body', 'BossBinder')})

# Library clips under the game's names. The first clip that exists wins; style picks the weapon swing.
SWING = {'slash': 'swordSlash', 'thrust': 'spearThrust', 'greatsword': 'heavyAttack', 'claw': 'attack', 'cast': 'staffCast', 'punch': 'unarmed'}
LIB_CLIPS = {
    'idle': ['combatIdle', 'idle'], 'walk': ['walk'], 'chase': ['run'], 'swing': [], 'slam': ['heavyAttack', 'axeAttack'],
    'bolt': ['staffCast', 'stoneThrow'], 'volley': ['bowShoot', 'staffCast'], 'summon': ['castHeal', 'bookSpell', 'staffCast'],
    'charge': ['sprint', 'run'], 'pounce': ['kick', 'shieldBash'], 'stagger': ['hit'], 'dead': ['death'],
    'spawn': ['drawWeapon', 'victory'], 'block': ['block'], 'stunned': ['stunned'], 'roar': ['victory'], 'enrage': ['victory'], 'talk': ['talk'],
}


def library_names():
    """Clip names in the character library (read from the GLB's JSON chunk)."""
    with open(ANIM_GLB, 'rb') as f:
        data = f.read()

    n = int.from_bytes(data[12:16], 'little')
    return [a.get('name', '') for a in json.loads(data[20:20 + n]).get('animations', [])]


def library_clips(style, extras):
    """{game name: library clip} for a humanoid. optimize:game copies these clips in by bone name, as
    new:character does for the characters (Blender cannot import the library onto an armature: it has no skin)."""
    have = set(library_names())
    out = {}

    for key, sources in LIB_CLIPS.items():
        if key in ('roar', 'enrage') and key not in extras:
            continue

        sources = ([SWING.get(style, 'swordSlash')] if key == 'swing' else []) + sources + (['attack'] if key == 'swing' else [])
        src = next((n for n in sources if n in have), None)

        if src:
            out[key] = src

    return out


# --------------------------------------------------------------------------------------------
# Game clip names for beasts
# --------------------------------------------------------------------------------------------

# For each game key, the first clip of ours that exists stands in for it.
GAME_CLIPS = {
    'idle': ['idle'], 'walk': ['walk'], 'chase': ['run'],
    'swing': ['attack'], 'slam': ['slam', 'tailSlam', 'stomp', 'tailSwipe', 'attack'], 'bolt': ['bolt', 'breath', 'cast', 'attack'],
    'volley': ['volley', 'breath', 'cast', 'roar', 'bolt', 'attack'], 'summon': ['summon', 'split', 'howl', 'roar', 'spawn', 'cast', 'attack'], 'charge': ['charge', 'run'],
    'pounce': ['pounce', 'attack'], 'stagger': ['stagger', 'hit'], 'dead': ['death'],
    'spawn': ['spawn', 'roar', 'idle'],
}
KEEP = {'roar', 'enrage', 'fly', 'wingBuffet', 'dive', 'devour', 'howl', 'split', 'breath', 'tailSwipe', 'tailSlam', 'taunt'}


def game_clips(clips):
    """Renames and duplicates (name, duration, loop, keys) clips into the game's names; specials are kept."""
    by = {c[0]: c for c in clips}
    out = []

    for key, sources in GAME_CLIPS.items():
        src = next((by[s] for s in sources if s in by), None)

        if src:
            loop = key in ('idle', 'walk', 'chase', 'charge')
            out.append((key, src[1], loop if src[2] or key not in ('charge',) else True, src[3]))

    out += [c for c in clips if c[0] in KEEP and c[0] not in GAME_CLIPS]
    return out


def export_game(name, armature, clips_present):
    os.makedirs(OUT_GAME, exist_ok=True)
    path = os.path.join(OUT_GAME, f'{name}.glb')

    for obj in bpy.data.objects:
        obj.select_set(obj == armature or any(m.type == 'ARMATURE' and m.object == armature for m in getattr(obj, 'modifiers', [])))

    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_animations=clips_present, export_animation_mode='ACTIONS',
        export_skins=True, export_yup=True, export_apply=False, export_force_sampling=True, export_frame_step=1,
        export_def_bones=False, export_optimize_animation_size=True, export_extras=False, export_materials='EXPORT',
    )
    return path


GAME = {}  # id -> builder
_PALETTE = {}  # material name -> colour, or (colour, emission), for the variant being built
_get = Materials.get


def _palette_get(self, name, color, roughness=0.8, metallic=0.0, emission=None):
    over = _PALETTE.get(name)

    if isinstance(over, tuple):
        color, emission = over
    elif over is not None:
        color = over

    return _get(self, name, color, roughness, metallic, emission)


Materials.get = _palette_get


def variant(fn, scale=1.0, palette=None, extra=None):
    """Another monster from an existing builder: recoloured materials, a size factor, and extra parts.

    extra(armature, body) runs after the build and may add meshes bound to the armature (see attach())."""

    def build():
        _PALETTE.clear()
        _PALETTE.update(palette or {})

        try:
            armature, base, clips = fn()
        finally:
            _PALETTE.clear()

        if extra:
            extra(armature, next(o for o in bpy.data.objects if o.type == 'MESH'))

        armature['game_scale'] = scale
        return armature, base, clips

    return build


def build_game_one(game_id):
    builder = GAME[game_id]
    clear_scene()
    _SIZE.clear()
    bpy.context.scene.render.fps = FPS
    armature, base, clips = builder()
    tpl = bool(armature.get('tpl'))

    library = {}

    if tpl:
        _, style, heavy, extras = clips[0]
        library = library_clips(style, extras)
        names = list(library)
    else:
        for clip_name, duration, loop, keys in game_clips(clips):
            key_clip(armature, clip_name, duration, keys, base, loop)

        names = [c[0] for c in game_clips(clips)]
        armature.animation_data.action = bpy.data.actions['idle']

    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    path = export_game(game_id, armature, not tpl)
    # Size for the game: humanoids share the template rig (as tall as the characters), so a bigger one carries
    # its height as a scale against a 1.6 m human; beasts are built true to size and optimize:game bakes this in.
    size = (_SIZE.get('H', 1.6) / 1.6 if tpl else 1.0) * armature.get('game_scale', 1.0)
    with open(os.path.join(OUT_GAME, f'{game_id}.json'), 'w') as f:
        json.dump({'id': game_id, 'kind': 'humanoid' if tpl else 'beast', 'scale': round(size, 3), 'library': library}, f)
    tris = sum(len(p.vertices) - 2 for p in body.data.polygons)
    return {'id': game_id, 'kind': 'humanoid' if tpl else 'beast', 'scale': round(size, 3), 'triangles': tris, 'materials': len(body.data.materials), 'clips': names, 'bytes': os.path.getsize(path)}


def register(game_id, fn):
    GAME[game_id] = fn


# First pass: the builders already written, under their game ids.
for gid, fn in {
    'slime': build_slime, 'wolf': build_wolf, 'ember_eater': build_ember_eater, 'ember_drake': build_ember_drake, 'slime_king': build_slime_king, 'mairo': build_sea_dragon,
    'bog_matron': build_bog_matron, 'bone_king': build_bone_king, 'frost_queen': build_ice_queen, 'void_shade': build_void_shade,
    'skeleton_soldier': build_skeleton_soldier, 'dark_knight': build_dark_knight, 'necromancer': build_necromancer, 'bandit_chief': build_bandit_chief,
    'sahrem': build_sand_guardian, 'lilune': build_flower_guardian, 'vorth': build_greed_demon, 'terrahn': build_season_god, 'aelith': build_herald,
    'mordhain': build_demon_lord, 'seramis': build_seramis,
}.items():
    register(gid, fn)


# Second pass: regular monsters and bosses that are recoloured or resized builders.
register('bog_slime', variant(build_slime, 1.1, {'jelly': 0x6E7A3A, 'jellyBase': 0x4A5226}))
register('rock_slime', variant(build_slime, 1.0, {'jelly': 0x8E8778, 'jellyBase': 0x5E584E}))
register('frost_wolf', variant(build_wolf, 1.05, {'fur': 0xC9D6E2, 'furDark': 0x8FA4B8, 'furLight': 0xF2F6FA, 'eye': (0x7FD8FF, 0x7FD8FF)}))
register('ember_wolf', variant(build_wolf, 1.05, {'fur': 0x5A3426, 'furDark': 0x2A1A16, 'furLight': 0xC2602A, 'eye': (0xFF8A2A, 0xFF8A2A)}))
register('alpha_wolf', variant(build_wolf, 1.4, {'fur': 0x3A3C44, 'furDark': 0x1E1F24, 'furLight': 0x8A8478, 'eye': (0xFF3A2A, 0xFF3A2A)}))
register('enforcer', variant(build_spear_soldier, 1.0, {'plate': 0x6C7482, 'under': 0x3A3530}))
register('golem', build_golem)
register('crag_titan', variant(build_golem, 1.7, {'stone': 0x6E665C, 'stoneDark': 0x433D36, 'moss': 0x4A5E2A, 'core': (0xFF5A10, 0xFF5A10), 'eye': (0xFF8A2A, 0xFF8A2A)}))
register('cinder_lord', variant(build_ember_eater, 1.35, {'basalt': 0x1E1816, 'skin': 0x7A1E10, 'lava': (0xFFA02A, 0xFFA02A), 'eye': (0xFFF2A0, 0xFFF2A0)}))


# Third pass: new monsters.


def grown_neck(binder, j, c, k, mat, prefix, r=0.055):
    """Neck from the Neck joint up into a head part that build() will grow (non-human heads skip the refine pass,
    which adds this neck for human ones)."""
    t = rig_template()
    pivot, g = V(t['Head'][0]), t['_head']
    top = pivot + (c - pivot) * g  # where the head centre ends up after growing
    binder.add(blob(f'{prefix}_neck', [('capsule', jv(j, 'Neck') + V((0, 0.01, -0.02)), top + V((0, 0.02, -0.02)), r * k)], mat, voxel=0.009, faces=400), ('near', ['Neck', 'Head'], 2))


def build_grey_guard():
    """Grey guard, 1.75 m: a man in a long grey cloak with the hood up, holding a spear."""
    H = 1.75
    j = adult_joints(H)
    k = kscale(H)
    arm = make_armature('GreyGuard', humanoid_bones(j))
    mats = Materials('GreyGuard')
    skin = mats.get('skin', 0xC89A74, 0.8)
    cloak = mats.get('cloak', 0x7C8088, 0.95)
    under = mats.get('under', 0x4A4C52, 0.9)
    leather = mats.get('leather', 0x4A3626, 0.8)
    binder = BossBinder(arm)
    flesh_body(binder, j, under, torso=0.12 * k, arm_r=0.046 * k, leg_r=0.058 * k, hands=leather, feet=leather, prefix='GG')
    c = head_centre(j)
    face(binder, mats, c, k, skin, mats.get('eye', 0x1A1A1A, 0.4), 'GG')
    hood(binder, mats, c, k, cloak, 'GG')
    cape(binder, j, cloak, 'GG', k, length=1.15, width=1.1)
    hips = jv(j, 'Hips')
    binder.add(cone('GG_coat', (0, 0.01, hips.z - 0.4 * k), 0.22 * k, 0.15 * k, 0.46 * k, cloak, seg=14, smooth=False), ('skirt', hips.z, 0.42 * k))
    binder.add(box('GG_belt', jv(j, 'Spine') + V((0, 0, -0.02 * k)), (0.3 * k, 0.24 * k, 0.03 * k), leather, bevel=0.005), ('bone', 'Spine'))
    soldier_spear_shield(binder, mats, j, k, 'GG', spear=True)
    binder.build('GreyGuard')
    return arm, None, humanoid_clips(H, style='thrust', extras=('block',))


def build_hybrid():
    """Hybrid out of control, 1.9 m: a man half turned into a wolf, fur over torn clothes, claws and a tail."""
    H = 1.9
    j = adult_joints(H, width=1.1)
    k = kscale(H)
    arm = make_armature('Hybrid', humanoid_bones(j))
    mats = Materials('Hybrid')
    fur = mats.get('fur', 0x5E5A58, 0.95)
    furDark = mats.get('furDark', 0x34302E, 0.95)
    cloth = mats.get('cloth', 0x5A4A3A, 0.9)
    claw = mats.get('claw', 0xE8E0CC, 0.5)
    eye = glow(mats, 'eye', 0xFFB020, 4.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, fur, torso=0.13 * k, arm_r=0.05 * k, leg_r=0.06 * k, belly=0.0, chest=1.1, hands=furDark, feet=furDark, prefix='HY')
    hips = jv(j, 'Hips')
    # Torn trousers: a ragged band over the hips and thighs.
    binder.add(cone('HY_pants', (0, 0, hips.z - 0.16 * k), 0.17 * k, 0.15 * k, 0.24 * k, cloth, seg=10, smooth=False), ('skirt', hips.z, 0.2 * k))
    # Wolf head: skull, snout, jaw, ears, glowing eyes.
    c = head_centre(j)
    c = jv(j, 'Head') + V((0, -0.01, 0.105 * k))  # low, so the grown chin rests on the neck
    grown_neck(binder, j, c, k, fur, 'HY', 0.085)
    binder.add(blob('HY_skull', [('ellipsoid', c, (0.1 * k, 0.11 * k, 0.1 * k)), ('capsule', c + V((0, -0.06 * k, -0.02 * k)), c + V((0, -0.19 * k, -0.04 * k)), 0.045 * k)], fur, faces=1000), ('bone', 'Head'))
    binder.add(ellipsoid('HY_nose', c + V((0, -0.205 * k, -0.03 * k)), (0.022 * k, 0.018 * k, 0.016 * k), mats.get('nose', 0x151515, 0.4), seg=10, rings=6), ('bone', 'Head'))
    binder.add(blob('HY_jaw', [('capsule', c + V((0, -0.07 * k, -0.08 * k)), c + V((0, -0.17 * k, -0.08 * k)), 0.03 * k)], furDark, faces=300), ('bone', 'Head'))
    binder.add(blob('HY_mane', [('ellipsoid', c + V((0, 0.05 * k, -0.08 * k)), (0.14 * k, 0.1 * k, 0.12 * k)), ('ellipsoid', jv(j, 'Spine2') + V((0, 0.06 * k, 0.06 * k)), (0.18 * k, 0.1 * k, 0.1 * k))], furDark, faces=700), ('near', ['Spine2', 'Neck', 'Head'], 3))

    for s_ in (1, -1):
        binder.add(cone(f'HY_ear{s_}', c + V((0.06 * s_ * k, 0.01 * k, 0.09 * k)), 0.03 * k, 0.003, 0.08 * k, furDark, seg=6, rot=(0, -20 * s_, 0)), ('bone', 'Head'))
        binder.add(ellipsoid(f'HY_eye{s_}', c + V((0.038 * s_ * k, -0.09 * k, 0.02 * k)), (0.014 * k, 0.008 * k, 0.01 * k), eye, seg=8, rings=6), ('bone', 'Head'))
        binder.add(cone(f'HY_fang{s_}', c + V((0.02 * s_ * k, -0.16 * k, -0.06 * k)), 0.007 * k, 0.001, 0.025 * k, claw, seg=5, rot=(180, 0, 0)), ('bone', 'Head'))

    for side, s_ in (('Left', 1), ('Right', -1)):
        hd = jv(j, f'{side}Hand')
        out = (hd - jv(j, f'{side}ForeArm')).normalized()

        for i in (-1, 0, 1):
            tip = hd + out * 0.12 * k + V((0, 0.025 * i * k, 0))
            binder.add(rod(f'HY_claw{side}{i}', hd + out * 0.05 * k + V((0, 0.025 * i * k, 0)), tip, 0.008 * k, claw, 6, r2=0.002), ('bone', f'{side}Hand'))

    # Tail, rigid on the hips.
    binder.add(blob('HY_tail', [('capsule', hips + V((0, 0.1 * k, 0.02 * k)), hips + V((0, 0.3 * k, -0.14 * k)), 0.05 * k), ('capsule', hips + V((0, 0.3 * k, -0.14 * k)), hips + V((0, 0.42 * k, -0.34 * k)), 0.035 * k)], fur, faces=500), ('bone', 'Hips'))
    binder.build('Hybrid')
    return arm, None, humanoid_clips(H, style='claw', heavy=1.1, extras=('roar', 'enrage'))


def hair_cap(binder, c, k, mat, prefix, back=0.0, low=0.03):
    """Hair as a shell over the skull, open at the face; `back` lengthens it down the nape."""
    binder.add(shell(f'{prefix}_hair', c + V((0, 0.012 * k, 0.012 * k)), (0.104 * k, 0.116 * k, 0.13 * k), mat,
                     lambda x, y, z: (z > c.z + low * k) or (y > c.y + 0.02 * k and z > c.z - (0.06 + back) * k), thickness=0.014), ('bone', 'Head'))


def build_mordhain():
    """Mordhain, the demon king: an old king in a dark robe, long white beard, iron crown, a sceptre with a dark orb.
    Soft-spoken, so no armour or spikes: power shows in size, the crown and the orb."""
    H = 2.6
    j = adult_joints(H)
    k = kscale(H)
    arm = make_armature('Mordhain', humanoid_bones(j))
    mats = Materials('Mordhain')
    skin = mats.get('skin', 0xC9B8A8, 0.85)
    robe_m = mats.get('robe', 0x1C1822, 0.9)
    mantle = mats.get('mantle', 0x2E1A34, 0.85)
    fur = mats.get('fur', 0x8A8490, 0.95)
    white = mats.get('beard', 0xE8E4DC, 0.9)
    iron = mats.get('iron', 0x3A3640, 0.4, 0.8)
    orb = glow(mats, 'orb', 0x8A3AFF, 6.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, robe_m, torso=0.115 * k, arm_r=0.046 * k, leg_r=0.055 * k, hands=skin, feet=robe_m, legs=False, prefix='MH')
    robe(binder, j, robe_m, 'MH', bottom=0.3, waist=0.15, k=k)
    cape(binder, j, mantle, 'MH', k, length=1.1, width=1.25)
    binder.add(torus('MH_collar', jv(j, 'Spine2') + V((0, 0.0, 0.08 * k)), 0.13 * k, 0.04 * k, fur, seg=20, ring=8), ('near', ['Spine2', 'Neck'], 2))
    c = head_centre(j)
    face(binder, mats, c, k, skin, mats.get('eye', 0x6A3AAA, 0.4), 'MH')
    hair_cap(binder, c, k, white, 'MH', back=0.06)
    binder.add(blob('MH_beard', [('ellipsoid', c + V((0, -0.07 * k, -0.11 * k)), (0.07 * k, 0.05 * k, 0.08 * k)), ('ellipsoid', c + V((0, -0.06 * k, -0.2 * k)), (0.045 * k, 0.04 * k, 0.07 * k))], white, faces=500), ('bone', 'Head'))
    binder.add(cone('MH_crown', c + V((0, 0.005 * k, 0.1 * k)), 0.085 * k, 0.095 * k, 0.05 * k, iron, seg=14, smooth=False), ('bone', 'Head'))

    for i in range(7):
        a = i / 7 * math.tau
        binder.add(cone(f'MH_crownSpike{i}', c + V((math.sin(a) * 0.09 * k, math.cos(a) * 0.09 * k, 0.15 * k)), 0.012 * k, 0.002, 0.05 * k, iron, seg=4, smooth=False), ('bone', 'Head'))

    binder.add(ellipsoid('MH_crownGem', c + V((0, -0.095 * k, 0.12 * k)), (0.012 * k, 0.008 * k, 0.012 * k), orb, seg=8, rings=6), ('bone', 'Head'))
    hand = jv(j, 'RightHand') + V((-0.04 * k, 0, 0))
    binder.add(rod('MH_sceptre', hand + V((0, 0.35 * k, 0)), hand + V((0, -0.3 * k, 0)), 0.014 * k, iron, 8), ('bone', 'RightHand'))
    binder.add(ellipsoid('MH_orb', hand + V((0, -0.35 * k, 0)), (0.045 * k, 0.045 * k, 0.045 * k), orb, seg=14, rings=10), ('bone', 'RightHand'))
    binder.build('Mordhain')
    return arm, None, humanoid_clips(H, style='cast', heavy=1.4, extras=('summon', 'enrage', 'roar'))


def build_aelith():
    """Aelith, the wind messenger: a frail, pale figure in thin layered robes, long silver hair, wind ribbons
    a pale blue shawl trailing like wind and a feather quill. No weapon: attacks are gusts (cast)."""
    H = 2.0
    j = adult_joints(H)
    k = kscale(H)
    arm = make_armature('Aelith', humanoid_bones(j))
    mats = Materials('Aelith')
    skin = mats.get('skin', 0xEDE2DA, 0.85)
    robe_m = mats.get('robe', 0xDDE8EE, 0.85)
    sash = mats.get('sash', 0x7FB8C8, 0.8)
    hair = mats.get('hair', 0xD8DCE6, 0.8)
    binder = BossBinder(arm)
    flesh_body(binder, j, robe_m, torso=0.095 * k, arm_r=0.036 * k, leg_r=0.045 * k, hands=skin, feet=robe_m, legs=False, prefix='AL')
    robe(binder, j, robe_m, 'AL', bottom=0.26, waist=0.12, k=k)
    binder.add(box('AL_sash', jv(j, 'Spine') + V((0, 0, 0.01 * k)), (0.24 * k, 0.19 * k, 0.04 * k), sash, bevel=0.01), ('bone', 'Spine'))
    c = head_centre(j)
    face(binder, mats, c, k, skin, mats.get('eye', 0x5AB0D0, 0.3), 'AL')
    hair_cap(binder, c, k, hair, 'AL', back=0.12)
    binder.add(blob('AL_hairTail', [('capsule', c + V((0, 0.09 * k, -0.05 * k)), c + V((0, 0.13 * k, -0.32 * k)), 0.05 * k)], hair, faces=400), ('bone', 'Head'))
    s2 = jv(j, 'Spine2')

    # A light shawl that trails like wind behind the shoulders.
    cape(binder, j, sash, 'AL', k, length=1.0, width=1.0)

    hand = jv(j, 'RightHand') + V((-0.035 * k, 0, 0))
    binder.add(cone('AL_quill', hand + V((0, -0.06 * k, 0)), 0.018 * k, 0.002, 0.2 * k, mats.get('feather', 0xF6F6F0, 0.7), seg=6, rot=(90, 0, 0)), ('bone', 'RightHand'))
    binder.build('Aelith')
    return arm, None, humanoid_clips(H, style='cast', heavy=1.0, extras=('summon',))


def build_bat():
    """Cave bat, a small flier hovering at chest height: round furry body, big ears, leathery wings, red eyes."""
    hz = 0.9  # hover height of the body
    bones = [
        ('Root', (0, 0, 0), (0, 0, 0.1), None),
        ('Body', (0, 0.06, hz), (0, -0.08, hz + 0.02), 'Root'),
        ('Head', (0, -0.08, hz + 0.02), (0, -0.18, hz + 0.05), 'Body'),
    ]

    for side, sg in (('Left', 1), ('Right', -1)):
        bones += [
            (f'{side}WingUpper', (0.05 * sg, -0.02, hz + 0.03), (0.26 * sg, 0.0, hz + 0.08), 'Body'),
            (f'{side}WingLower', (0.26 * sg, 0.0, hz + 0.08), (0.52 * sg, 0.04, hz + 0.02), f'{side}WingUpper'),
        ]

    arm = make_armature('Bat', bones)
    mats = Materials('Bat')
    fur = mats.get('fur', 0x4A3A44, 0.95)
    skin = mats.get('wing', 0x2E2228, 0.8)
    inner = mats.get('earInner', 0x9A5A6A, 0.8)
    eye = glow(mats, 'eye', 0xFF3030, 4.0)
    tooth = mats.get('tooth', 0xF1EBD6, 0.5)
    binder = Binder(arm)
    binder.add(blob('Bat_body', [('ellipsoid', (0, 0.02, hz - 0.01), (0.1, 0.11, 0.1)), ('ellipsoid', (0, -0.11, hz + 0.04), (0.08, 0.075, 0.07))], fur, faces=900), ('near', ['Body', 'Head'], 2))

    for sg in (1, -1):
        binder.add(cone(f'Bat_ear{sg}', (0.045 * sg, -0.1, hz + 0.12), 0.035, 0.004, 0.11, fur, seg=6, rot=(-10, 18 * sg, 0)), ('bone', 'Head'))
        binder.add(cone(f'Bat_earIn{sg}', (0.045 * sg, -0.113, hz + 0.115), 0.022, 0.003, 0.08, inner, seg=6, rot=(-10, 18 * sg, 0)), ('bone', 'Head'))
        binder.add(ellipsoid(f'Bat_eye{sg}', (0.032 * sg, -0.172, hz + 0.06), (0.016, 0.01, 0.016), eye, seg=10, rings=6), ('bone', 'Head'))
        binder.add(cone(f'Bat_fang{sg}', (0.016 * sg, -0.18, hz + 0.015), 0.007, 0.001, 0.022, tooth, seg=5, rot=(180, 0, 0)), ('bone', 'Head'))
        # Wing: an upper panel from the body to the wrist and a lower one out to the fingertips, scalloped edge.
        x = lambda v: v * sg  # noqa: E731
        binder.add(membrane(f'Bat_wingUp{sg}', [(x(0.05), -0.02, hz + 0.03), (x(0.26), 0.0, hz + 0.08), (x(0.27), 0.08, hz - 0.02), (x(0.14), 0.1, hz - 0.06), (x(0.05), 0.07, hz - 0.03)], skin), ('bone', f'{"Left" if sg > 0 else "Right"}WingUpper'))
        binder.add(membrane(f'Bat_wingLo{sg}', [(x(0.26), 0.0, hz + 0.08), (x(0.52), 0.04, hz + 0.02), (x(0.46), 0.1, hz - 0.03), (x(0.37), 0.1, hz - 0.01), (x(0.27), 0.08, hz - 0.02)], skin), ('bone', f'{"Left" if sg > 0 else "Right"}WingLower'))
        binder.add(rod(f'Bat_arm{sg}', (x(0.05), -0.02, hz + 0.03), (x(0.26), 0.0, hz + 0.08), 0.012, skin, 6), ('bone', f'{"Left" if sg > 0 else "Right"}WingUpper'))
        binder.add(rod(f'Bat_finger{sg}', (x(0.26), 0.0, hz + 0.08), (x(0.52), 0.04, hz + 0.02), 0.009, skin, 6, r2=0.003), ('bone', f'{"Left" if sg > 0 else "Right"}WingLower'))

    binder.build('Bat')

    def flap(up, lean=0.0, bob=0.0, head=0.0):
        # up: +1 wings raised, -1 wings down. Left wing rises with a negative Y turn; mirror() does the right one.
        pose = {'LeftWingUpper': (0, -45 * up, 0), 'LeftWingLower': (0, -25 * up, 0)}
        pose.update(mirror(pose))
        pose.update({'Body': (lean, 0, 0), 'Head': (head, 0, 0), 'loc:Root': (0, 0, bob)})
        return pose

    def cycle_keys(period, lean, amp_bob, steps=4):
        keys = []

        for i in range(steps + 1):
            t = i / steps
            up = math.cos(t * math.tau)
            keys.append((t * period, flap(up, lean, -amp_bob * up, -lean * 0.5)))

        return keys

    down = {'loc:Root': (0, 0, -hz + 0.08), 'Body': (-70, 0, 0), 'LeftWingUpper': (0, 60, 0), 'RightWingUpper': (0, -60, 0), 'LeftWingLower': (0, 50, 0), 'RightWingLower': (0, -50, 0)}
    clips = [
        ('idle', 0.5, True, cycle_keys(0.5, 0, 0.04)),
        ('walk', 0.4, True, cycle_keys(0.4, 18, 0.03)),
        ('run', 0.3, True, cycle_keys(0.3, 32, 0.03)),
        ('attack', 0.8, False, [(0, flap(1)), (0.25, flap(1, -15, 0.12, -20)), (0.42, {**flap(-1, 40, -0.2, 25), 'loc:Root': (0, -0.45, -0.25)}), (0.55, {**flap(-0.5, 35, -0.2, 20), 'loc:Root': (0, -0.4, -0.22)}), (0.8, flap(1))]),
        ('cast', 0.9, False, [(0, flap(1)), (0.3, flap(1, -25, 0.1, -35)), (0.45, flap(-1, -25, 0.12, -40)), (0.6, flap(1, -25, 0.1, -35)), (0.9, flap(1))]),
        ('hit', 0.45, False, [(0, flap(0)), (0.1, {**flap(1, -30, 0.05, -20), 'loc:Root': (0, 0.15, 0.05)}), (0.45, flap(0))]),
        ('death', 1.0, False, [(0, flap(0)), (0.2, {**flap(1, -30, 0.05, -20), 'loc:Root': (0, 0.1, 0.06)}), (0.6, {**down, 'loc:Root': (0, 0.05, -hz * 0.6)}), (1.0, down)]),
        ('spawn', 1.0, False, [(0, down), (0.5, flap(-1, 10, -0.3)), (0.75, flap(1)), (1.0, flap(0))]),
    ]
    return arm, {}, clips


# ---- Guardians ------------------------------------------------------------------------------------------------------

def build_veyra():
    """Veyra: a giant serpent made of ancient stone pillars, wrapped in root scales, lying in an S along the ground
    with its head resting on the earth. Gold eyes. About 9 m long, the body about 1 m thick."""
    n = 10
    pts = []

    for i in range(n + 1):
        t = i / n
        pts.append(V((2.0 * math.sin(t * 2.2 * math.pi) * (0.45 + 0.55 * (1 - t)), 4.6 - 8.4 * t, 0.5 + 0.1 * t)))

    # Rooted near the head: the body chain runs back to the tail (Seg*), the neck chain forward (Front*), so a
    # tail slam moves only the tail and a strike raises only the front.
    hub = n - 3
    names = [f'Seg{i}' for i in range(hub)]  # hub -> tail
    front = [f'Front{i}' for i in range(n - hub)]  # hub -> head end
    bones = [('Root', (0, 0, 0), (0, 0, 0.3), None)]

    for i, nm in enumerate(names):
        bones.append((nm, tuple(pts[hub - i]), tuple(pts[hub - i - 1]), 'Root' if i == 0 else names[i - 1]))

    for i, nm in enumerate(front):
        bones.append((nm, tuple(pts[hub + i]), tuple(pts[hub + i + 1]), 'Root' if i == 0 else front[i - 1]))

    hd0 = pts[-1]
    fwd = (pts[-1] - pts[-2]).normalized()
    bones += [('Neck', tuple(hd0), tuple(hd0 + fwd * 0.5 + V((0, 0, -0.05))), front[-1]),
              ('Head', tuple(hd0 + fwd * 0.5 + V((0, 0, -0.05))), tuple(hd0 + fwd * 1.5 + V((0, 0, -0.1))), 'Neck'),
              ('Jaw', tuple(hd0 + fwd * 0.6 + V((0, 0, -0.25))), tuple(hd0 + fwd * 1.4 + V((0, 0, -0.32))), 'Head')]
    seg_bone = {i: (names[hub - 1 - i] if i < hub else front[i - hub]) for i in range(n)}  # segment pts[i]..pts[i+1]
    arm = make_armature('Veyra', bones)
    mats = Materials('Veyra')
    stone = mats.get('stone', 0x8C867A, 0.85)
    stoneDark = mats.get('stoneDark', 0x5C564E, 0.9)
    moss = mats.get('moss', 0x5E7F34, 0.95)
    root = mats.get('root', 0x5A4030, 0.9)
    eye = glow(mats, 'eye', 0xFFC83A, 6.0)
    binder = BossBinder(arm)

    for i in range(n):
        nm = seg_bone[i]
        a, b = pts[i], pts[i + 1]
        r = 0.22 + 0.32 * math.sin(math.pi * min(1.0, (i + 1.5) / (n + 1)))  # thin tail, thick middle, neck tapers less
        r = max(r, 0.3) if i > n - 3 else r
        d = (b - a).normalized()
        # A hexagonal pillar per segment, overlapping the next one so the body reads continuous.
        binder.add(rod(f'VY_pillar{i}', a - d * 0.12, b + d * 0.12, r, stone if i % 2 else stoneDark, 6, smooth=False), ('bone', nm))
        # Broken pillar stubs standing up along the back, like ruins.
        side = V((-d.y, d.x, 0))

        for k_, off in enumerate((-0.35, 0.35)):
            if (i + k_) % 2 == 0:
                c0 = a.lerp(b, 0.5 + off * 0.5) + side * (0.25 * r * (1 if k_ else -1)) + V((0, 0, r * 0.7))
                binder.add(rod(f'VY_stub{i}{k_}', c0, c0 + V((0, 0, 0.35 + 0.25 * ((i * 7 + k_) % 3) / 2)), r * 0.28, stoneDark, 6, smooth=False), ('bone', nm))

        # Root scales: two roots wrapping each segment, and moss on top.
        for k_ in (0, 1):
            ang = (i * 1.3 + k_ * math.pi)
            o = side * math.cos(ang) * r * 1.02 + V((0, 0, math.sin(ang) * r * 1.02))
            binder.add(rod(f'VY_root{i}{k_}', a + o - side * 0.15, b + o * 0.8 + side * 0.15, 0.045 + 0.02 * r, root, 6), ('bone', nm))

        binder.add(ellipsoid(f'VY_moss{i}', a.lerp(b, 0.4) + V((0, 0, r * 0.92)), (r * 0.7, r * 0.8, r * 0.18), moss, seg=10, rings=6), ('bone', nm))

    h0 = V(bones[-2][1])
    h1 = V(bones[-2][2])
    hc = h0.lerp(h1, 0.4)
    binder.add(rock('VY_skull', hc + V((0, 0, 0.1)), (0.55, 0.65, 0.35), stone, 901, (0, 0, math.degrees(math.atan2(fwd.x, -fwd.y)))), ('bone', 'Head'))
    binder.add(rock('VY_snout', h0.lerp(h1, 0.85) + V((0, 0, 0.05)), (0.35, 0.4, 0.22), stoneDark, 902), ('bone', 'Head'))
    j0, j1 = V(bones[-1][1]), V(bones[-1][2])
    binder.add(rock('VY_jaw', j0.lerp(j1, 0.5), (0.4, 0.55, 0.14), stoneDark, 903), ('bone', 'Jaw'))
    side = V((-fwd.y, fwd.x, 0))

    for sg in (1, -1):
        binder.add(ellipsoid(f'VY_eye{sg}', hc + side * 0.42 * sg + fwd * 0.3 + V((0, 0, 0.22)), (0.07, 0.07, 0.05), eye, seg=10, rings=6), ('bone', 'Head'))
        binder.add(rod(f'VY_horn{sg}', hc + side * 0.3 * sg + V((0, 0, 0.35)), hc + side * 0.55 * sg - fwd * 0.6 + V((0, 0, 0.75)), 0.08, root, 6, r2=0.02), ('bone', 'Head'))

    binder.build('Veyra')

    def slither(amp, lift=0.0):
        def pose(phase):
            a = 2 * math.pi * phase
            out = {nm: (0, 0, amp * math.sin(a - 0.8 * i) * (0.5 + 0.15 * i)) for i, nm in enumerate(names)}
            out.update({nm: (-lift * 0.3, 0, -amp * 0.6 * math.sin(a + 0.8 * i)) for i, nm in enumerate(front)})
            out['Neck'] = (-lift * 0.4, 0, 0)
            out['Head'] = (lift * 0.6, 0, 0)
            return out
        return pose

    tail = names[-3:]
    rear = {front[0]: (-14, 0, 0), front[1]: (-22, 0, 0), front[2]: (-20, 0, 0), 'Neck': (-8, 0, 0), 'Head': (35, 0, 0)}
    strike = {front[0]: (-6, 0, 0), front[1]: (-4, 0, 0), front[2]: (10, 0, 0), 'Neck': (14, 0, 0), 'Head': (-8, 0, 0), 'Jaw': (35, 0, 0)}
    buried = {'loc:Root': (0, 0, -1.3)}
    wiggle = lambda ph: {'Head': (2 * math.sin(2 * math.pi * ph), 0, 0), 'Jaw': (2 + 2 * math.sin(2 * math.pi * ph), 0, 0), **{nm: (0, 0, 1.5 * math.sin(2 * math.pi * ph - i * 0.5)) for i, nm in enumerate(names)}}  # noqa: E731
    clips = [
        ('idle', 4.0, True, cycle(4.0, 8, wiggle)),
        ('walk', 2.4, True, cycle(2.4, 8, slither(5, 6))),
        ('run', 1.4, True, cycle(1.4, 8, slither(8, 12))),
        ('attack', 1.6, False, [(0, {}), (0.6, add_pose(rear, {'Jaw': (20, 0, 0)})), (0.8, strike), (1.0, add_pose(strike, {'Jaw': (5, 0, 0)})), (1.6, {})]),
        # Tail end rises (a bone pointing back pitches its tip up with +X) and crashes down.
        ('tailSlam', 1.8, False, [(0, {}), (0.7, {tail[0]: (15, 0, 10), tail[1]: (20, 0, 10), tail[2]: (25, 0, 5)}), (0.95, {tail[0]: (-4, 0, -6), tail[1]: (-6, 0, -8), tail[2]: (-8, 0, -4)}), (1.8, {})]),
        ('cast', 2.0, False, [(0, {}), (0.6, add_pose(rear, {'Jaw': (10, 0, 0)})), (0.9, add_pose(rear, {'Head': (-15, 0, 0), 'Jaw': (40, 0, 0)})), (1.5, add_pose(rear, {'Head': (-15, 0, 0), 'Jaw': (40, 0, 0)})), (2.0, {})]),
        ('roar', 2.4, False, [(0, {})] + [(0.6 + 0.3 * i, add_pose(rear, {'Head': (-20, 0, 5 if i % 2 else -5), 'Jaw': (45, 0, 0)})) for i in range(5)] + [(2.4, {})]),
        ('hit', 0.6, False, [(0, {}), (0.15, {front[-1]: (0, 0, 10), 'Neck': (-10, 0, 12), 'Jaw': (20, 0, 0)}), (0.6, {})]),
        ('spawn', 2.6, False, [(0, add_pose(buried, rear)), (1.6, add_pose(rear, {'loc:Root': (0, 0, -0.2)})), (2.0, add_pose(rear, {'Jaw': (40, 0, 0)})), (2.6, {})]),
        ('death', 2.6, False, [(0, {}), (0.5, add_pose(rear, {'Jaw': (30, 0, 0)})), (1.6, {'Neck': (20, 0, 10), 'Head': (8, 0, 0), 'Jaw': (25, 0, 0), **{nm: (0, 6, 0) for nm in names}}),
                               (2.6, {'Neck': (25, 0, 15), 'Head': (10, 0, 0), 'Jaw': (15, 0, 0), 'loc:Root': (0, 0, -0.35), **{nm: (0, 10, 0) for nm in names + front}})]),
    ]
    return arm, {}, clips


def build_ordun():
    """Ordun: a house-sized boulder carved as a seated figure, wrists chained to the ground, gold eyes.
    About 4 m tall seated. It does not stand: moving is a heavy shuffle, attacks are arm sweeps and fist slams."""
    sc = 1.0
    bones = [('Root', (0, 0, 0), (0, 0, 0.4), None),
             ('Body', (0, 0.1, 1.5), (0, 0.0, 2.8), 'Root'),
             ('Head', (0, -0.1, 2.8), (0, -0.15, 3.8), 'Body')]

    for side, sg in (('Left', 1), ('Right', -1)):
        bones += [(f'{side}Arm', (0.95 * sg, 0.0, 2.55), (1.25 * sg, -0.5, 1.6), 'Body'),
                  (f'{side}ForeArm', (1.25 * sg, -0.5, 1.6), (0.9 * sg, -1.35, 1.25), f'{side}Arm')]

    arm = make_armature('Ordun', bones)
    mats = Materials('Ordun')
    stone = mats.get('stone', 0x8A8174, 0.85)
    stoneDark = mats.get('stoneDark', 0x5E564C, 0.9)
    moss = mats.get('moss', 0x58783A, 0.95)
    iron = mats.get('iron', 0x3A3A3E, 0.5, 0.7)
    eye = glow(mats, 'eye', 0xFFC83A, 6.0)
    carve = mats.get('carve', 0x4A443C, 0.95)
    binder = BossBinder(arm)
    # Seated base: crossed legs and seat, one big boulder that never moves.
    binder.add(rock('OD_seat', V((0, 0.05, 0.6)), (1.55, 1.3, 0.65), stoneDark, 1101), ('bone', 'Root'))

    for sg in (1, -1):
        binder.add(rock(f'OD_knee{sg}', V((0.8 * sg, -0.75, 0.75)), (0.6, 0.55, 0.45), stone, 1102 + sg), ('bone', 'Root'))

    binder.add(rock('OD_torso', V((0, 0.05, 1.95)), (1.05, 0.85, 0.85), stone, 1110), ('bone', 'Body'))
    binder.add(rock('OD_chest', V((0, -0.1, 2.45)), (1.0, 0.75, 0.5), stone, 1111), ('bone', 'Body'))
    binder.add(ellipsoid('OD_moss', V((0, 0.05, 2.85)), (0.9, 0.6, 0.15), moss, seg=12, rings=6), ('bone', 'Body'))
    # Carved lines across the chest (old runes).
    for i in range(3):
        binder.add(box(f'OD_rune{i}', V(((i - 1) * 0.3, -0.83, 2.3 + 0.08 * (i % 2))), (0.06, 0.05, 0.4), carve, bevel=0.01), ('bone', 'Body'))

    binder.add(rock('OD_head', V((0, -0.15, 3.25)), (0.55, 0.55, 0.5), stone, 1120), ('bone', 'Head'))
    binder.add(rock('OD_brow', V((0, -0.55, 3.38)), (0.45, 0.18, 0.12), stoneDark, 1121), ('bone', 'Head'))

    for sg in (1, -1):
        binder.add(ellipsoid(f'OD_eye{sg}', V((0.2 * sg, -0.66, 3.25)), (0.08, 0.04, 0.05), eye, seg=10, rings=6), ('bone', 'Head'))
        side = 'Left' if sg > 0 else 'Right'
        binder.add(rock(f'OD_shoulder{sg}', V((1.0 * sg, 0.0, 2.6)), (0.45, 0.45, 0.4), stone, 1130 + sg), ('bone', f'{side}Arm'))
        binder.add(rock(f'OD_upper{sg}', V((1.15 * sg, -0.25, 2.05)), (0.35, 0.35, 0.55), stoneDark, 1132 + sg, (25, 0, 0)), ('bone', f'{side}Arm'))
        binder.add(rock(f'OD_fore{sg}', V((1.08 * sg, -0.95, 1.42)), (0.33, 0.5, 0.3), stone, 1134 + sg, (60, 0, 0)), ('bone', f'{side}ForeArm'))
        binder.add(rock(f'OD_fist{sg}', V((0.9 * sg, -1.4, 1.22)), (0.38, 0.38, 0.33), stoneDark, 1136 + sg), ('bone', f'{side}ForeArm'))
        # Iron cuff and a chain of links from the wrist down to a ring in the ground.
        wrist = V((0.95 * sg, -1.2, 1.3))
        binder.add(torus(f'OD_cuff{sg}', wrist, 0.36, 0.07, iron, seg=16, ring=6, rot=(60, 0, 0)), ('bone', f'{side}ForeArm'))
        anchor = V((1.6 * sg, -1.9, 0.05))
        binder.add(torus(f'OD_anchor{sg}', anchor, 0.22, 0.06, iron, seg=14, ring=6), ('bone', 'Root'))

        for k_ in range(6):
            t = (k_ + 0.5) / 6
            pnt = wrist.lerp(anchor, t) + V((0, 0, -0.25 * math.sin(math.pi * t)))
            binder.add(torus(f'OD_link{sg}{k_}', pnt, 0.11, 0.035, iron, seg=10, ring=5, rot=(90 if k_ % 2 else 0, 0, 0)), ('bone', f'{side}ForeArm') if t < 0.5 else ('bone', 'Root'))

    binder.build('Ordun')
    breath = lambda ph: {'Body': (1.5 * math.sin(2 * math.pi * ph), 0, 0), 'Head': (-1 * math.sin(2 * math.pi * ph), 0, 0)}  # noqa: E731

    def shuffle(ph):
        a = 2 * math.pi * ph
        return {'Body': (6 + 3 * math.sin(a), 4 * math.sin(a), 0), 'LeftArm': (10 * math.sin(a), 0, 0), 'RightArm': (-10 * math.sin(a), 0, 0), 'loc:Root': (0, -0.05 * math.sin(a) ** 2, 0.04 * abs(math.sin(a)))}

    raise_r = {'Body': (-6, 0, -10), 'RightArm': (-60, 0, 30), 'RightForeArm': (-30, 0, 0)}
    sweep_r = {'Body': (8, 0, 15), 'RightArm': (10, 0, -50), 'RightForeArm': (-10, 0, 0)}
    both_up = {'Body': (-10, 0, 0), 'Head': (-10, 0, 0), 'LeftArm': (-80, 0, 0), 'RightArm': (-80, 0, 0), 'LeftForeArm': (-30, 0, 0), 'RightForeArm': (-30, 0, 0)}
    both_down = {'Body': (18, 0, 0), 'Head': (8, 0, 0), 'LeftArm': (25, 0, 0), 'RightArm': (25, 0, 0), 'LeftForeArm': (15, 0, 0), 'RightForeArm': (15, 0, 0)}
    asleep = {'Body': (14, 0, 0), 'Head': (25, 0, 0)}
    clips = [
        ('idle', 4.0, True, cycle(4.0, 8, breath)),
        ('walk', 2.4, True, cycle(2.4, 8, shuffle)),
        ('run', 1.8, True, cycle(1.8, 8, shuffle)),
        ('attack', 1.8, False, [(0, {}), (0.8, raise_r), (1.05, sweep_r), (1.8, {})]),
        ('slam', 2.2, False, [(0, {}), (0.9, both_up), (1.15, both_down), (1.4, add_pose(both_down, {'loc:Root': (0, 0, -0.05)})), (2.2, {})]),
        ('cast', 2.2, False, [(0, {}), (0.7, {'Body': (-4, 0, 0), 'Head': (-15, 0, 0)}), (1.5, {'Body': (6, 0, 0), 'Head': (12, 0, 0)}), (2.2, {})]),
        ('roar', 2.6, False, [(0, {}), (0.8, both_up)] + [(1.0 + 0.25 * i, add_pose(both_up, {'Head': (-15, 0, 6 if i % 2 else -6)})) for i in range(4)] + [(2.6, {})]),
        ('charge', 1.6, True, cycle(1.6, 8, lambda ph: add_pose(shuffle(ph), {'Body': (12, 0, 0)}))),
        ('hit', 0.7, False, [(0, {}), (0.15, {'Body': (-8, 0, 6), 'Head': (-10, 0, 8)}), (0.7, {})]),
        ('spawn', 3.0, False, [(0, asleep), (1.8, asleep), (2.4, {'Body': (-4, 0, 0), 'Head': (-12, 0, 0)}), (3.0, {})]),
        ('death', 3.0, False, [(0, {}), (0.6, {'Body': (-6, 0, 0), 'Head': (-15, 0, 0)}), (2.0, add_pose(asleep, {'LeftArm': (15, 0, 0), 'RightArm': (15, 0, 0)})), (3.0, add_pose(asleep, {'Body': (22, 0, 0), 'Head': (35, 0, 0), 'LeftArm': (20, 0, 0), 'RightArm': (20, 0, 0)}))]),
    ]
    return arm, {}, clips


def build_kalrath():
    """Kalrath: an ember-red dragon-man, chained to the first flame by a Church seal chain around his neck.
    Humanoid on the character rig (shared clips): horned dragon skull, folded wings, heavy tail, glowing seams."""
    H = 2.8
    j = adult_joints(H, width=1.15)
    k = kscale(H)
    arm = make_armature('Kalrath', humanoid_bones(j))
    mats = Materials('Kalrath')
    scale_m = mats.get('scales', 0x8A2A1A, 0.6)
    dark = mats.get('scalesDark', 0x4A1410, 0.65)
    belly = mats.get('belly', 0xD08A4A, 0.7)
    horn = mats.get('horn', 0x2A1E1A, 0.5)
    ember = glow(mats, 'ember', 0xFF7A1A, 6.0)
    seal = mats.get('seal', 0xC8B070, 0.35, 0.85)
    wing = mats.get('wing', 0x5A1A14, 0.8)
    binder = BossBinder(arm)
    flesh_body(binder, j, scale_m, torso=0.13 * k, arm_r=0.05 * k, leg_r=0.065 * k, chest=1.15, hands=dark, feet=dark, prefix='KR')
    binder.add(ellipsoid('KR_belly', jv(j, 'Spine1') + V((0, -0.1 * k, 0)), (0.11 * k, 0.05 * k, 0.17 * k), belly, seg=14, rings=10), ('near', ['Spine', 'Spine1', 'Spine2'], 3))
    c = head_centre(j)
    # Dragon skull (not named *_head, so no chibi face is painted on it).
    c = jv(j, 'Head') + V((0, -0.01, 0.105 * k))  # low, so the grown chin rests on the neck
    grown_neck(binder, j, c, k, scale_m, 'KR', 0.08)
    binder.add(blob('KR_skull', [('ellipsoid', c, (0.095 * k, 0.11 * k, 0.1 * k)), ('capsule', c + V((0, -0.06 * k, -0.02 * k)), c + V((0, -0.2 * k, -0.05 * k)), 0.055 * k)], scale_m, faces=1000), ('bone', 'Head'))
    binder.add(blob('KR_jaw', [('capsule', c + V((0, -0.06 * k, -0.08 * k)), c + V((0, -0.18 * k, -0.09 * k)), 0.035 * k)], dark, faces=300), ('bone', 'Head'))

    for sg in (1, -1):
        binder.add(cone(f'KR_horn{sg}', c + V((0.06 * sg * k, 0.05 * k, 0.08 * k)), 0.025 * k, 0.003, 0.2 * k, horn, seg=8, rot=(-60, 25 * sg, 0)), ('bone', 'Head'))
        binder.add(ellipsoid(f'KR_eye{sg}', c + V((0.045 * sg * k, -0.095 * k, 0.03 * k)), (0.016 * k, 0.009 * k, 0.011 * k), ember, seg=8, rings=6), ('bone', 'Head'))
        # Folded wings on the back.
        s2 = jv(j, 'Spine2')
        top = s2 + V((0.32 * sg * k, 0.2 * k, 0.28 * k))
        binder.add(rod(f'KR_wingBone{sg}', s2 + V((0.08 * sg * k, 0.1 * k, 0.05 * k)), top, 0.02 * k, dark, 6), ('near', ['Spine2'], 1))
        binder.add(membrane(f'KR_wing{sg}', [s2 + V((0.08 * sg * k, 0.1 * k, 0.05 * k)), top, s2 + V((0.38 * sg * k, 0.24 * k, -0.25 * k)), s2 + V((0.2 * sg * k, 0.18 * k, -0.4 * k)), s2 + V((0.06 * sg * k, 0.12 * k, -0.2 * k))], wing), ('near', ['Spine2'], 1))

    # Glowing seams down the chest and arms.
    for i in range(4):
        binder.add(box(f'KR_seam{i}', jv(j, 'Spine2') + V(((i - 1.5) * 0.045 * k, -0.125 * k, -0.02 * k - 0.03 * k * (i % 2))), (0.01 * k, 0.006 * k, 0.12 * k), ember, bevel=0.002), ('bone', 'Spine2'))

    # Seal chain: gold links around the neck, one hanging seal plate.
    nk = jv(j, 'Neck')

    for i in range(10):
        a = i / 10 * math.tau
        binder.add(torus(f'KR_link{i}', nk + V((math.sin(a) * 0.1 * k, math.cos(a) * 0.09 * k, -0.02 * k)), 0.018 * k, 0.006 * k, seal, seg=10, ring=5, rot=(0, 90 if i % 2 else 0, math.degrees(a))), ('near', ['Neck', 'Spine2'], 2))

    binder.add(cone('KR_sealPlate', nk + V((0, -0.12 * k, -0.08 * k)), 0.045 * k, 0.045 * k, 0.01 * k, seal, seg=12, rot=(90, 0, 0)), ('near', ['Spine2'], 1))
    hips = jv(j, 'Hips')
    binder.add(blob('KR_tail', [('capsule', hips + V((0, 0.08 * k, 0)), hips + V((0, 0.35 * k, -0.15 * k)), 0.07 * k), ('capsule', hips + V((0, 0.35 * k, -0.15 * k)), hips + V((0, 0.65 * k, -0.4 * k)), 0.045 * k)], scale_m, faces=600), ('bone', 'Hips'))
    binder.add(cone('KR_tailTip', hips + V((0, 0.7 * k, -0.43 * k)), 0.04 * k, 0.002, 0.12 * k, ember, seg=6, rot=(-120, 0, 0)), ('bone', 'Hips'))
    binder.add(cone('KR_loin', (0, 0, hips.z - 0.15 * k), 0.17 * k, 0.15 * k, 0.22 * k, dark, seg=10, smooth=False), ('skirt', hips.z, 0.2 * k))
    binder.build('Kalrath')
    return arm, None, humanoid_clips(H, style='claw', heavy=1.4, extras=('roar', 'enrage'))


_EXTRA = []  # callbacks run on the next TplBinder.build(), to add parts to an existing builder


def with_parts(fn, add):
    """Runs builder fn with extra parts: add(binder, j, k) is called just before its binder builds."""
    def build():
        _EXTRA.append(add)
        try:
            return fn()
        finally:
            _EXTRA.clear()
    return build


_tpl_build = TplBinder.build


def _tpl_build_extra(self, name, faces=None):
    while _EXTRA:
        H = _SIZE.get('H', 1.6)
        _EXTRA.pop()(self, tpl_joints(), kscale(H))
    return _tpl_build(self, name, faces)


TplBinder.build = _tpl_build_extra


def ossuar_parts(binder, j, k):
    """Ossuar is the bone king of the oak forest: antlers of oak branches with leaves rising from the crown."""
    mats = Materials('Ossuar')
    wood = mats.get('oak', 0x5A4430, 0.9)
    leaf = mats.get('leaf', 0x6A8A3A, 0.85)
    c = head_centre(j)

    for sg in (1, -1):
        a = c + V((0.06 * sg * k, 0.0, 0.12 * k))
        b = a + V((0.12 * sg * k, 0.02 * k, 0.16 * k))
        binder.add(rod(f'OS_antler{sg}', a, b, 0.014 * k, wood, 6, r2=0.008 * k), ('bone', 'Head'))
        binder.add(rod(f'OS_tine{sg}', a.lerp(b, 0.5), a.lerp(b, 0.5) + V((0.02 * sg * k, -0.05 * k, 0.08 * k)), 0.009 * k, wood, 6, r2=0.004 * k), ('bone', 'Head'))
        binder.add(rod(f'OS_tine2{sg}', b, b + V((0.08 * sg * k, 0.03 * k, 0.04 * k)), 0.008 * k, wood, 6, r2=0.003 * k), ('bone', 'Head'))

        for i, pnt in enumerate((b, a.lerp(b, 0.5) + V((0.02 * sg * k, -0.05 * k, 0.08 * k)), b + V((0.08 * sg * k, 0.03 * k, 0.04 * k)))):
            binder.add(ellipsoid(f'OS_leaf{sg}{i}', pnt, (0.025 * k, 0.012 * k, 0.02 * k), leaf, seg=8, rings=5), ('bone', 'Head'))


register('veyra', build_veyra)
register('ordun', build_ordun)
register('kalrath', build_kalrath)
register('ossuar', variant(with_parts(build_bone_king, ossuar_parts), 1.15, {'cape': 0x3A4A2A, 'armor': 0x4A3A2A}))


# ---- Villains -------------------------------------------------------------------------------------------------------

def build_haldren():
    """High Priest Haldren: gentle-looking old man in white and gold vestments, tall mitre, a censer staff with the
    Church seal (the same seal that chains Kalrath)."""
    H = 1.9
    j = adult_joints(H)
    k = kscale(H)
    arm = make_armature('Haldren', humanoid_bones(j))
    mats = Materials('Haldren')
    skin = mats.get('skin', 0xE0C2A8, 0.85)
    robe_m = mats.get('robe', 0xF2EEE4, 0.85)
    gold = mats.get('gold', 0xD8B040, 0.3, 0.9)
    stole = mats.get('stole', 0x8A2A3A, 0.8)
    hair = mats.get('hair', 0xDCD8D0, 0.9)
    seal = glow(mats, 'seal', 0xFFE9A0, 3.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, robe_m, torso=0.12 * k, arm_r=0.047 * k, leg_r=0.055 * k, belly=0.04 * k, hands=skin, feet=robe_m, legs=False, prefix='HD')
    robe(binder, j, robe_m, 'HD', bottom=0.28, waist=0.16, k=k)
    s2, hips = jv(j, 'Spine2'), jv(j, 'Hips')

    for sg in (1, -1):
        binder.add(box(f'HD_stole{sg}', V((0.06 * sg * k, -0.13 * k, (s2.z + hips.z) / 2 - 0.05 * k)), (0.05 * k, 0.015 * k, (s2.z - hips.z) + 0.3 * k), stole, bevel=0.004), ('near', ['Spine', 'Spine1', 'Spine2'], 3))

    binder.add(cone('HD_sealPlate', s2 + V((0, -0.135 * k, -0.02 * k)), 0.04 * k, 0.04 * k, 0.008 * k, gold, seg=14, rot=(90, 0, 0)), ('bone', 'Spine2'))
    c = head_centre(j)
    face(binder, mats, c, k, skin, mats.get('eye', 0x6A8AAA, 0.4), 'HD')
    hair_cap(binder, c, k, hair, 'HD', back=0.0, low=0.06)
    binder.add(blob('HD_beard', [('ellipsoid', c + V((0, -0.075 * k, -0.11 * k)), (0.06 * k, 0.045 * k, 0.05 * k))], hair, faces=300), ('bone', 'Head'))
    binder.add(cone('HD_mitre', c + V((0, 0.0, 0.1 * k)), 0.085 * k, 0.04 * k, 0.2 * k, robe_m, seg=12), ('bone', 'Head'))
    binder.add(box('HD_mitreBand', c + V((0, -0.08 * k, 0.17 * k)), (0.02 * k, 0.01 * k, 0.14 * k), gold, bevel=0.003), ('bone', 'Head'))
    hand = jv(j, 'RightHand') + V((-0.04 * k, 0, 0))
    binder.add(rod('HD_staff', hand + V((0, 0.5 * k, 0)), hand + V((0, -0.45 * k, 0)), 0.013 * k, gold, 8), ('bone', 'RightHand'))
    binder.add(torus('HD_sealRing', hand + V((0, -0.52 * k, 0)), 0.06 * k, 0.01 * k, gold, seg=18, ring=6, rot=(0, 90, 0)), ('bone', 'RightHand'))
    binder.add(ellipsoid('HD_sealLight', hand + V((0, -0.52 * k, 0)), (0.03 * k, 0.03 * k, 0.03 * k), seal, seg=10, rings=8), ('bone', 'RightHand'))
    binder.build('Haldren')
    return arm, None, humanoid_clips(H, style='cast', heavy=1.1, extras=('summon',))


def build_yrenne():
    """Yrenne, the hunger demon: gaunt and stretched, grey-violet skin over ribs, hollow belly, tattered wrap,
    long claws and sunken glowing eyes; a ring of teeth where the stomach should be."""
    H = 2.2
    j = adult_joints(H, width=0.95, arm=1.15)
    k = kscale(H)
    arm = make_armature('Yrenne', humanoid_bones(j))
    mats = Materials('Yrenne')
    skin = mats.get('skin', 0x8A7A92, 0.8)
    dark = mats.get('skinDark', 0x4A3A52, 0.85)
    wrap = mats.get('wrap', 0x3A2E2A, 0.95)
    bone_m = mats.get('bone', 0xE0D6C0, 0.6)
    eye = glow(mats, 'eye', 0xC8FF5A, 5.0)
    hunger = glow(mats, 'hunger', 0x9AFF3A, 3.0)
    binder = BossBinder(arm)
    flesh_body(binder, j, skin, torso=0.095 * k, arm_r=0.034 * k, leg_r=0.045 * k, chest=0.9, hands=dark, feet=dark, prefix='YR')
    s1, s2 = jv(j, 'Spine1'), jv(j, 'Spine2')

    for i in range(4):
        binder.add(torus(f'YR_rib{i}', s2 + V((0, -0.01 * k, -0.035 * k * i)), 0.125 * k - 0.006 * k * i, 0.009 * k, dark, scale=(1, 0.75, 1), seg=16, ring=5), ('bone', 'Spine2'))

    # The hungry maw on the belly: a dark hollow ringed by teeth, with a faint glow inside.
    binder.add(ellipsoid('YR_maw', s1 + V((0, -0.118 * k, 0)), (0.05 * k, 0.02 * k, 0.04 * k), mats_dark(dark), seg=12, rings=8), ('bone', 'Spine1'))
    binder.add(ellipsoid('YR_mawGlow', s1 + V((0, -0.125 * k, 0)), (0.03 * k, 0.012 * k, 0.022 * k), hunger, seg=10, rings=6), ('bone', 'Spine1'))

    for i in range(8):
        a = i / 8 * math.tau
        binder.add(cone(f'YR_tooth{i}', s1 + V((math.sin(a) * 0.045 * k, -0.13 * k, math.cos(a) * 0.035 * k)), 0.008 * k, 0.001, 0.025 * k, bone_m, seg=5, rot=(0, math.degrees(a) + 180, 0)), ('bone', 'Spine1'))

    hips = jv(j, 'Hips')
    binder.add(cone('YR_wrap', (0, 0.01, hips.z - 0.22 * k), 0.2 * k, 0.13 * k, 0.3 * k, wrap, seg=9, smooth=False), ('skirt', hips.z, 0.28 * k))
    c = head_centre(j)
    face(binder, mats, c, k, skin, eye, 'YR')
    binder.add(blob('YR_hair', [('capsule', c + V((0, 0.06 * k, 0.05 * k)), c + V((0, 0.12 * k, -0.25 * k)), 0.06 * k)], mats.get('hair', 0x1E1A22, 0.9), faces=400), ('bone', 'Head'))

    for sg in (1, -1):
        binder.add(cone(f'YR_horn{sg}', c + V((0.05 * sg * k, 0.02 * k, 0.1 * k)), 0.016 * k, 0.002, 0.12 * k, bone_m, seg=6, rot=(-30, 30 * sg, 0)), ('bone', 'Head'))

    for side in ('Left', 'Right'):
        hd = jv(j, f'{side}Hand')
        out = (hd - jv(j, f'{side}ForeArm')).normalized()

        for i in (-1, 0, 1):
            off = V((0, 0.02 * i * k, 0))
            binder.add(rod(f'YR_claw{side}{i}', hd + out * 0.04 * k + off, hd + out * 0.17 * k + off + V((0, 0, -0.03 * k)), 0.007 * k, bone_m, 6, r2=0.0015), ('bone', f'{side}Hand'))

    binder.build('Yrenne')
    return arm, None, humanoid_clips(H, style='claw', heavy=1.0, extras=('roar', 'enrage'))


register('haldren', build_haldren)
register('yrenne', build_yrenne)


register('bat', build_bat)
register('mordhain', build_mordhain)
register('aelith', build_aelith)
register('grey_guard', build_grey_guard)
register('hybrid', build_hybrid)


def build(ids=None):
    results = []

    for gid in ids or list(GAME):
        results.append(build_game_one(gid))
        print(results[-1])

    return results


if __name__ == '__main__' and not os.environ.get('FCP_NO_MAIN'):
    # Inside Blender (`blender -b --python blender/build_game.py -- ids`) the ids follow '--'.
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    build(args or None)
