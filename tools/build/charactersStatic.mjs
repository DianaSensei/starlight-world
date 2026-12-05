import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

/**
 * Serves `assets/runtime/characters/*.glb` at `<base>characters/` in dev and copies them into the build, so the
 * realistic set of characters (about 6 MB each) is fetched only when it is used instead of being inlined in the bundle.
 */
export function charactersStatic(root) {
  const dir = path.join(root, 'assets/runtime/characters');
  let base = '/';
  return {
    name: 'starlight-characters-static',
    configResolved(c) {
      base = c.base.endsWith('/') ? c.base : `${c.base}/`;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        const m = url.startsWith(`${base}characters/`) && url.endsWith('.glb') ? path.basename(url) : null;
        const file = m ? path.join(dir, m) : null;
        if (!file || !existsSync(file)) return next();
        res.setHeader('Content-Type', 'model/gltf-binary');
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      if (!existsSync(dir)) return;
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.glb') && x !== 'Hero_m.glb')) {
        this.emitFile({ type: 'asset', fileName: `characters/${f}`, source: readFileSync(path.join(dir, f)) });
      }
    },
  };
}
