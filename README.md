# Polyglot Procedural Runtime

A deterministic, zero-asset world engine for games, tools, and media. Every
visual and sound is generated in code at runtime. The math builds the world;
there is zero asset dependence. XR is one session type, not the identity:
desktop, WebXR, mobile, and headless sessions run the same world semantics.

> **Why the name:** this project was formerly called "XR Engine," then
> Polyglot Procedural Engine. The release trail outgrew the XR label: Genre
> Blocks and code generation, Gambit Vanguard, Synesthesia horror, anatomical
> rig-to-mesh posing, Director mode takes, Spatial Web Desktop, sensor and
> biosignal ingestion, and city, dungeon, NPC, and climate systems form a
> procedural runtime with WebXR hooks. The repository name is unchanged.

## Canonical world contract

A world travels as one portable unit, `polyglot-world/1`: seed + parameter
sheet + op log + session type. It is the asset replacement. Same seed, sheet,
and op log reproduce the same world state, proven by deterministic state hash
in `test/contract.test.ts` and `test/contract-integrated.test.ts`: Director
takes, Gambit Vanguard matches, and the full Integrated World save, reload,
and replay to the identical hash, contract files replay from a path with
exact hash verification, session recordings seal and verify headless, and
session type never changes world semantics. See [CONTRACT.md](CONTRACT.md).

## Stability surface

The golden path must stay green every release; a red golden path blocks
release regardless of new demo work. Run it with `npm run test:golden`.

- Math core: SDF, solvers, seeded determinism.
- Fixed timestep simulation and deterministic input replay.
- Procedural audio bus.
- Playable templates on the canonical contract: Gambit Vanguard and the
  Integrated World, plus contract file replay and session recording.

Everything outside the golden path is experimental and labeled as such below.

## Live demonstrations

