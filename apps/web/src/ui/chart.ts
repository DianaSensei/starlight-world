import type { ConView, Mirror } from '@starlight/net';
import { defaultPaint, hourAt, LANES, MAP, MAP_D, MAP_W, MATS, PAINTS, rotate, sunlight, v3, type Command, type Part, type Vec } from '@starlight/sim';
import { partPose } from '../view/machines';
import { el, fill, icon, show } from './dom';
import { farOf, legible, marksOf, onChart, turnOf, whereabouts, type Flag, type Mark, type MarkKind } from './marks';
import { frame } from './panels';

export interface ChartHost {
  readonly touch: boolean;
  m: Mirror;
  send(c: Command): void;
  close(): void;
  toast(kind: 'good' | 'bad' | 'info', text: string): void;
  /** Which way the player looks. */
  yaw(): number;
  /** Height of the ground or the water there. */
  ground(x: number, z: number): number;
  flag: { get(): Flag | null; set(f: Flag | null): void };
}

/** Pixels to a metre at the closest, and how much one notch of the wheel does. */
const CLOSEST = 9;
const NOTCH = 0.0022;
/** Seen from so near on the small things have names too, px to a metre. */
const NAMED = 5;
/** Pixels to a metre of what players built. */
const FINE = 6;
/** How often the signs move, ms. */
const EVERY = 200;
/** A finger that moved less than this only tapped, px. */
const TAP = 7;
/** How near a flag counts as reached, m: on an island, and at a single spot. */
const WIDE = 14;
const NEAR = 4.5;
/** Where the player looked last, for the next time: the middle, m, and px to a metre. */
let last: { x: number; z: number; k: number } | null = null;

const LANTERN: Record<string, string> = { village: '#ffc233', forge: '#ff6a5c', frost: '#58b4ff' };
/** What is not painted has the colour of its stuff. */
const STUFF: Partial<Record<Part['kind'], string>> = { iron: '#98a3b6', brick: '#bb6248', foundation: '#96969f', glass: '#bfe6f2', ice: '#d5f1ff', solar: '#31508f' };
const GROUPS: readonly { name: string; kinds: readonly MarkKind[] }[] = [
  { name: 'Việc của phố', kinds: ['goal', 'from', 'ask'] },
  { name: 'Bạn bè', kinds: ['mate'] },
  { name: 'Xe và thuyền', kinds: ['ride'] },
  { name: 'Các đảo', kinds: ['place'] },
  { name: 'Đường đua', kinds: ['race'] },
  { name: 'Dưới nước', kinds: ['reef'] },
];

const svg = (inner: string, box: string): HTMLElement => {
  const e = el('div.chart-svg');
  e.innerHTML = `<svg viewBox="${box}" preserveAspectRatio="none">${inner}</svg>`;
  return e;
};
/** The lanes of lanterns over the water. */
const lanes = (): HTMLElement => svg(LANES.map((l) => `<polyline points="${l.road.map((p) => `${p.x},${p.z}`).join(' ')}" fill="none" stroke="${LANTERN[l.id]}" stroke-width="3" stroke-dasharray="1 9" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`).join(''), `${MAP.x0} ${MAP.z0} ${MAP_W} ${MAP_D}`);

/** What players built, seen from above. */
function drawBuilt(g: CanvasRenderingContext2D, cons: readonly ConView[]): void {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  const all = cons.flatMap((c) => c.parts.map((p) => ({ p, pose: partPose(c, p) }))).filter(({ pose }) => pose.p.y > -2).sort((a, b) => a.pose.p.y - b.pose.p.y);
  for (const shade of [true, false]) {
    for (const { p, pose } of all) {
      const [u, v] = onChart(pose.p);
      const side = rotate(pose.q, v3(1, 0, 0));
      const flat = Math.abs(side.x) + Math.abs(side.z) > 0.3 ? side : rotate(pose.q, v3(0, 1, 0));
      const [x, y] = [u * MAP_W * FINE + (shade ? 1.6 : 0), v * MAP_D * FINE + (shade ? 1.8 : 0)];
      const turn = Math.atan2(flat.z, flat.x);
      g.setTransform(Math.cos(turn), Math.sin(turn), -Math.sin(turn), Math.cos(turn), x, y);
      g.fillStyle = shade ? 'rgb(10 14 40 / .4)' : (p.paint === defaultPaint(p.kind) && STUFF[p.kind]) || PAINTS[p.paint] || PAINTS[0];
      const half = FINE * 0.27;
      g.fillRect(-half, -half, half * 2, half * 2);
    }
  }
}

