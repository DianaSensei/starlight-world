"""Builds apps/web/public/kit.bin and the part icons.
Run: Blender -b --factory-startup --python-exit-code 1 -P tools/art/build.py -- [--icons] [--late] [--only name,name [--patch]] [--sheet out.png]
What only dresses the town up (d_*) goes into dress.bin, which the page loads after its first picture; --late builds that alone.
tools/art/kit.sh does the whole of it in six runs side by side: --share 0/3 --to file builds a third of the models, --join file,file packs them."""
import math
import os
import pickle
import re
import sys

import bpy
from mathutils import Euler, Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import aloft  # noqa: E402
import beans  # noqa: E402
import bells  # noqa: E402
import blocks  # noqa: E402
import fair  # noqa: E402
import kites  # noqa: E402
import cargo  # noqa: E402
import catches  # noqa: E402
import chips  # noqa: E402
import lion  # noqa: E402
import critters  # noqa: E402
import dragon  # noqa: E402
import dress  # noqa: E402
import drives  # noqa: E402
import elder  # noqa: E402
import finds  # noqa: E402
import fishes  # noqa: E402
import fittings  # noqa: E402
import garden  # noqa: E402
import goods  # noqa: E402
import hats  # noqa: E402
import islands  # noqa: E402
import isles  # noqa: E402
import islets  # noqa: E402
import march  # noqa: E402
import meadow  # noqa: E402
import kit  # noqa: E402
import models  # noqa: E402
import landmarks  # noqa: E402
import light  # noqa: E402
import beach  # noqa: E402
import litter  # noqa: E402
import nature  # noqa: E402
import places  # noqa: E402
import power  # noqa: E402
import reef  # noqa: E402
import rigging  # noqa: E402
import rocks  # noqa: E402
import shrubs  # noqa: E402
import ropes  # noqa: E402
import shore  # noqa: E402
import spots  # noqa: E402
import tackle  # noqa: E402
import things  # noqa: E402
import wall  # noqa: E402
import wares  # noqa: E402
import wear  # noqa: E402
import workshop  # noqa: E402
import wreck  # noqa: E402
import yard  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda n: args[args.index(n) + 1] if n in args else None  # noqa: E731
OUT = os.path.join(HERE, '../../apps/web/public')
only = opt('--only')
late = '--late' in args
share = [int(k) for k in opt('--share').split('/')] if opt('--share') else None
join = opt('--join')

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = 48
sc.cycles.device = 'CPU'
sc.world = sc.world or bpy.data.worlds.new('W')
sc.world.light_settings.distance = .6
kit.material()

obs = {}
tris = 0
# Goods and discoveries are drawn for icons alone.
todo = {**models.ALL, **fishes.FISHES, **tackle.TACKLE, **catches.CATCHES, **aloft.ALOFT, **drives.DRIVES, **power.POWER, **chips.CHIPS, **workshop.WORKSHOP, **cargo.CARGO, **beans.BEANS, **blocks.BLOCKS, **hats.HATS, **critters.CRITTERS, **places.PLACES, **islands.ISLANDS, **isles.ISLES, **islets.ISLETS, **reef.REEF, **elder.ELDER, **dragon.DRAGON, **dress.DRESS, **rigging.RIGGING, **rocks.ROCKS, **bells.BELLS, **fair.FAIR, **kites.KITES, **lion.LION, **march.MARCH, **nature.NATURE, **light.LIGHT, **landmarks.LANDMARKS, **ropes.ROPES, **shore.SHORE, **things.THINGS, **litter.LITTER, **wall.WALL, **wares.WARES, **wear.WEAR, **wreck.WRECK, **yard.YARD, **({**goods.GOODS, **finds.FINDS} if '--icons' in args or opt('--sheet') else {}), **shrubs.SHRUBS, **meadow.MEADOW, **beach.BEACH, **spots.SPOTS, **garden.GARDEN}
# What d_ models lean on, and are darkened by.
HOLD = ('t_stall', 't_cart', 't_house', 't_gate', 't_board', 't_shrine', 't_smithy', 't_igloo', 't_hut', 't_banyan', 't_dock')
for i, (name, fn) in enumerate(todo.items()):
    if join or (name.startswith('d_') != late and not (late and name in HOLD)) and (share or late):
        continue
    # Every share of the late ones needs all that they lean on.
    if share and i % share[1] != share[0] and not (late and name in HOLD):
        continue
    if only and name.split('.')[0] not in only.split(','):
        continue
    s = kit.Shape(name)
    fn(s)
    big = name.startswith(('t_', 'd_', 'p_cloud', 'balloon.', 'hydro.', 'n_', 'w_wreck')) and not name.startswith('d_wear')
    sc.world.light_settings.distance = 1.2 if big else .35
    ob = s.build()
    if name in blocks.BARE:
        ob.color = (*kit.lin(blocks.BARE[name]), 1)
    ob.data.calc_loop_triangles()
    tris += len(ob.data.loop_triangles)
    obs[name] = ob
