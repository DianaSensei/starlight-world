import type { ConView, Mirror } from '@starlight/net';
import { clamp, coldness, fireness, RESIDENTS, v3, type Command, type Terrain, type Vec } from '@starlight/sim';
import type { Hud } from '../ui/hud';
import type { Flag } from '../ui/marks';
import type { Talk } from '../ui/talk';
import type { WorldView } from '../view/world';
import type { Eye } from './camera';
import type { Link } from './link';
import { placeAt } from './music';
import { strain } from './pilot';
import type { Sound } from './sound';
import { washOf } from './water';

/** What is heard and what sparkles when something happens in the town. */
export function cues(view: WorldView, terrain: Terrain, sound: Sound, hud: Hud, talk: Talk, eye: Eye): void {
  [view.onBang, view.onStep] = [(p) => sound.bang(p), (s) => sound.step(s, terrain, view.seasons.weather)];
  view.seasons.onRumble = (far) => sound.thunder(far);
  // Stalls that come up one after the other sound like a wall that somebody builds: a note higher each time.
  view.growth.onRise = (at) => sound.events([{ t: 'place', at }]);
  view.pops.onCoin = (_, no) => {
    sound.earn(no);
    hud.gain();
  };
  view.town.onLight = (p, paint, no) => {
    sound.lantern(p, no);
    if (Math.hypot(p.x - eye.pos.x, p.z - eye.pos.z) < 90) view.fx.sparks(p, 12, 1.8, paint, 0.7, 1);
  };
  talk.onVoice = (p, letter) => sound.babble(p, p.color, RESIDENTS.find((r) => r.name === p.name)?.size ?? 1.2, letter);
  talk.onGift = (p, how) => {
    view.folk.react(p, how);
    if (how !== 'no') view.fx.sparks(v3(p.x, p.y + 1.3, p.z), how === 'love' ? 22 : 9, 1.7, how === 'love' ? 8 : 3, 0.9, 2);
  };
  view.shoppers.onPay = (p, xu) => {
    hud.paid(p, xu);
    sound.coin(p);
    view.fx.sparks(v3(p.x, p.y + 0.5, p.z), 5, 1.6, 3, 0.5, 3);
  };
}

/** What there is to be heard where somebody stands: the place, the weather, the machine under them, `rides` m/s fast. */
export function hear({ sound, m, view, eye, terrain, night, speed, rides }: { sound: Sound; m: Mirror; view: WorldView; eye: Eye; terrain: Terrain; night: number; speed: number; rides: number }, me: Vec, ride: ConView | undefined, dt: number): void {
  const ground = terrain.at(me.x, me.z);
  const seaside = clamp(1 - (ground - 0.5) / 3.5, 0, 1) * clamp(1 - me.y / 25, 0, 1);
  sound.frame({
    ear: eye.pos, yaw: eye.yaw, place: placeAt(me), seaside, height: me.y, power: ride ? strain(ride) : 0, speed, night, fire: fireness(me.x, me.z), cold: coldness(me.x, me.z),
    wash: washOf(m, ride, me, ground, rides), breath: eye.diving ? m.me.air / m.me.lung : null, ...view.seasons.heard(me), land: terrain,
  });
  sound.reels(m, dt, view.kites.singing);
  sound.drum(view.folk.drummer, m.shown);
}

/** The chat with everything it sets going. */
export function chats(hud: Hud, sound: Sound, { link, cmd, close }: { link: () => Link; cmd: (c: Command) => void; close: () => void }): void {
  const { chatter } = hud;
  Object.assign(chatter, {
    onSend: (text: string, here: boolean) => {
      if (!link().holds) hud.note({ kind: 'bad', text: 'Đang mất mạng, tin chưa gửi được.' });
      else link().send({ t: 'chat', text, here });
      return link().holds;
    },
    onWrites: (on: boolean) => link().send({ t: 'writes', on }),
    onEmote: (e: number) => cmd({ c: 'emote', e }),
    onVisit: (who: number) => cmd({ c: 'visit', who }),
    onFlag: (f: Flag) => {
      hud.flag = f;
      hud.note({ kind: 'good', text: `Đã cắm cờ ở ${f.name}. Theo biển hồng mà đi.` });
    },
    onClose: close,
    onVoice: (at: Vec, colour: number, letter: number) => sound.babble(at, colour, 1, letter),
    onLine: () => sound.word(),
  } satisfies Partial<typeof chatter>);
}
