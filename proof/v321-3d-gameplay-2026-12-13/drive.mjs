// Drive the 3D batch scene inside the engine in headless Chromium via
// CDP: real WASD keys, mouse-drag camera orbit, button clicks, palette
// switch. Frames are the running 3D gameplay, captured as it plays.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const OUT = new URL('./frames/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = [];

const server = spawn('python3', ['-m', 'http.server', '8934', '--directory',
  process.env.HOME + '/workspace/polyglot-procedural-engine/dist-demo'], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--autoplay-policy=no-user-gesture-required',
  '--window-size=960,540', '--remote-debugging-port=9336',
  '--user-data-dir=/tmp/ppe-v321-3d-profile', 'about:blank'], { stdio: 'ignore' });

async function wsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9336/json/new?http://127.0.0.1:8934/batch.html', { method: 'PUT' });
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
  if (m.result?.exceptionDetails) log.push('page error: ' + JSON.stringify(m.result.exceptionDetails).slice(0, 300));
  return m.result?.result?.value;
};
await send('Page.enable'); await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 960, height: 540, deviceScaleFactor: 1, mobile: false });
await sleep(3500);
log.push('state0: ' + JSON.stringify(await evalJs('window.__ppeBatch?.state')));

let frame = 0;
const t0 = Date.now();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Page.screencastFrame') {
    writeFileSync(OUT + String(frame++).padStart(4, '0') + '.jpg',
      Buffer.from(m.params.data, 'base64'));
    send('Page.screencastFrameAck', { sessionId: m.params.sessionId });
  }
});
await send('Page.startScreencast',
  { format: 'jpeg', quality: 72, maxWidth: 960, maxHeight: 540, everyNthFrame: 1 });
const hold = async (code, k, vk, ms) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk });
};
const drag = async (dx, dy, steps = 24) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await send('Input.dispatchMouseEvent',
      { type: 'mouseMoved', x: 640 + dx * i / steps, y: 360 + dy * i / steps, button: 'left' });
    await sleep(45);
  }
  await send('Input.dispatchMouseEvent',
    { type: 'mouseReleased', x: 640 + dx, y: 360 + dy, button: 'left', clickCount: 1 });
};
const click = async sel => {
  const ok = await evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});
    if(!e)return false;e.click();return true})()`);
  log.push(`click ${sel}: ${ok}`);
  await sleep(500);
};

// Play: walk forward through the city, orbit camera, strafe, danger
// (NPCs flee, music combat), palette preview, calm, walk on.
await click('#sound');
await hold('KeyW', 'w', 87, 4200);
log.push('state walk: ' + JSON.stringify(await evalJs('window.__ppeBatch?.state')));
await drag(260, -40);
await hold('KeyW', 'w', 87, 3000);
await hold('KeyD', 'd', 68, 2200);
await click('#danger');
await hold('KeyW', 'w', 87, 3600);
log.push('state danger: ' + JSON.stringify(await evalJs('window.__ppeBatch?.state')));
await evalJs(`(()=>{const s=document.getElementById('vision');s.value='deuteranopia';
  s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
log.push('palette: deuteranopia preview');
await drag(-220, 30);
await hold('KeyA', 'a', 65, 2600);
await click('#calm');
await evalJs(`(()=>{const s=document.getElementById('vision');s.value='typical';
  s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
await hold('KeyS', 's', 83, 2400);
await hold('KeyW', 'w', 87, 2600);
log.push('state end: ' + JSON.stringify(await evalJs('window.__ppeBatch?.state')));

await send('Page.stopScreencast');
await sleep(400);
const dur = (Date.now() - t0) / 1000;
log.push(`frames ${frame} over ${dur.toFixed(1)}s capture`);
writeFileSync(new URL('./drive-log.txt', import.meta.url).pathname, log.join('\n') + '\n');
console.log(log.join('\n'));
ws.close(); chrome.kill(); server.kill();
