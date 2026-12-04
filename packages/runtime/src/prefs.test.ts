import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detachPrefs, getPref, setPref, syncPrefs } from './prefs';

const sent: Array<Record<string, string | null>> = [];
let online = true;
const sink = { send: (v: Record<string, string | null>) => (online ? (sent.push(v), true) : false) };

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  sent.length = 0;
  online = true;
});
afterEach(() => {
  detachPrefs();
  vi.useRealTimers();
});

describe('prefs', () => {
  it("takes the server's copy over this browser's, and sends what only this browser has", () => {
    localStorage.setItem('starlight-world:hud:goals', '{"x":1,"y":2}');
    localStorage.setItem('starlight-world:hud:clock', '{"x":5,"y":5}');
    localStorage.setItem('starlight-world:lan-key:mai', 'secret'); // never synced
    syncPrefs({ 'hud:goals': '{"x":9,"y":9}' }, sink);
    expect(getPref('hud:goals')).toBe('{"x":9,"y":9}');
    expect(sent).toEqual([{ 'hud:clock': '{"x":5,"y":5}' }]);
  });

  it('batches rapid changes into one message with the last value', () => {
    syncPrefs({}, sink);
    setPref('hud:goals', '{"x":1,"y":0}');
    setPref('hud:goals', '{"x":2,"y":0}');
    setPref('zoom', '3');
    expect(sent).toEqual([]);
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([{ 'hud:goals': '{"x":2,"y":0}', zoom: '3' }]);
  });

  it('keeps a change made while offline and wins over the server on the next sync', () => {
    syncPrefs({ 'hud:goals': '{"x":1,"y":1}' }, sink);
    online = false;
    setPref('hud:goals', '{"x":7,"y":7}');
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([]);
    online = true;
    syncPrefs({ 'hud:goals': '{"x":1,"y":1}' }, sink);
    expect(getPref('hud:goals')).toBe('{"x":7,"y":7}');
    expect(sent).toEqual([{ 'hud:goals': '{"x":7,"y":7}' }]);
  });

  it('forgets a key with null, and ignores writes that change nothing', () => {
    syncPrefs({ 'hud:goals': '{"x":1,"y":1}' }, sink);
    setPref('hud:goals', '{"x":1,"y":1}');
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([]);
    setPref('hud:goals', null);
    vi.advanceTimersByTime(500);
    expect(sent).toEqual([{ 'hud:goals': null }]);
    expect(getPref('hud:goals')).toBeNull();
  });
});
