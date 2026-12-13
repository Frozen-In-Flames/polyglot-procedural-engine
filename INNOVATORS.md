# Innovator study: legal routes, ranked expected features (2026-12-12)

Goal in Aries Hilton's words: make Polyglot Procedural the greatest of
the greats. Measured claims only. Rule: integrate open-licensed code
with notices; GPL capabilities clean-room; proprietary capabilities
studied and rebuilt as original PPE methods. No third-party code,
assets, or trademarks in this update. Engineering research, not legal
advice; verify exact version licenses before bundling any dependency.

## Ranked: innovator, legal route, expected feature, status

| Rank | Innovator | Legal route | Feature Polyglot gains | Status |
|---|---|---|---|---|
| 1 | Carmack / id Software | Quake/id Tech GPL: clean-room only | BSP levels, entities, deterministic replay, frame-budget discipline | BSP shipped v3.7; AdaptiveResolution v3.14 |
| 2 | Sweeney / Epic | Unreal proprietary: own methods | Visual logic without code; virtualized cluster LOD for huge scenes | LogicGraph + ClusterLod v3.14 |
| 3 | Valve | Source proprietary; Steam UGC terms | Seed share codes, creators publish worlds others remix | Seed codes v3.14; store packaging remains |
| 4 | Perlin | Noise math public domain lineage; original code | Procedural material fields, terrain, marble/wood class textures | Value noise in SDF; warpedField v3.14 |
| 5 | Quilez | Shader techniques published; original code | SDF smooth blends, soft shadows, AO, domain repetition | Shipped in math/sdf + raymarch |
| 6 | Roosendaal / Blender | Blender GPL: clean-room / export interop | Non-destructive modifier stack; .blend import/export | Port shipped; modifier stack v3.14 |
| 7 | Linietsky / Godot | Godot MIT: integrate/export allowed with notice | Signals, scene export, desktop/mobile builds | Exporter shipped; SignalBus v3.14 |
| 8 | Unity founders | Unity proprietary: own methods | Prefab variants, component reuse, guided templates | Prefab variants v3.14 |
| 9 | Luckey | VR hardware patents/trademarks: own methods | Pose prediction, comfort, low-latency XR | predictPose v3.14; headset proof remains |
| 10 | Abrash | Published graphics writing; original code | Frame budget, adaptive resolution, optimization discipline | AdaptiveResolution v3.14 |
| 11 | Garriott | Ultima proprietary: own methods | NPC schedules, virtue, simulated living world | Schedules + virtue v3.14 |
| 12 | Will Wright | Sim/Spore proprietary: own methods | Emergence toys, procedural editors, simulation play | Emergence step v3.14 |
| 13 | Kojima | Games proprietary: own methods | Cinematic shot planning, asynchronous strand messages | Shots + StrandBoard v3.14 |

## Implemented v3.14.0 (`src/innovators/index.ts`)

Prefab variants, modifier stack, signal bus, visual logic graph with
cycle rejection, cluster LOD under error/triangle budgets, adaptive
resolution, pose prediction, NPC schedules, virtue ledger, emergence
simulation, strand board, cinematic shot planner, seed share codes
with checksum, domain-warped material field. All original code, zero
new dependencies, standalone operation preserved.

## Proof

`test/innovators.test.ts`: override resolution with base unmutated,
modifier order, signal unsubscribe, logic evaluation and cycle
rejection, LOD budgets, resolution drop/recovery, pose clamp,
schedule midnight wrap, virtue clamp, glider translation exact after
4 steps, strand ordering, shot distances descending, share-code
round-trip and tamper rejection, warped field determinism and range.

## Honest remaining

Real Quest headset session, native/store packaging, WebGPU renderer,
material graph editor UI, matchmaking service, and AAA content volume
are not claimed. Greatest-of-the-greats is a direction measured per
release, not a finished claim.
