import json,struct,subprocess,os,shutil
from PIL import Image
R=os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..')); P=os.path.dirname(os.path.abspath(__file__))
B='/Applications/Blender.app/Contents/MacOS/Blender'
def head(b):
    n=struct.unpack('<I',b[12:16])[0]; return json.loads(b[20:20+n])
def original(rel,rev):
    ptr=subprocess.check_output(['git','-C',R,'show',f'{rev}:{rel}'])
    if ptr.startswith(b'version https://git-lfs'): ptr=subprocess.run(['git','-C',R,'lfs','smudge'],input=ptr,capture_output=True,check=True).stdout
    return ptr
todo=[]
for f in subprocess.check_output(['git','-C',R,'ls-files','*.glb'],text=True).split():
    mats=head(open(f'{R}/{f}','rb').read()).get('materials',[])
    if any('normalTexture' in m or 'metallicRoughnessTexture' in m.get('pbrMetallicRoughness',{}) for m in mats): todo.append((f,None))
todo+=[('assets/runtime/characters/Hero_m.glb','bbeb706^')]
barrel=subprocess.check_output(['git','-C',R,'ls-files','*prop_barrel.glb'],text=True).split()
todo+=[(barrel[0],'bbeb706^')]
for rel,rev in todo:
    name=os.path.basename(rel)[:-4]; d=f'{P}/all/{name}'
    if os.path.exists(f'{d}/done.glb'): continue
    try:
        shutil.rmtree(d,ignore_errors=True); os.makedirs(d)
        b=original(rel,rev) if rev else open(f'{R}/{rel}','rb').read()
        open(f'{d}/orig.glb','wb').write(b)
        j=head(b); assert len(j['materials'])==1, f"{len(j['materials'])} materials"
        subprocess.run(['npx','--yes','@gltf-transform/cli','copy',f'{d}/orig.glb',f'{d}/m.gltf'],check=True,capture_output=True)
        out=subprocess.run([B,'-b','--python',f'{P}/flat2.py','--',d],capture_output=True,text=True,timeout=900).stdout
        assert 'INKED' in out, out[-600:]
        t=j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]
        si=t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))
        mime=j['images'][si]['mimeType']; kind={'image/webp':'WEBP','image/jpeg':'JPEG','image/png':'PNG'}[mime]
        Image.open(f'{d}/flat.png').convert('RGB').save(f'{d}/pic',kind,quality=90)
        subprocess.run(['/usr/bin/python3',f'{P}/inject.py',f'{d}/orig.glb',f'{d}/pic',f'{d}/done.glb'],check=True,capture_output=True)
        open(f'{d}/rel','w').write(rel); print('ok',name,flush=True)
    except Exception as e:
        print('FAIL',name,str(e)[-300:],flush=True)
print('BATCH END',flush=True)
