/** The HUD's own line icons: one stroke weight and one colour each, so the screen reads as one set (emoji differ per system). */
const PATHS = {
  bag: <><path d="M5 9h14l-1 11H6L5 9Z" /><path d="M9 9V7a3 3 0 0 1 6 0v2" /><path d="M9 13h6" /></>,
  hammer: <><path d="m14 5 5 5-3 3-5-5Z" /><path d="M12.5 9.5 4 18l2 2 8.5-8.5" /></>,
  book: <><path d="M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1Z" /><path d="M12 6v13" /></>,
  chart: <><path d="M4 20h16" /><path d="M7 20v-7M12 20V6M17 20v-10" /></>,
  flag: <><path d="M6 21V4" /><path d="M6 5h12l-3 4 3 4H6" /></>,
  search: <><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></>,
  target: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  rotateLeft: <><path d="M5 12a7 7 0 1 0 2-5" /><path d="M7 3v4h4" /></>,
  rotateRight: <><path d="M19 12a7 7 0 1 1-2-5" /><path d="M17 3v4h-4" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  up: <><path d="M12 19V6" /><path d="m6 11 6-6 6 6" /></>,
  heart: <path d="M12 20S4 15 4 9.5A4 4 0 0 1 12 7a4 4 0 0 1 8 2.5C20 15 12 20 12 20Z" />,
  bolt: <path d="M13 3 5 14h6l-1 7 8-11h-6Z" />,
  drop: <path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11Z" />,
  coin: <><circle cx="12" cy="12" r="8" /><path d="M12 8v8M9.5 10h4a1.5 1.5 0 0 1 0 3h-3" /></>,
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? 'currentColor'} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ display: 'block', flexShrink: 0 }}>
      {PATHS[name]}
    </svg>
  );
}
