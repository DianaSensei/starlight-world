import bpy,numpy as np,sys
a=sys.argv[sys.argv.index('--')+1:]; out=a[0]; x,y,w,h=map(int,a[1:5]); files=a[5:]
sheet=np.ones((h,w*len(files),4),np.float32)
for i,f in enumerate(files):
    im=bpy.data.images.load(__import__('os').path.abspath(f)); W,H=im.size
    p=np.array(im.pixels[:],np.float32).reshape(H,W,4)
    sheet[:,i*w:(i+1)*w]=p[H-y-h:H-y,x:x+w]
o=bpy.data.images.new('s',w*len(files),h,alpha=True); o.pixels=sheet.ravel(); o.filepath_raw=__import__('os').path.abspath(out); o.file_format='PNG'; o.save()
