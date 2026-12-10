/** Whether people are drawn as the realistic models or the chibi KayKit figures (a setting, `pref:chars`, kept on the server with the others). */
export type CharStyle = 'real' | 'chibi';
const KEY = 'starlight-world:pref:chars';

function readStyle(): CharStyle {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw !== null && raw !== undefined && JSON.parse(raw) === 'chibi' ? 'chibi' : 'real';
  } catch {
    return 'real';
  }
}
let style: CharStyle = readStyle();
export const getCharStyle = (): CharStyle => style;
export function setCharStyle(s: CharStyle): void {
  style = s;
}
