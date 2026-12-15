#!/usr/bin/env python3
"""Character asset pass: restore raw PBR textures, trim unused clips, downscale textures, decimate, pack.

Run from anywhere (uses the repo beside this file; raw sources live in ../game_assets beside the repo):
  python3 tools/asset-work/characters/batch.py --only=Lira,Hero_m
  python3 tools/asset-work/characters/batch.py --dry-run
  GAME_ASSETS=/path/to/game_assets BLENDER_PATH=/path/to/blender GLTFPACK=/path/to/gltfpack python3 ...

Each character is processed in Blender (tools/asset-work/characters/optimize.py), then compressed with gltfpack
(-cc -kn -km -af 30) and written over assets/runtime/characters/<file>.glb with its manifest entry updated
(bytes, sha256, clips). Raw sources are never modified. See tools/asset-work/README.md.
"""
import argparse, hashlib, json, os, re, shutil, struct, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
CHARS = REPO / 'assets/runtime/characters'
MANIFEST = CHARS / 'manifest.json'
SOURCES = HERE / 'sources.json'
GAME_ASSETS = Path(os.environ.get('GAME_ASSETS', REPO.parent / 'game_assets'))
BLENDER = os.environ.get('BLENDER_PATH') or '/Applications/Blender.app/Contents/MacOS/Blender'
GLTFPACK = os.environ.get('GLTFPACK') or shutil.which('gltfpack') or str(Path.home() / 'image-to-3dlab/vendor/gltfpack/gltfpack')

HERO_CLIPS = [
    'attack', 'axeAttack', 'block', 'blockHit', 'bowShoot', 'castBuff', 'castChannel', 'castHeal', 'chop', 'combatIdle',
    'death', 'dig', 'dodgeBack', 'heavyAttack', 'hit', 'idle', 'jump', 'kick', 'mine', 'nodYes', 'pickUp', 'point',
    'prayer', 'run', 'shrug', 'skillBlast', 'skillPowerUp', 'skillProjectile', 'skillQuake', 'skillStorm',
    'skillThunderClap', 'skillWave', 'spearThrust', 'sprint', 'staffCast', 'stoneThrow', 'stunned', 'swordSlash',
    'talk', 'walk',
]
NPC_CLIPS = [
    'attack', 'block', 'blockHit', 'chop', 'death', 'dig', 'heavyAttack', 'hit', 'idle', 'mine', 'nodYes', 'pickUp',
    'point', 'prayer', 'run', 'shrug', 'stunned', 'swordSlash', 'talk', 'walk',
]
HEROES = {'Hero_m', 'Hero_f'}
# The ghost uses a multi-material look with no textures; LOD copies would mostly duplicate material groups, so it stays single-LOD.
NO_LOD = {'Lira_ghost'}
TARGET_TRIS = 21600
TEX_PX = 384


def glb_json(path):
    with open(path, 'rb') as f:
        magic, ver, total = struct.unpack('<4sII', f.read(12))
        if magic != b'glTF':
            raise ValueError(f'not a GLB: {path}')
        clen, ctype = struct.unpack('<II', f.read(8))
        return json.loads(f.read(clen))


