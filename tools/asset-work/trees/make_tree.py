"""Builds a game tree (GLB) from a Poly Haven (CC0) photoscanned tree.

  Blender -b --factory-startup -P tools/asset-work/trees/make_tree.py -- --species fruit [--out DIR] [--polyhaven DIR]

Poly Haven trees have 1-7 million triangles. The game wants roughly 10-20 thousand, so:
  * the woody parts (trunk, limbs, dead branches) are welded and decimated, UVs and textures kept;
  * the foliage (leaves, needle sprays) is thousands of small separate islands: a random subset is kept, each island
    becomes one quad that uses the island's own UV rectangle (so it keeps the scanned leaf picture) and is scaled up
    to fill the crown again;
  * Poly Haven leaf pictures are JPEG with a black background, so an alpha is made from brightness and the colour is
    spread outwards a few pixels (no black fringe);
  * options per species: brighter/greener leaves, red fruit, white birch bark, drooping cards (willow), removing the
    patch of ground that the scan carries at the foot.
The result has two meshes (bark, leaf) and optionally fruit; the leaf material is exported as alpha MASK.
Source files are never modified. Needs the assets downloaded with the Blender MCP `assets` tool (Poly Haven, CC0).
"""
import bpy, bmesh, sys, os, json, struct, random, math
import numpy as np

SPECIES = {
    # name: source folder/gltf, object in the file, output glb, foliage-material words, parameters
    "fruit": dict(src="island_tree_01", obj="island_tree_01_LOD0", out="tree_real_fruit.glb", keep=5200, fill=1.58,
                  trunk=6000, gain=(1.55, 1.5, 1.0), fruit=140, disc=True, drop="_branches"),
    "oak": dict(src="island_tree_02", obj="island_tree_02_LOD0", out="tree_real_oak.glb", keep=5600, fill=1.5,
                trunk=6000, gain=(1.5, 1.5, 1.0), disc=True, drop="_branches"),
    "birch": dict(src="tree_small_02", obj="tree_small_02_LOD0", out="tree_real_birch.glb", keep=4600, fill=1.45,
                  trunk=4500, gain=(1.55, 1.6, 1.0), bark_white=True, disc=True, drop="_branches"),
    "willow": dict(src="tree_small_02", obj="tree_small_02_LOD0", out="tree_real_willow.glb", keep=4600, fill=1.2,
                   trunk=4500, gain=(1.35, 1.6, 0.9), droop=2.6, disc=True, drop="_branches"),
    "dead": dict(src="island_tree_02", obj="island_tree_02_LOD0", out="tree_real_dead.glb", keep=0, fill=1.0,
                 trunk=9000, gain=(1, 1, 1), disc=True, drop="_branches", bare=True),
    "fir": dict(src="fir_tree_01", obj="fir_tree_01_c_LOD0", out="tree_real_fir.glb", keep=6500, fill=1.35,
                trunk=7000, gain=(2.1, 2.2, 1.7), disc=False, alpha="contrast", maxuv=0.3, maxscale=4.6),
    "pine": dict(src="pine_tree_01", obj="pine_tree_01_b_LOD0", out="tree_real_pine.glb", keep=6500, fill=1.35,
                 trunk=7000, gain=(2.0, 2.1, 1.7), disc=False, alpha="contrast", maxuv=0.3, maxscale=4.6),
}
FOLIAGE_WORDS = ("leaves", "twig")


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    d = {"out": os.path.abspath("out_trees"),
         "polyhaven": os.path.expanduser("~/Library/Application Support/rust-blender-mcp/assets/polyhaven")}
    i = 0
    while i < len(a):
        if a[i].startswith("--"):
            d[a[i][2:]] = a[i + 1]
            i += 2
        else:
            i += 1
    return d


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_tree(cfg, root):
    path = os.path.join(root, cfg["src"], "1k", cfg["src"] + "_1k.gltf")
    bpy.ops.import_scene.gltf(filepath=path)
    target = bpy.data.objects[cfg["obj"]]
    for o in list(bpy.data.objects):
        if o != target and o.type == "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.context.view_layer.update()
    target.parent = None
    return target


def islands(tri_verts, nverts):
    parent = np.arange(nverts)
    a, b, c = tri_verts[:, 0], tri_verts[:, 1], tri_verts[:, 2]
    for _ in range(200):
        m = np.minimum(np.minimum(parent[a], parent[b]), parent[c])
        changed = False
        for x in (a, b, c):
            old = parent[x].copy()
            np.minimum.at(parent, x, m)
            changed |= bool((parent[x] != old).any())
        parent = parent[parent]
        if not changed:
            break
    return parent


