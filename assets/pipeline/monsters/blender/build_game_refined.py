"""
Builds humanoid game monsters through the refine pass (experiments/refine/refine_monsters.py: chibi face painted on
the head, neck under the grown head, folded robes), writing into assets/output-game/raw like build_game.py.

    FCP_ROOT=<repo> python blender/build_game_refined.py <id> [...]

MOOD picks the face per monster: 'stern' for villains and menacing ones, the refine default ('cute') otherwise.
"""
import os
import runpy
import sys

ROOT = os.environ.get('FCP_ROOT') or os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('REFINE_OUT', os.path.join(ROOT, 'assets', 'output-game', 'raw'))
R = runpy.run_path(os.path.join(ROOT, 'experiments', 'refine', 'refine_monsters.py'), run_name='refine_monsters_lib')
R['MOOD'].update({'yrenne': 'stern', 'hybrid': 'stern', 'grey_guard': 'stern', 'enforcer': 'stern', 'vorth': 'stern', 'bog_matron': 'stern', 'void_shade': 'stern'})
G = R['G']

# Inside Blender (`blender -b --python blender/build_game_refined.py -- ids`) the ids follow '--'.
for gid in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]):
    R['CURRENT']['id'] = gid
    print(G['build_game_one'](gid), flush=True)
