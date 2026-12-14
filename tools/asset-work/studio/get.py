import json, os, urllib.request
tok = json.load(open(os.path.expanduser('~/.claude.json')))['mcpServers']['assetfurnace-main']['env']['I3D_STUDIO_TOKEN']
BASE = os.environ.get('ASSETFURNACE_URL') or json.load(open(os.path.expanduser('~/.claude.json')))['mcpServers']['assetfurnace-main']['env']['ASSETFURNACE_URL']
def api(path, data=None):
    r = urllib.request.Request(BASE + '/' + path.lstrip('/'), data=data, headers={'Authorization': 'Bearer ' + tok, **({'Content-Type': 'application/json'} if data else {})})
    return urllib.request.urlopen(r, timeout=120).read()
