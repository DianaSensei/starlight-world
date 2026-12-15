"""Blender side of the character PBR pass (run through tools/asset-work/characters/batch.py).

Usage:
  Blender -b --factory-startup -P optimize.py -- <src.glb> <out.glb> <tex_px> <decimate_ratio> <clips|ALL> [--inject=<raw_with_maps.glb>]

- raw source: imports the GLB (which already has baseColor + metallicRoughness + normal maps).
- inject mode: imports the runtime GLB (all current clips/rig) and adds the baseColor, metallicRoughness and normal
  images extracted from a raw GLB that has the same UVs and skeleton (Hero_m / Hero_f).
- Keeps only actions whose name is in the clip list, scales textures larger than tex_px, decimates the skinned mesh
  when decimate_ratio < 1, and exports JPEG textures to keep the GLB small.
"""
import bpy, bmesh, json, os, struct, sys, tempfile, shutil

args = sys.argv[sys.argv.index('--') + 1:]
src, dst, tex_px, ratio = args[0], args[1], int(args[2]), float(args[3])
clips = args[4]
inject = None
for a in args[5:]:
    if a.startswith('--inject='):
        inject = a.split('=', 1)[1]
keep = None if clips == 'ALL' else set(clips.split(','))


def read_glb(path):
    with open(path, 'rb') as f:
        magic, ver, total = struct.unpack('<4sII', f.read(12))
        if magic != b'glTF':
            raise ValueError(f'not a GLB: {path}')
        clen, ctype = struct.unpack('<II', f.read(8))
        j = json.loads(f.read(clen))
        blen, btype = struct.unpack('<II', f.read(8))
        bdata = f.read(blen)
    return j, bdata


def extract_maps(path):
    """Pull out the baseColor, metallicRoughness and normal images of the first material as temp files."""
    j, bdata = read_glb(path)
    mat = j['materials'][0]
    pbr = mat.get('pbrMetallicRoughness', {})
    roles = {
        'base': pbr.get('baseColorTexture', {}).get('index'),
        'mr': pbr.get('metallicRoughnessTexture', {}).get('index'),
        'normal': mat.get('normalTexture', {}).get('index'),
    }
    out = {}
    for role, ti in roles.items():
        if ti is None:
            raise ValueError(f'{path}: material has no {role} texture')
        img = j['images'][j['textures'][ti]['source']]
        bv = j['bufferViews'][img['bufferView']]
        data = bdata[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
        ext = '.jpg' if img.get('mimeType') == 'image/jpeg' else '.png'
        p = os.path.join(TMPDIR, f'{role}{ext}')
        with open(p, 'wb') as f:
            f.write(data)
        out[role] = p
    return out


TMPDIR = tempfile.mkdtemp(prefix='starlight-char-')
try:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    before_actions = len(bpy.data.actions)
    before_tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons) > 1000)

    if inject:
        maps = extract_maps(inject)
        raw_base = bpy.data.images.load(maps['base'], check_existing=False)
        raw_orm = bpy.data.images.load(maps['mr'], check_existing=False)
        raw_orm.colorspace_settings.name = 'Non-Color'
        raw_nrm = bpy.data.images.load(maps['normal'], check_existing=False)
        raw_nrm.colorspace_settings.name = 'Non-Color'
        for mat in bpy.data.materials:
            if not mat.use_nodes or not mat.node_tree:
                continue
            nt = mat.node_tree
            bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bsdf is None:
                continue
            base_tex = None
            for l in nt.links:
                if l.to_node == bsdf and l.to_socket.name == 'Base Color' and l.from_node.type == 'TEX_IMAGE':
                    base_tex = l.from_node
                    break
            if base_tex is None:
                continue
            base_tex.image = raw_base
            mapping = None
            for l in nt.links:
                if l.to_node == base_tex and l.to_socket.name == 'Vector' and l.from_node.type == 'MAPPING':
                    mapping = l.from_node
                    break
            if mapping is None:
                raise ValueError(f'{mat.name}: base texture has no Mapping node to reuse')
            # clear old roughness/metallic/normal links
            for sock in ('Roughness', 'Metallic', 'Normal'):
                for l in list(bsdf.inputs[sock].links):
                    nt.links.remove(l)
            orm_node = nt.nodes.new('ShaderNodeTexImage')
            orm_node.image = raw_orm
            orm_node.label = 'ORM'
            nt.links.new(mapping.outputs['Vector'], orm_node.inputs['Vector'])
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(orm_node.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
            nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
            nrm_node = nt.nodes.new('ShaderNodeTexImage')
            nrm_node.image = raw_nrm
            nrm_node.label = 'Normal'
            nt.links.new(mapping.outputs['Vector'], nrm_node.inputs['Vector'])
            nmap = nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(nrm_node.outputs['Color'], nmap.inputs['Color'])
            nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])

    # Remove actions outside the kept clip list.
    for o in bpy.data.objects:
        if o.animation_data:
            o.animation_data.action = None
    removed = 0
    if keep is not None:
        for a in list(bpy.data.actions):
            base = a.name.split('|')[-1]
            if base not in keep:
                bpy.data.actions.remove(a)
                removed += 1

    # Scale textures down for the iso view (the game never shows a character at full screen).
    for img in bpy.data.images:
        if img.size[0] > tex_px or img.size[1] > tex_px:
            img.scale(min(tex_px, img.size[0]), min(tex_px, img.size[1]))

    # Decimate the skinned mesh (vertex groups are interpolated by the collapse).
    decimated = []
    if ratio < 1.0:
        for o in bpy.data.objects:
            if o.type == 'MESH' and len(o.data.polygons) > 1000:
                bpy.context.view_layer.objects.active = o
                m = o.modifiers.new('dec', 'DECIMATE')
                m.ratio = ratio
                m.use_collapse_triangulate = True
                if bpy.ops.object.modifier_apply(modifier=m.name) != {'FINISHED'}:
                    raise RuntimeError(f'decimate failed on {o.name}')
                decimated.append([o.name, len(o.data.polygons)])

    bpy.ops.export_scene.gltf(
        filepath=dst,
        export_format='GLB',
        export_animations=True,
        export_animation_mode='ACTIONS',
        export_skins=True,
        export_image_format='JPEG',
        export_jpeg_quality=86,
    )
    after_tris = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons) > 1000)
    print('@@JSON@@' + json.dumps({
        'src': src,
        'dst': dst,
        'actionsBefore': before_actions,
        'actionsAfter': len(bpy.data.actions),
        'removed': removed,
        'trisBefore': before_tris,
        'trisAfter': after_tris,
        'decimated': decimated,
        'images': [[i.name, list(i.size)] for i in bpy.data.images if i.size[0] > 0],
        'bytes': os.path.getsize(dst),
    }))
finally:
    shutil.rmtree(TMPDIR, ignore_errors=True)
