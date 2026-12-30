import type { SaveData } from '@starlight/sim';
import { afterEach, expect, test, vi } from 'vitest';
import { bring, codeFor } from './bring';
import { codeOf } from './where';

afterEach(() => vi.unstubAllGlobals());

test('a town is called after its keeper, by a code that an address can hold', () => {
  expect(codeFor('Đậu Đỏ', 5)).toBe('DAUDO1005');
  // No name, or one without letters that an address can hold.
  expect(codeFor('', 8999)).toBe('PHO9999');
  expect(codeFor('豆', 0)).toBe('PHO1000');
  for (const name of ['', 'An', 'Nguyễn Văn Thông', '🙂🙂']) {
    const code = codeFor(name);
    expect(code).toMatch(/^[A-Z0-9]{3,10}$/);
    expect(codeOf(code)).toBe(code);
  }
});

const town = { key: 'k'.repeat(20), name: 'An', save: { v: 1 } as unknown as SaveData };
const answers = (status: number, body: string): ReturnType<typeof vi.fn> => {
  const f = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal('fetch', f);
  return f;
};

test('it goes to the server of the shared towns, and what that says is passed on', async () => {
  const f = answers(200, '{"code":"AN1234"}');
  expect(await bring('ws://pho.test:8791', 'AN1234', town)).toBe('');
  const [url, sent] = f.mock.calls[0] as [string, RequestInit];
  expect(url).toBe('http://pho.test:8791/towns/AN1234');
  expect(JSON.parse(sent.body as string)).toEqual(town);
  // Anything else makes the browser ask first, and the server does not know that question.
  expect(sent.headers).toEqual({ 'content-type': 'text/plain' });
  answers(409, '{"why":"Mã này đã có phố rồi."}');
  expect(await bring('wss://pho.test', 'AN1234', town)).toBe('Mã này đã có phố rồi.');
});

test('a server that knows nothing of it, or none at all, is told in words', async () => {
  answers(404, 'not found');
  expect(await bring('ws://pho.test', 'AN1234', town)).toMatch(/chưa nhận/);
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('no line');
  });
  expect(await bring('ws://pho.test', 'AN1234', town)).toMatch(/Chưa nối được/);
});
