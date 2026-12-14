import bpy,json,numpy as np
import os
S=os.path.dirname(os.path.abspath(__file__))
P=json.load(open(S+'/items.json')); W=384
sheet=np.ones((W*3,W*5,4),np.float32)
for i,(n,_) in enumerate(P):
    im=bpy.data.images.load(f'{S}/pics/{n}.png'); im.scale(W,W); a=np.array(im.pixels[:],np.float32).reshape(W,W,4)
    r,c=2-i//5,i%5; sheet[r*W:(r+1)*W,c*W:(c+1)*W]=a
o=bpy.data.images.new('s',W*5,W*3,alpha=True); o.pixels=sheet.ravel(); o.filepath_raw=S+'/sheet.png'; o.file_format='PNG'; o.save()
