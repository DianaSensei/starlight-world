import bpy,sys
src,out,kind=sys.argv[sys.argv.index('--')+1:]
im=bpy.data.images.load(src); im.pixels[0]; im.file_format=kind; im.filepath_raw=out; im.save(quality=92)
