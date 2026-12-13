// Recorded Quest WebXR-surface proof: serves the built PPE demo, drives
// headless Chromium over CDP, screencasts demo/quest.html while the engine
// runs (editor timeline, cloth, lip-sync, 90 Hz frame-budget telemetry),
// and writes quest-webxr-proof.mp4 + quest-webxr-proof.json.
// Honest scope: this records the WebXR-ready demo surface and its telemetry
// in a desktop browser. It is not Meta XR Simulator and not a headset.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { homedir } from 'node:os';

const ROOT = process.env.PPE_DEMO_BUILD || '/tmp/ppe-demo-build';
const OUT = new URL('.', import.meta.url).pathname;
const CHROME = process.env.CHROME_BIN || join(homedir(), '.cache/ms-playwright/chromium-1255/chrome-linux64/chrome');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.geojson': 'application/json' };

const server = createServer(async (req, res) => {
  try {
    const path = normalize(join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': MIME[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const url = `http://127.0.0.1:${port}/quest.html`;

const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu-sandbox',
  '--use-gl=swiftshader', '--remote-debugging-port=0', '--window-size=1280,720',
  '--user-data-dir=/tmp/ppe-chrome-profile', 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
let wsUrl = null;
await new Promise((resolve, reject) => {
  const to = setTimeout(() => reject(new Error('chrome devtools timeout')), 30000);
  chrome.stderr.on('data', d => {
    const m = String(d).match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { wsUrl = m[1]; clearTimeout(to); resolve(); }
  });
});
// Browser-level WS: create target, then talk to its session via Target.attachToTarget flatten.
const ws = new WebSocket(wsUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(); const frames = [];
ws.addEventListener('message', ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Page.screencastFrame') {
    frames.push(Buffer.from(msg.params.data, 'base64'));
    send('Page.screencastFrameAck', { sessionId: msg.params.sessionId }, msg.sessionId);
  }
});
function send(method, params = {}, sessionId) {
  return new Promise(resolve => {
    const mid = ++id; pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
}
const { result: { targetId } } = await send('Target.createTarget', { url });
const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await new Promise(r => setTimeout(r, 1500));
await send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 1280, maxHeight: 720, everyNthFrame: 2 }, sessionId);
const t0 = Date.now();
await new Promise(r => setTimeout(r, 8000));
const evalRes = await send('Runtime.evaluate', {
  expression: `({ status: document.getElementById('status')?.textContent, button: document.getElementById('vr')?.textContent, hasXR: !!navigator.xr, ua: navigator.userAgent })`,
  returnByValue: true,
}, sessionId);
await send('Page.stopScreencast', {}, sessionId);
const seconds = (Date.now() - t0) / 1000;
ws.close(); chrome.kill(); server.close();

await mkdir(join(OUT, 'frames'), { recursive: true });
for (let i = 0; i < frames.length; i++)
  await writeFile(join(OUT, 'frames', `f${String(i).padStart(4, '0')}.jpg`), frames[i]);
const fps = Math.max(1, Math.round(frames.length / seconds));
await new Promise((resolve, reject) => {
  const ff = spawn('ffmpeg', ['-y', '-framerate', String(fps), '-i', join(OUT, 'frames/f%04d.jpg'),
    '-vf', 'scale=1280:720', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '30', join(OUT, 'quest-webxr-proof.mp4')], { stdio: 'inherit' });
  ff.on('exit', c => c === 0 ? resolve() : reject(new Error('ffmpeg ' + c)));
});
const proof = {
  format: 'ppe-quest-webxr-surface-proof/1',
  recordedUtc: new Date().toISOString(),
  surface: 'demo/quest.html in headless Chromium (SwiftShader), CDP screencast',
  scope: 'WebXR-ready demo surface + 90 Hz frame-budget telemetry. Not Meta XR Simulator, not a headset, no immersive session claimed.',
  frames: frames.length, seconds: Math.round(seconds * 10) / 10, captureFps: fps,
  page: evalRes.result?.result?.value ?? null,
};
await writeFile(join(OUT, 'quest-webxr-proof.json'), JSON.stringify(proof, null, 2));
console.log(JSON.stringify(proof, null, 2));
