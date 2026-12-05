import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPrefsSync, GameClient, type ClientSnapshot, type SocketFactory } from '@starlight/client-net';
import type { Action } from '@starlight/sim/village';

/**
 * Experimental co-op lobby (online M3c, first slice). It connects to a
 * Starlight game server, shows who is nearby and lets you try a few farm
 * commands and walk in small steps. The full game view over the network comes
 * in a later slice; the offline game is untouched.
 */
// Opened from another machine as http://192.168.x.x:5173, the server is on that same address.
const DEFAULT_URL = `ws://${typeof location !== 'undefined' && location.hostname ? location.hostname : 'localhost'}:8788/ws`;
const SPAWN = { x: 12, y: 14 };

const browserSocket: SocketFactory = (url) => {
  if (typeof WebSocket === 'undefined') throw new Error('This environment cannot open WebSockets (the DevTool plugin cannot yet; use the web version).');
  return new WebSocket(url) as never;
};

/**
 * The secret that makes this browser's character with this name the same
 * player next time (after a dropped connection, a page reload or a server
 * restart). Kept per name, so two tabs with different names are two players.
 */
export function playerKey(name: string): string | undefined {
  const k = `starlight-world:lan-key:${name.toLowerCase()}`;
  try {
    let v = localStorage.getItem(k);
    if (!v || !/^[A-Za-z0-9_-]{8,64}$/.test(v)) {
      v = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(k, v);
    }
    return v;
  } catch {
    return undefined; // storage blocked: a fresh player each visit
  }
}

/** The name this browser used last, so a reload is the same player (a random one only the very first time). */
export function rememberedName(): string {
  const k = 'starlight-world:lan-name';
  try {
    const v = localStorage.getItem(k);
    if (v && v.trim()) return v;
    const fresh = `Wanderer ${Math.floor(Math.random() * 900 + 100)}`;
    localStorage.setItem(k, fresh);
    return fresh;
  } catch {
    return `Wanderer ${Math.floor(Math.random() * 900 + 100)}`;
  }
}

const box: CSSProperties = { background: '#0f0e0c', border: '1px solid #4a4237', padding: '6px 8px', fontSize: 12 };
const btn: CSSProperties = { background: '#2a2622', border: '1px solid #4a4237', color: '#e8e2d4', padding: '6px 10px', fontSize: 12, cursor: 'pointer', fontFamily: 'inherit' };

