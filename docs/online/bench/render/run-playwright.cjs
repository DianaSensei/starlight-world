// node run-playwright.cjs  (serves dist/, runs the stress in headless Chromium, prints results)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const dist = path.join(__dirname, 'dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => {
  const p = path.join(dist, req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  fs.readFile(p, (e, d) => e ? (res.writeHead(404), res.end()) : (res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }), res.end(d)));
}).listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const pg = await b.newPage({ viewport: { width: 960, height: 700 } });
  pg.on('console', (m) => m.type() === 'error' && console.log('console.error', m.text()));
  await pg.goto(`http://localhost:${port}/?${process.argv[2] || 'counts=0,20,40,80,150&secs=4'}`);
  await pg.waitForFunction(() => document.getElementById('out').textContent.includes('DONE') || document.getElementById('out').textContent.includes('ERROR'), null, { timeout: 280000 });
  console.log(await pg.evaluate(() => document.getElementById('out').textContent));
  await pg.screenshot({ path: process.env.SHOT || '/tmp/render-bench.png' });
  await b.close(); srv.close();
});
