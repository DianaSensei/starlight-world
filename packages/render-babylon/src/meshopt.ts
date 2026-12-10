/**
 * Babylon decodes meshopt-compressed GLB (what gltfpack `-cc` writes, and every file in assets/runtime) with a script it
 * downloads from its own CDN by default. The game must not depend on a CDN, so the decoder from the `meshoptimizer`
 * package is served with the app and Babylon is pointed at it. The file is a UMD script that sets `self.MeshoptDecoder`.
 */
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression.js';

const decoderUrl = new URL('../../../node_modules/meshoptimizer/meshopt_decoder.cjs', import.meta.url).href;

let done = false;
export function useLocalMeshoptDecoder(): void {
  if (done) return;
  done = true;
  MeshoptCompression.Configuration = { decoder: { url: decoderUrl } };
}
