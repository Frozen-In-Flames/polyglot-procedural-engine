// Proof capture for v3.39.0 Direct Mesh Control: drives the built
// demo in headless Chromium over CDP, renders the deterministic
// proof sequence frame by frame, and exercises real keyboard/mouse
// hotkey interaction. Usage: node capture.mjs <dist-demo-dir> <out-dir>
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';

const dist = process.argv[2], out = process.argv[3];
mkdirSync(out + '/frames', { recursive: true });
const chrome = spawn(homedir() + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9339',
  '--remote-debugging-address=127.0.0.1', '--user-data-dir=/tmp/anim-proof-chrome',
  '--no-first-run', '--window-size=1280,1000', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let targets = null;
for (let i = 0; i < 40 && !targets; i++) {
  try { targets = await (await fetch('http://127.0.0.1:9339/json')).json(); }
  catch { await sleep(1000); }
}
if (!targets) throw new Error('chromium CDP never came up');
const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map();
ws.addEventListener('message', e => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
});
const send = (method, params = {}) => new Promise(res => {
  const i = ++id; pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
const server = spawn('python3', ['-m', 'http.server', '8941', '--directory', dist],
  { stdio: 'ignore' });
await sleep(1200);
await send('Page.navigate', { url: 'http://127.0.0.1:8941/anim.html' });
await sleep(3000);
const evaluate = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
};
const shot = async path => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(path, Buffer.from(r.data, 'base64'));
};

console.log('state at load:', JSON.stringify(await evaluate('window.__animState()')));
// Deterministic proof sequence, 180 frames over t in [0,1].
const FRAMES = 180;
for (let f = 0; f < FRAMES; f++) {
  await evaluate(`window.__animProof(${(f / (FRAMES - 1)).toFixed(4)})`);
  await shot(`${out}/frames/f${String(f).padStart(3, '0')}.png`);
  if ([15, 60, 95, 130, 168].includes(f)) await shot(`${out}/still-f${f}.png`);
}
console.log('state after proof:', JSON.stringify(await evaluate('window.__animState()')));

// Real interaction: reset, G grab with mouse move, Esc cancel,
// G again + Enter confirm, K keyframe, Tab vertex mode.
await evaluate(`window.__animProof(0)`);
const key = async (k, code) => {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code });
};
const mouse = async (type, x, y) =>
  send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0 });
await key('0', 'Digit0');
const restWrist = await evaluate('window.__animState().wristL');
await key('g', 'KeyG');
await mouse('mouseMoved', 820, 300);
await sleep(300);
const grabbed = await evaluate('window.__animState()');
await shot(`${out}/hotkey-grab.png`);
await key('Escape', 'Escape');
const cancelled = await evaluate('window.__animState().wristL');
await key('g', 'KeyG');
await mouse('mouseMoved', 760, 340);
await sleep(200);
await key('Enter', 'Enter');
await key('k', 'KeyK');
await key('Tab', 'Tab');
const final = await evaluate('window.__animState()');
await shot(`${out}/hotkey-confirmed.png`);
console.log(JSON.stringify({ restWrist, grabbedMode: grabbed.mode, grabbedWrist: grabbed.wristL,
  cancelledWrist: cancelled, final }, null, 1));
ws.close(); chrome.kill(); server.kill();
