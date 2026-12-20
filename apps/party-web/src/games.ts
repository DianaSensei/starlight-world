import { GAME_IDS, type GameId } from '@starlight/party-sim';

export interface GameInfo {
  id: GameId;
  name: string;
  /** One line shown in the picker. */
  blurb: string;
  /** What the bottom of the screen says while playing. */
  hint: string;
}

export const GAMES: readonly GameInfo[] = [
  { id: 'collapse', name: 'Sàn sụp', blurb: 'Đứng lâu một ô là ô đó sụp. Người cuối cùng còn đứng là thắng.', hint: 'Chạy liên tục, đẩy người khác ra mép' },
  { id: 'stars', name: 'Tranh sao', blurb: 'Nhặt nhiều sao nhất trong 60 giây. Rơi khỏi sàn mất nửa số sao.', hint: 'Nhặt sao, đẩy người cầm nhiều sao ra mép' },
  { id: 'sweep', name: 'Thanh quét', blurb: 'Hai thanh quay ngày càng nhanh hất bạn đi. Sàn sụp dần từ mép. Trụ lâu nhất thắng.', hint: 'Chạy trước thanh quét hoặc đứng ở giữa' },
];

export const gameInfo = (id: GameId): GameInfo => GAMES.find((g) => g.id === id) ?? GAMES[0];

/** Whatever is in the address (?game=stars), or the first game. */
export const gameFromQuery = (raw: string | null): GameId => (GAME_IDS as readonly string[]).includes(raw ?? '') ? (raw as GameId) : 'collapse';
