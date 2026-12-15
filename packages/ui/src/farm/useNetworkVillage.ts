import { useCallback, useEffect, useRef } from 'react';
import type { GameClient } from '@starlight/client-net';
import type { FrameState } from '@starlight/runtime/renderer';
import { CONTENT } from '@starlight/content/content';
import { act, type Action, type ActResult, type VillageEvent, type VillageState } from '@starlight/sim/village';
import type { VillageApi } from './useVillage';
import { PendingActions } from './pendingActions';

/** What to tell a player whose action the server refused after the game had already accepted it for them: a race for a shared node is the usual cause. */
export function refusalText(action: Action, reason: string): string {
  if (action.kind === 'gather' && /đã hết|đã cạn/.test(reason)) return 'Người khác đã lấy trước rồi.';
  return reason || 'Máy chủ không nhận việc này.';
}

/**
 * The village for a game played on a server (LAN / Global). The server owns
 * the state. Every player action runs through the same `act()` locally for an
 * instant response and is sent to the server. Each snapshot from the server
 * replaces the local guess, with the actions it has not answered yet played on
 * top (see PendingActions), so a refused action snaps back and an accepted one
 * never flickers.
 * Time is not advanced here: the server ticks and sends snapshots.
 */
export function useNetworkVillage(client: GameClient, onEvents: (events: VillageEvent[], info: { awayMs?: number }) => void, onRefused?: (text: string) => void): VillageApi {
  const ref = useRef<VillageState | null>(client.snapshot.state);
  const farmRef = useRef<FrameState['farm'] | null>(ref.current ? { village: ref.current, content: CONTENT } : null);
  const listeners = useRef(new Set<() => void>());
  const events = useRef(onEvents);
  events.current = onEvents;
  const refused = useRef(onRefused);
  refused.current = onRefused;
  const lastRefusal = useRef({ text: '', at: 0 });
  const pending = useRef(new PendingActions(CONTENT));
  /** The last state the server sent, before our pending actions were played over it. */
  const server = useRef<VillageState | null>(client.snapshot.state);

  const commit = useCallback((v: VillageState) => {
    ref.current = v;
    farmRef.current = { village: v, content: CONTENT };
    for (const l of listeners.current) l();
  }, []);

  useEffect(() => {
    const sync = (s: { state: VillageState | null }) => {
      if (!s.state || s.state === server.current) return;
      server.current = s.state;
      commit(pending.current.over(s.state));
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
      const id = pending.current.add(action);
      // The server's answer is the truth: a refusal puts its state back at once (no waiting for the next snapshot) and says why, once.
      void client.command(action).then((res) => {
        pending.current.settle(id);
        if (res.ok) return;
        const latest = client.snapshot.state;
        if (latest) commit(pending.current.over(latest));
        const text = refusalText(action, res.reason);
        const last = lastRefusal.current;
        const now = Date.now();
        if (text === last.text && now - last.at < 2500) return;
        lastRefusal.current = { text, at: now };
        refused.current?.(text);
      });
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
