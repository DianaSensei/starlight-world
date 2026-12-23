import type { ConView, Mirror } from '@starlight/net';
import { addScaled, dot, len, partDef, sub, type Command, type Part, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import type { Eye } from './camera';
import type { Tip } from './hands';

interface End {
  con: ConView;
  part: Part;
  p: Vec;
}
/** How far a wire can be handled, metres from the bean. */
const REACH = 7.5;
/** Ends this close to the reticle are taken even when something stands in front of them, radians: by a click, and by a sweep, which must not catch what it only passes. */
const NEAR = 0.3;
const SWEEP = 0.075;

const sends = (p: Part): boolean => !!partDef(p.kind).output;
const takes = (p: Part): boolean => !!partDef(p.kind).input || p.kind === 'gyro';

/** Signal wires: from one part that sends to any number that listen, one by one or in a single sweep. */
export class Wiring {
  from: { con: number; part: number } | null = null;
  /** Everything a wire could start from or run to right now. */
  ends: { p: Vec; hot: boolean }[] = [];
  /** Where the end in hand hangs. */
  loose: Vec | null = null;
  private hot: End | null = null;
  private off = 0;
  /** Parts met since the button went down, and the wires laid to them. */
  private readonly met = new Set<number>();
  private laid = 0;

  constructor(private readonly m: Mirror, private readonly eye: Eye, private readonly send: (c: Command) => void) {}

  reset(): void {
    this.from = null;
    this.rest();
  }
  /** Nothing is shown while another tool is in hand. */
  rest(): void {
    this.ends = [];
    this.loose = null;
    this.hot = null;
  }

  private list(me: Vec): End[] {
    const { from, m } = this;
    const out: End[] = [];
    for (const con of m.cons.values()) {
      if (from && con.id !== from.con) continue;
      for (const part of con.parts) {
        if (from ? part.id === from.part || !takes(part) : !sends(part)) continue;
        const { p } = partPose(con, part);
        if (len(sub(p, me)) < REACH) out.push({ con, part, p });
      }
    }
    return out;
  }

  aim(target: { con: ConView; part: Part } | null, me: Vec): Tip {
    const { eye, m } = this;
    // The machine, or the part the wire hangs on, may be gone by now.
    const source = this.from && m.cons.get(this.from.con)?.byId.get(this.from.part);
    if (!source) this.from = null;
    const all = this.list(me);
    let best = NEAR;
    this.hot = null;
    for (const e of all) {
      const v = sub(e.p, eye.pos);
      const along = dot(v, eye.dir);
      const off = e.part === target?.part ? 0 : along > 0.2 ? len(addScaled(v, eye.dir, -along)) / along : 9;
      if (off >= best) continue;
      best = this.off = off;
      this.hot = e;
    }
    const { hot } = this;
    this.ends = all.map((e) => ({ p: e.p, hot: e === hot }));
    this.loose = source ? hot?.p ?? addScaled(eye.pos, eye.dir, Math.max(2.5, len(sub(me, eye.pos)) + 1.2)) : null;
    const name = hot ? partDef(hot.part.kind).name : 'Dây tín hiệu';
    if (!source) {
      if (hot) return { title: name, lines: ['Giữ rồi quét qua mọi thứ cần nhận tín hiệu, hoặc bấm từng cái.'], keys: [['Chuột trái', 'Nối từ đây']] };
      return { title: name, lines: [all.length ? 'Ngắm vào một chấm hồng: đó là nơi phát tín hiệu.' : 'Quanh đây chưa có gì phát tín hiệu. Đặt ghế lái, công tắc hoặc cảm biến trước.'], keys: [] };
    }
    const w = hot && hot.con.wires.find((x) => x.a === source.id && x.b === hot.part.id);
    const tip: Tip = { title: hot ? name : `Dây từ ${partDef(source.kind).name}`, lines: [], keys: [['Chuột phải', 'Thôi']] };
    if (hot) tip.keys.unshift(['Chuột trái', !w ? 'Nối dây' : w.s === 1 ? 'Đảo chiều' : 'Gỡ dây']);
    else tip.lines.push(all.length ? 'Giữ chuột quét qua các chấm xanh để nối cả loạt.' : 'Máy này chưa có gì nhận tín hiệu. Muốn nối sang máy khác thì dùng Bộ đàm.');
    if (this.laid > 1) tip.lines.push(`Lần quét này nối ${this.laid} dây.`);
    return tip;
  }

  /** Left button. While it stays down, every new part the reticle meets gets a wire. */
  click(held: boolean): void {
    const { hot, from } = this;
    if (!held) {
      this.met.clear();
      this.laid = 0;
    }
    if (!hot || this.met.has(hot.part.id) || (held && this.off > SWEEP)) return;
    if (!from) {
      if (held) return;
      this.from = { con: hot.con.id, part: hot.part.id };
      this.met.add(hot.part.id);
      return;
    }
    this.met.add(hot.part.id);
    // A sweep only adds. Turning a wire round or taking it off needs a click of its own.
    const there = hot.con.wires.some((x) => x.a === from.part && x.b === hot.part.id);
    if (held && there) return;
    if (!there) this.laid++;
    this.send({ c: 'wire', con: from.con, a: from.part, b: hot.part.id });
  }
}
