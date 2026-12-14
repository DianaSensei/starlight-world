import subprocess,sys,os,shutil
from PIL import Image
P=os.getcwd(); B='/Applications/Blender.app/Contents/MacOS/Blender'
out=sys.argv[1]; rows=[]
for n in sys.argv[2:]:
    d=f'{P}/all/{n}'
    subprocess.run(['npx','--yes','@gltf-transform/cli','copy',f'{d}/done.glb',f'{d}/done.gltf'],check=True,capture_output=True)
    subprocess.run([B,'-b','--python',f'{P}/flatview.py','--',f'{d}/cmp.png',f'{d}/m.gltf' if os.path.exists(f'{d}/m.gltf') else f'{d}/done.gltf',f'{d}/done.gltf'],capture_output=True)
    rows.append(Image.open(f'{d}/cmp.png').convert('RGB').resize((720,480)))
W=Image.new('RGB',(1440,480*((len(rows)+1)//2)),'white')
for i,r in enumerate(rows): W.paste(r,(720*(i%2),480*(i//2)))
W.save(out)
