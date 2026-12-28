// Playable-demo-first presentation for archived version demos.
// The archived builds are untouched engine code from their exact tags;
// this only changes the default presentation of their index.html: the
// backend panel (#hud pipeline list / quality line / controls) starts
// closed behind a Menu button so the scene fills the frame and is
// immediately interactive, especially on phone. Disclosed in
// versions.json as presentation:"hud-closed-default".
// CLI: node scripts/playable-first.mjs <dir>   (applies to <dir>/index.html
// and <dir>/*/index.html, idempotent)
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const MARKER = '<!-- playable-first: backend panel closed by default -->';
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

export function applyPlayableFirst(htmlPath) {
  if (!existsSync(htmlPath)) return false;
  let html = readFileSync(htmlPath, 'utf8');
  if (html.includes(MARKER)) return false;
  if (!html.includes('id="hud"')) return false;
  if (!/rel="icon"/.test(html))
    html = html.replace(/<title>/i, '<link rel="icon" href="data:," />\n    <title>');
  html = html.includes('</body>')
    ? html.replace('</body>', SNIPPET + '\n  </body>')
    : html + SNIPPET;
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
}