# Machines and what they carry are drawn a second time for eyes far away; the pieces inside a part are too small for anybody to miss.
TWICE = {**fishes.FISHES, **{n: f for n, f in tackle.TACKLE.items() if n in ('c_fish_dep', 'c_bob', 'f_grip', 'f_reel', 'f_gaffpole')}, **catches.CATCHES, **aloft.ALOFT, **drives.DRIVES, **power.POWER, **chips.CHIPS, **workshop.WORKSHOP, **cargo.CARGO, **rigging.RIGGING, **bells.BELLS, **{n: f for n, f in blocks.BLOCKS.items() if n in ('float', 'pad') or (n.split('.')[0] in blocks.BARE and n not in blocks.PLAIN)}}
# What else stands many times in the town, or is very fine, has a light model as well.
FAR = {'t_house': .3, 't_gate': .3, 't_stall': .3, 't_cart': .25, 't_table': .25, 't_crates': .25, 't_kumquat': .3, 't_planter': .3, 't_fence': .25, 't_board': .4, 't_bench': .4, 't_barrel': .4,
       # Places and plain things of the town.
       't_shrine': .3, 't_smithy': .3, 't_igloo': .4, 't_portal': .3, 't_toro': .35, 't_dango': .4, 't_post': .4, 't_streetlamp': .3, 't_greatlamp': .25, 't_banyan': .3, 't_curb': .35, 't_sapole': .35, 't_hut': .3, 't_crane': .3, 't_lighthouse': .25, 't_lighthouse.lens': .3, 't_tread': .4, 't_gallery': .3, 't_rail': .3, 't_stakes': .25, 't_nest': .3, 't_boat': .25, 't_sampan': .22, 't_thung': .2, 't_beacon': .3, 't_dock': .25, 't_pagoda': .25, 't_banner': .3,
       't_brazier': .16, 't_mat': .25, 't_photowall': .2, 't_potframe': .25, 't_claypot': .3, 't_kiteden': .25, 't_greatlamp.paper': .45, 'fx_flame': .36,
       't_scale': .25, 'f_scale': .3, 'f_gaff': .5,
       't_zoetrope': .2, 't_campfire': .22, 't_snowbean': .22, 't_sledge': .22, 't_anvil': .35, 't_minecart': .2, 't_icecrystal': .4, 't_obsidian': .4, 't_rack': .22, 't_net': .3, 't_shells': .2, 't_parasol': .25, 't_sacks': .2, 't_pool': .25, 't_rill': .25,
       # The figures on the lantern (t_shadows) have none: with fewer corners they sink into its paper.
       # What grows and what is dug.
       'n_stone': .25, 'n_ironore': .22, 'n_copperore': .22, 'n_sulfur': .25, 'n_limestone': .3, 'n_sand': .25, 'n_ice': .5, 'n_rice': .25, 'n_beans': .3, 'n_tea': .3, 'n_chili': .25, 'n_wood': .3, 'n_latex': .3, 'n_bamboo': .35, 'n_coconut': .6,
       # The lion is seen from the middle of the ground by everybody.
       'd_wares4': .35, 'd_home2': .4, 'd_lion_head': .2, **{f'd_lion_{n}': .42 for n in ('mane', 'jaw', 'band', 'tail', 'brush')},
       # Trees, rocks and cliffs.
       'p_blossom': .2, 'p_green': .2, 'p_bush': .25, 'p_pine': .2, 'p_palm': .3, 'p_rock': .25, 'p_rockdark': .25, 'p_rocksnow': .25, 'p_cliff': .25, 'p_cliff2': .25, 'p_cliffdark': .3, 'p_cliffsnow': .25, 'p_lily': .25, 'p_mushroom': .25,
       # These cast the shadows of the plants alone.
       'p_hibis': .25, 'p_taro': .35, 'p_ti': .3, 'p_bush2': .35, 'p_hibis2': .45, 'p_pine2': .35, 'p_palm2': .5, 'p_taro2': .5, 'p_ti2': .4,
       # The same trees from across the town.
       'p_blossom2': .27, 'p_green2': .3, 'p_bare2': .4,
       # Lanterns hang by the hundred.
       't_lantern': .24, 't_lantern2': .24, 't_lantern3': .24, 't_lantern4': .24,
       'c_hen': .25, 'c_duck': .25, 'c_pig': .22, 'c_turtle': .25, 'c_flipper': .3,
       # Beans come in crowds.
       'b_body': .34, 'b_face': .3, 'b_foot': .16, 'b_gui': .16, 'b_eye': .4, **{f'b_{n}.{s}': .22 for n in ('palm', 'rest', 'fist') for s in 'lr'},
       # Woven patterns are painted face by face: with fewer of them they turn into blots.
       'b_sash': .75, 'd_wear_scarf': .6, 'd_wear_shawl': .45, 'h_wool': .55, 'h_cone': .4}
