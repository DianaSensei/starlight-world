import sys,os,subprocess
# rows of 8 frames (missing ones repeat the last), one row per item
items=sys.argv[1].split(','); out=sys.argv[2]
args=['ffmpeg','-y','-loglevel','error']; f=''; n=0
single=all(i.endswith(':idle0') for i in items)
files=[]
for it in items:
    wp,nm=it.split(':')[:2]
    fs=[f'clips/{wp}_{nm}_{i}.png' for i in range(1 if single else 8)]
    files+=fs
for x in files: args+=['-i',x]
for k in range(len(files)): f+=f'[{k}]scale=200:214[v{k}];'
cols=len(items) if single else 8
lay=[]
for k in range(len(files)): lay.append(f'{(k%cols)*200}_{(k//cols)*214}')
f+=''.join(f'[v{k}]' for k in range(len(files)))+f'xstack=inputs={len(files)}:layout={"|".join(lay)}:fill=black[o]'
subprocess.run(args+['-filter_complex',f,'-map','[o]','-frames:v','1',out],check=True)
