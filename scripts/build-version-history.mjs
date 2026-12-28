// Build an archived, loadable demo for every release tag plus latest main,
// and emit versions.json metadata for demo/versions.html.
// Usage: node scripts/build-version-history.mjs [outDir]   (default dist-versions)
// Each version builds only its demo/index.html entry (the surface that
// existed at that tag) into <outDir>/<tag>/. Failures are recorded in the
// metadata as buildable:false with the error tail, never silently dropped.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync, cpSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { applyPlayableFirst, PRESENTATION } from './playable-first.mjs';

const repo = resolve(import.meta.dirname, '..');
const outDir = resolve(process.argv[2] ?? join(repo, 'dist-versions'));
const git = (...a) => execFileSync('git', a, { cwd: repo, encoding: 'utf8' }).trim();

const tags = git('tag', '--sort=v:refname').split('\n').filter(Boolean);
const head = git('rev-parse', '--short', 'HEAD');
const pkgVersion = JSON.parse(git('show', 'HEAD:package.json')).version;
const only = process.argv[3]?.split(',');
const versions = [...tags, 'latest'].filter(v => !only || only.includes(v));
mkdirSync(outDir, { recursive: true });
const meta = [];

for (const v of versions) {
  const ref = v === 'latest' ? 'HEAD' : v;
  const date = git('log', '-1', '--format=%cs', ref);
  const subject = git('log', '-1', '--format=%s', ref);
  const commit = git('rev-parse', '--short', ref);
  const entry = {
    version: v === 'latest' ? `v${pkgVersion}+main` : v,
    tag: v, date, subject, commit, buildable: false,
    demo: v === 'latest' ? './index.html' : `./versions/${v}/index.html`,
    source: `https://github.com/Frozen-In-Flames/polyglot-procedural-engine/tree/${v === 'latest' ? 'main' : v}`,
  };
  if (v !== 'latest') {
    const work = join('/tmp', `polyglot-ver-${v}`);
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    const tar = spawnSync('bash', ['-c', `git -C ${repo} archive ${v} | tar -x -C ${work}`]);
    if (tar.status !== 0) { entry.error = 'archive failed'; meta.push(entry); continue; }
    if (!existsSync(join(work, 'demo/index.html'))) { entry.error = 'no demo/index.html at tag'; meta.push(entry); continue; }
    symlinkSync(join(repo, 'node_modules'), join(work, 'node_modules'));
    const dest = join(outDir, v);
    writeFileSync(join(work, 'vite.versions.config.mjs'),
      `import { defineConfig } from 'vite';\n` +
      `export default defineConfig({ root: 'demo', base: './', build: { outDir: ${JSON.stringify(dest)}, emptyOutDir: true, rollupOptions: { input: { main: 'demo/index.html' } } } });\n`);
    let build = spawnSync('npx', ['vite', 'build', '--config', 'vite.versions.config.mjs'],
      { cwd: work, encoding: 'utf8', timeout: 180000 });
    // Some tags reference a module that only landed in a later release
    // (v3.13.0/v3.14.0 -> src/interop, added v3.15.0). Stub it empty,
    // disclosed in metadata, so the archived demo still loads.
    const missing = (build.stderr || '').match(/Could not resolve "(\.[^"]+)" from "([^"]+)"/);
    if (build.status !== 0 && missing) {
      const { dirname } = await import('node:path');
      const stub = join(work, dirname(missing[2]), missing[1].replace(/\.js$/, '.ts'));
      mkdirSync(dirname(stub), { recursive: true });
      writeFileSync(stub, 'export {};\n');
      entry.shim = `empty stub for ${missing[1]} (absent at tag)`;
      build = spawnSync('npx', ['vite', 'build', '--config', 'vite.versions.config.mjs'],
        { cwd: work, encoding: 'utf8', timeout: 180000 });
    }
    if (build.status === 0 && existsSync(join(dest, 'index.html'))) {
      entry.buildable = true;
      // Presentation only: backend panel closed by default so the
      // archived demo opens as a playable scene, and the canvas backing
      // pre-sized before the archived module runs so a slow start chain
      // never leaves the default 300x150 backing stretched full-frame
      // (see playable-first.mjs). Archived engine code is untouched.
      if (applyPlayableFirst(join(dest, 'index.html')))
        entry.presentation = PRESENTATION;
    }
    else entry.error = (build.stderr || build.stdout || 'build failed').slice(-400);
    rmSync(work, { recursive: true, force: true });
  } else entry.buildable = true;
  meta.push(entry);
  console.log(v, entry.buildable ? 'ok' : `FAIL ${entry.error ?? ''}`);
}

meta.reverse(); // newest first
let all = meta;
if (only && existsSync(join(repo, 'demo/public/versions.json'))) {
  const prev = JSON.parse((await import('node:fs')).readFileSync(join(repo, 'demo/public/versions.json'), 'utf8'));
  const byTag = new Map(prev.versions.map(v => [v.tag, v]));
  for (const m of meta) byTag.set(m.tag, m);
  all = [...byTag.values()].sort((a, b) => b.date.localeCompare(a.date) || b.version.localeCompare(a.version, undefined, { numeric: true }));
}
const payload = { generated: new Date().toISOString(), head, count: all.length, versions: all };
writeFileSync(join(repo, 'demo/public/versions.json'), JSON.stringify(payload, null, 1));
writeFileSync(join(outDir, 'versions.json'), JSON.stringify(payload, null, 1));
console.log(`versions.json: ${all.length} versions, ${all.filter(m => m.buildable).length} loadable demos -> ${outDir}`);
