import { JOURNEY, completeStop, percent, startProgress, stopIndex, type Progress } from '../src/unified/journey.js';
const KEY = 'polyglot-journey/1';
let p: Progress = startProgress();
try { const raw = localStorage.getItem(KEY); if (raw) p = JSON.parse(raw); } catch {}
if (stopIndex(p.current) < 0) p = startProgress();
const frame = document.getElementById('stage') as HTMLIFrameElement;
const title = document.getElementById('stop-title')!;
const chapter = document.getElementById('chapter')!;
const doThis = document.getElementById('do-this')!;
const bar = document.getElementById('bar-fill') as HTMLElement;
const pct = document.getElementById('pct')!;
const list = document.getElementById('journey-list')!;
const drawer = document.getElementById('drawer')!;
function save() { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} }
function render() {
  const s = JOURNEY[stopIndex(p.current)];
  if (frame.getAttribute('src') !== s.href) frame.setAttribute('src', s.href);
  title.textContent = s.title; chapter.textContent = s.chapter; doThis.textContent = s.doThis;
  bar.style.width = percent(p) + '%'; pct.textContent = percent(p) + '% · ' + p.done.length + '/' + JOURNEY.length;
  list.innerHTML = JOURNEY.map(x =>
    `<li><button data-stop="${x.id}" class="${x.id === p.current ? 'cur' : ''}">${p.done.includes(x.id) ? '✓' : '○'} ${x.title}<small>${x.chapter} · ${x.relevance}${x.versions.length ? ' · v' + x.versions[0] + (x.versions.length > 1 ? '–v' + x.versions[x.versions.length - 1] : '') : ''}</small></button></li>`).join('');
  list.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    p.current = (b as HTMLElement).dataset.stop!; save(); render(); drawer.classList.remove('open');
  }));
}
document.getElementById('next')!.addEventListener('click', () => { p = completeStop(p, p.current); save(); render(); });
document.getElementById('prev')!.addEventListener('click', () => {
  const i = stopIndex(p.current); if (i > 0) { p.current = JOURNEY[i - 1].id; save(); render(); }
});
document.getElementById('menu')!.addEventListener('click', () => drawer.classList.toggle('open'));
document.getElementById('reset')!.addEventListener('click', () => { p = startProgress(); save(); render(); });
addEventListener('keydown', e => {
  if (e.key === 'ArrowRight') (document.getElementById('next') as HTMLButtonElement).click();
  if (e.key === 'ArrowLeft') (document.getElementById('prev') as HTMLButtonElement).click();
});
render();