# A face, a name or stripes are painted on these: drawn anew for eyes far away they lose them. What to try besides.
PAINTED = dict.fromkeys(('balloon.bag', 'sail.cloth', 'icebox'), (.3, .45, .6))
# Rocks and cliffs stand in every view by the hundred: from here on (`LOW` in apps/web/src/gfx/land.ts) a third model takes over, which also casts the shadow of the second.
# So it does for what is still fine in its light model, see `span` in apps/web/src/view/batches.ts.
THIRD = 900
# Eyes see the second model from this near on, and the third.
SECOND_AT = lambda r, n: min(44, max(17, r * 8.5), max(8, 1500 * r / math.sqrt(n)))  # noqa: E731
THIRD_AT = lambda r, n, near: min(90, max(near * 1.6, 1500 * r / math.sqrt(n)))  # noqa: E731


def tries(name, base, near, shares):
    """Light models of a thing of the town: `base` with a share of its triangles, and the thing drawn anew without what is too small, with all of them or a share."""
    new = kit.light(obs[name], todo[name], near)
    return [*(kit.afar(base, k) for k in shares), new, *(kit.afar(new, k) for k in (.75, .6, .45, .35))]


LOW = ('p_rock', 'p_rockdark', 'p_rocksnow', 'p_cliff', 'p_cliff2', 'p_cliffdark', 'p_cliffsnow')
if not only or '--far' in args:
    for name in [n for n in obs if n in FAR or (n in TWICE and n not in fittings.TINY) or n.startswith(('d_', 'h_'))]:
        if late and not name.startswith('d_'):
            continue
        fine = obs[name]
        fine.data.calc_loop_triangles()
        r, plain = kit.reach_of(fine), name.startswith('d_') or name in PAINTED or (name in FAR and name.startswith(('t_', 'n_', 'fx_')))
        near = SECOND_AT(r, len(fine.data.loop_triangles))
        if plain:
            ob, _, n, row = kit.lean(fine, near, tries(name, fine, near, PAINTED.get(name) or (FAR.get(name, .22), FAR.get(name, .22) * 1.5)), True)
            row = f'{name} {len(fine.data.loop_triangles)} > {row}'
            if n > THIRD:
                near = THIRD_AT(r, n, near)
                far, alike, k, last = kit.lean(fine, near, tries(name, ob, near, (.25, .4, .6)))
                row += f' > {last}'
                if alike and k < n * .7:
                    obs[name + '.far.far'] = far
                    far.name = name + '.far.far'
                else:
                    row += ' no'
                    bpy.data.objects.remove(far)
            print('@@', row)
        else:
            ob = kit.light(fine, TWICE[name]) if name in TWICE else kit.afar(fine, FAR.get(name, .22))
            if name in LOW:
                obs[name + '.far.far'] = kit.afar(ob, .25)
        obs[name + '.far'] = ob
        ob.data.calc_loop_triangles()
        tris += len(ob.data.loop_triangles)