const face = (k: Mark): HTMLElement => {
  if (k.kind === 'me') {
    const e = el('div.chart-me');
    e.innerHTML = `<svg viewBox="-12 -12 24 24"><path d="M0-10 8.4 8 0 3.6-8.4 8Z" fill="${PAINTS[k.paint ?? 0]}" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
    return e;
  }
  if (k.paint !== undefined) return el('div.chart-bean', { style: { background: PAINTS[k.paint] ?? PAINTS[0] } }, el('i'), el('i'));
  return k.icon ? icon(k.icon, 'chart-ico') : el('i');
};

/** The map of the archipelago: where everything is, and a flag to be led to. */
export function chartPanel(h: ChartHost): HTMLElement {
  const day = el<'img'>('img', { src: './chart-day.webp', alt: '', draggable: false });
  const night = el<'img'>('img', { alt: '', draggable: false });
  // What stands on its foundations, and over it what can move: one car that drives does not have the whole town drawn anew.
  const layers = [true, false].map((anchored) => {
    const e = el<'canvas'>('canvas', { width: MAP_W * FINE, height: MAP_D * FINE });
    return { anchored, e, pen: e.getContext('2d'), key: '' };
  });
  const land = el('div.chart-land', el('div.chart-photo', day, night), ...layers.map((l) => l.e), lanes());
  const pins = el('div.chart-pins');
  const card = el('div.chart-card');
  const zoom = el('div.chart-zoom',
    el('button', { title: 'Xem gần hơn', 'aria-label': 'Xem gần hơn', onclick: () => step(1.5) }, '+'),
    el('button', { title: 'Xem xa hơn', 'aria-label': 'Xem xa hơn', onclick: () => step(1 / 1.5) }, '\u2212'),
    el('button', { onclick: () => home() }, 'Chỗ tôi'),
    el('button', { onclick: () => { eye = null; draw(); } }, 'Cả bản đồ'));
  const sea = el('div.chart-sea', land, pins, zoom);
  const list = el('div.chart-list.scroll');
  const side = el('div.chart-side', list, card);

  let eye = last;
  let picked: Mark | null = null;
  let marks: Mark[] = [];
  let [listKey, cardKey] = ['', ''];
  const pool = new Map<string, { e: HTMLElement; label: HTMLElement; wide: number; key: string }>();
  const me = (): Vec => h.m.players.get(h.m.you)?.track.p ?? v3();
  const fit = (): number => Math.min(sea.clientWidth / MAP_W, sea.clientHeight / MAP_D);

  /** The view that is shown: never past the edge of the sea, never further away than all of it. */
  const view = (): { x: number; z: number; k: number } => {
    const k = Math.min(CLOSEST, Math.max(fit(), eye?.k ?? 0));
    const hold = (v: number, a: number, long: number, room: number): number => (room >= long * k ? a + long / 2 : Math.min(a + long - room / k / 2, Math.max(a + room / k / 2, v)));
    return { k, x: hold(eye?.x ?? 0, MAP.x0, MAP_W, sea.clientWidth), z: hold(eye?.z ?? 0, MAP.z0, MAP_D, sea.clientHeight) };
  };
  const toScreen = (p: { x: number; z: number }, v = view()): [number, number] => [sea.clientWidth / 2 + (p.x - v.x) * v.k, sea.clientHeight / 2 + (p.z - v.z) * v.k];
  const toLand = (x: number, y: number, v = view()): { x: number; z: number } => ({ x: v.x + (x - sea.clientWidth / 2) / v.k, z: v.z + (y - sea.clientHeight / 2) / v.k });
  /** Closer or further, with the same place under the pointer. */
  const scale = (by: number, x = sea.clientWidth / 2, y = sea.clientHeight / 2): void => {
    const v = view();
    const p = toLand(x, y, v);
    const k = Math.min(CLOSEST, Math.max(fit(), v.k * by));
    eye = k <= fit() ? null : { k, x: p.x - (x - sea.clientWidth / 2) / k, z: p.z - (y - sea.clientHeight / 2) / k };
    draw();
  };
  const step = (by: number): void => scale(by, ...(picked ? toScreen(picked.at) : [undefined, undefined]) as [number, number]);
  const look = (p: Vec, k = Math.max(view().k, 0)): void => {
    eye = { x: p.x, z: p.z, k };
    draw();
  };
  const home = (): void => look(me(), Math.max(view().k, NAMED));

  const pick = (k: Mark | null): void => {
    picked = k;
    if (k) {
      // Only when it is out of sight does the map move.
      const [x, y] = toScreen(k.at);
      if (x < 30 || y < 30 || x > sea.clientWidth - 30 || y > sea.clientHeight - 60) return look(k.at);
    }
    draw();
  };
  const plant = (k: Mark): void => {
    h.flag.set({ name: k.name, at: { ...k.at }, con: k.con, r: k.kind === 'place' ? WIDE : NEAR });
    h.toast('info', `Đã cắm cờ: ${k.name}. Mũi tên trên màn hình chỉ đường tới đó.`);
    h.close();
  };

  const drawCard = (): void => {
    const k = picked;
    const flag = h.flag.get();
    const planted = !!k && !!flag && (k.kind === 'flag' || (k.con !== undefined ? k.con === flag.con : Math.hypot(k.at.x - flag.at.x, k.at.z - flag.at.z) < 0.5));
    const far = k ? farOf(k, me()) : '';
    const key = JSON.stringify([k?.id, k?.name, k?.line, far, planted, h.m.players.size]);
    if (key === cardKey) return;
    cardKey = key;
    card.classList.toggle('idle', !k);
    side.classList.toggle('picked', !!k);
    if (!k) return fill(card, el('p', h.touch ? 'Kéo để dời, chụm để xem gần. Chạm một chỗ để cắm cờ.' : 'Kéo để dời, lăn để xem gần. Bấm một chỗ để cắm cờ.'));
    fill(card,
      el('div.line', el('h3', k.name), k.kind !== 'me' && el('span.soft.num', far)),
      el('p', k.line),
      !!k.mats?.length && el('div.cost', ...k.mats.map((x) => el('span', icon(`m_${x}`, 'mini'), MATS[x].name))),
      k.kind !== 'me' && el('div.acts-row',
        planted ? el('button', { onclick: () => { h.flag.set(null); picked = null; draw(); } }, 'Nhổ cờ') : k.kind !== 'mate' && el('button.go', { onclick: () => plant(k) }, 'Cắm cờ'),
        k.who !== undefined && el('button.go', { onclick: () => { const { who } = k; h.close(); h.send({ c: 'visit', who: who! }); } }, 'Tới chỗ bạn ấy'),
        h.touch && el('button', { onclick: () => pick(null) }, 'Danh sách'),
        h.m.players.size > 1 && k.kind !== 'mate' && el('button', { onclick: () => { h.send({ c: 'ping', at: { ...k.at }, what: 'here' }); h.toast('info', 'Cả nhóm thấy chỗ này trong vài giây.'); } }, 'Chỉ cho bạn')));
  };
  const drawList = (): void => {
    const p = me();
    const rows = GROUPS.map((g) => ({ name: g.name, all: marks.filter((k) => g.kinds.includes(k.kind)).map((k) => ({ k, d: Math.round(Math.hypot(k.at.x - p.x, k.at.z - p.z) / 5) * 5 })) })).filter((g) => g.all.length);
    for (const g of rows) if (g.name !== 'Các đảo') g.all.sort((a, b) => a.d - b.d);
    const key = JSON.stringify([picked?.id, rows.map((g) => g.all.map(({ k, d }) => [k.id, k.name, d]))]);
    if (key === listKey) return;
    listKey = key;
    fill(list, ...rows.flatMap((g) => [el('h3', g.name), ...g.all.map(({ k, d }) => el(`button.chart-row.k-${k.kind}${k.id === picked?.id ? '.on' : ''}`, { onclick: () => pick(k) }, k.kind === 'place' ? null : face(k), el('span', k.name), el('span.soft.num', `${d} m`)))]));
  };

  const drawPins = (v: { x: number; z: number; k: number }): void => {
    const all = picked && !marks.some((k) => k.id === picked!.id) ? [...marks, picked] : marks;
    const gone = new Set(pool.keys());
    const boxes = all.map((k) => {
      gone.delete(k.id);
      const key = `${k.kind} ${k.name} ${k.icon} ${k.paint}`;
      let pin = pool.get(k.id);
      if (pin?.key !== key) {
        pin?.e.remove();
        const label = el('span', k.name);
        const e = el(`button.chart-pin.k-${k.kind}`, { title: k.name, onclick: () => pick(marks.find((x) => x.id === k.id) ?? k) }, k.kind === 'place' ? null : face(k), label);
        pins.append(e);
        pool.set(k.id, (pin = { e, label, wide: label.offsetWidth, key }));
      }
      if (k.kind === 'me') (pin.e.firstElementChild as HTMLElement).style.rotate = `${turnOf(k.yaw ?? 0).toFixed(2)}rad`;
      const [x, y] = toScreen(k.at, v);
      return { pin, k, x, y, wide: pin.wide };
    });
    for (const id of gone) {
      pool.get(id)!.e.remove();
      pool.delete(id);
    }
    const seen = legible(boxes.map((b) => ({ ...b, kind: b.k.kind, first: b.k.id === picked?.id, named: v.k >= NAMED })));
    boxes.forEach(({ pin, k, x, y }, i) => {
      const off = x < -40 || y < -20 || x > sea.clientWidth + 40 || y > sea.clientHeight + 40;
      show(pin.e, !off && seen[i] !== 'none');
      pin.e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      pin.e.style.zIndex = String(i + 1);
      pin.e.classList.toggle('mute', seen[i] === 'sign');
      pin.e.classList.toggle('on', k.id === picked?.id);
    });
  };

  const draw = (): void => {
    if (!sea.clientWidth) return;
    const v = view();
    last = eye;
    marks = marksOf(h.m, h.yaw(), h.flag.get());
    if (picked) picked = marks.find((k) => k.id === picked!.id) ?? (picked.id === 'here' ? picked : null);
    const [x, y] = toScreen({ x: MAP.x0, z: MAP.z0 }, v);
    Object.assign(land.style, { width: `${MAP_W * v.k}px`, height: `${MAP_D * v.k}px`, transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });
    const dark = 1 - Math.min(1, sunlight(hourAt(h.m.shown)) * 2.4);
    // The night is only fetched when somebody looks at the map in the dark.
    if (dark > 0.02 && !night.src) night.src = './chart-night.webp';
    night.style.opacity = dark.toFixed(2);
    sea.style.setProperty('--dark', dark.toFixed(2));
    for (const l of layers) {
      const cons = [...h.m.cons.values()].filter((c) => c.anchored === l.anchored);
      const key = cons.map((c) => { const p = c.parts[0] && partPose(c, c.parts[0]).p; return p ? `${c.id} ${c.rev} ${p.x.toFixed(1)} ${p.z.toFixed(1)}` : ''; }).join();
      if (!l.pen || key === l.key) continue;
      l.key = key;
      drawBuilt(l.pen, cons);
    }
    drawPins(v);
    drawCard();
    drawList();
    show(zoom.lastElementChild as HTMLElement, !!eye);
  };

  // ------------------------------------------------------------ hands
  const fingers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  const spot = (e: PointerEvent | WheelEvent): { x: number; y: number } => {
    const r = sea.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onLand = (e: Event): boolean => !(e.target as HTMLElement).closest('button, .chart-card');
  sea.addEventListener('pointerdown', (e) => {
    if (!onLand(e)) return;
    if (!fingers.size) moved = 0;
    fingers.set(e.pointerId, spot(e));
    sea.setPointerCapture(e.pointerId);
  });
  sea.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const now = spot(e);
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    moved += Math.hypot(now.x - was.x, now.y - was.y);
    fingers.set(e.pointerId, now);
    const v = view();
    if (other) scale(Math.hypot(now.x - other.x, now.y - other.y) / Math.max(20, Math.hypot(was.x - other.x, was.y - other.y)), other.x, other.y);
    else if (moved > TAP && eye) {
      eye = { k: v.k, x: v.x - (now.x - was.x) / v.k, z: v.z - (now.y - was.y) / v.k };
      draw();
    }
  });
  const lift = (e: PointerEvent): void => {
    if (!fingers.delete(e.pointerId) || fingers.size || moved > TAP || e.type !== 'pointerup') return;
    const { x, y } = spot(e);
    const p = toLand(x, y);
    const [u, v] = onChart(p);
    if (u < 0 || v < 0 || u > 1 || v > 1) return;
    const at = v3(p.x, Math.max(0, h.ground(p.x, p.z)), p.z);
    const there = whereabouts(at);
    pick({ id: 'here', kind: 'flag', name: `Điểm ở ${there}`, line: 'Cắm cờ để có mũi tên chỉ đường tới đây.', at, icon: 'beacon' });
  };
  sea.addEventListener('pointerup', lift);
  sea.addEventListener('pointercancel', lift);
  sea.addEventListener('wheel', (e) => {
    e.preventDefault();
    const { x, y } = spot(e);
    const by = e.deltaMode ? e.deltaY * 30 : e.deltaY;
    scale(Math.exp(-Math.max(-160, Math.min(160, by)) * (e.ctrlKey ? NOTCH * 4 : NOTCH)), x, y);
  }, { passive: false });

  // ------------------------------------------------------------- time
  const tick = (): void => {
    if (!sea.isConnected) return;
    draw();
    setTimeout(tick, EVERY);
  };
  requestAnimationFrame(tick);
  return frame('Bản đồ', null, el('div.chart', sea, side), h.close);
}
