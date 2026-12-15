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
    'attack', 'axeAttack', 'block', 'blockHit', 'chop', 'clap', 'combatIdle', 'death', 'dig', 'dodgeBack', 'drawWeapon',
    'getUp', 'heavyAttack', 'hit', 'idle', 'jump', 'kick', 'mine', 'nodYes', 'pickUp', 'point', 'prayer', 'run',
    'shakeNo', 'sheatheWeapon', 'shrug', 'sitIdle', 'sprint', 'stunned', 'swordSlash', 'talk', 'walk',
]
HEROES = {'Hero_m', 'Hero_f'}
TARGET_TRIS = 21600
TEX_PX = 512


def glb_json(path):
    with open(path, 'rb') as f:
        magic, ver, total = struct.unpack('<4sII', f.read(12))
        if magic != b'glTF':
            raise ValueError(f'not a GLB: {path}')
        clen, ctype = struct.unpack('<II', f.read(8))
        return json.loads(f.read(clen))


def tris_of(j):
    return sum(j['accessors'][p['indices']]['count'] // 3 for m in j.get('meshes', []) for p in m.get('primitives', []) if 'indices' in p)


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
            runtime_tris = tris_of(runtime_j)
            runtime_clips = {a.get('name') for a in runtime_j.get('animations', [])}
            keep = HERO_CLIPS if name in HEROES else NPC_CLIPS
            effective = sorted(set(keep) & runtime_clips) if info['mode'] == 'inject' else keep
            if not effective:
                print(f'{name}: no kept clips overlap; skipping')
                continue
            tex_px = TEX_PX
            ratio = min(1.0, TARGET_TRIS / runtime_tris) if runtime_tris > TARGET_TRIS else 1.0
            src = (GAME_ASSETS / info['source']) if info['mode'] == 'raw' else out_runtime
            if not src.exists():
                raise FileNotFoundError(src)
            unpacked = work / f'{name}.unpacked.glb'
            packed = work / f'{name}.packed.glb'
            cmd = [BLENDER, '-b', '--factory-startup', '--python-exit-code', '1', '-P', str(HERE / 'optimize.py'), '--',
                   str(src), str(unpacked), str(tex_px), f'{ratio:.4f}', ','.join(effective)]
            if info['mode'] == 'inject':
                cmd.append('--inject=' + str(GAME_ASSETS / info['source']))
            out = run(cmd)
            m = re.search(r'^@@JSON@@(.*)$', out, re.M)
            if not m:
                raise RuntimeError(f'{name}: Blender gave no summary\n{out[-1500:]}')
            summary = json.loads(m.group(1))
            out = run([GLTFPACK, '-i', str(unpacked), '-o', str(packed), '-cc', '-kn', '-km', '-af', '30'])
            pj = glb_json(packed)
            names = sorted({a.get('name') for a in pj.get('animations', [])})
            roles = map_roles(pj)
            tris = tris_of(pj)
            size = packed.stat().st_size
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
                raise RuntimeError(f'{name}: {tris} triangles exceeds LOD0 target {TARGET_TRIS}')
            if size >= entry['bytes']:
                raise RuntimeError(f'{name}: output {size} is not smaller than current {entry["bytes"]}')
            if args.dry_run:
                dest = tmp_out / entry['file']
                shutil.copyfile(packed, dest)
            else:
                shutil.copyfile(packed, out_runtime)
                entry['bytes'] = size
                entry['sha256'] = hashlib.sha256(packed.read_bytes()).hexdigest()
                entry['clips'] = names
                note = ('; F4 pass: raw PBR maps (base/metalRough/normal), clips trimmed, texture 512, gltfpack -cc -kn -km'
                        if info['mode'] in ('raw', 'inject') else '; F4 pass: clips trimmed, gltfpack -cc -kn -km')
                if 'F4 pass' not in (entry.get('source') or ''):
                    entry['source'] = (entry.get('source') or '') + note
            rows.append((name, info['mode'], entry['bytes'], size, tris, len(names), summary.get('removed', 0)))
            print(f'{name:12s} {info["mode"]:6s} {entry["bytes"]/1e6:.2f} -> {size/1e6:.2f} MB (-{100*(1-size/entry["bytes"]):.0f}%) '
                  f'tris={tris} clips={len(names)} removed={summary.get("removed",0)} maps={",".join(sorted(roles))}', flush=True)
        if not args.dry_run and rows:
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
