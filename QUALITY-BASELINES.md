# Hardware quality baselines

Game quality renders at the hardware China actually offered, not at an
assumed desktop. The common board across the manufacturer round is
**RK3588 ARM64** (FriendlyElec NanoPC-T6 LTS, Radxa ROCK 5B+, Orange
Pi 5 Plus, Firefly ITX-3588J — all RK3588 / Mali-G610). The pro tier
is the **Ryzen mini-PC class** (Beelink SER9 Pro, Ryzen AI 7 H350 /
Radeon 860M). These two are the quality baselines for Polyglot
Procedural, DMT Dream Procedural, and Dragon Garden — same numbers in
all three repos, enforced by tests.

| Budget | RK3588 ARM64 baseline | Ryzen mini-PC class |
|---|---|---|
| Target frame rate | 60 fps (16.7 ms) | 60 fps (16.7 ms) |
| Max internal resolution | 1280×720 | 1920×1080 |
| Dynamic render scale | 0.50–1.00, starts 0.85 | 0.60–1.25, starts 1.00 |
| Max device pixel ratio | 1.0 | 1.5 |
| Max draw calls / frame | 300 | 1,000 |
| Max triangles / frame | 350,000 | 2,000,000 |
| Max particles | 2,000 | 12,000 |
| Shadow map | 512 | 2048 |
| Anisotropy / AO samples | 2 / 2 | 8 / 16 |

## Auto quality tiers

- Detection order: manual override (`?quality=rk3588|ryzen-mini` or
  the Quality selector) → GPU renderer string (Mali/Adreno → RK3588;
  Radeon/GeForce/Apple M → Ryzen class) → platform (ARM/Android/iOS →
  RK3588; x86 desktop with 8+ cores → Ryzen class) → **unknown
  hardware gets the RK3588 floor**. The baseline is the guarantee;
  headroom must be proven, never assumed.
- A dynamic-resolution governor watches EMA frame time with a
  hysteresis band and cooldown: sustained overload steps render scale
  down (fast), sustained headroom steps it back up (slow), one spike
  moves nothing. Scale never leaves the tier's range.
- The HUD shows tier, fps, internal resolution, scale, and draw
  calls / triangles against budget, live.

## Proof

- Unit tests prove detection, resolution caps, governor behavior,
  budget evaluation, and that the tier numbers match this contract.
- `?bench=1&quality=rk3588` (or `ryzen-mini`) runs 240 frames and
  writes a `#bench-result` JSON: avg fps, frame ms, internal
  resolution, scale, draw calls, triangles, budget verdict.
- Screenshots and bench JSON from the verification run live in
  `proof/quality/`.

**Hardware status: UNVERIFIED.** No RK3588 board or Ryzen mini-PC was
available when these baselines were set. Budgets are engineering
targets; bench numbers in `proof/quality/` were measured in headless
Chromium on a development VM (software GL), not on the target
hardware. The first real proof is the same `?bench=1` run on a
NanoPC-T6 / ROCK 5B+ class board and on the SER9 Pro, at 60 fps
inside budget. Until then, do not claim on-device performance.

## License boundary

The Polyglot Procedural public engine is Apache-2.0. The SunSiteVR
dev kit edition is a separate edition under a separate EULA (royalty,
certification, store distribution) — see `DEVKIT.md` in the Polyglot
repo. Quality-baseline code in the Polyglot repo ships under Apache
with the public engine; nothing here amends the Apache terms or the
dev kit EULA, and the DMT / Dragon Garden demos are separate works,
not dev kit editions.
