# Agent context map

Purpose: save agent time and tokens by reading the smallest true surface first.
Pattern learned Dec 12, 2026 from public agent-tool fleets: deterministic
verdicts, evidence cited per claim, published counts only on verified
read-back, and context budgets measured per file.

## Read first

- `README.md` for claims and demos.
- `CHANGELOG.md` latest entry only for current version scope.
- `GUIDE.md`, `STUDIO.md`, `QUEST2.md`, `QUANTUM.md` only when the task names
  that surface.
- `src/` module named by the task, plus its matching `test/*.test.ts`.

## Do not read by default

Generated or proof-heavy paths are evidence, not source. Open them only to
verify a named artifact:

- `dist/`, `dist-demo/`, `dist-test/`, `node_modules/`
- `proof/reconstruct_*.py` generated reconstruction scripts
- `proof/*.json`, `proof/*.svg`, media under `proof/`
- `CHANGELOG.md` history below the latest release

Measured Dec 12, 2026 with an external context-budget tool: 827 counted
files, about 2.27M estimated tokens, with the three generated
`proof/reconstruct_*.py` files alone about 514K tokens. Excluding generated
proof and build output is the difference between reading the engine and
reading its artifacts.

## Release verification

A release counts only on verified read-back from public surfaces the author
does not control: git tag resolves to a real commit, package version at the
tag matches, GitHub release is published, demo URL returns 200. Optional
external check, MIT-licensed, no core dependency:

```bash
npx --ignore-scripts @reneturcios/shipcheck check Frozen-In-Flames/polyglot-procedural-engine <version> --skip npm,pypi,server,registry,ghcr
```

Verified Dec 12, 2026 for v3.18.0: GO, tag commit and package version and
published release agree. The engine itself never depends on this tool; it is
a release-time witness only.