print('@@ models', len(obs), 'triangles', tris)
print('@@ heavy', sorted(((len(o.data.loop_triangles), n) for n, o in obs.items()), reverse=True)[:12])

new = {n: kit.table(o) for n, o in obs.items() if n not in goods.GOODS and n not in finds.FINDS and (n.startswith('d_') or not late)} if not only or '--patch' in args else {}
for file in join.split(',') if join else ():
    with open(file, 'rb') as f:
        new.update(pickle.load(f))
if share:
    with open(opt('--to'), 'wb') as f:
        pickle.dump(new, f)
elif new:
    os.makedirs(OUT, exist_ok=True)
    for file, mine in (('kit.bin', False), ('dress.bin', True)):
        if not any(n.startswith('d_') == mine for n in new) or (late and not mine):
            continue
        path = os.path.join(OUT, file)
        # A patch keeps every other model as it lies in the file: a few seconds instead of a minute, for trying things out.
        old = kit.unpack(open(path, 'rb').read()) if only else {}
        names = [n for m in todo for n in (m, m + '.far', m + '.far.far') if (n in new or n in old) and n.startswith('d_') == mine]
        data, nv = kit.pack({n: new.get(n) or old[n] for n in names}, fittings.REST)
        with open(path, 'wb') as f:
            f.write(data)
        print('@@', file, len(data) // 1024, 'KB', nv, 'vertices', len(names), 'models')

# Panes and the skin of ice, which one looks through.
CLEAR = ('glass.box', 'ice.shell')
if '--icons' in args or opt('--sheet'):
    clear = bpy.data.materials['Kit'].copy()
    next(n for n in clear.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Alpha'].default_value = .6
    for n in CLEAR:
        if n in obs:
            obs[n].data.materials[0] = clear
    sc.cycles.samples = int(opt('--samples') or 40)
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.75, .8, 1, 1)
    bg.inputs[1].default_value = .7
    sc.render.film_transparent = True
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.4
    sun.data.color = (1, .9, .75)
    sun.data.angle = .3
    sun.rotation_euler = (.75, .15, .55)
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.type = 'ORTHO'
    sc.collection.objects.link(cam)
    sc.camera = cam
    view = Vector((.72, -1, .72)).normalized()
    cam.rotation_euler = (-view).to_track_quat('-Z', 'Y').to_euler()

    def frame(group):
        pts = [o.matrix_world @ Vector(c) for o in group for c in o.bound_box]
        inv = cam.rotation_euler.to_matrix().inverted()
        loc = [inv @ p for p in pts]
        lo = [min(p[i] for p in loc) for i in range(3)]
        hi = [max(p[i] for p in loc) for i in range(3)]
        mid = cam.rotation_euler.to_matrix() @ Vector(((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2] + 5))
        cam.location = mid
        cam.data.ortho_scale = max(hi[0] - lo[0], hi[1] - lo[1]) * 1.06

    pos = {'elder.head': (0, -1.2, .03), 'elder.fin': (.74, -.78, -.04), 'elder.paddle': (.6, .98, -.06), 'elder.tail': (0, 1.28, -.02), 'elder.bell': (0, -1.42, -.13), 'elder.lamp': (0, 1.5, .98), 'dragon.crest': (0, 0, 0), 'dragon.head': (0, -.3, .05), 'dragon.jaw': (0, -.72, -.07), 'dragon.whisker': (.2, -1.54, .13), 'dragon.leg': (.3, 0, -.15), 'dragon.tail': (0, .4, 0), 'dragon.pearl': (0, -2.4, .5), 'carp.tail': (0, .38, 0), 'bell.cup': (0, 0, .19), 'bell.tongue': (0, 0, .19)}
    # Axes of the game, with Y up, to those of Blender.
    axes = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))

    def stand(n, at=(0, 0, 0)):
        """Puts a thing up with everything that belongs to it: what moves lies where it rests, as often as it does. Returns the objects, and which of them were copied for that."""
        group, more = [], []
        for k, o in obs.items():
            # Boards and beams are cut to measure in the game, and a rod shows only when it is pushed out.
            if k != n and (not k.startswith(n + '.') or k.endswith('.far') or k == 'piston.rod' or (k in blocks.BLOCKS and k not in CLEAR)):
                continue
            for i, (p, turn, *long) in enumerate(fittings.REST.get(k) or [((0, 0, 0), (0, 0, 0))]):
                if i:
                    o = o.copy()
                    sc.collection.objects.link(o)
                    more.append(o)
                own = Matrix.Translation(p) @ Euler(turn, 'XYZ').to_matrix().to_4x4() @ Matrix.Diagonal((1, *(long or [1]), 1, 1))
                o.matrix_world = Matrix.Translation(Vector(at) + Vector(pos.get(k, (0, 0, 0)))) @ axes @ own @ axes.inverted()
                o.hide_render = False
                group.append(o)
        bpy.context.view_layer.update()
        return group, more

    if '--icons' in args:
        dst = os.path.join(OUT, 'icons')
        os.makedirs(dst, exist_ok=True)
        # A part is shown in the paint it will have when it is put down.
        rules = open(os.path.join(HERE, '../../packages/sim/src/parts.ts')).read()
        paints = re.findall(r"'#(\w{6})'", rules[rules.index('PAINTS ='):].split('\n')[0])
        own = {k: paints[int(i)] for k, i in re.findall(r'(\w+): (\d+)', rules[rules.index('COLOURS:'):].split('};')[0])}
        sc.render.resolution_x = sc.render.resolution_y = 112
        sc.render.image_settings.file_format = 'WEBP'
        sc.render.image_settings.quality = 88
        for n in obs:
            if '.' in n or n[:2] in ('b_', 'd_', 'f_', 'g_', 't_', 'p_', 'n_', 'r_', 'l_', 'w_', 'q_', 'fx') or n in ('c_wing', 'c_foot', 'c_hoof', 'c_flipper'):
                continue
            group, more = stand(n)
            for o in group if n.startswith('c_fish_') else ():
                # A fish shows its side.
                o.matrix_world = Matrix.Rotation(-.75, 4, 'Z') @ o.matrix_world
            bpy.context.view_layer.update()
            for o in obs.values():
                o.hide_render = o not in group
            for o in group if n in own else ():
                o.color = (*kit.lin(own[n]), 1)
            frame(group)
            # What is behind a pane shows through in grains, until there are many samples.
            thin = any(o.name in CLEAR for o in group)
            sc.cycles.samples = 900 if thin else 40
            sc.cycles.use_adaptive_sampling = not thin
            sc.render.filepath = os.path.join(dst, n + '.webp')
            bpy.ops.render.render(write_still=True)
            for o in more:
                bpy.data.objects.remove(o)
        print('@@ icons done')
    if opt('--sheet'):
        roots = [n for n in obs if '.' not in n or n.endswith('.far') or n.split('.')[0] not in obs]
        cols = math.ceil(math.sqrt(len(roots) * 1.6))
        size = {n: max(max(obs[n].dimensions), .5) for n in roots}
        x = y = 0
        row = 0
        i = 0
        roots.sort(key=lambda n: size[n])
        rowh = 0
        shown = []
        for n in roots:
            w = size[n] * 1.25
            if i and x + w > float(opt('--width') or 12):
                x = 0
                y -= rowh
                rowh = 0
            shown += stand(n, (x + w / 2, y, 0))[0]
            rowh = max(rowh, w)
            x += w
            i += 1
        for o in obs.values():
            o.hide_render = False
        bpy.context.view_layer.update()
        frame(shown)
        sc.render.film_transparent = False
        bg.inputs[0].default_value = (.35, .42, .6, 1)
        sc.render.resolution_x = 1800
        dims = cam.data.ortho_scale
        sc.render.resolution_y = 1300
        sc.render.image_settings.file_format = 'PNG'
        sc.cycles.samples = 24
        sc.render.filepath = opt('--sheet')
        bpy.ops.render.render(write_still=True)
        print('@@ sheet done')
