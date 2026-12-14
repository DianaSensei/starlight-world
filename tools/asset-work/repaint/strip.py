import json,struct,sys,os
# strip.py name... : keep the colour picture as it is, only drop the shine maps
for name in sys.argv[1:]:
    d=f'all/{name}'; b=open(f'{d}/orig.glb','rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); rest=b[20+n:]
    for m in j['materials']:
        p=m.setdefault('pbrMetallicRoughness',{}); m.pop('normalTexture',None); p.pop('metallicRoughnessTexture',None); p['metallicFactor']=0; p['roughnessFactor']=0.95
    js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
    open(f'{d}/done.glb','wb').write(struct.pack('<4sII',b'glTF',2,20+len(js)+len(rest))+struct.pack('<I4s',len(js),b'JSON')+js+rest)
    if not os.path.exists(f'{d}/rel'):
        import subprocess
        f=subprocess.check_output(['git','-C',os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')),'ls-files',f'*/{name}.glb'],text=True).split()[0]
        open(f'{d}/rel','w').write(f)
    print('stripped',name)
