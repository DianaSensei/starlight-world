import { describe, expect, it } from 'vitest';
import { cleanTypedName, defaultServerBase, roomUrl } from './menu';

describe('menu helpers', () => {
  it('finds the party server on the machine that served the page', () => {
    expect(defaultServerBase({ protocol: 'http:', hostname: '192.168.1.20' })).toBe('ws://192.168.1.20:8789/party');
    expect(defaultServerBase({ protocol: 'https:', hostname: 'play.example.com' })).toBe('wss://play.example.com:8789/party');
  });
  it('builds a room address', () => {
    expect(roomUrl('ws://h:8789/party', 'K7P2M')).toBe('ws://h:8789/party/K7P2M');
    expect(roomUrl('ws://h:8789/party/', 'K7P2M')).toBe('ws://h:8789/party/K7P2M');
  });
  it('trims and cuts names', () => {
    expect(cleanTypedName('  An  ')).toBe('An');
    expect(cleanTypedName('x'.repeat(40))).toHaveLength(16);
  });
});