export function LanLobby({ onBack, onPlay, createSocket = browserSocket, initialUrl = DEFAULT_URL, initialName, autoStart }: { onBack(): void; onPlay?(client: GameClient, name: string, url: string): void; createSocket?: SocketFactory; initialUrl?: string; initialName?: string; /** Connect at once and go straight into the game (resuming the last character). */ autoStart?: boolean }) {
  const [url, setUrl] = useState(initialUrl);
  // A different default per visit, so two tabs on one server are told apart.
  const [name, setName] = useState(() => initialName ?? rememberedName());
  const [client, setClient] = useState<GameClient | null>(null);
  const [snap, setSnap] = useState<ClientSnapshot | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [, tick] = useState(0);
  const pos = useRef({ ...SPAWN });

  // Once Play hands the client to the game screen, closing it is the game screen's job.
  const handedOff = useRef(false);
  useEffect(() => () => { if (!handedOff.current) client?.close(); }, [client]);
  // The 3D models take seconds to decode: start now, while the player is still in the lobby, so Play does not show the plain 2D scene first.
  useEffect(() => { void import('@starlight/runtime/kay').then((m) => m.loadKay()).catch(() => {}); }, []);
  // Redraw a few times a second so other players glide.
  useEffect(() => {
    if (!client) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [client]);

  const connect = () => {
    client?.close();
    const who = name.trim() || 'Wanderer';
    try { localStorage.setItem('starlight-world:lan-name', who); } catch { /* storage blocked */ }
    const sync = createPrefsSync(localStorage);
    const c = new GameClient({ url: url.trim(), name: who, createSocket, resumeKey: playerKey(who), onPrefs: sync.onPrefs });
    sync.attach(c);
    setSnap(c.snapshot);
    c.subscribe(setSnap);
    c.connect();
    setClient(c);
    setNote(null);
  };

  const run = async (action: Action) => {
    const r = await client!.command(action);
    setNote(r.ok ? `${action.kind}: ok` : `${action.kind}: ${r.reason}`);
  };
  const step = (dx: number, dy: number) => {
    const me = client?.snapshot.me ?? pos.current;
    pos.current = { x: me.x + dx, y: me.y + dy };
    client!.move(pos.current.x, pos.current.y);
  };

  const online = snap?.status === 'online';
  // Resuming: connect as the remembered character and hand over to the game as soon as the server says hello.
  const started = useRef(false);
  useEffect(() => {
    if (autoStart && !started.current) { started.current = true; connect(); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (autoStart && online && client && onPlay && !handedOff.current) { handedOff.current = true; onPlay(client, name, url.trim()); }
  }, [autoStart, online, client]); // eslint-disable-line react-hooks/exhaustive-deps
  const others = useMemo(() => (client && online ? client.others.sample(Date.now()) : []), [client, online, snap]);
  const st = snap?.state;

  return (
    <div style={{ display: 'grid', gap: 10 }} aria-label="LAN co-op lobby">
      <div style={{ fontSize: 14 }}>LAN co-op <span style={{ color: '#9a917f', fontSize: 11 }}>(experimental)</span></div>
      {!online && (
        <>
          <label style={{ display: 'grid', gap: 4, fontSize: 12, color: '#bfb6a3' }}>
            Server address
            <input style={{ ...box, color: '#e8e2d4' }} value={url} onChange={(e) => setUrl(e.target.value)} placeholder={DEFAULT_URL} />
          </label>
          <label style={{ display: 'grid', gap: 4, fontSize: 12, color: '#bfb6a3' }}>
            Your name
            <input style={{ ...box, color: '#e8e2d4' }} value={name} onChange={(e) => setName(e.target.value)} maxLength={24} />
          </label>
        </>
      )}
      <div role="status" style={{ fontSize: 12, color: snap?.status === 'error' ? '#ff8a7a' : '#bfb6a3' }}>
        {!snap || snap.status === 'idle' ? 'Not connected.' : snap.status === 'connecting' ? 'Connecting…' : snap.status === 'online' ? `Connected as ${name}.` : snap.status === 'closed' ? 'Disconnected.' : 'Connection failed.'}
        {snap?.error ? ` ${snap.error}` : ''}
      </div>
      {online && st && (
        <>
          <div style={box}>
            {st.gold} gold · stamina {Math.round(st.stamina)}
          </div>
          <div style={box} aria-label="Players nearby">
            <div style={{ color: '#ffd166', marginBottom: 4 }}>Players nearby ({others.length})</div>
            {others.length === 0 && <div style={{ color: '#9a917f' }}>Nobody else is close.</div>}
            {others.map((o) => (
              <div key={o.id}>
                {o.name} <span style={{ color: '#9a917f' }}>({o.x.toFixed(1)}, {o.y.toFixed(1)})</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button style={btn} onClick={() => step(-1, 0)}>←</button>
            <button style={btn} onClick={() => step(0, -1)}>↑</button>
            <button style={btn} onClick={() => step(0, 1)}>↓</button>
            <button style={btn} onClick={() => step(1, 0)}>→</button>
            <button style={btn} onClick={() => run({ kind: 'till', x: 0, y: 0 })}>Till (0,0)</button>
            <button style={btn} onClick={() => run({ kind: 'water', x: 0, y: 0 })}>Water (0,0)</button>
          </div>
          {note && <div style={{ fontSize: 12, color: '#bfb6a3' }}>{note}</div>}
        </>
      )}
      <div style={{ display: 'flex', gap: 8 }}>
        <button style={btn} onClick={() => { client?.close(); setClient(null); setSnap(null); onBack(); }}>Back</button>
        {!online && <button style={{ ...btn, background: '#6b4f12', borderColor: '#c9a227' }} disabled={snap?.status === 'connecting'} onClick={connect}>Connect</button>}
        {online && onPlay && <button style={{ ...btn, background: '#6b4f12', borderColor: '#c9a227' }} onClick={() => { handedOff.current = true; onPlay(client!, name, url.trim()); }}>Play</button>}
        {online && <button style={btn} onClick={() => client?.close()}>Disconnect</button>}
      </div>
    </div>
  );
}