def leaf_image(mat, gain, mode="black"):
    """RGBA picture for the foliage material: alpha from brightness, colour spread outwards, colour gain applied."""
    nt = mat.node_tree
    tex = [n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image and "diff" in n.image.name][0]
    src = tex.image
    w, h = src.size
    px = np.array(src.pixels[:], dtype=np.float32).reshape(h, w, 4)
    rgb = px[..., :3]
    alpha = px[..., 3].copy()
    if alpha.min() > 0.99 and mode == "contrast":  # conifer sprigs: needles are darker than the smooth surround
        lum = rgb @ np.array([0.3, 0.59, 0.11], np.float32)
        r = 12
        cs = np.cumsum(np.cumsum(np.pad(lum, ((r + 1, r), (r + 1, r)), mode="edge"), 0), 1)
        box = (cs[2 * r + 1:, 2 * r + 1:] - cs[:-2 * r - 1, 2 * r + 1:] - cs[2 * r + 1:, :-2 * r - 1] + cs[:-2 * r - 1, :-2 * r - 1]) / ((2 * r + 1) ** 2)
        alpha = (lum < box * 0.95).astype(np.float32)
        blur = (alpha + np.roll(alpha, 1, 0) + np.roll(alpha, -1, 0) + np.roll(alpha, 1, 1) + np.roll(alpha, -1, 1)) / 5
        alpha = (blur > 0.4).astype(np.float32)
    elif alpha.min() > 0.99:  # JPEG, no alpha: black background
        alpha = (rgb.max(axis=2) > 0.06).astype(np.float32)
        blur = (alpha + np.roll(alpha, 1, 0) + np.roll(alpha, -1, 0) + np.roll(alpha, 1, 1) + np.roll(alpha, -1, 1)) / 5
        alpha = (blur > 0.5).astype(np.float32)
    col = rgb.copy()
    known = alpha > 0.5
    for _ in range(6):
        acc = np.zeros_like(col)
        cnt = np.zeros(known.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            k = np.roll(known, (dy, dx), (0, 1))
            acc += np.roll(col, (dy, dx), (0, 1)) * k[..., None]
            cnt += k
        fill = (~known) & (cnt > 0)
        col[fill] = acc[fill] / cnt[fill][..., None]
        known |= fill
    col = np.clip(col * np.array(gain, np.float32), 0, 1)
    im = bpy.data.images.new(mat.name + "_rgba", w, h, alpha=True)
    im.colorspace_settings.name = "sRGB"
    im.pixels.foreach_set(np.dstack([col, alpha]).astype(np.float32).reshape(-1))
    im.alpha_mode = "STRAIGHT"
    im.pack()
    tex.image = im
    mat.surface_render_method = "DITHERED"
    return im


def white_bark(mat):
    nt = mat.node_tree
    tex = [n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image and "diff" in n.image.name][0]
    src = tex.image
    w, h = src.size
    px = np.array(src.pixels[:], dtype=np.float32).reshape(h, w, 4)
    lum = px[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    lum = np.clip(np.power(lum, 0.85) * 2.4 + 0.12, 0, 1)
    out = np.dstack([lum * 0.97, lum * 0.97, lum * 0.92, np.ones_like(lum)]).astype(np.float32)
    im = bpy.data.images.new(mat.name + "_white", w, h, alpha=False)
    im.colorspace_settings.name = "sRGB"
    im.pixels.foreach_set(out.reshape(-1))
    im.pack()
    tex.image = im


def grey_bark(mat):
    nt = mat.node_tree
    tex = [n for n in nt.nodes if n.type == "TEX_IMAGE" and n.image and "diff" in n.image.name]
    if not tex:
        return
    src = tex[0].image
    w, h = src.size
    px = np.array(src.pixels[:], dtype=np.float32).reshape(h, w, 4)
    lum = px[..., :3] @ np.array([0.3, 0.59, 0.11], np.float32)
    lum = np.clip(np.power(lum, 0.9) * 1.35 + 0.04, 0, 1)
    out = np.dstack([lum * 1.0, lum * 0.95, lum * 0.88, np.ones_like(lum)]).astype(np.float32)
    im = bpy.data.images.new(mat.name + "_grey", w, h, alpha=False)
    im.colorspace_settings.name = "sRGB"
    im.pixels.foreach_set(out.reshape(-1))
    im.pack()
    tex[0].image = im


def make_cards(src, foliage_slots, cfg):
    me = src.data
    n_loops = len(me.loops)
    mi = np.empty(len(me.polygons), np.int32)
    me.polygons.foreach_get("material_index", mi)
    vi = np.empty(n_loops, np.int32)
    me.loops.foreach_get("vertex_index", vi)
    uv = np.empty(n_loops * 2, np.float32)
    me.uv_layers.active.data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    sel = np.isin(mi, foliage_slots)
    tri_loops = np.arange(n_loops).reshape(-1, 3)[sel].reshape(-1)
    tri_verts = vi.reshape(-1, 3)[sel]
    parent = islands(tri_verts, len(me.vertices))
    iso = parent[vi[tri_loops]]
    order = np.argsort(iso, kind="stable")
    groups = np.split(order, np.flatnonzero(np.diff(iso[order])) + 1)
    maxuv = cfg.get("maxuv")
    if maxuv:  # drop islands whose picture covers a large part of the atlas (several sprigs glued together)
        ok = []
        for g in groups:
            U = uv[tri_loops[g]]
            if (U.max(0) - U.min(0)).max() <= maxuv:
                ok.append(g)
        groups = ok
    total = len(groups)
    keep = min(cfg["keep"], total)
    scale = min(cfg.get("maxscale", 99), cfg["fill"] * math.sqrt(total / keep))
    random.seed(7)
    pick = random.sample(range(total), keep)
    droop = cfg.get("droop")
    verts, faces, uvs, centres = [], [], [], []
    for gi in pick:
        li = tri_loops[groups[gi]]
        P, U = co[vi[li]], uv[li]
        A = np.linalg.lstsq(np.c_[U, np.ones(len(U))], P, rcond=None)[0]
        umin, vmin = U.min(0)
        umax, vmax = U.max(0)
        corners = np.array([[umin, vmin], [umax, vmin], [umax, vmax], [umin, vmax]])
        Q = np.c_[corners, np.ones(4)] @ A
        cen = P.mean(axis=0)
        Q = cen + (Q - cen) * scale
        if droop:  # base edge (corners 0,1) stays, the tip (corners 2,3) hangs straight down
            length = np.linalg.norm(Q[3] - Q[0]) * droop
            wv = Q[1] - Q[0]
            wv[2] = 0
            if np.linalg.norm(wv) < 1e-6:
                wv = np.array([1e-3, 0, 0])
            base = (Q[0] + Q[1]) / 2
            D = np.array([0, 0, -length])
            Q = np.array([base - wv / 2, base + wv / 2, base + wv / 2 + D, base - wv / 2 + D])
        k = len(verts)
        verts.extend(Q.tolist())
        faces.append((k, k + 1, k + 2, k + 3))
        uvs.extend(corners.tolist())
        centres.append(cen)
    nm = bpy.data.meshes.new("leaf")
    nm.from_pydata(verts, [], faces)
    nm.uv_layers.new(name="UVMap").data.foreach_set("uv", np.array(uvs, np.float32).reshape(-1))
    nm.update()
    return nm, np.array(centres), total, keep, scale


def woody_mesh(src, woody_slots, target):
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in woody_slots], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    me = bpy.data.meshes.new("bark")
    bm.to_mesh(me)
    n = len(me.polygons)
    bm.free()
    ob = bpy.data.objects.new("bark", me)
    bpy.context.scene.collection.objects.link(ob)
    for s in src.material_slots:
        me.materials.append(s.material)
    md = ob.modifiers.new("d", "DECIMATE")
    md.decimate_type = "COLLAPSE"
    md.ratio = min(1.0, target / max(1, n))
    md.use_collapse_triangulate = True
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    ob.data = bpy.data.meshes.new_from_object(ev)
    ob.modifiers.remove(md)
    return ob, n


def remove_disc(ob):
    """The scan carries a patch of ground at the foot: drop faces that are low and far from the trunk axis."""
    me = ob.data
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    mid = (co[:, 2] > 0.5) & (co[:, 2] < 1.2)
    if mid.sum() < 10:
        return 0
    c = co[mid][:, :2].mean(0)
    r0 = np.percentile(np.linalg.norm(co[mid][:, :2] - c, axis=1), 90)
    bm = bmesh.new()
    bm.from_mesh(me)
    bad = []
    for f in bm.faces:
        p = f.calc_center_median()
        if p.z < 0.22 and math.hypot(p.x - c[0], p.y - c[1]) > r0 * 1.5:
            bad.append(f)
    bmesh.ops.delete(bm, geom=bad, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    return len(bad)


def add_fruit(centres, count, parent_ob):
    bm = bmesh.new()
    random.seed(11)
    for cen in random.sample(list(centres), min(count, len(centres))):
        r = random.uniform(0.045, 0.07)
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r, matrix=__import__("mathutils").Matrix.Translation(cen))
    me = bpy.data.meshes.new("fruit")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("fruit", me)
    bpy.context.scene.collection.objects.link(ob)
    m = bpy.data.materials.new("fruit")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.62, 0.035, 0.03, 1)
    b.inputs["Roughness"].default_value = 0.5
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    return ob


