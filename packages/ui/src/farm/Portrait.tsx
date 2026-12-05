import { useEffect, useRef, useSyncExternalStore } from 'react';
import { portraitSprite, type Mood } from '@starlight/runtime/portrait';
import { npcFace, onFaceChange } from '@starlight/runtime/faceStore';

const frame = { flex: 'none', background: 'radial-gradient(circle at 50% 35%, #3a2f1c, #1a1510)', border: 'none', borderRadius: 8, display: 'block' } as const;

/** A resident's face: the model they wear in the world, photographed (the drawn pixel bust shows until it is ready, or for a resident with no model). */
export function Portrait({ id, mood = 'normal', scale = 2 }: { id: string; mood?: Mood; scale?: number }) {
  const photo = useSyncExternalStore(onFaceChange, () => npcFace(id));
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || photo) return;
    const src = portraitSprite(id, mood, scale);
    cv.width = src.width;
    cv.height = src.height;
    const g = cv.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(src, 0, 0);
  }, [id, mood, scale, photo]);
  const size = { width: 72 * scale, height: 84 * scale };
  if (photo) return <img src={photo} alt={`Chân dung ${id}`} role="img" aria-label={`Chân dung ${id}`} style={{ ...size, ...frame, objectFit: 'cover' }} />;
  return <canvas ref={ref} role="img" aria-label={`Chân dung ${id}`} style={{ ...size, ...frame, imageRendering: 'pixelated' }} />;
}
