# Creation suite audit and build order

Goal: users build full games zero to release with all assets authored
inside the engine. Zero-asset math stays: an "asset" here is a
parameterized generator (kind + transform + parameters), never a
loaded file. The canonical contract (seed + parameter sheet + op log)
remains the portable unit; the project document sits on it.

Audit Jan 1, 2027 against the AAA pipeline checklist.
Exists = implemented and tested. Partial = module exists, not a
creator-facing tool. Missing = no implementation.

## 1. Project, scene, workspace foundation
- Project/scene management, stable ids: SHIPPED Jan 1
  (`src/creation/project.ts`, polyglot-project/1, scenes, templates,
  deterministic ids, canonical JSON save/load). Before: editor state
  only (`src/editor/index.ts`, export without import, no scenes).
- Undo/redo and reusable templates: SHIPPED Jan 1 (command history
  over project + op log together; templates instantiate with copied
  params). Editor undo existed; templates did not.
- Live iteration: PARTIAL. Play-in-editor edits apply to the running
  scene (creation demo). Shader/script hot-reload: missing.
- Merge-friendly versioned data: EXISTS for worlds
  (`src/contract/index.ts` canonical JSON, schema format string);
  project format now versioned the same way. Schema migration
  tooling: missing.

## 2. Native in-engine asset authoring
- Geometry/world tools: PARTIAL. Procedural terrain/city/scene
  generators (`src/scene/`, `src/geo/`), build brush
  (`src/build/brush.ts`). Manual override layer SHIPPED Jan 1
  increment 2 (`src/creation/overrides.ts`): per-entity transform/
  material/visibility/scale/rotation overrides recorded as contract
  ops over generated output, surviving regeneration by stable id;
  inspector + outliner, snap/duplicate/scatter placement in the
  creation demo. Mesh/terrain sculpt brushes still missing.
- Materials/shaders: SHIPPED Jan 1 increment 3 panel
  (`src/creation/panels.ts`): roughness/metalness/noise/emission
  tuning over the material graph, CPU live-preview grid, GLSL
  compile, edits as manual overrides. Node-graph canvas editing
  in the creation demo still missing.
- Animation/audio: SHIPPED Jan 1 increment 3 panels: timeline
  strip + stride/speed/blend/fade state-blending tuning over the
  anim runtime; audio event name/pitch/attenuation + music/sfx/
  voice mixer buses (gain dB, pan, mute, falloff). Arbitrary-clip
  keyframe editing and live WebAudio audition still missing.
- UI/HUD tools: SHIPPED Jan 1 increment 3 panel: score widget
  text/anchor/scale/opacity authoring, responsive anchor layout,
  live HUD update, overrides recorded. Multi-widget canvas
  designer still missing.

## 3. Gameplay logic and simulation
- Entities/components: PARTIAL (`src/scene/components.ts`,
  `src/build/entities.ts`, creation entities). Live entity/state
  inspection SHIPPED Jan 1 increment 4 (`inspectLines` in
  `src/creation/logic.ts`, PIE panel in creation demo). Unified
  ECS inspector over all systems still missing.
- Scripting/logic: SHIPPED Jan 1 increment 4 wired into projects:
  authored triggers, state machines, quests/progression stored in
  the project document as contract ops (`creation.logic-add`),
  deterministic `LogicRuntime`, survive regeneration/save/load,
  quest authoring panel in demo. Visual logic graph still missing;
  `src/script/` code scripting not yet bound to logic defs.
- Physics/collision/navigation: SHIPPED Jan 1 increment 4:
  physics bodies derived from templates (static blocks, dynamic
  orbs, params override), deterministic fixed-step collision,
  player collides with static bodies in demo; navigation grid
  baked from static bodies + A* pathfinding, path overlay in demo.
  3D/XR navmesh and joints/constraints still missing.
- Input and save/load: EXISTS in parts (input rig/schemes
  `src/input/`, contract file save/load, savesync). Project
  save/load shipped Jan 1. Rebind UI: missing.

## 4. Playtesting, debugging, profiling
- Play-in-editor: SHIPPED Jan 1 shell (play/pause/step, live edit
  while playing, creation demo playable first, menu closed).
- Visual/runtime debuggers: SHIPPED Jan 1 increment 4 overlays
  (`debugOverlay` pure draw data: collider circles/boxes with
  labels, blocked nav cells, A* path) + event log panel, toggles
  behind the closed menu, off by default. SDF bounds/AI-state
  overlays still missing.
- Profiler: PARTIAL. Frame counters in creation session; render
  telemetry exists. CPU/GPU breakdown UI: missing.

## 5. Cooking, packaging, release
- Asset cooking/dependency collection: SHIPPED Jan 1 core
  (`cookProject`: referenced templates only, package hash).
  Per-platform texture/audio conversion: not applicable to
  zero-asset math; generator parameter baking: missing.
- Build configurations/packaging: PARTIAL (vite demo build,
  interop exports `src/interop/`, publish/store modules,
  quest APK module). One-click standalone game package: missing.

## Build order (cheap validation before heavy content)
1. Project/scene/template/undo/PIE foundation. DONE Jan 1.
2. Inspector + outliner, snap/duplicate/scatter, manual override
   layer over procedural output. DONE Jan 1 increment 2.
3. Material/shader live preview, animation timeline/state blend,
   audio event/mixer, UI/HUD authoring panels behind the closed
   menu, each writing manual overrides. DONE Jan 1 increment 3.
4. Scripting wired into projects (logic ops on the contract);
   physics bodies from templates; navigation grid from scene.
   DONE Jan 1 increment 4.
5. Debugger overlays (colliders, paths, spatial bounds, state) and
   profiler panel with frame budget gates in tests; XR frame-time/
   memory/GPU/latency profiling. Overlays + live inspection +
   event log DONE Jan 1 increment 4; profiler panel/frame gates
   and XR profiling remain.
6. Cook with dependency gathering, editor/generation overhead
   stripped, procedural assets baked/cached, standalone release
   builds: Quest/OpenXR, desktop, mobile profiles. Gameplay video proof each release
   beyond v0.9.0, per ship standard.

## Jan 1 2027 engine increments (determinism/XR/save/profiler)
- Determinism: DETERMINISM.md spec, golden vectors from TS, Python and
  C++ parity EXACT (20 vectors, scripts/parity-check.sh, CI step).
  C#/Swift/Kotlin ports compiled and run Jan 1 via Compiler
  Explorer (no-signup online route; no local toolchains): all
  three PCG outputs EXACT vs golden, C# sin(1) matches. Kotlin
  port fixed to UInt after first compile error.
- Frame-budget scheduler src/engine/scheduler.ts (ms budget, priority,
  cache/prewarm, LOD/culling) tested with injected clock.
- XR spatial src/xr/spatial.ts anchors/occlusion/hand adapter +
  simulated room test; real headset wiring UNPROVEN.
- Player save src/creation/save.ts polyglot-save/2 separate from
  replay, v1 migration tested.
- Profiler overlay data src/creation/profiler.ts (frame/CPU/GPU/audio,
  seed, colliders) wired into creation demo status behind menu;
  cookStandalone single-file HTML player tested. Desktop/mobile/XR
  native packaging still partial (existing quest/apk modules).
