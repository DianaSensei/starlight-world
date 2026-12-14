import json, sys
sys.path.insert(0, '.')
from get import api
def walk(o):
    if isinstance(o, dict):
        if 'made' in o: yield o
        for v in o.values(): yield from walk(v)
    elif isinstance(o, list):
        for v in o: yield from walk(v)
for r in walk(json.loads(api('api/chains'))):
    made = r.get('made') or {}
    if 'candle' in json.dumps(made) or 'barrel' in json.dumps(made):
        print(r.get('status'), json.dumps(made))
        if made.get('finished') and '--get' in sys.argv and 'candle' in made['finished']:
            try:
                b = api('output/' + made['finished']); open('models/own_candle.glb', 'wb').write(b); print('saved', len(b))
            except Exception as e:
                print('get failed', e)
