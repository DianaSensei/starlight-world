"""Builds apps/web/public/kit.bin and the part icons.
Run: Blender -b --factory-startup --python-exit-code 1 -P tools/art/build.py -- [--icons] [--only name,name [--patch]] [--sheet out.png]"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bells  # noqa: E402
import blocks  # noqa: E402
import fair  # noqa: E402
import kites  # noqa: E402
import critters  # noqa: E402
import dragon  # noqa: E402
import elder  # noqa: E402
import finds  # noqa: E402
import goods  # noqa: E402
import hats  # noqa: E402
import islands  # noqa: E402
import march  # noqa: E402
import kit  # noqa: E402
import models  # noqa: E402
import places  # noqa: E402
import reef  # noqa: E402
import rigging  # noqa: E402
import ropes  # noqa: E402
import wall  # noqa: E402
import wreck  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
opt = lambda n: args[args.index(n) + 1] if n in args else None  # noqa: E731
OUT = os.path.join(HERE, '../../apps/web/public')
only = opt('--only')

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
todo = {**models.ALL, **blocks.BLOCKS, **hats.HATS, **critters.CRITTERS, **places.PLACES, **islands.ISLANDS, **reef.REEF, **elder.ELDER, **dragon.DRAGON, **rigging.RIGGING, **bells.BELLS, **fair.FAIR, **kites.KITES, **march.MARCH, **ropes.ROPES, **wall.WALL, **wreck.WRECK, **({**goods.GOODS, **finds.FINDS} if '--icons' in args or opt('--sheet') else {})}
for name, fn in todo.items():
    if only and name.split('.')[0] not in only.split(','):
        continue
    s = kit.Shape(name)
    fn(s)
    big = name.startswith(('t_', 'p_cloud', 'balloon', 'hydro', 'n_', 'w_wreck'))
    sc.world.light_settings.distance = 1.2 if big else .35
    ob = s.build()
    if name in blocks.BARE:
        ob.color = (*kit.lin(blocks.BARE[name]), 1)
    ob.data.calc_loop_triangles()
    tris += len(ob.data.loop_triangles)
    obs[name] = ob
print('@@ models', len(obs), 'triangles', tris)
print('@@ heavy', sorted(((len(o.data.loop_triangles), n) for n, o in obs.items()), reverse=True)[:12])

if not only or '--patch' in args:
    os.makedirs(OUT, exist_ok=True)
    file = os.path.join(OUT, 'kit.bin')
    # A patch keeps every other model as it lies in the file: a few seconds instead of a minute, for trying things out.
    old = kit.unpack(open(file, 'rb').read()) if only else {}
    new = {n: kit.table(o) for n, o in obs.items() if n not in goods.GOODS and n not in finds.FINDS}
    data, nv = kit.pack({n: new[n] if n in new else old[n] for n in todo if n in new or n in old})
    with open(file, 'wb') as f:
        f.write(data)
    print('@@ kit.bin', len(data) // 1024, 'KB', nv, 'vertices')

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

    pos = {'fan.spin': (0, 0, 0), 'turbine.spin': (0, -.16, .22), 'gyro.spin': (0, 0, .01), 'lever.arm': (0, 0, -.1), 'sail.cloth': (0, 0, .64), 'sail.tell': (0, 0, 3.22), 'elder.head': (0, -1.2, .03), 'elder.fin': (.74, -.78, -.04), 'elder.paddle': (.6, .98, -.06), 'elder.tail': (0, 1.28, -.02), 'elder.bell': (0, -1.42, -.13), 'elder.lamp': (0, 1.5, .98), 'dragon.crest': (0, 0, 0), 'dragon.head': (0, -.3, .05), 'dragon.jaw': (0, -.72, -.07), 'dragon.whisker': (.2, -1.54, .13), 'dragon.leg': (.3, 0, -.15), 'dragon.tail': (0, .4, 0), 'dragon.pearl': (0, -2.4, .5), 'carp.tail': (0, .38, 0), 'bell.cup': (0, 0, .19), 'bell.tongue': (0, 0, .19)}
    if '--icons' in args:
        dst = os.path.join(OUT, 'icons')
        os.makedirs(dst, exist_ok=True)
        sc.render.resolution_x = sc.render.resolution_y = 112
        sc.render.image_settings.file_format = 'WEBP'
        sc.render.image_settings.quality = 88
        for n in obs:
            if '.' in n or n[:2] in ('b_', 'g_', 't_', 'p_', 'n_', 'r_', 'l_', 'w_', 'q_', 'fx') or n in ('c_wing', 'c_foot', 'c_hoof'):
                continue
            group = [o for k, o in obs.items() if (k == n or k.startswith(n + '.')) and (k in (n, *CLEAR) or k not in blocks.BLOCKS) and k != 'piston.rod']
            for o in obs.values():
                o.hide_render = o not in group
            for o in group:
                o.location = pos.get(o.name, (0, 0, 0))
            frame(group)
            # What is behind a pane shows through in grains, until there are many samples.
            thin = any(o.name in CLEAR for o in group)
            sc.cycles.samples = 900 if thin else 40
            sc.cycles.use_adaptive_sampling = not thin
            sc.render.filepath = os.path.join(dst, n + '.webp')
            bpy.ops.render.render(write_still=True)
        print('@@ icons done')
    if opt('--sheet'):
        roots = [n for n in obs if '.' not in n or n.split('.')[0] not in obs]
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
            for k, o in obs.items():
                if k == n or k.startswith(n + '.'):
                    p = Vector(pos.get(k, (0, 0, 0)))
                    o.location = Vector((x + w / 2, y, 0)) + p
                    shown.append(o)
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