def tris_of(j):
    return sum(j['accessors'][p['indices']]['count'] // 3 for m in j.get('meshes', []) for p in m.get('primitives', []) if 'indices' in p)


def lod_tris(j):
    """Triangles per LOD level; gltfpack keeps the LOD name/extras on a wrapper node above each mesh."""
    nodes = j.get('nodes', [])
    parent = {}
    for i, n in enumerate(nodes):
        for c in n.get('children', []):
            parent[c] = i
    out = {}
    for i, node in enumerate(nodes):
        if 'mesh' not in node:
            continue
        lvl = 0
        for x in (i, parent.get(i)):
            if x is None:
                continue
            nd = nodes[x]
            ex = (nd.get('extras') or {}).get('lod')
            if isinstance(ex, (int, float)):
                lvl = int(ex)
                break
            m = re.search(r'LOD(\d+)', nd.get('name') or '')
            if m:
                lvl = int(m.group(1))
                break
        mesh = j['meshes'][node['mesh']]
        tris = sum(j['accessors'][p['indices']]['count'] // 3 for p in mesh.get('primitives', []) if 'indices' in p)
        out[lvl] = out.get(lvl, 0) + tris
    return out


def map_roles(j):
    roles = set()
    for m in j.get('materials', []):
        pbr = m.get('pbrMetallicRoughness', {})
        if 'baseColorTexture' in pbr: roles.add('base')
        if 'metallicRoughnessTexture' in pbr: roles.add('mr')
        if 'normalTexture' in m: roles.add('normal')
    return roles


def run(cmd, **kw):
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, **kw)
    if r.returncode != 0:
        raise RuntimeError(f'command failed ({r.returncode}): {" ".join(map(str, cmd))}\n{r.stdout[-2000:]}')
    return r.stdout


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--only', default='', help='comma-separated character names')
    ap.add_argument('--dry-run', action='store_true', help='write outputs to a temp folder and leave the repo untouched')
    ap.add_argument('--keep-temp', action='store_true')
    ap.add_argument('--force', action='store_true', help='reprocess characters already marked with an F4 pass')
    args = ap.parse_args()

    only = [x.strip() for x in args.only.split(',') if x.strip()]
    sources = json.load(open(SOURCES))['characters']
    manifest = json.load(open(MANIFEST))
    entries = {e['name']: e for e in manifest['characters']}
    work = Path(tempfile.mkdtemp(prefix='starlight-char-batch-'))
    tmp_out = Path(tempfile.mkdtemp(prefix='starlight-char-out-'))
    staged = work / 'staged'
    staged.mkdir(exist_ok=True)
    pending = []
    rows = []
    try:
        for name, info in sources.items():
            if only and name not in only:
                continue
            entry = entries[name]
            if 'F4 pass' in (entry.get('source') or '') and not args.force:
                print(f'{name:12s} already processed; skip')
                continue
            out_runtime = CHARS / entry['file']
            runtime_j = glb_json(out_runtime)
            runtime_clips = {a.get('name') for a in runtime_j.get('animations', [])}
            keep = HERO_CLIPS if name in HEROES else NPC_CLIPS
            effective = sorted(set(keep) & runtime_clips) if info['mode'] == 'inject' else keep
            if not effective:
                print(f'{name}: no kept clips overlap; skipping')
                continue
            tex_px = 512 if name in HEROES else TEX_PX
            want_lod = name not in NO_LOD
            src = (GAME_ASSETS / info['source']) if info['mode'] == 'raw' else out_runtime
            if not src.exists():
                raise FileNotFoundError(src)
            # Decimate the source mesh (raw or runtime) down to the LOD0 budget; reprocessing an already trimmed
            # runtime file (inject mode) keeps its current LOD0.
            src_j = glb_json(src)
            src_tris = lod_tris(src_j).get(0, tris_of(src_j))
            ratio = min(1.0, TARGET_TRIS / src_tris) if src_tris > TARGET_TRIS else 1.0
            unpacked = work / f'{name}.unpacked.glb'
            packed = work / f'{name}.packed.glb'
            cmd = [BLENDER, '-b', '--factory-startup', '--python-exit-code', '1', '-P', str(HERE / 'optimize.py'), '--',
                   str(src), str(unpacked), str(tex_px), f'{ratio:.4f}', ','.join(effective)]
            if info['mode'] == 'inject':
                cmd.append('--inject=' + str(GAME_ASSETS / info['source']))
            if not want_lod:
                cmd.append('--lod=0')
            out = run(cmd)
            m = re.search(r'^@@JSON@@(.*)$', out, re.M)
            if not m:
                raise RuntimeError(f'{name}: Blender gave no summary\n{out[-1500:]}')
            summary = json.loads(m.group(1))
            out = run([GLTFPACK, '-i', str(unpacked), '-o', str(packed), '-cc', '-kn', '-km', '-ke', '-af', '30'])
            pj = glb_json(packed)
            names = sorted({a.get('name') for a in pj.get('animations', [])})
            roles = map_roles(pj)
            lods = lod_tris(pj)
            tris = lods.get(0, tris_of(pj))
            size = packed.stat().st_size
            already = 'F4 pass' in (entry.get('source') or '')
            # validation before anything is written over the runtime asset
            if not names:
                raise RuntimeError(f'{name}: no animations survived')
            bad = set(names) - set(effective)
            if bad:
                raise RuntimeError(f'{name}: unexpected clips {sorted(bad)}')
            if info['mode'] in ('raw', 'inject'):
                if not {'base', 'mr', 'normal'} <= roles:
                    raise RuntimeError(f'{name}: PBR maps missing after export: {sorted(roles)}')
                if len(pj.get('images', [])) != 3:
                    raise RuntimeError(f'{name}: expected 3 images, got {len(pj.get("images", []))}')
            if tris > TARGET_TRIS + 300:
                raise RuntimeError(f'{name}: LOD0 {tris} triangles exceeds target {TARGET_TRIS}')
            if want_lod:
                if set(lods) != {0, 1, 2}:
                    raise RuntimeError(f'{name}: expected LOD0/1/2, got {sorted(lods)}')
                l1, l2 = lods[1] / lods[0], lods[2] / lods[0]
                if not (0.35 <= l1 <= 0.65 and 0.1 <= l2 <= 0.35):
                    raise RuntimeError(f'{name}: LOD ratios off: {l1:.2f}, {l2:.2f}')
            elif set(lods) != {0}:
                raise RuntimeError(f'{name}: unexpected LOD meshes {sorted(lods)}')
            if not already and size >= entry['bytes']:
                raise RuntimeError(f'{name}: output {size} is not smaller than current {entry["bytes"]}')
            prev_bytes = entry['bytes']
            if args.dry_run:
                shutil.copyfile(packed, tmp_out / entry['file'])
            else:
                # Stage now; the runtime files and manifest are only replaced once every character validated.
                shutil.copyfile(packed, staged / entry['file'])
                lod_txt = ', LOD0/1/2' if want_lod else ''
                note = (f'; F4 pass: raw PBR maps (base/metalRough/normal), clips trimmed, texture 512{lod_txt}, gltfpack -cc -kn -km'
                        if info['mode'] in ('raw', 'inject') else f'; F4 pass: clips trimmed{lod_txt}, gltfpack -cc -kn -km')
                base_src = re.sub(r'; F4 pass:.*$', '', entry.get('source') or '')
                pending.append((entry['file'], out_runtime, size, hashlib.sha256(packed.read_bytes()).hexdigest(), names, base_src + note))
            rows.append((name, info['mode'], prev_bytes, size, tris, len(names), summary.get('removed', 0)))
            print(f'{name:12s} {info["mode"]:6s} {prev_bytes/1e6:.2f} -> {size/1e6:.2f} MB ({100*(size/prev_bytes-1):+.0f}%) '
                  f'lods={lods} clips={len(names)} removed={summary.get("removed",0)} maps={",".join(sorted(roles))}', flush=True)
        if not args.dry_run and pending:
            by_file = {e['file']: e for e in manifest['characters']}
            for file, runtime_path, size, sha, names, src_note in pending:
                shutil.copyfile(staged / file, runtime_path)
                e = by_file[file]
                e['bytes'] = size
                e['sha256'] = sha
                e['clips'] = names
                e['source'] = src_note
            MANIFEST.write_text(json.dumps(manifest, indent=1, ensure_ascii=False) + '\n')
        print(f'DONE {len(rows)} characters; wrote={not args.dry_run} manifest={MANIFEST}')
    finally:
        if not args.keep_temp:
            shutil.rmtree(work, ignore_errors=True)
            if args.dry_run:
                shutil.rmtree(tmp_out, ignore_errors=True)
        else:
            print('kept', work, tmp_out)


if __name__ == '__main__':
    main()
