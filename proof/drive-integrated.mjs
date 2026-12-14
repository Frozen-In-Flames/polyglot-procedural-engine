// Record integrated 3D gameplay in headless Chromium via CDP.
// Usage: node proof/drive-integrated.mjs v3.23.0 character-generator
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, readdirSync } from 'node:fs';

const version = process.argv[2] || 'v3.23.0';
const slug = process.argv[3] || 'integrated';
const date = '2026-12-13';
const dir = new URL(`./${slug}-${date}/`, import.meta.url).pathname;
const frames = dir + 'frames/';
mkdirSync(frames, { recursive: true });
const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = [];
const port = 8950 + Math.floor(Math.random() * 40);
const debug = 9350 + Math.floor(Math.random() * 40);
const server = spawn('python3', ['-m', 'http.server', String(port), '--directory', process.cwd() + '/dist-demo'], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--autoplay-policy=no-user-gesture-required', '--window-size=1280,720',
  `--remote-debugging-port=${debug}`, `--user-data-dir=/tmp/ppe-${slug}-profile`, 'about:blank'], { stdio: 'ignore' });
async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${debug}/json/new?http://127.0.0.1:${port}/integrated.html`, { method: 'PUT' });
      const j = await r.json();
      if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl;
    } catch {}
    await sleep(300);
  }
  throw new Error('chrome CDP not up');
}
const ws = new WebSocket(await wsUrl());
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise(res => {
  const i = ++id; pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
const evalJs = async expr => {
  const m = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (m.result?.exceptionDetails) log.push('page error: ' + JSON.stringify(m.result.exceptionDetails).slice(0, 500));
  return m.result?.result?.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
await sleep(6000);
const measured = { version, slug, states: {} };
measured.states.start = await evalJs('window.__ppeIntegrated?.state');
log.push('state start: ' + JSON.stringify(measured.states.start));
let frame = 0;
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Page.screencastFrame') {
    writeFileSync(frames + String(frame++).padStart(4, '0') + '.jpg', Buffer.from(m.params.data, 'base64'));
    send('Page.screencastFrameAck', { sessionId: m.params.sessionId });
  }
});
await send('Page.startScreencast', { format: 'jpeg', quality: 76, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
const hold = async (code, k, vk, ms) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk });
};
const drag = async (dx, dy, steps = 20) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640 + dx * i / steps, y: 360 + dy * i / steps, button: 'left' });
    await sleep(40);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640 + dx, y: 360 + dy, button: 'left', clickCount: 1 });
};
const click = async sel => {
  const ok = await evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  log.push(`click ${sel}: ${ok}`);
  await sleep(700);
};
await click('#sound');
await hold('KeyW', 'w', 87, 4200);
measured.states.walk = await evalJs('window.__ppeIntegrated?.state');
await drag(260, -50);
await click('#danger');
await hold('KeyA', 'a', 65, 1800);
measured.states.danger = await evalJs('window.__ppeIntegrated?.state');
await hold('KeyV', 'v', 86, 250);
await click('#calm');
await hold('KeyW', 'w', 87, 4200);
await click('#interact');
await hold('KeyD', 'd', 68, 1600);
await click('#interact');
measured.states.end = await evalJs('window.__ppeIntegrated?.state');
log.push('state end: ' + JSON.stringify(measured.states.end));
await sleep(800);
await send('Page.stopScreencast');
measured.frames = readdirSync(frames).filter(f => f.endsWith('.jpg')).length;
writeFileSync(dir + 'measured.json', JSON.stringify(measured, null, 2));
writeFileSync(dir + 'drive-log.txt', log.join('\n') + `\nframes ${measured.frames}\n`);
ws.close(); chrome.kill(); server.kill();
console.log(JSON.stringify({ dir, frames: measured.frames, start: measured.states.start?.player?.position, end: measured.states.end?.player?.position, versions: measured.states.end?.versions?.map(v => v.version) }));
