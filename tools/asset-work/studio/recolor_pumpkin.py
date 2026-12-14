import json,struct,io,sys,numpy as np
from PIL import Image
src,out=sys.argv[1:]
b=open(src,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); BIN=b[28+n:]
t=j['textures'][j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]
v=j['bufferViews'][j['images'][t['source']]['bufferView']]; o=v.get('byteOffset',0)
a=np.array(Image.open(io.BytesIO(BIN[o:o+v['byteLength']])).convert('RGB').convert('HSV')).astype(float)
h,s,val=a[...,0],a[...,1],a[...,2]
stem=(h>50)&(h<130)&(s>40)
# skin: one warm orange hue, grey patches get the same saturation; keep the painted light and shade
h[~stem]=19; s[~stem]=215+np.clip(s[~stem]-128,-40,40)*0.3; val[~stem]=np.clip(val[~stem]*1.25+10,0,255)
Image.fromarray(a.astype(np.uint8),'HSV').convert('RGB').save(out)
