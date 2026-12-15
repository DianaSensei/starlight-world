import { useSyncExternalStore } from 'react';
import { npcFace, onFaceChange } from '@starlight/runtime/faceStore';

const frame = { flex: 'none', background: 'radial-gradient(circle at 50% 35%, #3a2f1c, #1a1510)', border: 'none', borderRadius: 8, display: 'block' } as const;

/** A resident's face: the model they wear in the world, photographed. A neutral letter tile shows until the photo is ready. */
export function Portrait({ id, scale = 2 }: { id: string; mood?: 'normal' | 'smile' | 'angry' | 'sad'; scale?: number }) {
  const photo = useSyncExternalStore(onFaceChange, () => npcFace(id));
  const size = { width: 72 * scale, height: 84 * scale };
  if (photo) return <img src={photo} alt={`Chân dung ${id}`} role="img" aria-label={`Chân dung ${id}`} style={{ ...size, ...frame, objectFit: 'cover' }} />;
  return (
    <div
      role="img"
      aria-label={`Chân dung ${id}`}
      style={{ ...size, ...frame, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d8c9a8', fontSize: Math.max(10, 28 * scale), fontWeight: 700, lineHeight: 1 }}
    >
      {id.slice(0, 1).toUpperCase()}
    </div>
  );
}
