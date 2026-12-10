/** Reading and rewriting GLB files (no Babylon: usable and testable anywhere). */
/** Reads a GLB from a data URL or a URL. */
export async function glbBytes(src: string): Promise<ArrayBuffer> {
  const r = await fetch(src);
  if (!r.ok) throw new Error(`${r.status} ${src.slice(0, 80)}`);
  return r.arrayBuffer();
}

/** Rewrites a GLB so that its only scene holds every root node, each named after the scene it came from. */
export function oneScene(buf: ArrayBuffer): ArrayBuffer {
  const dv = new DataView(buf);
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const scenes: { name?: string; nodes?: number[] }[] = json.scenes ?? [];
  if (scenes.length < 2) return buf;
  const roots: number[] = [];
  for (const s of scenes) {
    const ns = s.nodes ?? [];
    if (ns.length === 1) {
      if (s.name) json.nodes[ns[0]].name = s.name;
      roots.push(ns[0]);
    } else if (ns.length > 1) {
      json.nodes.push({ name: s.name ?? `scene${roots.length}`, children: ns });
      roots.push(json.nodes.length - 1);
    }
  }
  json.scenes = [{ name: 'all', nodes: roots }];
  json.scene = 0;
  const text = new TextEncoder().encode(JSON.stringify(json));
  const padded = new Uint8Array(Math.ceil(text.length / 4) * 4).fill(0x20);
  padded.set(text);
  const rest = new Uint8Array(buf, 20 + jsonLen);
  const out = new Uint8Array(20 + padded.length + rest.length);
  const odv = new DataView(out.buffer);
  out.set(new Uint8Array(buf, 0, 20));
  odv.setUint32(8, out.length, true);
  odv.setUint32(12, padded.length, true);
  out.set(padded, 20);
  out.set(rest, 20 + padded.length);
  return out.buffer;
}
