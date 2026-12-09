import WebSocket from 'ws';
const N = +(process.env.N ?? 100), PORT = +(process.env.PORT ?? 8799);
let rx = 0;
for (let i = 0; i < N; i++) {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
  let x = 0, y = 0, ang = Math.random() * 6.28, first = true;
  ws.on('message', (d) => { rx += (d as Buffer).length; const m = JSON.parse(d.toString()); void m; });
  ws.on('open', () => setInterval(() => { ang += (Math.random() - 0.5) * 0.6; ws.send(JSON.stringify({ dx: Math.cos(ang) * 0.2, dy: Math.sin(ang) * 0.2 })); }, 50));
  ws.on('message', () => { if (first) first = false; });
}
