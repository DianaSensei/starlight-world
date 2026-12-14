import json,struct,sys
# inject.py in.glb picture out.glb : swap the colour picture and drop the shine maps, nothing else touched
src,pic,out=sys.argv[1:]
b=open(src,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); BIN=b[28+n:]
assert len(j['materials'])==1
mat=j['materials'][0]; pbr=mat['pbrMetallicRoughness']; ti=pbr['baseColorTexture']['index']; t=j['textures'][ti]
ext='EXT_texture_webp'; si=t['source'] if 'source' in t else t['extensions'][ext]['source']
base_view=j['images'][si]['bufferView']
others=[im['bufferView'] for i,im in enumerate(j['images']) if i!=si]
new={base_view:open(pic,'rb').read(), **{v:b'\0\0\0\0' for v in others}}
# every stretch of the file's data that something points into, in order
refs=[]
for i,v in enumerate(j['bufferViews']):
    c=v.get('extensions',{}).get('EXT_meshopt_compression')
    if c and c['buffer']==0: refs.append((c.get('byteOffset',0),c['byteLength'],c,i))
    elif v['buffer']==0: refs.append((v.get('byteOffset',0),v['byteLength'],v,i))
data=bytearray()
for off,ln,d,i in sorted(refs,key=lambda r:r[0]):
    chunk=new.get(i,BIN[off:off+ln])
    while len(data)%4: data.append(0)
    d['byteOffset']=len(data); d['byteLength']=len(chunk); data+=chunk
while len(data)%4: data.append(0)
j['buffers'][0]['byteLength']=len(data)
mat.pop('normalTexture',None); pbr.pop('metallicRoughnessTexture',None); pbr['metallicFactor']=0; pbr['roughnessFactor']=0.95
pbr['baseColorTexture']['index']=0
j['textures']=[t]
if 'source' in t: t['source']=0
else: t['extensions'][ext]['source']=0
j['images']=[j['images'][si]]
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
open(out,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(data))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+bytes(data))
print(j['images'][0].get('mimeType'),len(b)//1024,'->',(28+len(js)+len(data))//1024,'KB')