All demonstrations run in the browser; no installation is required.
Surface index: [Stable / Templates / Experimental](https://frozen-in-flames.github.io/polyglot-procedural-engine/surfaces.html).

### Stable surface

The golden path surfaces, exercised by `npm run test:golden` on every release:
math core, fixed timestep, procedural audio, and the Gambit Vanguard template
on the canonical contract. Director mode takes and the Integrated World
are contract surfaces with round-trip and replay hash tests. Live entry points: [Gambit Vanguard](https://frozen-in-flames.github.io/polyglot-procedural-engine/gambit.html),
[Director mode](https://frozen-in-flames.github.io/polyglot-procedural-engine/director.html),
[Engine overview](https://frozen-in-flames.github.io/polyglot-procedural-engine/).

### Templates

Playable templates on, or moving onto, the canonical world contract.

- [Integrated world](https://frozen-in-flames.github.io/polyglot-procedural-engine/integrated.html): v3.6-v3.21 systems operating in one playable 3D district. Inverse-rendered BSP geometry, city, dungeon, NPC behavior and navigation, climate, quest and economy, physics, generated character cast, voice and dialogue, adaptive music, accessibility, optimization, exports, and publishing share one world state (v3.36.0).
- [Genre Blocks](https://frozen-in-flames.github.io/polyglot-procedural-engine/blocks.html): drag-and-drop game-function blocks across genres, whole-game presets, wire validation, generated code (v3.37.0).
- [ROM Inverse Render](https://frozen-in-flames.github.io/polyglot-procedural-engine/***REMOVED***): inverse-render classic game ROMs (user-supplied local file or synthetic homebrew generated in code) into the canonical seed + parameter sheet + op log contract. Per-system game-library catalog across 37 classic systems with compatibility matrix; NES, Game Boy and SNES parsers implemented (header, planar tiles, palettes, structure). Playable tile world generated from the reconstruction. See ROM-INVERSE.md.
- [Gambit Vanguard](https://frozen-in-flames.github.io/polyglot-procedural-engine/gambit.html): tactical chess where captures drop into first-person arena duels, piece weapons, perk picks, three-chapter Grandmaster campaign, VariTheory theme in D natural minor at 100 BPM performed live. Built from the tactics system and a Genre Blocks graph executed at runtime (v3.38.0).
- [Director mode](https://frozen-in-flames.github.io/polyglot-procedural-engine/director.html): real-time virtual production (v3.4.0). Record a performance of the living world as a take (the seed plus a track sheet of camera, light, emission, action, and cue events), replay it exactly, and punch in live during playback to re-perform one channel over the script.

### Experimental

Everything below is experimental: live, playable, and outside the golden
path until extracted as a documented template with contract integration.

- [Engine overview](https://frozen-in-flames.github.io/polyglot-procedural-engine/): the demonstration index and entry point.
- [Sensor ingestion](https://frozen-in-flames.github.io/polyglot-procedural-engine/sensors.html): ARKit LiDAR mesh, PLY, OBJ, and WebXR depth normalized to metric semantic points, dataset records, and gamification hooks (v3.36.0).
- [EEG and EMG ingestion](https://frozen-in-flames.github.io/polyglot-procedural-engine/biosignals.html): microvolt EEG band power and EMG features, CSV import, dataset records, and game control signals (v3.36.0).
- [Polyglot Synesthesia Horror](https://frozen-in-flames.github.io/polyglot-procedural-engine/synesthesia.html): sound reveals color, a blind monster hunts by the same sound, zero assets, playable in the browser (v3.36.0).
- [Direct Mesh Control](https://frozen-in-flames.github.io/polyglot-procedural-engine/anim.html): Rig To Mesh by anatomy. A 19-joint anatomical skeleton generates its own skinned mesh (594 vertices, skin weights from bone distance, zero asset files); click and drag any joint to pose it under FABRIK IK, bone-length, and joint range-of-motion limits, grab the mesh surface with a falloff brush, and pose with the G/R/S hotkey grammar (X/Y/Z axis lock, Shift precision, Esc cancel, Ctrl+Z undo, K keyframes, Space walk cycle) (v3.39.0).
- [Living world](https://frozen-in-flames.github.io/polyglot-procedural-engine/living.html): a playable procedural environment generated at runtime.
- [Spatial Web Desktop](https://frozen-in-flames.github.io/polyglot-procedural-engine/desktop.html): a desktop arrangement of five panels as rounded-box SDF geometry in the raymarcher (v3.5.1), each showing live procedural content (a console of real engine state, a folder tree drawn as geometry, a paint surface holding emission strokes, generated text, a motion field), with 3D picking, focus, drag, collapse, seed-plus-sheet replay, and framing that fits the whole arrangement to the viewport (an arc on wide windows, a stack on portrait ones). A demo scene, not an operating system.
- [Import](https://frozen-in-flames.github.io/polyglot-procedural-engine/import.html): GeoJSON city data and OBJ/glTF models converted into the engine's procedural representation.
- [DeadRamp Building](https://frozen-in-flames.github.io/polyglot-procedural-engine/deadramp.html): one build record from the DeadRamp Base catalog, converted by the same city converter and regenerated as a procedural district.
- [Quantum-inspired optimization](https://frozen-in-flames.github.io/polyglot-procedural-engine/quantum.html): energy landscape, Bayesian search path, and optimum flags (v3.18.0).
- [Live world quality optimization](https://frozen-in-flames.github.io/polyglot-procedural-engine/live-quality.html): center versus tuned generated worlds, measured for A* traversal, deterministic frame work, and visual balance (v3.19.0).
- [NPC recursive self-improvement](https://frozen-in-flames.github.io/polyglot-procedural-engine/self-improve.html): five NPCs observe measured world metrics, propose bounded code-safe mutations, sandbox evaluation on training and held-out seeds promotes proven improvements and rolls back the rest, across walk-around, jumping, story, and sandbox templates (v3.20.0).
- [Batch systems](https://frozen-in-flames.github.io/polyglot-procedural-engine/batch.html): procedural city districts with BFS-validated road connectivity and zoning, seeded climate with day/night, seasons, weather state machine and gameplay modifiers, behavior trees with blackboard, cooldowns and tick budgets plus utility AI response curves, adaptive music direction with slew-limited stem gains and scale-constrained motifs, and accessibility profiles with input remapping conflict detection, color-vision palette audit, and subtitle timing (v3.21.0).

## Current state (v3.5.1, November 2026)

The V10 "math-first" series shipped v1.0.0 through v1.4.1 in October 2026:

- **v1.0.0** - Math-first MVP: SDF library (CPU + GLSL codegen), WebGL2 raymarcher, inverse solvers, tuning deck, semantic sliders.
- **v1.0.1** - Under-relaxed sphere tracing, per-operator Lipschitz docs, solver upgrade paths.
- **v1.1.0** - Faithful forward model (linear-light discipline, sRGB contract, Lanczos resolve), band-limiting, texture-statistics loss, Cook-Torrance + SH lighting, determinism audit.
- **v1.2.0** - Lipschitz operator table, tetrahedron normals, rigid-body dynamics, SDF collision + XPBD, XR per-eye reprojection, procedural audio DSP, robust solvers (Huber/IRLS, LM gain ratio), GGX reference renderer, determinism harness.
- **v1.3.0** - Noise-derivative Lipschitz bound, conservative-primitive audit, heightfield terrain distance, cost model + safe over-relaxation, geometry gradients, VARPRO variable projection, temporal stability, SDF-derived acoustics.
- **v1.4.0** - Game feel: fixed-timestep (1/60) loop, SDF capsule character controller, deterministic input replay (bit-identical).
- **v1.4.1** - Validation deltas: world-frame error-state filter (no reset), SH irradiance clamped at zero, GGX visibility-form audit.

The engine kept shipping after v1.4.1. The current release is v3.5.1:

- **v1.5.0 to v1.8.1** - JIT inverse rendering, TEV functional materials, robust estimation upgrades, dimensional layering (2D, 2.5D, 3D, 4D in one field of view).
- **v2.0.0 to v2.0.8** - Dev flexibility (building games with just math), shader compile contract tests, per-cell grid heights, terrain distance field, Wald basin re-map, XPBD contact solver, interval Lipschitz guaranteed step, cross-language tick parity, emission field layer.
- **v3.0.0** - Living worlds.
- **v3.1.0 / v3.2.0** - Inverse city import; OBJ and glTF city import.
- **v3.3.0** - The vecmath core: the classic eight, consolidated.
- **v3.4.0** - Director mode: takes of a seeded world (see Live demonstrations).
- **v3.5.0** - Spatial Web Desktop: panels as raymarched geometry.
- **v3.5.1** - Spatial Web Desktop: responsive framing (arc and stack arrangements by viewport class).

Per-version detail is in `CHANGELOG.md` and the `RELEASE-NOTES-v*.md` files.

**Tests:** 718/718 TypeScript tests green (identity suite; tests are written before implementation, and a version tags only when the suite is green). Verified by running `npm test` on the v3.5.1 tree on 6 December 2026. Python suite 87/87 at v1.0.0.

**Validation:** every formula is marked ✔ (validated against an independent reference) or ○ (from memory, untested) in `docs/methods-provenance.md` §5, the canonical ledger. Owner-supplied oracle scripts live in `docs/oracles/`; the ○ marks are the open validation list, worked in priority order.

**Honest limits:** not tested on a real headset yet. A few derivations remain ○ (3D silhouette normal speed, cross-language ports of newer modules) and are marked wherever they appear; unvalidated code paths throw rather than run.

## The polyglot pipeline

| Language | Role | Status |
|---|---|---|
| TypeScript | Host: scene graph, procedural materials, WebGL2 renderer, WebXR sessions, orchestration | Working |
| C++ → WASM | Heavy procedural generation (seeded simplex noise, heightfields) called live from TS | Working, tested |
| Python | Foundry-side: generation runs offline here only; the runtime never loads a model. Weights ship as baked constants in the distillation bundle, evaluated optionally by the runtime's small MLP path when present, off when not. JSON-lines bridge any language can spawn. Audio: composes the chords + melody score | Working, tested; TS mirror verified bit-exact |
| C# (.NET 8) | `ScriptProvider`: scene scripts as C# classes via a name registry. Audio: composes the arp + hats score | Compiles clean (0 warnings); host wiring post-v1 |
| Swift | `VisionOSProvider` (`SessionProvider`) + `VisionAudioDriver` (sparkle-ping score composer) | Interface-conformant; needs Xcode/visionOS SDK to compile |
| Kotlin | `AndroidXRProvider` (`SessionProvider`) + `AndroidXrAudioDriver` (sub-pulse score composer) | Interface-conformant; device wiring post-v1 |

## Layout

- `src/` - TypeScript core: `math/`, `scene/`, `geo/`, `material/`, `render/`,
  `xr/`, `audio/`, `game/` (fixed-timestep loop, character controller, replay),
  `inverse/` (solvers, forward model), `bridge/` (provider interfaces + WASM loader)
- `test/` - identity suite (718 tests), including oracle ports
- `docs/` - `methods-provenance.md` (validation ledger), `oracles/` (owner-supplied reference scripts), `mvp.md`, per-version design notes
- `native/gen/` - C++ procedural core (`gen.hpp`/`gen.cpp`), `build-wasm.sh`
- `dotnet/` - C# ScriptProvider
- `swift/` - visionOS provider
- `kotlin/` - Android XR provider
- `demo/` - "First Light" proof scene

## Verify

```bash
npm install
npm test               # full identity suite (718 tests), must be green
npm run build          # type-check the TS core

# C++ -> WASM (needs emsdk: source ~/emsdk/emsdk_env.sh)
./native/build-wasm.sh

# C# (needs .NET 8 SDK)
dotnet build dotnet/XrEngine.Providers

# demo (dev server with hot reload)
npx vite
```

## Demo

Live demo: https://frozen-in-flames.github.io/polyglot-procedural-engine/

The demo scene renders a procedural world with **no asset files on disk or network** - no models, no textures, no audio files. The only binary fetched is `gen.wasm`, which is compiled code, not content.

## Inverse rendering (active research)

Just-in-time inverse rendering, solving for scene parameters per frame under a fixed time budget, is active research in this repo. The owner's validation document is `docs/jit-inverse-rendering.md`; the reference script is `docs/oracles/test_jit_inverse.py`. Validated so far on a synthetic Lambertian-sphere toy: the per-frame MAP Gauss-Newton step (matches the Kalman update to 1e-13), warm-start convergence, innovation-based change detection, pixel subsampling against the Cramer-Rao bound, and one-shot SH light estimation. Timing, geometry parameters, and model-mismatch stress tests are open work. Nothing here is claimed beyond what the document states.

## License

Apache-2.0. See LICENSE.

Program policy: [ANTI-MODERN-SLAVERY-POLICY.md](ANTI-MODERN-SLAVERY-POLICY.md)
covers the dev kit EULA, royalty, audit, attribution, and the rules
against unpaid labor, forced AI labor, and data theft. It does not
amend the Apache terms for code released under them. See DEVKIT.md
for the edition structure.

Hardware quality baselines (RK3588 ARM64 floor, Ryzen mini-PC class
headroom; budgets, auto tiers, dynamic resolution, bench proof):
see [QUALITY-BASELINES.md](QUALITY-BASELINES.md). On-device
performance is UNVERIFIED until a bench run on real hardware.
