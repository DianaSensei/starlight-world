/**
 * The quests tab of a resident's window, the same for every resident: the story quests that are theirs
 * (what to do, how far you are, the reward, where to go), a button to hand over goods when that is the task,
 * and the request they have for you today.
 */
import { CONTENT as C, type QuestReward } from '@starlight/content/content';
import { KIND_ICON, KIND_LABEL, placeWord, questsFor, type QuestEntry } from '@starlight/sim/quests';
import { holdingFor } from '@starlight/sim/social';
import { itemName, type VillageState } from '@starlight/sim/village';
import { SmallButton } from './FarmHud';
import { ItemIcon } from './ui';

const muted = { color: '#b0a792', fontSize: 12, lineHeight: 1.45 } as const;
const card = (state: QuestEntry['state']) => ({
  display: 'grid',
  gridTemplateColumns: '26px 1fr auto',
  gap: 8,
  alignItems: 'center',
  background: state === 'active' ? '#2a2418' : '#1d1915',
  opacity: state === 'upcoming' ? 0.6 : state === 'done' ? 0.75 : 1,
  borderRadius: 8,
  padding: '6px 8px',
});

const rewardRow = (r: QuestReward | undefined) =>
  r && (r.gold || r.items || r.page) ? (
    <span style={{ ...muted, display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      🎁
      {r.gold ? <span>{r.gold} ●</span> : null}
      {Object.entries(r.items ?? {}).map(([k, n]) => (
        <span key={k} style={{ display: 'inline-flex', gap: 3, alignItems: 'center' }}>
          <ItemIcon k={k} size={12} tip />
          {n}
        </span>
      ))}
      {r.page ? <span>📜</span> : null}
    </span>
  ) : null;

/** Small windows: the hand-over button drops under the text, hints and finished/upcoming details fold away, padding shrinks. */
const COMPACT_CSS = `
@media (max-width: 560px), (max-height: 600px) {
  .vrpg-q { grid-template-columns: 22px 1fr !important; padding: 4px 6px !important; gap: 4px 6px !important; }
  .vrpg-q > .vrpg-q-act { grid-column: 2; justify-self: start; }
  .vrpg-q > .vrpg-q-act:empty { display: none; }
  .vrpg-q .vrpg-q-hint, .vrpg-q-note { display: none; }
  .vrpg-q[data-quest="done"] .vrpg-q-sub, .vrpg-q[data-quest="upcoming"] .vrpg-q-sub { display: none; }
}`;

export function QuestPane({ v, npc, onDeliver, onTurnIn }: { v: VillageState; npc: string; onDeliver(): void; onTurnIn(): void }) {
  const { entries, doneBefore } = questsFor(v, npc, C);
  const req = v.npcs[npc]?.request;
  const goods = (m: Record<string, number>) =>
    Object.entries(m).map(([k, n]) => (
      <span key={k} style={{ display: 'inline-flex', gap: 4, alignItems: 'center', marginRight: 6 }}>
        <ItemIcon k={k} size={14} tip />
        {n} {itemName(k, C)}
      </span>
    ));
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <style>{COMPACT_CSS}</style>
      <div style={{ display: 'grid', gap: 4 }}>
        <div style={{ ...muted, textTransform: 'uppercase', letterSpacing: 0.8, fontSize: 11 }}>Nhiệm vụ cốt truyện</div>
        {entries.length === 0 && <div style={muted}>Không có nhiệm vụ nào lúc này.</div>}
        {entries.map((e) => {
          const where = e.state === 'active' ? placeWord(e.target, C) : null;
          return (
            <div key={e.key} className="vrpg-q" style={card(e.state)} data-quest={e.state}>
              <span title={KIND_LABEL[e.kind]} style={{ fontSize: 18, textAlign: 'center' }}>
                {e.state === 'done' ? '✓' : KIND_ICON[e.kind]}
              </span>
              <span style={{ minWidth: 0, fontSize: 13, lineHeight: 1.45 }}>
                <span style={{ color: e.state === 'active' ? '#ffd166' : '#e8e2d4' }}>{e.text}</span>
                <div className="vrpg-q-sub" style={muted}>
                  {KIND_LABEL[e.kind]}
                  {e.progress && e.progress.need > 1 ? ` · ${e.progress.have}/${e.progress.need}` : ''}
                  {where ? ` · 📍 ${where}` : ''}
                  {e.hasConversation ? <span className="vrpg-q-hint"> · ❗ có chuyện cần nói (tab Trò chuyện)</span> : ''}
                </div>
                {e.state !== 'done' && rewardRow(e.reward)}
              </span>
              <span className="vrpg-q-act">
                {e.state === 'active' && e.give ? (
                  <SmallButton primary={e.give.enough} disabled={!e.give.enough} onClick={onTurnIn}>
                    Nộp {e.give.key === 'gold' ? `${e.give.qty} ●` : `${e.give.qty} ${itemName(e.give.key, C)}`}
                  </SmallButton>
                ) : null}
              </span>
            </div>
          );
        })}
        {doneBefore > 0 && <div style={muted}>✓ Đã hoàn thành {doneBefore} nhiệm vụ của người này trong các chương trước.</div>}
      </div>

      <div style={{ display: 'grid', gap: 4 }}>
        <div style={{ ...muted, textTransform: 'uppercase', letterSpacing: 0.8, fontSize: 11 }}>Việc nhờ hôm nay</div>
        {req ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
            <span style={{ flex: 1 }}>
              {goods({ [req.item]: req.qty })} <span style={muted}>(có {holdingFor(v, req.item)})</span>
            </span>
            <span style={{ color: '#ffd166' }}>+{req.gold} ●</span>
            <SmallButton primary={holdingFor(v, req.item) >= req.qty} onClick={onDeliver} disabled={holdingFor(v, req.item) < req.qty}>
              Giao
            </SmallButton>
          </div>
        ) : (
          <div style={muted}>✓ Đã giao hôm nay. Mai có việc mới.</div>
        )}
        <div className="vrpg-q-note" style={muted}>Giao xong: +{C.social.requestPoints} điểm thân thiết, và vàng. Việc nhờ cũng có trên bảng tin.</div>
      </div>
    </div>
  );
}
