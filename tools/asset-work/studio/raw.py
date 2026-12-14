import json, sys, os
sys.path.insert(0, '.')
from get import api
def walk(o):
    if isinstance(o, dict):
        if 'made' in o: yield o
        for v in o.values(): yield from walk(v)
    elif isinstance(o, list):
        for v in o: yield from walk(v)
os.makedirs('raw', exist_ok=True)
for r in walk(json.loads(api('api/chains'))):
    m = (r.get('made') or {}).get('model')
    if not m or not m.startswith(('own-', 'decor-', 'mushrooms')): continue
    name = m.split('__')[0].replace('-', '_')
    if os.path.exists(f'raw/{name}.glb'): continue
    b = api('output/' + m); open(f'raw/{name}.glb', 'wb').write(b); print(name, len(b))
