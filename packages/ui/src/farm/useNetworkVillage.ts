import { useCallback, useEffect, useRef } from 'react';
import type { GameClient } from '@starlight/client-net';
import type { FrameState } from '@starlight/runtime/renderer';
import { CONTENT } from '@starlight/content/content';
import { act, type Action, type ActResult, type VillageEvent, type VillageState } from '@starlight/sim/village';
import type { VillageApi } from './useVillage';

/**
 * The village for a game played on a server (LAN / Global). The server owns
 * the state. Every player action runs through the same `act()` locally for an
 * instant response, is sent to the server, and the next snapshot from the
 * server replaces the local guess (so a refused action simply snaps back).
 * Time is not advanced here: the server ticks and sends snapshots.
 */
export function useNetworkVillage(client: GameClient, onEvents: (events: VillageEvent[], info: { awayMs?: number }) => void): VillageApi {
  const ref = useRef<VillageState | null>(client.snapshot.state);
  const farmRef = useRef<FrameState['farm'] | null>(ref.current ? { village: ref.current, content: CONTENT } : null);
  const listeners = useRef(new Set<() => void>());
  const events = useRef(onEvents);
  events.current = onEvents;

  const commit = useCallback((v: VillageState) => {
    ref.current = v;
    farmRef.current = { village: v, content: CONTENT };
    for (const l of listeners.current) l();
  }, []);

  useEffect(() => {
    const sync = (s: { state: VillageState | null }) => {
      if (s.state && s.state !== ref.current) commit(s.state);
    };
    sync(client.snapshot);
    const off = client.subscribe(sync);
    const prev = client.onEvents;
    client.onEvents = (e) => events.current(e, {});
    return () => {
      off();
      client.onEvents = prev;
    };
  }, [client, commit]);

  const perform = useCallback(
    (action: Action): ActResult => {
      const v = ref.current;
      if (!v) return { ok: false, reason: 'Làng chưa sẵn sàng.' };
      const r = act(v, action, CONTENT);
      if (!r.ok) return r;
      commit(r.state);
      if (r.events.length) events.current(r.events, {});
      // Fire and forget: the server's snapshot is the truth, a refusal is shown there.
      void client.command(action);
      return r;
    },
    [client, commit],
  );

  const subscribe = useCallback((l: () => void) => {
    listeners.current.add(l);
    return () => listeners.current.delete(l);
  }, []);
  const get = useCallback(() => ref.current, []);
  const skip = useCallback(() => {}, []);

  return { farmRef, get, subscribe, perform, skip };
}
