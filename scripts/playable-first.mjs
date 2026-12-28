// Playable-demo-first presentation for archived version demos.
// The archived builds are untouched engine code from their exact tags;
// this only changes the default presentation of their index.html:
//  1. The backend panel (#hud pipeline list / quality line / controls)
//     starts closed behind a Menu button so the scene fills the frame
//     and is immediately interactive, especially on phone.
//  2. The scene canvas backing store is pre-sized during HTML parsing,
//     before the archived module script runs. Archived builds only size
//     the canvas after a blocking start chain (WASM gen import, style
//     weights, score fetches), so on a slow start the canvas sat at the
//     HTML default 300x150 backing, stretched full-frame, until the
//     engine's first resize. The pre-size uses the archived renderer's
//     own formula, floor(clientSize * min(devicePixelRatio, 2)), and
//     only while the backing is still the 300x150 default; the engine
//     overwrites it with the same value when it starts. It does not
//     make the archived scene itself start any faster.
// Disclosed in versions.json as
// presentation:"hud-closed-default+canvas-presize".
// CLI: node scripts/playable-first.mjs <dir>   (applies to <dir>/index.html
// and <dir>/*/index.html, idempotent; also updates presentation in
// <dir>/versions.json when present)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MARKER = '<!-- playable-first: backend panel closed by default -->';
export const PRESIZE_MARKER = '<!-- canvas-presize: backing sized before archived module runs -->';
export const PRESENTATION = 'hud-closed-default+canvas-presize';
const SNIPPET = `${MARKER}
<script>
(function () {
  function go() {
    var h = document.getElementById('hud');
    if (!h) return;
    h.style.maxHeight = 'calc(100dvh - 24px)';
    h.style.overflow = 'auto';
    h.style.display = 'none';
    var m = document.getElementById('menu-open');
    if (m) { m.style.display = 'flex'; return; }
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = '\\u2630 Menu';
    b.setAttribute('style', 'position:fixed;top:12px;left:12px;z-index:999;' +
      'min-height:44px;padding:0 18px;background:rgba(10,14,24,.86);' +
      'color:#e2e8f0;border:1px solid #334155;border-radius:999px;' +
      'font:700 13px system-ui,sans-serif;cursor:pointer');
    b.onclick = function () {
      h.style.display = h.style.display === 'none' ? '' : 'none';
    };
    document.body.appendChild(b);
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', go);
  else go();
})();
</script>`;

// Inserted immediately after the canvas element so it runs during
// parsing, before the deferred archived module. Re-checks on
// DOMContentLoaded only if the backing is still the 300x150 default
// (engine has not sized it yet), so it never clears a live frame.
const PRESIZE_SNIPPET = `${PRESIZE_MARKER}
<script>
(function () {
  function size() {
    var c = document.getElementById('scene');
    if (!c || c.width !== 300 || c.height !== 150) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = c.clientWidth || window.innerWidth;
    var h = c.clientHeight || window.innerHeight;
    if (w > 0 && h > 0) {
      c.width = Math.floor(w * dpr);
      c.height = Math.floor(h * dpr);
    }
  }
  size();
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', size);
})();
</script>`;

export function applyPlayableFirst(htmlPath) {
  if (!existsSync(htmlPath)) return false;
  let html = readFileSync(htmlPath, 'utf8');
  const before = html;
  if (!html.includes(PRESIZE_MARKER) && /<canvas id="scene"><\/canvas>/.test(html))
    html = html.replace('<canvas id="scene"></canvas>',
      '<canvas id="scene"></canvas>\n    ' + PRESIZE_SNIPPET);
  if (!html.includes(MARKER) && html.includes('id="hud"')) {
    if (!/rel="icon"/.test(html))
      html = html.replace(/<title>/i, '<link rel="icon" href="data:," />\n    <title>');
    html = html.includes('</body>')
      ? html.replace('</body>', SNIPPET + '\n  </body>')
      : html + SNIPPET;
  }
  if (html === before) return false;
  writeFileSync(htmlPath, html);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: playable-first.mjs <dir>'); process.exit(1); }
  let changed = 0, total = 0;
  const targets = [join(dir, 'index.html'),
    ...readdirSync(dir, { withFileTypes: true })
      .filter(d => d.isDirectory())
      .map(d => join(dir, d.name, 'index.html'))];
  for (const t of targets) {
    if (!existsSync(t)) continue;
    total++;
    if (applyPlayableFirst(t)) changed++;
  }
  console.log(`playable-first: ${changed} updated, ${total} index.html files in ${dir}`);
  const metaPath = join(dir, 'versions.json');
  if (existsSync(metaPath)) {
    const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
    let disclosed = 0;
    for (const v of meta.versions) {
      if (v.buildable && v.tag !== 'latest' && v.presentation !== PRESENTATION) {
        v.presentation = PRESENTATION;
        disclosed++;
      }
    }
    if (disclosed) {
      meta.generated = new Date().toISOString();
      writeFileSync(metaPath, JSON.stringify(meta, null, 1));
    }
    console.log(`versions.json: presentation disclosed for ${disclosed} archived versions`);
  }
}
