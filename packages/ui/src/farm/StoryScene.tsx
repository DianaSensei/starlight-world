/**
 * A story scene: a conversation along the bottom of the screen (arrival, a quiet night, a confession) with the world still visible behind it, dimmed a little and tinted by the scene's mood.
 * The tint and speaker come from dialogues.json; the answers are the same ones the resident's window shows,
 * and they change the story the same way. Keys 1–9 answer, Space or Enter finishes the typing.
 */
import { Coin } from './Window';
import { useEffect, useRef, useState } from 'react';
import type { Mood } from '@starlight/runtime/faceStore';
import { Portrait } from './Portrait';
import { TalkStyles, Typed, animationsOn } from './talkAnim';
import { CONTENT as C } from '@starlight/content/content';
import { choiceBlock, nodeText, speakerOf, visibleChoices } from '@starlight/sim/dialogue';
import { itemName, type VillageState } from '@starlight/sim/village';

const BACKDROPS: Record<string, string> = {
  day: 'linear-gradient(#7fb4d8, #cfe0b0 62%, #6a8a4a)',
  night: 'linear-gradient(#0b1030, #1c2450 60%, #10160f)',
  road: 'linear-gradient(#a08868, #6a5a40 55%, #2a2418)',
  lamp: 'radial-gradient(circle at 50% 42%, #7a5a1c, #1a1408 70%)',
  cellar: 'linear-gradient(#2a2622, #0c0a08)',
  forest: 'linear-gradient(#2c3e2a, #12200f 70%, #0a120a)',
  dream: 'linear-gradient(#3a2a5a, #0e0a1c 70%)',
};

const sheet = { background: 'rgba(16,12,6,.82)', borderRadius: 14, padding: '12px 18px' };

/** One fixed layout for the whole scene: the portrait slot and the text box have the same fixed height (long text scrolls inside), the answers float above the row instead of pushing it,
 * and the only animation is opacity, so nothing moves from one line to the next. */
/** The portrait keeps its own slot beside the text box (never positioned from its own size, so it cannot shift when the talking bob starts); it is smaller on short or narrow windows. */
const LAYOUT_CSS = `
@keyframes vrpg-ss-fade { from { opacity: 0; } to { opacity: 1; } }
.vrpg-ss-row { position: relative; width: min(820px, 100%); display: flex; align-items: flex-end; gap: 10px; }
.vrpg-ss-sheet { height: 168px; box-sizing: border-box; overflow-y: auto; scrollbar-width: none; }
.vrpg-ss-sheet::-webkit-scrollbar { display: none; }
.vrpg-ss-choices { position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); display: grid; gap: 6px; }
.vrpg-ss-choices button { animation: vrpg-ss-fade .2s ease-out both; }
.vrpg-ss-portrait { flex: 0 0 auto; width: 144px; height: 168px; display: flex; align-items: flex-end; justify-content: center; overflow: hidden; }
.vrpg-ss-portrait > div { transform-origin: bottom center; }
@media (max-height: 760px), (max-width: 700px) { .vrpg-ss-sheet { height: 112px; } .vrpg-ss-portrait { width: 96px; height: 112px; } .vrpg-ss-portrait > div { transform: scale(.667); } }
@media (max-height: 520px), (max-width: 460px) { .vrpg-ss-sheet { height: 76px; padding: 6px 10px !important; } .vrpg-ss-portrait { width: 64px; height: 76px; } .vrpg-ss-portrait > div { transform: scale(.444); } }`;

export function StoryScene({ v, dialogue, onChoose, onClose }: { v: VillageState; dialogue: string; onChoose(dialogue: string, node: string, choice: number): boolean; onClose(): void }) {
  const d = C.dialogueById.get(dialogue)!;
  const [node, setNode] = useState(d.start);
  const [done, setDone] = useState(false); // all the words are on screen
  const anim = useRef(animationsOn()).current;
  const n = d.nodes[node];
  const who = speakerOf(d, node);
  const resident = C.residentById.get(who);
  const mood: Mood = n.mood ?? 'normal';
  const text = nodeText(v, d, node, C);
  const shown = !anim || done;
  const tint = BACKDROPS[n.backdrop ?? 'day'] ?? BACKDROPS.day;

  const choose = (i: number) => {
    const c = n.choices[i];
    if (!c || choiceBlock(v, d, c, C) || !onChoose(d.id, node, i)) return;
    if (c.next) {
      setNode(c.next);
      setDone(false);
    } else onClose();
  };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!shown) setDone(true);
        else if (visibleChoices(v, d, node, C).length === 1) choose(visibleChoices(v, d, node, C)[0].i);
      } else if (shown && /^[1-9]$/.test(e.key)) choose(visibleChoices(v, d, node, C)[Number(e.key) - 1]?.i ?? -1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return (
    <div role="dialog" aria-label="Cảnh truyện" onClick={() => !shown && setDone(true)} style={{ position: 'fixed', inset: 0, zIndex: 60, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 8, padding: 'clamp(8px, 2vw, 20px)', background: `linear-gradient(to bottom, rgba(8,6,16,.10) 0%, rgba(8,6,16,.22) 55%, rgba(8,6,16,.55) 100%)`, transition: 'background .6s' }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, background: tint, opacity: 0.2, pointerEvents: 'none', transition: 'background .6s' }} />
      <TalkStyles />
      <style>{LAYOUT_CSS}</style>
      <div className="vrpg-ss-row" data-testid="ss-row">
        {resident && (
          <div className="vrpg-ss-portrait" data-testid="ss-portrait">
            <div>
              <Portrait id={who} mood={mood} scale={2} />
            </div>
          </div>
        )}
        <div className="vrpg-ss-sheet" data-testid="ss-sheet" style={{ ...sheet, flex: 1, minWidth: 0, color: '#f1e6c8' }}>
          {who !== 'narrator' && <div style={{ fontSize: 12, color: '#ffd166', marginBottom: 4 }}>{who === 'you' ? 'Bạn' : (resident?.name ?? who)}</div>}
          <div style={{ fontSize: 16, lineHeight: 1.6, fontStyle: who === 'narrator' ? 'italic' : 'normal' }}>{shown ? text : <Typed key={node} text={text} animate onDone={() => setDone(true)} />}</div>
        </div>
      {shown && (
        <div className="vrpg-ss-choices" data-testid="ss-choices">
          {visibleChoices(v, d, node, C).map(({ c, i }, pos) => {
            const block = choiceBlock(v, d, c, C);
            return (
              <button key={`${node}:${i}`} type="button" disabled={!!block} title={block ?? undefined} onClick={() => choose(i)} style={{ background: 'rgba(42,36,24,.92)', color: block ? '#7a7264' : c.end ? '#ffd166' : '#e8e2d4', border: 'none', borderRadius: 10, padding: '10px 14px', fontFamily: 'inherit', fontSize: 14, textAlign: 'left', cursor: block ? 'default' : 'pointer' }}>
                {c.end ? '▸ ' : `${pos + 1}. `}
                {c.text}
                {c.cost ? <span style={{ marginLeft: 8, fontSize: 12 }}>(
                  {c.cost.gold ? <Coin n={c.cost.gold} /> : null}
                  {c.cost.gold && Object.keys(c.cost.items ?? {}).length ? ', ' : ''}
                  {Object.entries(c.cost.items ?? {}).map(([k, q]) => `${q} ${itemName(k, C)}`).join(', ')})</span> : null}
                {block ? <span style={{ marginLeft: 8, fontSize: 12 }}>({block})</span> : null}
              </button>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
