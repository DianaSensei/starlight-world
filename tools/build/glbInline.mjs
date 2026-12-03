import path from 'node:path';
import { readFileSync } from 'node:fs';

// `import url from './model.glb?inline'` gives the file as a base64 data URL: a plugin is one
// file with no folder to serve a model from.
export const glbInline = {
  name: 'devtool-glb-inline',
  enforce: 'pre',
  resolveId(id, importer) {
    if (!id.endsWith('.glb?inline') || !importer) return null;
    return path.resolve(path.dirname(importer), id);
  },
  load(id) {
    if (!id.endsWith('.glb?inline')) return null;
    const bytes = readFileSync(id.slice(0, -'?inline'.length));
    return `export default ${JSON.stringify(`data:model/gltf-binary;base64,${bytes.toString('base64')}`)};`;
  },
};

