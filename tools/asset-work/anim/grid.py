import bpy,numpy as np,sys,os
x,y,w,h=500,120,300,340
sheet=np.ones((h*4,w*6,4),np.float32)
for i in range(24):
    p=os.path.abspath(f'u{i}.jpg')
    if not os.path.exists(p): continue
    im=bpy.data.images.load(p); W,H=im.size
    a=np.array(im.pixels[:],np.float32).reshape(H,W,4); r,c=i//6,i%6
    sheet[(3-r)*h:(4-r)*h,c*w:(c+1)*w]=a[H-y-h:H-y,x:x+w]
o=bpy.data.images.new('s',w*6,h*4,alpha=True); o.pixels=sheet.ravel(); o.filepath_raw=os.path.abspath('ugrid.png'); o.file_format='PNG'; o.save()
