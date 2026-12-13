// Record integrated 3D gameplay in headless Chromium via CDP.
// Real WASD keys, mouse-drag orbit, danger/calm, palette, interaction.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const CHROME = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const OUT = new URL('./frames/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = [];
const server = spawn('python3', ['-m', 'http.server', '8941', '--directory', process.cwd() + '/dist-demo'], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
  '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--autoplay-policy=no-user-gesture-required', '--window-size=1280,720',
  '--remote-debugging-port=9341', '--user-data-dir=/tmp/ppe-integrated-profile', 'about:blank'], { stdio: 'ignore' });

async function wsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch('http://127.0.0.1:9341/json/new?http://127.0.0.1:8941/integrated.html', { method: 'PUT' });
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
log.push('state0: ' + JSON.stringify(await evalJs('window.__ppeIntegrated?.state')));

let frame = 0;
const t0 = Date.now();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Page.screencastFrame') {
    writeFileSync(OUT + String(frame++).padStart(4, '0') + '.jpg', Buffer.from(m.params.data, 'base64'));
    send('Page.screencastFrameAck', { sessionId: m.params.sessionId });
  }
});
await send('Page.startScreencast', { format: 'jpeg', quality: 76, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
const hold = async (code, k, vk, ms) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk });
  await sleep(ms);
  await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk });
};
const drag = async (dx, dy, steps = 24) => {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 360, button: 'left', clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 640 + dx * i / steps, y: 360 + dy * i / steps, button: 'left' });
    await sleep(45);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640 + dx, y: 360 + dy, button: 'left', clickCount: 1 });
};
const click = async sel => {
  const ok = await evalJs(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`);
  log.push(`click ${sel}: ${ok}`);
  await sleep(600);
};

await click('#sound');
await hold('KeyW', 'w', 87, 5200);
log.push('state walk: ' + JSON.stringify(await evalJs('window.__ppeIntegrated?.state')));
await drag(280, -45);
await hold('KeyW', 'w', 87, 3600);
await click('#danger');
await hold('KeyD', 'd', 68, 2800);
log.push('state danger: ' + JSON.stringify(await evalJs('window.__ppeIntegrated?.state')));
await evalJs(`(()=>{const s=document.getElementById('vision');s.value='deuteranopia';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
await drag(-240, 35);
await hold('KeyW', 'w', 87, 4200);
await click('#calm');
await evalJs(`(()=>{const s=document.getElementById('vision');s.value='typical';s.dispatchEvent(new Event('change',{bubbles:true}))})()`);
await click('#interact');
await hold('KeyA', 'a', 65, 2600);
await hold('KeyW', 'w', 87, 3600);
await click('#interact');
log.push('state end: ' + JSON.stringify(await evalJs('window.__ppeIntegrated?.state')));
await send('Page.stopScreencast');
await sleep(500);
const dur = (Date.now() - t0) / 1000;
log.push(`frames ${frame} over ${dur.toFixed(1)}s capture`);
writeFileSync(new URL('./drive-log.txt', import.meta.url).pathname, log.join('\n') + '\n');
console.log(log.join('\n'));
ws.close(); chrome.kill(); server.kill();
