import { expect, test } from 'vitest';
import { codeOf, linkTo, Neighbours, serverAt } from './where';

const page = (href: string): URL => new URL(href);

test('one build finds its server from every machine on the network', () => {
  expect(serverAt(':8791', page('http://localhost:5189/'))).toBe('ws://localhost:8791');
  expect(serverAt(':8791', page('http://192.168.1.74:5189/'))).toBe('ws://192.168.1.74:8791');
  expect(serverAt(':8791', page('http://my-mac.local:5189/'))).toBe('ws://my-mac.local:8791');
  expect(serverAt(':443', page('https://pho.example.com/'))).toBe('wss://pho.example.com:443');
  // A whole address stays what it is; without any there is a server only while developing.
  expect(serverAt('wss://pho.example.com', page('http://localhost:5189/'))).toBe('wss://pho.example.com');
  expect(serverAt(undefined, page('http://localhost:5188/'))).toBe('ws://localhost:8790');
  expect(serverAt(undefined, page('https://play.example.com/'))).toBe('');
});

test('a friend gets a link that works on their machine', () => {
  expect(linkTo('NHA1', page('http://localhost:5189/'), '192.168.1.74')).toBe('http://192.168.1.74:5189/?pho=NHA1');
  expect(linkTo('NHA1', page('http://192.168.1.74:5189/?pho=PHO'), '')).toBe('http://192.168.1.74:5189/?pho=NHA1');
  expect(linkTo('NHA1', page('https://play.example.com/pho/'), '')).toBe('https://play.example.com/pho/?pho=NHA1');
  // Nobody else gets anywhere with "localhost".
  expect(linkTo('NHA1', page('http://localhost:5189/'), '')).toBe('');
});

test('a town may be called what people type', () => {
  expect(codeOf('nha1')).toBe('NHA1');
  expect(codeOf(' Nhà Đậu ')).toBe('NHADAU');
  expect(codeOf('phố của chúng mình')).toBe('PHOCUACHUN');
  expect(codeOf('a!')).toBe('');
  expect(codeOf('')).toBe('');
});

test('only a server on the same network is asked who plays', async () => {
  expect(await new Neighbours('wss://pho.example.com', page('http://localhost:5189/')).ask()).toEqual([]);
  expect(await new Neighbours(undefined, page('http://localhost:5188/')).ask()).toEqual([]);
});
