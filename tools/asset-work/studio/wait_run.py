import json, sys, time
from get import api
while True:
    try:
        d = json.loads(api(f'api/chains/{sys.argv[1]}'))
        if d.get('status') in ('done', 'error', 'cancelled'): print('studio free:', d.get('title'), d.get('status')); break
    except Exception as e:
        print('poll failed', type(e).__name__, flush=True)
    time.sleep(30)
