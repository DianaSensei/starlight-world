import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { Observable } from '@babylonjs/core/Misc/observable';
import { expect, test } from 'vitest';
import { lineUp, settle, settleSkin, type Holes } from './settled';

/** A thing that can be asked for, and a generator that counts how often it had to look. */
function setup(): { part: SubMesh; box: { wrapper: object | undefined; ready: boolean; material: object }; g: Parameters<typeof settle>[0] & Holes; asked: () => number } {
  const box = { wrapper: undefined as object | undefined, ready: true, material: {} };
  const make = (): object => ({ effect: { isReady: () => box.ready } });
  const part = { _getDrawWrapper: () => box.wrapper, getMaterial: () => box.material } as unknown as SubMesh;
  let n = 0;
  const g = { _opacityTexture: undefined as unknown, isReady: () => {
    n++;
    box.wrapper ??= make();
    return box.ready;
  } };
  settle(g);
  return { part, box, g, asked: () => n };
}

test('what is ready is looked up once, until something about it changes', () => {
  const { part, box, g, asked } = setup();
  for (let i = 0; i < 50; i++) expect(g.isReady(part, false, false)).toBe(true);
  expect(asked()).toBe(1);
  // Another material, another way to be drawn, another shape.
  box.material = {};
  g.isReady(part, false, false);
  expect(asked()).toBe(2);
  g.isReady(part, true, false);
  expect(asked()).toBe(3);
  box.wrapper = undefined;
  g.isReady(part, true, false);
  expect(asked()).toBe(4);
  g.isReady(part, true, false);
  expect(asked()).toBe(4);
});

test('what is not ready yet is asked for again and again', () => {
  const { part, box, g, asked } = setup();
  box.ready = false;
  for (let i = 0; i < 5; i++) expect(g.isReady(part, false, false)).toBe(false);
  expect(asked()).toBe(5);
  box.ready = true;
  expect(g.isReady(part, false, false)).toBe(true);
  // The shader was lost with the card: no yes from memory.
  box.ready = false;
  expect(g.isReady(part, false, false)).toBe(false);
});

test('things with holes and things that can be seen through are never taken from memory, and leave nothing behind', () => {
  const { part, g, asked } = setup();
  g._opacityTexture = 'holes';
  g.isReady(part, false, false);
  g.isReady(part, false, false);
  expect(asked()).toBe(2);
  g._opacityTexture = undefined;
  g.isReady(part, false, true);
  g.isReady(part, false, true);
  expect(asked()).toBe(4);
  g.isReady(part, false, false);
  g._opacityTexture = 'of the one before';
  g.isReady(part, false, false);
  expect(asked()).toBe(5);
  expect(g._opacityTexture).toBe(null);
});

test('a shader is asked about again as soon as the engine has noted a change, when copies come or go, and when the card has lost it', () => {
  const wrapper = { effect: null as null | { isReady: () => boolean }, _wasPreviouslyReady: false, _wasPreviouslyUsingInstances: null as boolean | null };
  const part = { _drawWrapper: wrapper, materialDefines: { isDirty: true } };
  let [asked, stirred, there] = [0, 0, false];
  const m = { isReadyForSubMesh: (_mesh: unknown, _part: unknown, copies?: boolean) => {
    asked++;
    wrapper.effect ??= { isReady: () => there };
    if (!there) return false;
    Object.assign(wrapper, { _wasPreviouslyReady: true, _wasPreviouslyUsingInstances: !!copies });
    part.materialDefines.isDirty = false;
    return true;
  } };
  settleSkin(m as never, () => stirred++);
  const ask = (copies?: boolean): boolean => m.isReadyForSubMesh(null, part, copies);
  expect([ask(true), ask(true), asked]).toEqual([false, false, 2]);
  there = true;
  for (let i = 0; i < 20; i++) expect(ask(true)).toBe(true);
  expect(asked).toBe(3);
  // No copies any more; then the light has changed; then the card is gone.
  for (let i = 0; i < 3; i++) ask();
  expect(asked).toBe(4);
  part.materialDefines.isDirty = true;
  ask();
  ask();
  expect(asked).toBe(5);
  there = false;
  expect(ask()).toBe(false);
  expect(stirred).toBe(asked);
});

test('what is drawn twice in a picture, first only its depth and then its colours, is asked about both times', () => {
  // The engine has one shader for each of the two and keeps them in the same place: whoever takes the first yes for both paints it black.
  const part = { _drawWrapper: { effect: { isReady: () => true, of: '' }, _wasPreviouslyReady: true, _wasPreviouslyUsingInstances: true }, materialDefines: { isDirty: false } };
  let [colours, stirred] = [false, 0];
  const m = { checkReadyOnEveryCall: true, isReadyForSubMesh: () => {
    part._drawWrapper.effect.of = colours ? 'colours' : 'depth';
    return true;
  } };
  settleSkin(m as never, () => stirred++);
  for (let i = 0; i < 6; i++) {
    colours = i % 2 === 1;
    expect(m.isReadyForSubMesh.call(m, ...([null, part, true] as never as []))).toBe(true);
    expect(part._drawWrapper.effect.of).toBe(colours ? 'colours' : 'depth');
  }
  // What can be seen through keeps its place in the line, so nothing has to be put in order again.
  expect(stirred).toBe(0);
});

test('only what is there is handed over: glass first and as it was, the rest by shader', () => {
  const thing = (name: string, shader: number, glass = false): AbstractMesh & { on: boolean } => {
    const m = { name, on: true, isEnabled: () => m.on, material: { needAlphaBlendingForMesh: () => glass }, subMeshes: [{ effect: { uniqueId: shader } }] };
    return m as unknown as AbstractMesh & { on: boolean };
  };
  const bare = { name: 'bare', isEnabled: () => true, material: null, subMeshes: undefined } as unknown as AbstractMesh;
  const [a, b, c, d, e] = [thing('a', 9), thing('b', 4, true), thing('c', 7), thing('d', 9), thing('e', 2, true)];
  const [come, gone] = [new Observable<AbstractMesh>(), new Observable<AbstractMesh>()];
  const s = { meshes: [a, b, c, d, bare, e], getActiveMeshCandidates: () => ({ data: [], length: 0 }), onNewMeshAddedObservable: come, onMeshRemovedObservable: gone } as unknown as Parameters<typeof lineUp>[0];
  const stir = lineUp(s);
  const names = (): string => {
    const { data, length } = s.getActiveMeshCandidates();
    return data.slice(0, length).map((m) => m.name).join(' ');
  };
  expect(names()).toBe('b bare e c a d');
  a.on = b.on = false;
  expect(names()).toBe('bare e c d');
  a.on = true;
  // Another shader counts once somebody says so, a new thing at once.
  c.subMeshes[0].effect!.uniqueId = 11;
  expect(names()).toBe('bare e c a d');
  stir();
  expect(names()).toBe('bare e a d c');
  const f = thing('f', 9) as unknown as AbstractMesh;
  s.meshes.push(f);
  come.notifyObservers(f);
  expect(names()).toBe('bare e a d f c');
  // One gone and another come between two pictures: as many as before.
  const g = thing('g', 10) as unknown as AbstractMesh;
  s.meshes[s.meshes.indexOf(f)] = g;
  gone.notifyObservers(f);
  come.notifyObservers(g);
  expect(names()).toBe('bare e a d g c');
});
