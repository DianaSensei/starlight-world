import json, os, sys, time, traceback
cfg = json.load(open(os.path.expanduser('~/.claude.json')))['mcpServers']['assetfurnace-main']['env']
os.environ.update({k: cfg[k] for k in ('I3D_STUDIO_TOKEN', 'ASSETFURNACE_URL') if k in cfg})
sys.path.insert(0, os.environ.get('I3DLAB', os.path.expanduser('~/image-to-3dlab')))
from image_to_3dlab.mcp_server import Studio, create, cancel_run
from get import api

BIG = {'decor_boneking', 'decor_drake', 'decor_slimeking', 'own_fuel_barrel', 'own_shelf', 'own_coffin', 'own_quiver', 'own_sword_shield'}
def log(m): print(time.strftime('%H:%M:%S ') + m, flush=True)

def build(studio, name):
    while True:
        try:
            rid = create(studio, want='prop', image_path=f'pics/{name}.png', engine='pixal3d', front_and_back=True, stop_after_step='finished',
                         finish_detail='game' if name in BIG else 'light', advanced={'cleanup': 'fast', 'texture_size': 1024, 'surface_maps': False})['run_id']
            break
        except Exception as e:
            if 'Another job' not in str(e) and 'already being made' not in str(e): raise
            time.sleep(60)
    last, t0 = None, time.time()
    while True:
        time.sleep(30)
        try:
            d = studio.get(f'api/chains/{rid}')
        except Exception as e:
            log(f'{name}: poll failed ({type(e).__name__})'); continue
        key = (tuple(d.get('done', [])), d.get('current'), d.get('percent'))
        if key != last: last, t0 = key, time.time()
        if d.get('status') in ('done', 'error', 'cancelled'): return d
        if time.time() - t0 > 45 * 60:
            cancel_run(studio, run_id=rid)
            return {'status': 'error', 'error': 'stalled over 45 min, cancelled'}

studio = Studio()
log('started')
for name, _ in json.load(open('items.json')):
    if os.path.exists(f'models/{name}.glb'): continue
    t = time.time()
    try:
        d = build(studio, name)
        if d.get('status') != 'done':
            log(f'{name}: FAILED {str(d.get("error"))[-200:]}'); continue
        open(f'models/{name}.glb', 'wb').write(api(d['made']['finished']))
        log(f'{name}: DONE in {(time.time() - t) / 60:.0f} min')
    except Exception as e:
        log(f'{name}: FAILED {type(e).__name__}: {str(e)[-200:]}')
log('queue finished')