def patch_mask(path):
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    rest = b[20 + n:]
    for m in j["materials"]:
        if m.get("alphaMode") in ("BLEND", "MASK"):
            m["alphaMode"] = "MASK"
            m["alphaCutoff"] = 0.5
            m["doubleSided"] = True
    js = json.dumps(j, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    open(path, "wb").write(b"glTF" + struct.pack("<II", 2, 20 + len(js) + len(rest)) + struct.pack("<I", len(js)) + b"JSON" + js + rest)


def main():
    a = args()
    cfg = SPECIES[a["species"]]
    clear()
    src = import_tree(cfg, a["polyhaven"])
    names = [s.material.name for s in src.material_slots]
    foliage = [i for i, n in enumerate(names) if any(w in n for w in FOLIAGE_WORDS)]
    drop = cfg.get("drop")
    woody = [i for i in range(len(names)) if i not in foliage and not (drop and names[i].endswith(drop))]
    bare = cfg.get("bare")
    if bare:  # a dead tree: no foliage at all, the limbs are in the trunk mesh
        centres, total, keep, scale = np.zeros((0, 3)), 0, 0, 0
    else:
        cards, centres, total, keep, scale = make_cards(src, foliage, cfg)
        leaf_mat = src.material_slots[foliage[0]].material
        leaf_image(leaf_mat, cfg["gain"], cfg.get("alpha", "black"))
        cards.materials.append(leaf_mat)
        leaf = bpy.data.objects.new("leaf", cards)
        bpy.context.scene.collection.objects.link(leaf)
    bark, nwood = woody_mesh(src, woody, cfg["trunk"])
    if bare:  # grey, weathered wood
        for s_ in src.material_slots:
            if "branches" not in s_.material.name:
                grey_bark(s_.material)
    if cfg.get("bark_white"):
        for s in src.material_slots:
            if "trunk" in s.material.name:
                white_bark(s.material)
    removed = remove_disc(bark) if cfg.get("disc") else 0
    objs = [bark] if bare else [bark, leaf]
    if cfg.get("fruit"):
        objs.append(add_fruit(centres, cfg["fruit"], bark))
    # stand on z=0, centred on the trunk
    allv = np.concatenate([np.array([tuple(v.co) for v in o.data.vertices]) for o in objs])
    shift = np.array([-(allv[:, 0].min() + allv[:, 0].max()) / 2 if False else 0, 0, -allv[:, 2].min()])
    bco = np.array([tuple(v.co) for v in bark.data.vertices])
    low = bco[bco[:, 2] < bco[:, 2].min() + 0.4]
    shift[0], shift[1] = -low[:, 0].mean(), -low[:, 1].mean()
    for o in objs:
        for v in o.data.vertices:
            v.co.x += shift[0]; v.co.y += shift[1]; v.co.z += shift[2]
        o.data.update()
    bpy.data.objects.remove(src, do_unlink=True)
    for o in bpy.data.objects:
        o.select_set(o in objs)
    os.makedirs(a["out"], exist_ok=True)
    path = os.path.join(a["out"], cfg["out"])
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_image_format="WEBP",
                              export_yup=True, export_apply=True)
    patch_mask(path)
    tris = {o.name: len(o.data.polygons) * (2 if o.name == "leaf" else 1) for o in objs}
    size = os.path.getsize(path)
    print("@@RESULT@@" + json.dumps(dict(species=a["species"], foliage_islands=total, kept=keep, scale=round(scale, 2),
                                         woody_in=nwood, disc_faces_removed=removed, tris=tris, bytes=size, out=path)))


if __name__ == "__main__":
    main()
