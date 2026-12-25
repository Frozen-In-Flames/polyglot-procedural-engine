# Changelog

## [3.41.0] - 2026-12-24

### Added
- Integrated World full migration onto the canonical world contract
  `polyglot-world/1` (`src/contract/integrated.ts`). The scene constructs
  and runs entirely from seed + parameter sheet + op log + session type.
  City, dungeon, NPCs, climate, quest/economy, physics, voice, adaptive
  music, and character cast derive deterministically from the seed; every
  runtime mutation enters through ops (step, interact, set-danger,
  toggle-drive, camera, pose). Derived NPC decisions and music-bar
  changes are written back as verification ops and asserted on replay.
  Round-trip and fixed-step replay tests reproduce the identical state
  hash; session type never changes world semantics.
- Contract file load/save/replay from a file path
  (`src/contract/file.ts`), the removable-media path the dev-kit
  hardware qualification checklist uses: atomic save, canonical bytes,
  exact state-hash verification, named errors (missing, malformed JSON,
  invalid contract, hash mismatch).
- Deterministic session recording and replay (`src/contract/session.ts`,
  format `polyglot-session/1`): contract document plus fixed-step input
  stream with WebXR pose and buttons, sealed with the final state hash,
  verified headless. Real Quest hardware session remains unproven.
- Golden-path runner emits qualification-checklist metrics
  (`GOLDEN_METRICS` JSON: pass count, fail count, wall time, Gambit duel
  frame time mean/p95) and now covers the Integrated World contract
  surface. Golden path 108/108; full suite 986 pass, 1 skipped, 0 fail.

## [3.39.0] - 2026-12-20

### Added
- Direct Mesh Control, click-and-drag hotkeys, and Rig To Mesh by
  anatomy (`src/anim/mesh-control.ts`, demo `anim.html`). The engine
  could sample clips, blend poses, and solve two-bone IK, but an
  animator could not grab the mesh itself: there was no anatomical
  rig, no skin binding mesh to bones, and no direct manipulation.
  Now a 19-joint humanoid skeleton defined in anatomical height
  fractions (hips 0.53, shoulder line 0.82, wrists at hip height)
  generates its own mesh: tapered tubes per bone, 594 vertices,
  skin weights from inverse-square distance to bone segments, top 4
  normalized. Linear blend skinning is the identity at rest pose,
  exactly.
- Direct manipulation: click and drag any joint. End effectors
  solve their limb chain with FABRIK (base fixed at shoulder/hip,
  segment lengths exact, unreachable targets stretch and report the
  shortfall); mid joints move under both segment lengths; the root
  translates the body. Anatomical range-of-motion limits clamp bend
  at each joint (elbow 145 degrees hinge, knee 140 hinge, shoulder
  170, spine 45, neck 50), enforced after every solve and rotation.
  Vertex mode grabs the mesh surface itself with a smoothstep
  falloff brush; skinning carries the sculpt. Undo/redo snapshots,
  pose reset, and keyframe record/interpolate included.
- Click-and-drag hotkey grammar, Blender-style: G grab, R rotate,
  S scale, X/Y/Z axis lock toggle, Shift precision (10x finer),
  click/Enter confirm, Esc cancel restoring the exact pre-edit
  pose, Ctrl+Z undo, Ctrl+Shift+Z/Ctrl+Y redo, K keyframe, Space
  walk cycle, Tab joint/vertex select, 0 reset pose, F frame
  camera. The grammar is a pure state machine, unit-tested headless.
- Demo integrated in the 3D engine surface: skinned mesh rendered
  with skeleton overlay (left side ice, right side fire), orbit
  camera, procedural walk cycle posed through the rig, keyframe
  playback, and a deterministic proof sequence (wrist drag, ankle
  step, grab brush, walk, wave).

Why: requested 2026-12-20: "Direct Mesh Control and Click and Drag
Hotkeys, Rig To Mesh by anatomy, can be used to update procedural
polyglot for animation purposes."

Proof: full suite 974 pass, 1 skipped, 0 fail (975 tests), including 17 new tests in `test/anim-mesh.test.ts` (proportions,
weight normalization, rest-pose skinning identity, FABRIK reach and
length preservation, drag poses arm and its mesh, elbow limit,
grab falloff, undo/redo exactness, keyframe interpolation, hotkey
grammar and drag math). Headless Chromium drove the built demo:
180-frame proof sequence encoded to
`proof/v339-anim/anim-v339-gameplay.mp4` (9.0s, 20fps, sha256
003b613c...), stills in `proof/v339-anim/`; real keyboard/mouse
interaction verified G grab moved the wrist, Esc restored the exact
rest pose, Enter confirmed, K recorded, Tab switched to vertex
select. Limits: single humanoid anatomy table (custom anatomies
accepted by the API, not yet a UI), tube mesh not a sculpted body,
CPU skinning and canvas painter rendering in the demo, hinge
limits clamp bend magnitude not bend plane, no facial/hand joints
yet.

## [3.38.2] - 2026-12-20

### Added
- Gambit Vanguard mobile AIM joystick, placed where play feedback
  circled it: right of the WALK stick, left of FIRE/Reload. Second
  analog stick labeled AIM: left/right turns at an analog rate,
  up/down pitches the view (horizon shifts, pitch recenters between
  duels). Both sticks share one generic joystick implementation with
  dead zone and spring return, each tracking its own touch, so walk,
  aim, and FIRE operate simultaneously. Sticks resized so WALK, AIM,
  and FIRE/Reload fit a phone width. Desktop controls unchanged,
  touch controls hidden on desktop.

Why: requested from play on a phone on 2026-12-20, screenshot with
the AIM position circled beside the WALK stick.

Proof: headless Chromium, 390x844 touch viewport, three simultaneous
touches. WALK vector (0.189, 0.717) and AIM vector (0.717, 0.453)
with FIRE held moved the player from (-8, 0) to (-6.194, 3.801),
turned angle 0 to 1.709 rad, pitched view to 0.453; release returned
both sticks to (0, 0). Desktop 1280x900: touch controls hidden.
Screenshots in `proof/v3382-gambit-aim/`.

## [3.38.1] - 2026-12-20

### Fixed
- Gambit Vanguard mobile duel controls: touch players could turn to
  aim and tap FIRE but had no way to walk. Added an analog virtual
  joystick (push up to walk forward, down to back up, sideways to
  strafe, dead zone, spring return) shown on coarse-pointer and
  narrow viewports, with large FIRE and Reload buttons. Multi-touch:
  one thumb walks, the other drags the arena to aim; touch drag aims
  without firing, FIRE shoots. The arena scrolls into view when a
  duel starts on mobile. Desktop WASD/arrows, mouse drag, click fire,
  Space, and R are unchanged, and the touch controls stay hidden on
  desktop.
- Piece colors by side, board and duel: White uses the true white
  chess glyph set (U+2654 to U+2659) with white fill and dark
  outline; Black uses the black set (U+265A to U+265F) with near-black
  fill and light outline. U+FE0E text presentation prevents mobile
  browsers from substituting color-emoji chess glyphs that ignore
  fill color and mix black and white on one side.

Why: both defects were reported from play on a phone on 2026-12-20:
aiming existed, walking did not, and one side showed both colors.

Proof: headless Chromium, 390x844 touch viewport, real touch events.
Joystick vector (0.515, 0.662) walked the player from (-8, 0) to
(-1.108, 5.850) while a second touch dragged aim to 0.350 rad;
release returned the stick to (0, 0); zero page errors. Desktop
1280x900: W walked (-8, 0) to (-5.140, 0), touch controls hidden.
Screenshots in `proof/v3381-gambit-mobile/`.

## [3.38.0] - 2026-12-19

### Added
- Gambit Vanguard rebuilt inside Polyglot (`src/gambit/index.ts`,
  `demo/gambit.html`, `GAMBIT.md`). Developed by Aries Drake Hilton.
  Tactical chess on the v3.37.0 tactics system: captures drop both
  pieces into a 1v1 first-person arena duel, winner takes the square
  and picks a perk that stays with the piece, 45 second duel clock
  with defender holding on expiry, piece weapons (Pawn Pulse
  Carbine, Bishop Chrono Beam Railgun, Knight Volt Scattergun, Rook
  Heavy Fortress Mortar, Queen Twin Plasma Repeater, King Imperial
  Gilded Hand-Cannon), six perks, three-chapter campaign against the
  Grandmaster AI plus skirmish, pawn promotion to Queen, king fall
  ends the match.
- The game is also a Genre Blocks preset (`gambit-vanguard`) executed
  by the engine runtime: board, opponent AI, piece weapons, capture
  duel, perk pick, campaign, score HUD.
- Playable 3D demo: tilted 3D board with click-to-move picking,
  raycast first-person duel arena with pillars, enemy billboard,
  projectiles, HUD, touch fire button. VariTheory theme (D natural
  minor, 100 BPM) performed live with WebAudio from the verified
  note data; zero audio files.

Why: the game existed as a separate React and three.js codebase. This
rebuild proves the engine tools carry it: tactics data, blocks graph,
fixed-timestep loop, procedural audio.

Proof: gambit tests exercise setup, chapter scaling, weapon table,
capture to duel flow, perk persistence, timer defender-holds, king
fall, and graph runtime execution. Full suite and build green, demo
verified live with screenshot proof.

Honest limits: single player against the Grandmaster AI in this
build; LAN WebRTC multiplayer from the standalone game is not
included here. No castling or en passant. Duel arena is a raycast
arena, not the standalone game's full 3D scene.

## [3.37.0] - 2026-12-19

### Added
- Tactics engine system (`src/tactics/index.ts`, `TACTICS.md`):
  data-driven turn-based board play (leaper, slider, and stepper move
  patterns), capture contests resolved by a 1v1 projectile arena duel,
  weapon stats, stacking perk modifiers, defender-holds duel timer,
  and a seeded heuristic board opponent.
- Genre Blocks runtime execution: `executeGraph` orders nodes by
  wires, rejects cycles, and instantiates live system descriptors.
  Play in the blocks demo executes the graph. New strategy blocks:
  Turn-based board, Capture duel, Piece weapons, Perk pick on win,
  Chapter campaign, Board opponent AI.

Why: blocks could generate code but not run, and the engine had no
board or duel system, so capture-contest games lived outside it. This
update makes that shape an engine capability; games built on it are
data plus presentation.

Proof: tactics and blocks-runtime tests exercise movement, contest
outcomes, duel elimination and timer, perks, AI, runtime wire order,
and cycle rejection. Full suite and build green before release.

Honest limits: duel model is 2D simulation; rendering, input, and
networking are game-layer concerns. No castling, en passant, or
promotion rules built in.

## [3.36.0] - 2026-12-16

### Added
- Genre Blocks (`src/blocks/index.ts`, `demo/blocks.html`): predefined
  game-function blocks across world, player, platformer, stealth,
  horror, action, shooter, RPG, racing, puzzle, rhythm, core, and
  accessibility genres. Each block is a preset with typed ports,
  plain-language parameters, and a code generator. Users drag blocks,
  wire any genre to any genre, load whole-game presets (Synesthesia
  Horror, Platform Quest, Stealth Racer, Rhythm Dungeon), validate
  wires in plain language, export graph JSON, and read the generated
  code. No third-party brand names in the product copy.

Why: building worlds was easy for the engine authors and hard for end
users. Blocks plus wires plus presets bridge that gap: major genre
functions become drag-and-drop pieces that combine cross-genre, while
the generated code stays visible and editable.

Proof: block tests cover catalog span, preset validation, code
generation, and cross-genre mixing. Demo build and screenshot.

Honest limits: Play validates and generates code; full in-editor live
runtime execution of arbitrary graphs, user-published block sharing,
and XR placement are next steps.

## [3.35.0] - 2026-12-15

### Added
- Polyglot Synesthesia Horror (`src/synesthesia/index.ts`,
  `demo/synesthesia.html`): the sound-reveals-color, blind-monster
  concept rebuilt zero-asset inside Polyglot. Procedural maze,
  pitch-to-hue mapping, inverse-square acoustic falloff, wall
  occlusion attenuation, decaying synesthetic color field, monster
  hearing with alertness, sneak/clap/glass-decoy noise choices, quiet
  exit win, caught lose, restart, touch controls.

Why: the Unity prototype proved the concept inside a traditional
engine; this version proves the same tension is mathematics at
runtime, with no art or audio asset packs, playable in a browser.

Proof: synesthesia tests cover pitch/hue, distance falloff, monster
hearing thresholds, color-field decay, and procedural maze exit.
Demo build and screenshot.

Honest limits: browser raycast presentation, not XR; no microphone
input yet; monster pathfinding is steering with wall collision, not
full navigation mesh. Beating the Unity version is the goal and the
playtest verdict, not a claim made by this release alone.

## [3.34.0] - 2026-12-15

### Added
- EEG and EMG ingestion (`src/biosignals/index.ts`): canonical
  microvolt channels at a stated sampling rate, CSV import, FFT band
  power (delta, theta, alpha, beta, gamma), EMG RMS, mean absolute
  value, peak-to-peak, zero-crossing rate, artifact flags, dataset
  record, and game control signals (relaxation, focus, contraction
  trigger).
- Biosignal demo with labeled synthetic EEG/EMG, CSV import, waveform
  view, and dataset-record export. BIOSIGNALS.md documents BrainFlow
  board routes and limits.

Why: people asked for EEG and EMG support; real biosignals should
drive generation, learning, accessibility, and game input with exact
terminology and units.

Proof: biosignal tests cover alpha band concentration, EMG features
and trigger, CSV ingest, and dataset record. Demo build and screenshot.

Honest limits: no headset was connected for this release; synthetic
signals are labeled synthetic. Feature extraction only, not medical
diagnosis or mind reading. Raw biosignals stay local unless exported.

## [3.33.0] - 2026-12-14

### Added
- Device sensor ingestion (`src/sensors/index.ts`): canonical metric
  SensorFrame, WebXR CPU depth decoding (luminance-alpha,
  unsigned-short, float32, rawValueToMeters), depth back-projection
  with confidence, PLY point cloud, OBJ mesh, and ARKit mesh-anchor
  JSON import with semantic classification.
- Voxel downsampling, occupancy grid, machine-learning dataset
  record (bounds, semantic histogram, conditioning vector, checksum,
  deterministic split), and gamification hooks (floor spawns,
  wall/table obstacles, collectibles).
- Sensor demo with synthetic room, scan import, point-cloud view, and
  dataset-record export. SENSORS.md documents exact device routes.

Why: real spatial data should condition procedural generation and
learning instead of synthetic data alone, with terminology matching
what each device actually exposes.

Proof: sensor tests cover depth decoding, back-projection, PLY/OBJ/
ARKit import, dataset record, and hooks. Demo build and screenshot.

Honest limits: iPhone LiDAR capture is native ARKit; Safari cannot
read it from a web page. Quest 2 does not expose Meta Depth API depth
maps (Quest 3/3S/VR Glasses); Quest 2 inputs are pose, planes,
anchors, hit tests, tracking, and imported scans. No device scan was
captured in this release; synthetic room is labeled synthetic.

## [3.32.1] - 2026-12-14

### Fixed
- Integrated world menu can be opened and closed with a persistent
  button (or the M key). On phone-width screens it starts closed, so
  the 3D district and movement pad are visible for navigation. The
  status panel and controls return together when the menu is opened.

Why: on a phone the status and control panels covered the world,
leaving too little of the district visible to navigate.

Proof: demo build and integrated tests; phone-viewport screenshot
with the menu closed and open.

Honest limits: this changes panel visibility only. It does not
change world simulation, rendering, or input behavior.

## [3.32.0] - 2026-12-13

### Added
- Replay and spectator system (`src/replay/index.ts`): input frames,
  discrete action events, chained frame checksums, JSON export and
  parse verification, tick seek, ghost comparison.
- Integrated recording of movement, heading, danger, drive mode, and
  interaction. Pink ghost ring trails the recorded player path in the
  playable district and follows spectator seek.
- Deterministic re-simulation verification in a fresh integrated
  world, comparing final checksum, player position, gold, and level.
- HUD replay frames, events, checksum, ghost tick, ghost distance,
  and verification state.

Why: deterministic procedural worlds should be able to prove a run
from seed plus inputs. Replay turns gameplay into a verifiable
artifact for debugging, spectator review, and regression proof.

Proof: targeted replay and integrated tests pass; full suite in CI.
Capture recorded 432 frames, checksum 776083482, 358 entities, 26
systems. Test re-simulation verified 120 frames with three actions.

Honest limits: full NPC, economy, and entity state are not stored
per frame; re-simulation depends on seeded determinism. Network
spectator transport is not included.

## [3.31.0] - 2026-12-13

### Added
- Mod package format (`src/modpackages/index.ts`): `ppe-mod/1`
  manifests, engine compatibility, dependency version checks,
  deterministic topological load order, cycle and missing dependency
  rejection, duplicate detection.
- Permission sandbox for declarative actions only: spawn entity,
  recolor entity, emit event. Script fields are rejected and no
  package code is evaluated.
- Integrated sample packages frozen-beacons and district-banners.
  They spawn a beacon and two banners in the playable district and
  recolor the gate. HUD reports load order and applied actions.

Why: procedural generation needs an extension surface that cannot
turn content into arbitrary code execution. Manifests declare what a
package needs, permissions bound what it can change, and load order
is resolved before any world mutation.

Proof: targeted mod package and integrated tests pass; full suite in
CI. Capture load order frozen-beacons then district-banners, 3 mod
entities, 357 total entities, 25 systems.

Honest limits: declarative actions only. No script runtime, package
download, signing, or store is included. Permission scope is spawn,
recolor, and event emission.

## [3.30.0] - 2026-12-13

### Added
- Save-game cloud sync format (`src/savesync/index.ts`): flattened
  path snapshots, delta encoding, removal lists, vector clocks,
  conflict resolution, checksum chain verification, tamper rejection.
- Integrated export and import of player progression state: position,
  heading, stamina, health, gold, level, drive mode, reputation,
  generated quest index, and objective index.
- HUD save checksum, delta changes, delta bytes, and full bytes.

Why: procedural worlds need portable progression state that can move
between devices without trusting a single full snapshot. Deltas carry
only changed paths, vector clocks decide conflicts, and checksums
make corruption detectable before import.

Proof: targeted save sync and integrated tests pass; full suite in
CI. Capture base checksum 894999244, end checksum 283931411, 5 delta
changes, 336 delta bytes, 379 full bytes, 354 entities, 24 systems.

Honest limits: format and integrated export/import are implemented.
No hosted cloud service, account system, or network transport is
included. Full entity state is not serialized in this release.

## [3.29.0] - 2026-12-13

### Added
- Particle and weather rendering data (`src/weatherfx/index.ts`):
  rain, snow, storm rain, and fog mist buffers with positions,
  velocities, sizes, wind, fog density field, and checksum.
- Deterministic generation from seed, climate, tick, and player
  center. Same inputs regenerate the same buffer.
- Integrated renderer consumes buffer positions directly. Random
  demo weather spawning removed. HUD reports kind, particle count,
  fog mean, and checksum.

Why: weather particles were demo-local randomness. Rendering data
must come from engine climate state and be measurable, replayable,
and identical across peers.

Proof: targeted weather and integrated tests pass; full suite in CI.
Clear-weather capture buffer: 36 particles, fog mean 0.018,
checksum 1042086719, 354 entities, 23 systems.

Honest limits: fog density is rendering data, not yet a volumetric
shader pass. Clear capture does not visually prove storm density;
kind selection and buffer structure are test-proven.

## [3.28.0] - 2026-12-13

### Added
- Economy simulation (`src/economy/index.ts`): five district markets,
  five goods, supply and demand per hour, stock scarcity pricing,
  season and weather production modifiers, energy demand in cold.
- Trade routes planned over the world graph: cheapest to priciest
  district per good, executed only when arbitrage covers travel cost,
  with transit loss. Shortage detection and events.
- Integrated economy tick, HUD price index, stock, routes, shortages.

Why: quests paid gold into a world with no prices. District zones,
climate, and travel routes now determine what goods cost and where
shortages form.

Proof: targeted economy and integrated tests pass; full suite in CI.
Measured price index 1.24 during capture, 354 entities, 22 systems.

Honest limits: deterministic market model, not calibrated economics.
Player shop UI is not included; trade API is module-tested.

## [3.27.0] - 2026-12-13

### Added
- Dialogue generation (`src/dialoguegen/index.ts`): seeded conversation
  graphs per cast member with greeting, climate, quest, reputation,
  and farewell nodes; choices carry reputation deltas.
- Lines bind speaker identity, role, faction, reputation, season,
  weather, traction, and active quest title. Every line carries voice
  model, pitch, rate, viseme timeline, and duration for lip-sync.
- Integrated interaction advances generated dialogue in the 3D
  district and updates faction reputation.

Why: dialogue was two fixed guide lines. The cast, quests, factions,
and climate now exist as world state, so conversation must generate
from that state instead of ignoring it.

Proof: targeted dialogue and integrated tests pass; full suite in CI.
Measured: 6 conversations, 6 valid, 354 entities, 21 systems.

Honest limits: generated templates bound to world state, not a
language model. Visemes are grapheme timing, not phonetic analysis.

## [3.26.0] - 2026-12-13

### Added
- Dungeon-to-city world graph (`src/worldgraph/index.ts`): spawn, gate,
  landmarks, zones, portals, and dungeon rooms as one multi-level
  graph with road, portal, stairs, and corridor edges.
- Dijkstra route finding with distance, travel seconds, and portal
  count; connectivity validation; fast travel unlock rules.
- Portal rings in the integrated 3D district. Interaction near a
  portal validates the route, unlocks the destination, and moves the
  player between city and dungeon.

Why: city and dungeon were adjacent geometry without a travel model.
Quests, NPCs, economy, and fast travel need one graph that proves
where the player can go and how long it takes.

Proof: targeted world graph and integrated tests pass; full suite in
CI. Measured graph: 22 nodes, 32 edges, connected true, 10 fast
travel nodes, dungeon route 32.5 seconds through 1 portal.

Honest limits: travel time is modeled from graph distance and fixed
portal or stair costs, not measured player traversal. Dungeon rooms
are graph nodes over the existing dungeon geometry, not separate
loaded levels yet.

## [3.25.0] - 2026-12-13

### Added
- Vehicle and mount handling profiles (`src/vehicles/index.ts`):
  city car, trail mount, and cargo trike with arcade bicycle-model
  steering, throttle and brake, drag, drift, suspension bounce,
  surface grip, climate traction grip, and mount stamina.
- Integrated drive mode: V cycles foot, vehicle, mount. WASD drives
  the selected body and the player follows it through the 3D district.
  Vehicle and mount entities rotate with heading and report speed,
  grip, surface, and stamina in the HUD.

Why: the vehicle was a moving box with one simple steering rule.
Traversal needs handling that reacts to the same climate and surfaces
as the rest of the world, plus a mount with stamina instead of an
engine.

Proof: targeted vehicle and integrated tests pass; full suite in CI.
Gameplay video in `proof/vehicle-mount-physics-2026-12-13/` shows
vehicle drive mode at 7.86 m/s with grip 0.81 on industrial surface.

Honest limits: no wheel contact patch simulation or vehicle collision
response in this release. Bodies are procedural primitives. Hardware
timing remains post-batch proof.

## [3.24.0] - 2026-12-13

### Added
- Quest generation from world state (`src/questgen/index.ts`): delivery,
  survey, escort, repair, and gather quests bound to generated city
  zones, landmarks, climate gates, faction reputation, and cast givers.
- Solvability validation: every objective carries a road-graph path;
  quests enter the world only with outbound and return paths proven.
- Integrated quest markers, active objective HUD, interaction
  progression, gold, reputation, and item rewards in the 3D district.

Why: the integrated world had one fixed gate quest. Procedural worlds
need objectives generated from the same city, climate, faction, and
cast state the player sees, with solvability proven before play.

Proof: targeted quest and integrated tests pass; full suite runs in CI.
Gameplay video and measured state are in
`proof/quest-generation-2026-12-13/`: 6 quests, 6 solvable, 351 entities.

Honest limits: objective completion is proximity plus interaction;
combat, escort following, and item consumption are not simulated in
this release. Hardware timing remains post-batch proof.

## [3.23.0] - 2026-12-13

### Added
- Procedural character generator (`src/characters/index.ts`): seeded
  identity, body proportions, palette, hair style, five outfit layers,
  gait parameters, traits, and voice assignment hooks for player and
  NPC roles. Same seed and role regenerate the same character.
- Integrated cast: six generated NPC identities drive names, editor
  records, voice hooks, 3D body proportions, outfit geometry, hair,
  and gait in the playable integrated district. The player record is
  Frozen In Flames with the owner voice as default.
- Character tests for determinism, seed sensitivity, unique cast
  identities, valid proportions, outfit layers, voice hooks, and
  integrated NPC state.

Why: NPCs were role labels on identical bodies. A procedural engine
needs a stable cast generated from the world seed, with appearance and
voice data shared by gameplay, editor, dialogue, and rendering.

Proof: 902 tests pass, 1 skipped. Gameplay video and measured state
are in `proof/character-generator-2026-12-13/`.

Honest limits: bodies are procedural primitive assemblies, not skinned
meshes. Voice hooks assign models and prosody parameters; role-variant
voice synthesis quality is not measured in this release. Hardware GPU
and headset timing remain the post-batch hardware test.

## [3.22.0] - 2026-12-13

### Added
- Integrated world runtime (`src/integrated/index.ts`): v3.6-v3.21 systems
  operate on one shared playable state. Inverse-rendered BSP brushes,
  generated city buildings and roads, AAA dungeon walls, gate, vehicle,
  cloth, ragdoll, and NPCs are 3D entities in the same district.
- Gameplay coupling: player movement uses climate traction and stamina;
  NPC behavior trees and utility AI choose destinations, navigation moves
  them through the city, animation and visemes pose them, dialogue uses
  the Kindling voice model, danger changes behavior and adaptive music,
  and gate interaction updates quest, gold, XP, reputation, inventory,
  achievement, and virtue together.
- Integrated demo (`demo/integrated.html`): third-person WASD gameplay in
  the engine WebGL2 renderer with camera orbit, interaction, danger,
  palette preview, reduced motion, weather particles, and audible music.
- Box geometry in the parametric geometry module for engine scene meshes.

Why: feature systems must be proven compatible inside the engine world,
not as disconnected side programs. One state now drives rendering,
gameplay, editor data, exports, publishing, and measured evidence.

Honest limits: browser capture uses software GL in headless proof;
hardware GPU and headset timing remain the post-batch hardware test.

## [3.21.0] - 2026-12-13

### Added
- Behavior trees and utility AI (`src/ai/behavior.ts`): sequence,
  selector, inverter, cooldown, condition, and action nodes over a
  blackboard with a per-tick node budget; utility scoring with linear,
  power, logistic, step, and inverted response curves and seeded
  tie-breaking.
- Climate (`src/world/climate.ts`): deterministic day/night sun arc,
  four seasons, seeded weather state machine (clear, cloud, rain,
  storm, snow, fog) with legal-transition graph and temperature phase
  gating, hourly forecast, and gameplay modifiers for visibility,
  traction, and stamina drain.
- City district generation (`src/world/citygen.ts`): seeded road grid
  with arterial/collector/local hierarchy, connectivity-preserving
  street pruning validated by BFS, zoning, parcels, building heights
  by zone and center distance, landmarks, population and job counts.
- Adaptive music director (`src/audio/director.ts`): state and
  intensity map to slew-limited stem gains, seeded scale-constrained
  chord progression and melodic motif generation, bar-level schedule.
- Accessibility profiles (`src/ui/accessibility.ts`): input remapping
  with conflict and unbound-action detection, one-handed layouts,
  color-vision simulation and palette confusability audit, subtitle
  cue timing from reading speed, motion/flash/shake reduction.
- Batch demo (`demo/batch.html`): city map with zoning and roads,
  climate sample, NPC utility choice, music stem gains, palette audit,
  all from seed 2026.

Why: hardware proof is batched after feature work by owner direction;
this release grows the playable systems surface (NPC decisions, living
climate, generated cities, adaptive audio, accessibility) with measured
tests per system instead of waiting on a GPU route.

Honest limits: systems are deterministic simulation and data layers;
rendered city traversal, headset session, and hardware frame timing
remain the post-batch hardware test. Music director emits decisions
for a synth or sampler; it does not render audio itself.

## [3.19.0] - 2026-12-13

### Added
- Live world-quality optimization (`src/quantum/live.ts`): every
  candidate parameter set now generates a deterministic heightfield
  world and is measured on that world. Traversal uses the engine A*
  navigator over water, steep-slope, and structure blockers; frame
  cost is a deterministic work model over terrain cells, visible
  vegetation and structure instances, fog culling, and draw batches;
  visual balance measures water, vegetation, and structure coverage,
  contrast, warmth, and fog against creator targets. Bayesian search,
  tunneling anneal, and pattern polish tune against the measured
  energy, with center and random baselines kept in the certificate.
- Live demo (`demo/live-quality.html`): center parameters beside tuned
  parameters, both generated worlds drawn with their A* routes and
  measured metrics.
- Proof artifacts (`proof/live-quality/`): measured JSON across six
  seeds, tuned-world SVG with traversal route, recorded demo video.

Why: v3.18.0 proved the AQL search geometry on a synthetic landscape
and named live metrics as its limit. v3.19.0 closes that limit: the
search now spends evaluations on generated worlds a player could
traverse, not on a stand-in function.

Honest limits: frame milliseconds are a deterministic work-model
estimate for tuning, not a hardware timing. The measured world is a
40x40 heightfield evaluation surface, not a full shipped level.
Simulator and headset proof remain the parallel AWS/IWER route;
Azure D3D11/WARP and Vulkan/lavapipe failures are documented and not
repeated.

## [3.18.0] - 2026-12-12

### Added
- Quantum-inspired optimization (`src/quantum/index.ts`, `QUANTUM.md`):
  the AQL method (energy-landscape map, Bayesian search path, optimum
  flags, proven on IBM Quantum hardware in AQL v2.2.0) adapted to
  seed and world-parameter tuning as original classical code. Coupled
  Ising-style energy landscape over six world parameters, 2D landscape
  slice map, Gaussian-process surrogate with expected-improvement
  acquisition, tunneling-acceptance annealer, pattern-search polish,
  optimum flag bracketing, derived world seed, standalone SVG proof
  render. No IBM or third-party dependency; no quantum speedup
  claimed.
- Live demo (`demo/quantum.html`): animated Bayesian search path over
  the landscape with optimum flags and tuned parameters.
- Proof artifacts (`proof/quantum-optimization/`): landscape SVG,
  measured JSON across eight seeds, recorded search-path video.

Why: world-parameter tuning is the same geometry as quantum control:
expensive evaluations, coupled parameters, local minima. The map,
search path, and flags transfer; the vendor runtime does not need to.

Honest limits: the energy model stands in for live world-quality
metrics; wiring it to frame cost, traversal, and visual scores is the
next step. In six dimensions the Bayesian stage locates the basin and
anneal plus polish close the distance.

## [3.17.1] - 2026-12-12

### Fixed
- Meta XR Simulator proof package (`proof/meta-xr-simulator/`): fixes
  measured on Azure ue5-proof are now upstream. Compile with `/MD` and
  link `advapi32.lib` (static CRT failed LNK2019, ucrt.lib LNK2005);
  register HKLM ActiveRuntime because elevated SYSTEM ignores
  XR_RUNTIME_JSON (xrCreateInstance -51), restored after the run; poll
  session-state events until READY before xrBeginSession (beginning from
  IDLE returned -28). Exact remaining blocker documented: simulator
  CreateSwapChainForHwnd fails 0x887A0022 and crashes without a
  logged-on interactive desktop session; WARP rendering reached session
  READY. Why: the next Azure run starts from proven code, not rediscovery.

## [3.17.0] - 2026-12-12

### Added
- Rendering ceiling (`src/render/ceiling.ts`): SDF-to-mesh marching
  tetrahedra extraction (closed manifold, Euler audited), BVH raycast
  proven against brute force, PBR GGX shading with shadow visibility
  and ambient occlusion, ACES tonemap, temporal accumulation, and a
  frame-budget quality governor.
- AAA content systems (`src/aaa/index.ts`): seeded procedural dungeon
  with connectivity validation, zone streaming cells, quest director,
  faction reputation, economy/crafting/loot, crowd schedules,
  achievements, save version migration. Deterministic, no wall clock.
- Matchmaking beyond paste codes (`src/net/matchmaking.ts`): party and
  lobby, Elo queue with widening window and region ping selection,
  room codes with check character, signaling broker codec and relay,
  signed single-use reconnect tokens, anti-cheat state checksum
  consensus with strike flagging.
- Native/store packaging (`src/publish/store.ts`,
  `native/android-app/`): store manifests and readiness checks for
  Steam, itch.io, Meta Quest, Google Play, web; a real signed Android
  APK built with no Gradle and no dependencies (procedural SDF
  raymarch activity, VR category intent), signature verified.
- Live ceiling demo (`demo/ceiling.html`): extracted mesh rotating,
  dungeon minimap, matchmaking result, all computed in the browser.

Why: these were the remaining ranked gaps after the engine, OS,
innovator, and company audits. Each is original code under the same
legal method: public surfaces used under their terms, proprietary
capabilities rebuilt as our own methods.

Honest limits: store submission and developer-program approval are
owner-account steps; the APK is debug-signed, not store-signed; no
real headset session is claimed, the Azure Meta XR Simulator run is
the headset gate; hardware WebGPU timing needs a real GPU adapter.

## [3.16.0] - 2026-12-12

### Added
- Top-50 game company audit (`COMPANIES.md`): every company classified
  by legal route (open, SDK terms, developer program, clean-room),
  public surface, expected Polyglot feature, feasibility and
  usefulness ranked. Registry is data in `src/companies/index.ts`.
- Exporters targeting public terms: Steam depot/UGC manifest,
  PlayFab/Xbox service manifest, Roblox Rojo project plus Luau entry,
  WeChat mini-game manifest, Epic Online Services manifest, tabletop
  character sheet with SRD CC-BY attribution.
- Clean-room live-ops systems: season calendar with overlap guard,
  deterministic experiment assignment, Elo rating, shrinking zone
  schedule, transparent creator split with zero debt, localization
  validator, quest graph validator, RNG fairness audit, funnel
  metrics, crowd wave planner.

Why: the same audit method applied to engines, operating systems, and
innovators, extended to the companies themselves. Use what is public
under its license or terms, rebuild proprietary capabilities as
original methods, copy nothing proprietary.

## [3.15.0] - 2026-12-12

### Added
- Unified Studio editor UI (`demo/studio.html`): viewport drag,
  outliner, inspector with snapping, timeline play/scrub/keyframes,
  undo/redo, live entity creation.
- Material graph editor (`src/material/graph.ts`): typed nodes,
  cycle/type validation, deterministic evaluation, GLSL + WGSL
  code generation.
- WebGPU renderer path (`src/render/webgpu.ts`): capability
  detection, honest WebGPU/WebGL2/Canvas2D fallback ladder,
  generated WGSL SDF raymarcher, real device init when available.
- Paste-code WebRTC signaling (`src/net/signaling.ts`): host/guest
  sessions with no signaling server; demo loopback plus the same
  class for real RTCPeerConnection across browsers.
- Native Quest APK/OpenXR shell generator (`src/quest/apk.ts`):
  complete original Android project source; APK build steps stated
  in a checklist, not claimed.
- Probe GI (`src/render/probes.ts`): irradiance probe grid bake and
  trilinear sampling.
- Genre exports completed (`src/interop/`): Three.js mesh path,
  PlayCanvas, Phaser, GDevelop event sheet, Bevy ECS manifest,
  Cube2-class voxel editing, feasibility/license ranking. Visual
  logic, cluster LOD, seed sharing from v3.14.0 surface in Studio.

Why: cores proven separately needed one editor surface a creator
opens, plus the remaining engine-list exports ranked legally.
Azure Meta XR Simulator proof is the headset gate; no real headset
session required.


## [3.14.0] - 2026-12-12

### Added
- Innovator study (`INNOVATORS.md`): Carmack/id, Sweeney/Epic, Valve,
  Perlin, Quilez, Roosendaal/Blender, Linietsky/Godot, Unity founders,
  Luckey, Abrash, Garriott, Will Wright, Kojima. Legal routes ranked:
  integrate open, clean-room GPL/proprietary capabilities, expected
  feature per innovator, honest remaining list.
- Innovator systems (`src/innovators/`): prefab variants, modifier
  stack, signal bus, visual logic graph, cluster LOD, adaptive
  resolution, pose prediction, NPC schedules, virtue ledger,
  emergence simulation, strand messages, cinematic shot planner,
  seed share codes, domain-warped material field. Original code,
  zero new dependencies, standalone preserved.

Why: greatest-of-the-greats means absorbing every proven idea legally
and rebuilding it as Polyglot's own, measured per release.

## [3.13.0] - 2026-12-12

### Added
- Quest/Horizon targeting (`src/quest/`, `QUEST2.md`): Quest 2 profile,
  frame-budget telemetry, controller/hand normalization with pinch,
  WebXR session features, OpenXR manifest, Horizon Android manifest,
  Azure credit/quota route guard with hard limits.
- OS digestion (`OS-DIGESTION.md`): use/learn/rebuild classification
  for Horizon OS, AOSP, Darwin/iOS/visionOS/macOS, Windows, Linux/
  SteamOS, ChromeOS, BSD, Fuchsia, RTOS and others, each mapped to
  PPE benefit and expected feature.
- Unified editor core (`src/editor/`): selection, gizmo transform with
  snapping, inspector, timeline keyframes, undo/redo, project export.
- Gameplay/dialogue (`src/gameplay/`): inventory, combat/health,
  quest dependencies, dialogue choices, viseme lip-sync timeline.
- WebRTC transport (`src/net/webrtc.ts`): signaling, data-channel
  lockstep packets, queue until open.
- Physics depth (`src/physics/depth.ts`): cloth, ragdoll chain,
  vehicle, destructible voxels.
- Demo `quest.html`: engine running, editor timeline, cloth, lip-sync,
  telemetry, Enter VR where WebXR is supported.

Why: remaining gaps were headset proof surface, one editor, finished
 game rules, real transport, and reactive physics. Each now has a
 tested core; physical Quest frame pacing/comfort remains hardware proof.

## [3.12.0] - 2026-12-12

### Added
- Completeness audit (`AUDIT-2026-12-12.md`): ranked gaps versus
  Unity/Unreal/Godot/Blender/Quake-class expectations, video gaps
  included. Top four implemented this release.
- Navigation/AI (`src/ai/`): A* over occupancy grids, nav built from
  level brushes, line-of-sight smoothing, steering agents.
- Animation runtime (`src/anim/`): clip sampling, pose blending,
  crossfade state machine, analytic two-bone IK, procedural gait.
- Multiplayer core (`src/net/`): deterministic lockstep with input
  delay, checksum desync detection, rollback snapshot ring,
  transport-agnostic packets, loopback transport.
- Publishing (`src/publish/`): sealed project format with checksum,
  save slots, single-file playable HTML export (zero network),
  honest store checklists.
- Guided steps: animate, companions, multiplayer (optional, relevance
  ordered); finalize exports the playable bundle.
- Demo `complete.html`: all four systems running together.

Why: features proven separately are not a finished game. Characters
must move, NPCs must arrive, peers must stay in sync, and finalize
must produce an artifact a player can open.

All notable changes to the Polyglot Procedural Engine (PPE). The live demo at
https://frozen-in-flames.github.io/polyglot-procedural-engine/ tracks the latest release.

## [3.7.0] - BSP/entity inverse level + narrated proof (2026-12-12)

**Why.** Inverse rendering recovered a surface; a playable level needs
spatial structure and entity logic. Integrating classic BSP partitioning
and entity classes (clean-room) turns recovered occupancy into editable
brushes and entities instead of a static mesh.

**What.** `src/blender/bsp-inverse.ts`: BSP build with empty-space gap
splits, voxel brush merging, entities from recovered camera/light,
playable export (JSON, animated GLB, Blender script), player simulation
with collision/trigger. Measured: occupancy IoU 0.997 vs synthetic
ground truth, 827 brushes, BSP 253 leaves depth 8, 0 collisions, trigger
entered. Proof video narrated in Aries Drake Hilton's synthesized voice
(Kindling, labeled synthesized), WER 0.302 base.en.

## [3.6.0] - Blender port + inverse rendering export (2026-12-12)

**Why.** The Blender application (browser-mobile-3d-scene-editor) already
parsed .blend files, exported GLB, and generated Blender reconstruction
scripts; PPE already had inverse-rendering foundry math. Separate, neither
could save an inverse rendering as an editable, animated Blender scene.
Porting the editor code into the engine closes that loop in one place.

**What.**

- `src/blender/`: .blend parser, scene/keyframe model, GLB import/export
  extended with glTF animation channels, Blender Python reconstruction
  script with optional .blend save, `blendToScene` import.
- `src/blender/inverse.ts`: capture (RGB + G-buffers) to editable scene:
  geometry proxy, per-vertex albedo, recovered point light, camera;
  exports GLB + animation, Blender script, scene JSON with measured
  errors; recovered light animates on an orbit.
- Synthetic ground truth: light position error 0.088, intensity 0.899 vs
  0.9, ambient 0.151 vs 0.15, image RMSE 7.4e-4, coverage 1.0.
- Demo `demo/blender-inverse.html`; proof artifacts in `proof/`.
  Details and honest limits in BLENDER-PORT.md.

## [3.5.1] - Spatial Web Desktop: responsive framing (2026-11-29)

**Why.** v3.5.0 framed the desktop with one fixed camera rig.
A real-browser click-through at 1919x998 found the five-panel
arc wider than the viewport: the console panel ran off the
left edge and under the info card, the motion panel off the
right edge and under the state card. On a portrait phone the
same rig put the outer panels at four times the frame width.
A scene whose claim is that panels behave like real geometry
has to frame like it too: everything visible, at the shape
of the window it is actually shown in.

**What.**

- Two arrangements, by viewport class: the arc for aspects
  at or above 1.05, and a new `stack` arrangement below it
  (five panels in a vertical column facing the viewer). The
  class boundary is a measurement: an arc panel's fitted
  height falls with aspect and crosses the legibility floor
  (0.14 of frame height) before phone aspects (0.11 at
  390x844); the stack holds 0.32 at every narrow aspect.
- The arrangement is evaluated state: `desktopLayout` takes
  it, `DesktopState` carries it, the digest keys on it, and
  the scene sheet goes to v2 to record it. Sheet v1 still
  parses and evaluates as the arc. The arc layout itself is
  byte-identical to v3.5.0.
- `desktopCameraForAspect`: a pure camera fit. The camera
  stands on the arrangement's view axis at the smallest
  distance whose projection of every panel corner (base
  arrangement and each focus state) fits a caller-supplied
  frame rectangle, centered there by a lens shift. The demo
  supplies the rectangle its own DOM overlays leave free, so
  panels frame clear of the HUD cards; it also renders at
  the window's aspect instead of a fixed 16:9 stretch, and
  re-evaluates the performance under the new arrangement
  when a resize crosses the class boundary.
- `marchDesktop` maxDist rises from 10 to 24, so the march
  still sees the whole arrangement from the farthest fitted
  camera.
- The demo page: the state log is shorter, and narrow
  windows load with the HUD cards closed (the Menu button
  restores them) with the state card as a bottom sheet.

**Verification.** Seven new tests in `test/desktop.test.ts`
grade the arrangement rule, the stack layout, the fit at
seven aspects (1919x998, 16:9, 4:3, 1.05, 1.0, 0.75,
390x844) with every panel's projected bounds inside the
frame, a caller-supplied rect, and sheet v2 replay. Two
negative controls pin the claims: the v3.5.0 fixed camera
fails the same frame check at the same aspects, and the
fitted arc at 390x844 falls under the legibility floor the
fitted stack holds. Totals: 718 tests, all passing; the
project build is clean. The production demo build was
exercised headlessly through the page's own code paths at
both defect-report sizes: at 1919x998 every panel corner
lands inside the rectangle the CSS-budgeted card extents
leave free, and a marched frame shows all five panels with
their screen bounds clear of every edge; at 390x844 the
stack does the same in the portrait frame. The files served
from the live demo URL were then confirmed byte-identical
to that verified production build.

## [3.5.0] - Spatial Web Desktop: panels as raymarched geometry (2026-11-29)

**Why.** The engine's demos each prove one claim about procedural
worlds; none yet proved that the raymarcher can host an
interface. A desktop arrangement of windows is the natural test:
if panels are real scene geometry, they pick, focus, drag,
occlude and shade like anything else in the world, and the
content on them can be the engine's own live output instead of
pictures of output. This release builds that scene honestly:
five panels in the SDF tree, live procedural content on every
face, and window management as scene state under the same
seed-plus-sheet determinism as Director mode. It is a demo
scene, not an operating system, and the copy says so wherever
the scene is described.

**What.** New module `src/scene/desktop.ts`, two new SDF
operators in `src/math/sdf.ts`, and a new demo page
`desktop.html`:

- `roundBox` (SDF primitive): the classical rounded-box
  distance, a true distance (Lipschitz 1), with CPU evaluation
  and GLSL codegen, graded against an independent reference
  evaluation at 400 sampled points.
- `rotateY` (SDF operator): rotation about the Y axis as an
  isometry; distances and the child's Lipschitz bound pass
  through unchanged, graded by distance invariance.
- `marchRay` gains a `normals: false` opt: hosts whose surfaces
  carry closed-form normals can skip the six difference
  evaluations per hit. Default behavior is unchanged.
- The desktop scene: five rounded-box panels (console, files,
  paint, text, motion) on a seeded arc over a ground plane and
  a generated star field. The console panel typesets real
  engine state in a procedural 3x5 microfont; the files panel
  draws a seeded folder tree as nested geometry (one thin box
  per entry); the paint panel holds pointer strokes as data
  and reads them back as surface emission; the text panel
  typesets lines generated from the scene's own data; the
  motion panel plays a procedural motion field, a pure
  function of the tick.
- Window management in 3D: picking by marching the panel SDFs,
  focus as a move toward the viewer plus brightening, drag in
  the panel's plane with clamped offsets, collapse to the
  header band in place, close as removal from the field, and a
  DOM dock that reopens panels.
- The scene sheet (`ppe-desktop-sheet` v1): the arrangement as
  a seed plus sparse timestamped panel events, with a pure
  evaluator (`evaluateDesktopSheet`) and total, coercion-free
  validation in the parser and the evaluator alike. The demo
  records interactions onto the sheet and replays them to the
  identical digest.

**Verification.** New suite `test/desktop.test.ts` (17 tests):
the two operators against independent references; layout and
digest determinism; picking through panel centers; the
negative controls (a ray between panels selects none, a closed
panel leaves the field, a corrupted sheet is rejected by the
parser and by the evaluator); focus/drag/collapse transitions;
tree rows counted in the SDF geometry; microfont coverage and
unambiguity; paint emission locality; motion determinism; and
sheet replay equality, digest for digest. Full identity suite:
711/711 TypeScript tests passing; the project build is clean.


## [3.4.0] - Director mode: takes of a seeded world (2026-11-23)

**Why.** The engine is fully procedural and deterministic: a world
is a seed, and every system in it (the character tick, the
emission field, the watcher) evolves as a pure function of its
inputs. v3.0.0's campaign composed those systems into the Living
World; game/replay.ts already proved dense per-tick input replay
bit-identical. What was missing is the production layer on top:
virtual production, where a performance is directed live -
camera, light, sound, action adjustable while the take runs - and
then replayed, re-performed in part, and shared. Because the
world is deterministic, a take does not need to be a video. It is
the seed plus a sparse track sheet, and replaying the sheet over
a fresh world reproduces the performance exactly, digest for
digest. Reactor established the same principle for music visuals
(deterministic, seed-driven, the file is the performance); this
release brings it to the engine's worlds.

**What.** New module `src/director/`:

- `take.ts` - the take format (`ppe-take` v1): seed, tick rate,
  duration, and events on five channels grounded in what the
  composed world exposes. Camera (keyframed position/yaw/pitch)
  and light (keyframed emission offset) interpolate; emission
  (on/off) and action (held character input, the sparse
  counterpart of replay.ts's dense log) step; cue (a named
  moment) fires once at its tick. Validation is total and
  coercion-free: malformed values, unknown channels, duplicate
  (tick, channel) events, and non-finite numbers are rejected.
- `evaluate.ts` - the pure evaluator. `evaluate(take, tick)` is a
  function of the take and the tick only, so any host that steps
  a world under it gets the same performance. Cue windows are
  (from, to], so playback fires each cue exactly once.
- `recorder.ts` - writes a take by performing it: per-tick
  sampling with per-channel epsilon (a still camera writes one
  keyframe, not sixty), step channels on change, cues on demand.
  `punchIn` truncates one channel's scripted future so a live
  performance can be written over a replay in progress.
- `player.ts` - a playhead only: fixed-step advance at the
  take's tick rate, seek, and end clamping. It never touches a
  world; applying state is the host's job.

New demo page `director.html`: the Living World with Record,
Replay, punch-in on all four performable channels, cue marks
with a synth blip, and take save/load as JSON. The panel shows
the world digest at the end of a recording and at the end of its
replay; for an unedited take they are the same string.

**Measured.** New suite `test/director.test.ts` (13 tests):
format round-trip and rejection battery; hand-computed
interpolation midpoints; the determinism oracle - two fresh
living worlds stepped 600 ticks under one sheet digest
identically at ticks 200, 400, and 600; negative controls - one
mutated action event moves the final world digest, one mutated
light event moves the evaluated light and the world's emission
center, evaluator results mutated by the caller do not reach
back into the take. Totals: TypeScript 681 -> 694 tests, all
passing (the base includes the CI, conductor-sync, and
DeadRamp Building work that landed on main ahead of this
release); Python 106 tests, unchanged, all passing. The full
project build (`tsc`) is clean, and the shipped demo was
verified end to end in a browser: a take recorded live in the
page (8 events over 18 ticks at sandbox frame rates) replayed
to the identical digest.

## [3.3.0] - The vecmath core: the classic eight, consolidated (2026-10-24)

**Why.** Eight formulas are the working vocabulary of every engine
mechanic - dot product, normalize, distance, reflection, clamp,
vector length, lerp, cross product. The engine used all eight but
carried them scattered: a canonical copy in `src/math/vec.ts`,
private re-implementations in four other modules, distance with no
canonical home, reflection with no implementation at all. Scattered
math drifts; each private copy is a place for a formula to quietly
diverge. This release makes the eight one tested, cross-language
core that the rest of the engine imports. Reference:
`docs/vector-math.md`.

**What.** `src/math/vec.ts` is now the canonical vecmath core:
`dot3`, `cross3`, `len3`, `norm3` and `lerp3` (already there) are
joined by `lengthSquared3`, `distance3`, `reflect3`, scalar
`clamp` and `lerp`, and the vector clamps `clamp3`/`clamp3v`.
Contracts are stated in the module header and pinned by tests:
the zero vector normalizes to itself (the engine's long-standing
convention, documented rather than changed), `reflect3` takes a
unit normal and never silently renormalizes, and lerp does not
clamp `t` - extrapolation is the documented behavior. Private
copies were deleted and their call sites rewired to the core where
the arithmetic was bit-identical: dot/cross/sub in
`src/scene/layers.ts`, dot in `src/inverse/forward.ts`, cross/dot
in `src/physics/collide.ts`, cross in `src/inverse/geograd.ts`,
distance in `src/audio/spatial.ts`, and scalar clamp/lerp on the
dev surface (`src/dev/math.ts` now re-exports the core). Sites on
a deliberately different rounding path (the division-form
normalize wrapper in `layers.ts`, the exact-path normalize in
`src/game/character.ts`, the `Math.hypot` paths in
`src/math/normals.ts` and `src/xr/camera.ts`, the foundry helpers
in `python/xrgen/geometry.py`) were left untouched and are
itemized in `docs/vector-math.md`. New Python oracle port:
`python/xrgen/vecmath.py`, mirroring the core operation for
operation.

**Measured.** New identity suites `test/vecmath.test.ts` (19
tests) and `python/test/test_vecmath.py` (15 tests) run the same
fixed battery - hand-worked dot, cross, squared length and
distance values - through both languages, with negative controls:
dot against a negated vector flips sign, cross against swapped
operands negates, and a non-unit normal provably breaks the
reflection involution. Totals: TypeScript 659 -> 678 tests, all
passing; Python 91 -> 106 tests, all passing. Every pre-existing
suite passes unmodified - zero pinned values changed - and the
full project build (`tsc`) is clean.

## [3.2.0] - OBJ and glTF city import (2026-10-23)

**Why.** v3.1.0 proved inverse city import with GeoJSON, but
city geometry also lives in mesh files. The point of this
release is not two more converters. It is two more doors into
the same converter: OBJ and glTF normalize to the same
footprint and height list as GeoJSON and layout JSON, then the
same fit keeps only the math, the same CitySpec blends with
every other spec, and the same statistics oracle grades the
regeneration.

**What.** `src/scene/city.ts`: the fitting pipeline now consumes
one intermediate form, `NormalizedCityInput` (footprint polygon
and height per building, street lines when a format carries
them), and `fitCitySpec` consumes only that form.
`parseObjCity` reads Wavefront OBJ text: object and group
boundaries define buildings, positive and negative face indices
resolve, each footprint is the convex hull of the group's
vertices projected onto the ground plane, and height is the
group's vertical extent. OBJ is Y-up by default, with an
explicit Z-up API option. `parseGltfCity` reads embedded glTF
JSON and binary GLB: scene graph transforms are applied to the
position vertices, each node carrying a mesh is one building,
each footprint is the convex hull of the transformed vertices
projected onto the ground plane, and height is the transformed
Y extent. A glTF file that references an external buffer is
rejected with a plain-language explanation, because that
sidecar cannot travel with a single dropped file. The import
demo accepts `.geojson`, `.json`, `.obj`, `.gltf`, and `.glb`.

**Measured.** New suite: `test/city-mesh-import.test.ts`, 7
tests, with fixtures generated by
`test/fixtures/gen-city-mesh-fixtures.mjs`. The 24-building OBJ
fixture fits to its known means (footprint 913.3 square
meters, height 37.2 m) and regenerates at area, height, and
orientation L1 0.000. The 16-building glTF fixture fits to its
known means (952.0 square meters, 32.5 m) and regenerates at
the same three L1 values of 0.000; the embedded glTF and GLB
containers produce identical specs. One logical 12-building
city authored in GeoJSON and OBJ agrees exactly on count and
height mean, with area means differing by 0.000029 percent
against a stated 1 percent allowance. An OBJ spec blended with
GeoJSON fixture A regenerates inside the full oracle at area
L1 0.048, height L1 0.062, orientation L1 0.065. The v3.1.0
fixture A digest is unchanged: `a8137334c5b7129c` at seed
31007. Negative controls: rotated OBJ vertices move the fitted
orientation and change the dominant bin; a height-collapsed
OBJ is rejected with an error naming height; empty and garbage
OBJ text and an external-buffer glTF are rejected plainly; the
retention walk runs on both mesh formats. Full suite: 659 of
659 TypeScript tests pass (652 pre-existing plus the 7 new mesh
tests) and 91 Python tests pass.

**Honest limits.** Mesh footprints are convex hulls, so a
concave building is fitted as its convex outline. OBJ grouping
is the building boundary: an ungrouped OBJ is one building,
and ground planes or props are not classified separately. OBJ
is read as Y-up unless the API caller selects Z-up. Mesh
formats carry no streets in this importer, so their specs
record streets as absent. glTF must be self-contained:
embedded buffer or GLB.

## [3.1.0] - Inverse city import (2026-10-23)

**Why.** The zero asset dependence doctrine had one open side:
user content. The engine generated every world from seeds it
owned, so a user's own city still had to travel as geometry and
be stored as geometry. This release closes that side. A user
loads a real city file, the engine fits it once, and from that
moment the file is disposable: the engine keeps only the math
that regenerates a sibling of the city. Other engines store
your mesh; this one stores only the math, so user uploads are
never retained, because there is nothing to retain.

**What.** `src/scene/city.ts`: `fitCitySpec` converts a GeoJSON
city file (building footprint polygons with heights, street
lines when present, the shape an OpenStreetMap export produces)
or the engine's own layout JSON into a `CitySpec`, a compact
JSON of fitted parameters and distributions: extent, building
count and density, footprint area and aspect histograms, height
histogram, an orientation field summary, a radial density
profile with its fitted falloff exponent, and street structure
parameters. The spec contains no source geometry, and the suite
proves that structurally. `buildCity(spec, seed)` regenerates a
deterministic sibling city from the spec alone (digest
`a8137334c5b7129c` for the 49-building fixture at seed 31007),
graded by a statistics oracle (`measureCity` / `checkCityStats`)
that compares the regenerated city's measured distributions
against the spec's targets. `blendCitySpecs` pools fitted
specs into a mixture spec whose regeneration is a new city,
none of the sources, carrying their shared DNA; blends operate
only on retained specs, never on source files. The built city
composes through the engine's existing stacks: `cityLayers`
(a Solid3D SDF layer for `marchScene`) and `cityToGrid` (a
GridWorld for the v2.0.3 terrain distance field). Demo:
`demo/import.html`, drag and drop or pick a file, conversion
runs client-side, source statistics and regenerated statistics
sit side by side with the oracle verdict, and the page states
plainly that the file is discarded and only the CitySpec is
kept, with buttons to download the spec, grow a new sibling
from a new seed, and blend kept specs. Fidelity, stated
honestly in `docs/city-import.md`: regeneration is a sibling
with the same statistical and structural DNA, not a mesh copy.

Tests: 12 new tests in `test/city-import.test.ts` (fit against
an independent in-test oracle, the discard contract, the
statistics oracle on two fixtures, determinism, engine-stack
composition, blending) with the campaign's negative controls:
corrupted distributions fail the oracle naming the broken
measure, a spatially shuffled fixture fits 2.000 L1 away in
orientation and shifts a blend by 1.400, and degenerate inputs
are rejected with plain-language errors.

## [3.0.0] - Living worlds (2026-10-22)

The integration release that completes the V3 campaign: the
campaign's systems composed into one seeded world, proven by an
integration battery, and made visible in a new demo page. No new
physics, no new fields, no new runtime dependencies; what is new
is the composition and the evidence that the pieces still tell
the truth when they share a world.

**What.** `src/scene/living.ts`: `makeLivingWorld({ seed,
gravity?, emission? })` assembles the whole composition from one
seed. Terrain: a 28x28 grid of solid cells carrying analytic
rolling-hills heights, one Gaussian hill, and a flat plaza, as
the v2.0.3 conservative distance field (measured slope bound
1.4832 at the canonical seed). Bodies: three spheres dropped on
the plaza and a two-sphere stack, stepped by the v2.0.5 XPBD
contact solver against that field (three position iterations per
substep, because the field's gradient magnitude is
1 / sqrt(1 + S^2) and one pass closes only that fraction of a
contact's residual). Heartbeat: the character tick at the
v2.0.7 parity-pinned 60 Hz, standing grounded on the plaza.
Emission: the v2.0.8 tokamak ring standing over the hill side, a
live instance the world owns. Watcher: the v2.0.4 Wald robust
change detection at its final operating point (GM c = 1.2),
reading 24 probes (16 on the ring's profile slope, where a moved
light is loudest; 8 on the core circle, where intensity lives)
against the nominal light. The world steps as one (`stepTick`)
and answers composed queries: `march` (terrain by the v2.0.6
interval guaranteed march or the field policy, bodies and the
character as analytic spheres, glow integrated up to the nearest
surface so terrain occludes it), `layers` (the same state as a
scene-layer assembly), `watch` / `observe`, and `digest` (an
FNV-1a digest of the full composed state). Demo: `demo/living.html`,
the composed world marched live on the CPU at adaptive resolution,
the V9 unified input rig for the camera, Move the light /
Emission / Reset controls, and a live world-state panel (tick,
settled count, watcher statistic, digest, render rate).

**Why.** Every campaign step proved one system against its own
oracle. An engine is the claim that the systems hold together:
that the field the solver rests on is the field the camera
marches is the field that occludes the light the watcher watches.
v3.0.0 makes exactly that claim and grades it end to end, in one
seeded scenario, with the campaign's own operating points
unchanged.

**Campaign retrospective.** v2.0.1: the GLSL compile fix and the
shader contract tests that keep a blank panel from ever shipping
silent again. v2.0.2: per-cell grid heights, the terrain stopped
being one global ramp. v2.0.3: the terrain as a conservative
distance field with a measured slope bound. v2.0.4: the Wald
basin re-map that found the robust fit's false-alarm hole and
re-tuned it (GM c = 1.2). v2.0.5: the XPBD contact solver with
its rigid-rest oracle. v2.0.6: the interval guaranteed march, a
step size proved against the slope bounds it crosses. v2.0.7:
cross-language tick parity, the same character tick in TypeScript
and Python. v2.0.8: the emission field layer, light as geometry
with an exact distance story.

**Measured** (test/living-world.test.ts, 9 tests, canonical seed
20261022, all pinned): bodies settle on the field and stay
settled over 1500 + 600 ticks (rest residuals 4e-7 on the
singles, 3e-6 under the stack, drift exactly 0); no tunneling
(worst post-solve penetration 6.7e-4, at the stack impact; the
resting per-tick value is at the micrometers scale); the marched
view agrees with the terrain's analytic raycast (24 rays, 0
overshoots, worst undershoot 5.6e-3 against the 1e-2 band); the
emission glow is occluded by the terrain (exactly 0 behind the
hill, magnitude 5.74 in the clear, and the composed march matches
marchScene over the world's own layers to 1e-15); the watcher
stays quiet on the unchanged world (0/60 alarms, canonical
statistic 3.9 vs the 11.34 threshold) and detects a moved light
(20/20, canonical statistic 29.6); the composed digest is
bit-identical across repeated runs. Negative controls, failing
as required: sign-flipped gravity settles nothing and never
grounds the character; a build-level dark world changes the
marched colors by exactly the occluded glow and nothing else; an
interval-march query with an understated slope bound is caught
by the v2.0.6 bound-violation counter. Full TypeScript suite
green twice; Python suite 91 OK, unchanged.

**Honest limits.** The character and the bodies share the
terrain field but do not collide with each other. Bodies are
spheres only, the v2.0.5 solver's reach. Resting clearance uses
the field-wide global slope bound, the price v2.0.3 documented.
The watcher watches the emission light (position and intensity);
terrain edits and body removals are world edits its probe set
does not observe. The demo renders by CPU march at adaptive
resolution with reduced emission quadrature, labeled in its
state panel; the suite grades the full policy. Readiness is
unchanged: the engine remains TRL 8 until real operational use
on a real headset, and nothing in this release claims otherwise.

## [2.0.8] - Emission field layer (2026-10-22)

Patch release, step 8 of the road to v3.0.0, the last step before
the v3.0.0 integration. A new analytic field and a new layer kind;
default worlds are bit-identical (no existing layer changes
behavior, and a zero-intensity emission layer is pinned to leave a
scene's hits exactly unchanged). No demo change: the demo renders
the SDF node tree through its own GLSL path, and a volumetric
emission pass in that shader is a project of its own; the demo is
untouched and the ship gate's playthrough step is not triggered.

**What.** `src/scene/emission-field.ts`: an emission field on
tokamak geometry. Space is organized about a core circle of major
radius R with tube minor radius r; the emission is the peaked
profile I0 * (1 - rho^2)^alpha over the normalized minor radius
rho (bright on the core circle, zero at and beyond the boundary),
with toroidal variation (integer mode, amplitude, phase) and
poloidal variation (amplitude, phase) as explicit multiplicative
parameters. The field samples analytically at any point
(`emissionAt`, `coordsAt`, `profileAt`), carries an exact distance
story (`distAt` is the torus signed distance, the same closed form
as the sdf library's torus node; `contains` is its sign), and a
deterministic line integral (`integrateEmission` on the shared
`emissionQuadrature` policy). `src/scene/layers.ts` gains
`EmissionLayer` (`kind: 'emission'`): marchScene integrates each
emission layer's radiance along the ray as far as the nearest
surface and adds it to that hit's color (per-sample tint via the
usual color callback, or a constant tint, times gain); standing
alone, a nonzero glow returns as a hit of kind 'emission' at
depth Infinity. Every parameter is validated at construction and
invalid configurations throw (sign-flipped or non-positive radii,
r >= R, a non-positive exponent, negative intensity, amplitudes
outside [0, 1], a fractional toroidal mode, non-finite values).

**Why.** Worlds need light that comes from somewhere in the
geometry, not from a shading trick: a first-class emission field
other systems can sample, march, and integrate against. Tokamak
geometry is the owner's chosen organization for it, and it is the
honest one for a peaked emissivity: the profile is a function of
one scalar (rho), the symmetry is exact, and the distance story
is the torus SDF the engine already trusts. Building it as a
field in the terrain-field mold, rather than a renderer feature,
means marching, materials, and tooling all consume the same
analytic object.

**Measured** (test/emission-field.test.ts, 16 tests, all pinned):
closed-form agreement to 1e-12 on a constructed (rho, theta, phi)
grid spanning core, mid-radius, boundary, and exterior (exterior
exactly zero); strict monotone falloff in rho and the axis maximum
at exactly I0; boundary continuity (value at rho = 1 - 1e-6 below
2.5 * (2.1e-6)^2 for alpha = 2, exactly zero at exactly
constructed boundary points); construction angles recovered to
1e-12; toroidal period rotation (2 pi / n) leaves the field
unchanged to 1e-12 while a half-period rotation moves it by the
closed-form phase shift; distAt equal to the sdf torus node to
1e-12 on a 343-point grid and 1-Lipschitz over 2000 deterministic
pairs; the analytic chord integral I0 * r * 16/15 matched within
5e-3 at the default quadrature and 1e-5 at 512 samples per minor
radius; a Solid3D layer over distAt sphere-traces to the analytic
depth 10 - sqrt(7) within 3e-3; occluded glow in marchScene
matches a 4096-per-minor fine reference to 2 percent.

**Negative controls.** Sixteen invalid parameter sets throw,
including the sign-flip variants (negative radii, negative
exponent). A zero-intensity field samples exactly zero at 200
probe points and integrates to exactly zero, proving the nonzero
field comes from the profile and not a bias term; in a scene it
leaves all 25 fanned hits bit-identical. The quadrature tiles the
segment exactly, a property the occlusion test caught during
development (an early policy sampled past the segment end and
leaked glow from behind the occluder).

**Honest limits.** The emission intensity is not a distance and
no Lipschitz property is claimed for it; only distAt carries the
distance guarantee. The poloidal angle is singular on the core
circle: emission on the exact axis uses the phi = 0 convention
(pinned), and with a poloidal amplitude set, values near the
axis vary with approach angle. The field is static. The demo is
untouched, per above.

## [2.0.7] - Cross-language tick parity (2026-10-22)

Patch release, step 7 of the road to v3.0.0. One fixed simulation
tick, run from the same seed and the same scripted inputs, now
produces the same world state in TypeScript, Python, and C++, bit
for bit. No demo change: the demo does not consume the parity
harness, and it is untouched.

**What.** A canonical tick scenario and golden-trace harness.
`docs/tick-parity.md` specifies the scenario (seed 20261022, 600
ticks at the shipped `TICK_DT = 1/60`, the engine's own gamefeel
tuning, an analytic plane + ramp + sphere SDF world, a Pcg32-driven
input script with 20-tick direction legs and a deliberate
every-third-leg walk at the ramp), the canonical state
serialization (raw float64 bit patterns, little-endian, fixed field
order, 62 bytes per tick), and the cumulative FNV-1a 64 digest.
`parity/golden.tsv` holds the agreed 600 per-tick digests. The
shipped TypeScript tick runs in process in
`test/tick-parity.test.ts`; the new ports are
`python/xrgen/ticksim.py` (with `python/test/test_tick_parity.py`)
and `parity/runner.cpp`, each reproducing `tickCharacter`'s
operation order statement for statement. New canonical length
functions `len2` / `len3` in `src/math/determinism.ts`: sqrt of the
sum of squares in a fixed order.

**Why.** The polyglot promise is that a seed means the same thing
in every language, and it was verified piecemeal (the PCG hash
against published vectors, the Python foundry against its TS
mirror) but never for the unit that moves the world. Measuring it
found a real divergence on the first attempt: the tick called libm
`hypot`, and hypot is not correctly rounded. With
w = (1/sqrt(2))*4, V8's Math.hypot(w, w) returns exactly 4 while
CPython, glibc, and the sum-of-squares form return
3.9999999999999996, splitting the trace at tick 0; glibc and
CPython then split from each other at tick 221. Three different
answers cannot be reconciled by a tolerance, so hypot left the
tick path: lengths now use `len2` / `len3` everywhere. That is a
deliberate change to shipped behavior, bounded at 1 ulp in tick
lengths, made because cross-language identity is worth more than
one platform's last bit.

**Measured pins.** All three traces agree on all 600 ticks:
exact-match rate 600/600 for each of the three language pairs,
worst cross-language deviation exactly 0 (the digest covers every
serialized field's bits). Scenario coverage, measured on the
canonical run: grounded on 175 of 600 ticks, 9 jump takeoffs, ramp
contact on 52 ticks, sphere contact on 4 ticks. Negative controls,
all asserted in the suite: gravity perturbed by 1e-9, the seed
perturbed by 1, and the input script shifted by one tick each
produce traces that disagree with the golden trace, in every
language where the control applies. The root-cause case is also
pinned directly in `test/determinism.test.ts`
(`len2(w, w) === 3.9999999999999996`).

**Honest limits.** The XPBD contact solver and the particle
systems are TypeScript-only today; there is no second
implementation for them to agree with, and this release does not
claim otherwise. The C# / Swift / Kotlin trees ship provider
interfaces and audio drivers, not a tick. The C++ port is verified
by compiling `parity/runner.cpp` with g++ (the parity test skips
that leg, loudly, where no g++ exists); the Emscripten WASM build
is not part of this verification.

## [2.0.6] - Interval Lipschitz guaranteed step (2026-10-22)

Patch release, step 6 of the road to v3.0.0. Marching steps become
certified: a step is taken only when an interval bound on the
field's gradient over the step's own segment proves the field
cannot reach zero anywhere on it. No demo change: the demo does
not expose the new policy, and it is untouched.

**What.** New `src/math/interval-march.ts`: `marchInterval` over an
`IntervalField` (a field plus `lipOverBox`, a certified Lipschitz
bound over any box), with `certifyStep` (propose the pointwise
step, certify it against the bound over the proposed segment's
box, halve on failure, regrow by 1.5 on success and keep the
largest certified step), providers `sdfIntervalField` (SDF node
trees via `localLipschitzBound`) and `terrainIntervalField` (grid
terrain via the v2.0.3 per-patch slope bounds, maximized over the
step's footprint), the sampled bound checker
`countIntervalBoundViolations`, and the 'pointwise' and 'raw'
policies in the same marcher for measured contrast. Scene
integration: `MarchPolicy` gains `'interval'`; grid layers march
the terrain surface with certified steps instead of the field-wide
slope maximum. Every default is unchanged: 'sphere', 'fixed' and
'terrain' results are bit-identical, including a refactor that
factors the terrain branch's hit shaping into a helper shared
with the new branch (pinned byte-identical). Full write-up in
docs/interval-lipschitz.md.

**Why.** Every march in the engine priced its step from
information at a point: the raw value f(p), or the v2.0.3 terrain
field's one global slope bound. The pointwise price is wrong
exactly where the field gets interesting: gradients that grow
along the step. The v2.0.3 header already warned that a purely
local patch bound overestimates the distance next to a steep
neighbor; this release measures that failure (a cliff ray whose
pointwise samples go 0, 2, 4, 6 into the ramp, 0.6 past the true
crossing) and removes the class: the step's price now comes from
an interval bound over the region the step actually crosses, so
the guarantee survives any field whose bound is honest, and the
terrain march no longer pays the world's worst slope on flat
ground.

**Measured pins.** The guarantee battery (analytic or
brute-forced ground truth throughout): the interval march
overshoots on 0 rays across a sphere SDF, a twist SDF, a steep
shell field (slope 1 outside radius 2, slope 6 inside), a
square-root field whose gradient blows up at the surface, and the
terrain scenes. The contrasts on the same rays: the raw step
overshoots on 6 of 10 twist rays (worst 0.0797 past the truth) and
on every shell and sqrt ray; the pointwise step overshoots on
every shell ray (worst 0.8333 past) and tunnels clean through the
sqrt sphere on every ray, reporting no hit at all. Terrain: on
the 60-ray rough fan the interval march overshoots 0 times with
worst undershoot 0.0023 (the global-S march measured 0.0133 in
v2.0.3) in 2930 steps at the 1e-3 gap band, against the global
march's 3456 at the same band and 2925 at its looser shipped
band, and pointwise's 1916 steps with 12 overshoots. On an
SDF scene fan the guarantee costs 2301 steps plus 8116 bound
queries against raw's 308 (pointwise 2124): the release sells
the guarantee, not speed, and says so. Negative controls:
halving the certification bound (`boundScale: 0.5`) brings the
overshoots back (12 of 12 shell rays; the cliff ray lands at
5.4706 against the analytic 5.4); the bound checker grades
honest providers at 0 violations in 4000 pairs and catches a
halved provider at 293 and a pointwise bound passed off as an
interval bound at 166; sign-flipped fields produce no false
hits (startedInside everywhere) while a naive marcher
false-hits at t = 0 on the same field. Determinism is
bit-identical across re-runs. One defect found and fixed in the
new marcher before it shipped: clamping the step to the
remaining maxDist made the step exactly 0 at the boundary and
stalled the march until the budget exhausted; the unclamped
form (shared with sphereTrace and marchTerrain) is pinned by
the battery's miss rays exiting in single-digit steps. Suite:
608/608 green (593 + 15 new), including the GLSL contract
tests. Zero new runtime dependencies.

## [2.0.5] - XPBD contact solver (2026-10-22)

Patch release, step 5 of the road to v3.0.0. Contact becomes a
real solver instead of a set of one-shot corrections. No demo
change: the demo does not consume collide.ts, and it is untouched.

**What.** New `stepSpheres` / `stepSphereSdf` drivers in
`src/physics/collide.ts` implement the full XPBD loop (Muller et
al., "Detailed Rigid Body Simulation with XPBD", 2020): substeps,
per-substep Lagrange multiplier accumulation across constraint
iterations, compliance `alpha`, and a velocity pass carrying
restitution (with a rest threshold) and Coulomb friction that acts
at the contact point and couples to spin. Sphere-vs-SDF and
sphere-vs-sphere contacts share the path. Two additions beyond the
paper's base loop, both measured below: `contactDamping`, a
Kelvin-Voigt dissipation applied per substep on contacts whose
restitution branch did not fire, and per-step statistics
(pre-solve and post-solve penetration). The legacy impulse path
stays available verbatim behind `{ solver: 'impulse' }` for a
single sphere vs an SDF; every pre-existing collide export keeps
its exact behavior. Full write-up in docs/xpbd-contact.md.

**Why.** The old contact code was three honest primitives and no
solver: a velocity impulse, a one-shot positional projection whose
lambda reset every call (its own comment admitted it), and a 1D
drop demo held together by a sleeping threshold. Nothing composed
them, so nothing could promise resting stability, a physical
compliance, or pair collisions. XPBD is the formulation that
promises all three in one set of equations: position-level
constraints with a compliance that means the same thing at any
step rate, substeps doing the convergence work, and velocities
derived from solved positions, which is why resting contact needs
no sleep hack here. The measured pins are the promise kept or the
release does not ship.

**Measured pins.** Static deflection equals the spring oracle
`alpha * m * |g|` to a relative error of 5e-9 or better across
alpha in {1e-4, 1e-3} and m in {1, 4}, and the analytic rest state
is an exact fixed point of the undamped solver. Rigid rest over
60 s: zero drift, zero residual speed. Penetration: post-solve 0
on a plane across a 27-cell drop battery plus a spherical
container; the deepest penetration the solver must resolve stays
under 1.6x one substep of impact motion in every cell, and at the
same outer step the impulse path resolves 2.87e-2 m where XPBD at
10 substeps resolves 6.33e-3 m (4.5x). An e = 1 bounce apex
converges to the analytic height as substeps refine (error
6.12e-2 at 1 substep, 2.2e-4 at 64) and holds flat across
compliance (about 3e-3 at alpha up to 3e-3), so the spring returns
the impact energy; e = 0 dissipates exactly the fall energy.
Two-sphere collisions match the elastic formulas to about 1e-13,
with momentum and kinetic energy conserved at e = 1. Friction
transitions a sliding sphere to rolling at (5/7) v0 with 2e-5
error. Trajectories are bit-identical across repeated runs.
Negative controls: sign-flipped gravity leaves ballistically and
never settles; dropping lambda accumulation degenerates the solve
to classic PBD and the settled deflection misses the oracle by
1.7e-2 (about 8x too stiff at 8 iterations) against the
accumulated solve's 6e-14, which is the multiplier term's reason
to exist, measured. One defect found and documented rather than
silently fixed: the legacy impulse friction is rotation-blind (it
never touches w and sizes the tangential impulse with the full
mass, not the contact-point effective mass), pinned verbatim in
the suite; the XPBD rolling result is the fix. Suite: 593/593
green (577 + 16 new), including the GLSL contract tests. Zero new
runtime dependencies.

## [2.0.4] - Wald basin re-map on harder scenes (2026-10-22)

Patch release, step 4 of the road to v3.0.0. The change detector's
operating basin, mapped on scenes harder than the v1.9.1 bake-off
used, with one configuration fix the map indicted. No demo change:
nothing user-facing moved, and the demo is untouched.

**What.** New `test/wald-basin.test.ts` (7 tests) extends the
v1.9.1 scene generator with a specular lobe exponent and a clutter
mode knob (one-sided offsets at fixed density and magnitude, in
place of the legacy value replacement), then measures the default
Wald detector on 8 regimes x jump magnitudes 0.05 to 0.8 rad
(1.6 in three regimes): 100 seeded no-change trials per regime for
false alarms at the chi2 99% operating point, 40 trials per power
cell. In `src/inverse/changedetect.ts`: the Wald form's GM constant
is now `WALD_GM_C = 1.2` for its fit and its sandwich (score forms
keep c = 3.0; explicit `opts.c` still overrides all forms), and a
`covariance: 'naive'` option exists solely as the sandwich's
negative control. Full write-up in docs/change-detection.md.

**Why.** The v1.9.1 doc named the debt in its own limits: Wald
inherits the estimator's basin, so map it again on harder scenes.
The map found the failure the sentence predicted, in a new place.
At the v1.9.1 tuning, combined specular 1.5 + 40% one-sided bright
clutter false-alarms 52% (31/60) at the nominal 1% operating point:
the GM fit roams into a second basin that fits the dirt plateau
(dAz up to 0.73 rad, test statistic up to 10^3), and neither factor
breaks it alone. At c = 1.2 the dirt pixels lose their early pull
on the fit (GM weight at u = 3 falls about thirteenfold), the fit
stays home under the null, and the hole closes. The same map,
post-fix: false alarms 0/100 in seven regimes and 3/100 in the
worst (binomial bound 5/100), 2/100 on held-out seeds, and the 90%
detection boundary moves from 0.3 to 0.2 rad in every regime,
because the looser constant was also diluting the signal's own
moderate residuals (clean 0.2 rad power: 50% at c = 3.0, 100% at
c = 1.2). Power never falls out to 1.6 rad: no warm-start trapping
anywhere on the map.

**Measured pins.** Negative controls: the naive covariance
(V = H^-1, no sandwich) collapses to 25% power at 0.3 rad on all
three asymmetric-clutter regimes against the sandwich's 100%, at
unchanged false alarms, which is the sandwich's reason to exist
measured instead of asserted. Sign-flipped jumps detect at 100%
wherever positive ones do (the statistic is quadratic, magnitude
based). One control does not behave as the generic template
expects, and the release says so plainly: permuting the residuals
does not collapse Wald detection (shuffled changes still alarm
23-37 of 40 at 0.3 rad while shuffled nulls stay at 0 of 40),
because permutation preserves the residual marginals and the
Jacobian columns have nonzero spatial means, so marginal skew
projects coherently onto the parameters. It is pinned as a measured
exception in the test and a limit in the doc, not silently dropped.
Suite: 577/577 green (570 + 7 new), including the GLSL contract
tests; the v1.9.1 bake-off assertions pass unchanged at the new
tuning. Zero new runtime dependencies.

**Back-compat.** `detectChange` callers that pass no `c` get the
Wald form at the new constant; that is the fix, and it is the only
behavior change. Score forms, thresholds, the dof convention, and
every other module are untouched, as are default worlds and the
demo. The pre-fix behavior stays reachable and pinned: pass
`{ c: 3.0 }` and the combined-dirt hole reproduces at 31/60 in the
test suite.

## [2.0.3] - Terrain distance field (2026-10-22)

Patch release, step 3 of the road to v3.0.0. Grid worlds gain a terrain
reading: the per-cell heights as a smooth surface with a true distance
field, and a march policy that sphere-traces it.

**What.** New `src/scene/terrain-field.ts`. `makeGridTerrain(grid)`
builds a `GridTerrainField` over a grid world: one node at each cell
center (a solid cell contributes its per-cell height, an open cell 0),
bilinear between centers, constant extension beyond the outermost
centers. The field answers `heightAt`, `gradientAt`,
`patchSlopeBoundAt`, `nodeHeightAt`, and `distAt`: the conservative
signed distance `gap / sqrt(1 + S^2)`, where S is the maximum over all
patches of the proven per-patch bilinear slope bound
`sqrt(mx^2 + mz^2)` (a refinement of the `sqrt(2) m` form in
`src/geo/terrain-dist.ts`; derivation in the module header, pinned
against dense gradient sampling). `raycastTerrain` is the analytic
raycast against the surface (per-patch quadratic root; machine-precision
agreement with a brute-force gap scan). `marchTerrain` sphere-traces
the field. `MarchOpts.policy` gains `'terrain'`: grid layers march the
field instead of the DDA; SDF layers sphere-trace as before; 2d and
2.5d layers are untouched. The new API rides the package root.

**Why.** v2.0.2 gave every cell its own height, but the only ways to
march a heights world were the exact box DDA (stepped faces, no smooth
surface to step against) and fixed steps. Terrain needs a distance
field: a step-size oracle that is provably safe on slopes. The vertical
gap alone is not one (negative control: on a slope-3 plane, a raw-gap
march's first step lands at t = 5, deep inside a surface whose true
crossing is at 1.77). Dividing the gap by `sqrt(1 + S^2)` with a proven
slope bound is what makes the step a distance bound, so the march can
approach the surface but never cross it.

**Measured pins** (test/terrain-field.test.ts, 15 new tests). Flat and
constant-slope fields are exact to 1e-12, in both the distance and S.
On the pinned generated world (seed 777, S = 5.66): a 60-ray battery
against `raycastTerrain` never overshoots (worst stop 0.0133 short of
the analytic hit, inside the eps band; average 48.8 steps, max 586 on
one grazing ray). On a 41-ray fan through `marchScene`: terrain policy
1453 steps and 41 hits, sphere over the exact box distance
(`gridDistance`) 674 steps and 23 hits, fixed at 0.1 19163 steps and
23 hits; on the 23 rays all three hit, the totals are terrain 789,
sphere 312, fixed 1145. Each terrain step costs one bilinear patch
evaluation, against `gridDistance`'s full 256-cell scan per evaluation
on this world. Negative controls: the raw-gap march tunnels on the
steep plane (above), a sign-flipped field false-hits at t = 0, and the
un-divided gap violates conservativeness next to cliffs in the
dense-sampling test, so the bound is load-bearing. One real defect was
caught and fixed during the build: `gradientAt` returned the interior
patch's edge gradient inside the constant-extension strips, where the
true gradient component is zero; it is pinned by a dedicated strip
test. Suite: 570/570 green.

**Back-compat.** Default worlds and the default policy are
bit-identical to v2.0.2: `'terrain'` is opt-in per `marchScene` call,
grid layers under `'sphere'` and `'fixed'` take the exact DDA as
before (pinned against the v2.0.2 step case), and no existing API
changed shape. The shipped demo does not surface the new policy and is
untouched.

**Honest limits.** The terrain surface is a smoothed reading of the
stepped world, not the box geometry: on the pinned step ray at y = 2.5
the DDA returns 2.5 (the vertical face) and the terrain surface
returns 2.75 (where the ramp crosses); use the DDA for wall-exact
queries. S is a single global bound, so one steep cell shrinks steps
field-wide, and grazing rays against steep faces can need large step
budgets (the 586-step ray above) even though they never overshoot.
The field extends constantly beyond the outermost centers without
bound; maxDist is what fences a terrain ray's search.

## [2.0.2] - Per-cell grid heights (2026-10-20)

Patch release, step 2 of the road to v3.0.0. Grid worlds lose their one
documented v2.0.0 limit: walls are no longer one height per world.

**What.** `GridWorld` gains an optional `heights` array parallel to
`cells`; each solid cell becomes a box of its own height, spanning
`[origin.y, origin.y + heights[i]]`. `raycastGrid` dispatches on it: a
per-cell DDA walk intersects the ray's footprint interval over each
solid cell with the interval where the ray is inside that cell's own y
span, so a ray between two heights passes over the low cell and hits
the tall cell's face, and a descending ray lands on a cell's top face.
New `gridDistance(grid, p)` returns the exact distance to the nearest
wall box (a minimum of exact box distances, so it never overestimates
and sphere tracing it stays correct against the taller geometry).
`gridHeightAt` and `gridSetHeight` round out the API. Generation stays
opt-in: `generateGrid(seed, w, d, { heights: true, heightLevels })`
runs a heights pass after the cell pass, continuing the same Pcg32
stream (one draw per solid cell, levels default to multipliers
[0.5, 1, 1.5, 2] of the base height).

**Why.** One height per world forced every grid level into flat-topped
mazes. Per-cell heights let a dev build stepped, tiered worlds,
rooftops, and mesas from the same seed system and the same few hundred
bytes of level data, with exact raycasts and an exact distance field
that composites with the SDF layers as before.

**Back-compat.** Worlds without a heights array, or with every solid
cell at the world height, run the original v2.0.0 code path and are
bit-identical to v2.0.0; the suite verifies this with a ray battery
against plain twins, generated worlds included. Default generation is
untouched (the heights pass runs only on opt-in, after the cell pass),
so existing scenes and the live demo see the same worlds as before.

**Measured pins** (test/grid-heights.test.ts, 12 new tests). Step scene
(low top 1, tall top 3): a ray at y = 2 hits the tall face at exactly
2.5; straight-down rays land at exactly 4 and 2 on the two tops; a
descending ray lands on the tall top at 2.5 / 0.6 after overflying the
low cell; a camera above every height misses. Sphere tracing
`gridDistance` never overshoots the analytic hit on six pinned rays
(and lands within 0.01 of it). A negative control runs the step case
against uniform-height shims and gets the wrong answer both ways (low
cell at 1.5; clean miss), proving the pins read the per-cell heights.
Generation for seed 777 (16x16, density 0.3, base height 2) draws
levels 1, 2, 3, 4 exactly 28, 37, 25, 39 times over 129 solid cells,
cells bit-identical to the no-heights world. Suite: 555/555 green.

## [2.0.1] - Shader compile fix, pinned with contract tests (2026-10-20)

Patch release. The v2.0.0 live demo's raymarch fragment shader failed
compilation in real browsers (the fix itself landed in commit 8aa9af6;
this release packages it with its regression controls).

**Root cause.** Two GLSL ES 3.00 defect classes in the assembled
fragment shader. First, `buildRaymarchFragment` declared the
parameterized SDF uniforms a second time even though `sdfToGlsl`
already declares them inside its own GLSL; duplicate declarations are a
redefinition error. Second, numeric shader options were interpolated
as raw JS numbers, so the default maxDist emitted `t > 100`, a
float-vs-int comparison GLSL ES 3.00 rejects, and baked SDF values had
the same defect. The compile failure threw during module evaluation,
which killed the demo panel and the march loop. The escape reached the
owner because verification stopped at HTTP, grep, and Node checks, and
Node has no GL context.

**Fix.** `buildRaymarchFragment` now declares only the uniform names
the map GLSL does not declare itself, and emits eps and maxDist as
float literals; `sdf.ts` baked values (`glslVal`, plane height) emit as
float literals the same way. The demo pages also gained panel
close/reopen toggles (44px close button, compact Menu pill) so the
overlay panels no longer trap the touch joystick area on phones.

**Controls added.** `test/glsl-contract.test.ts` pins both defect
classes at the source-string level, each checker with a negative
control (planted defects it must catch) and a specificity control
(legal integer GLSL it must not flag). `docs/ship-gate.md` makes the
release verification control explicit: unit suite green, GLSL contract
tests, and a real-browser playthrough required before any release or
demo is reported done. The deployed FX demo bundle is preserved in
`demo/fx-live/` because its TypeScript sources were never committed to
main, so a rebuild from main cannot silently lose the panel. Suite:
543/543 green.

## [2.0.0] - Dev flexibility: building games with just math (2026-10-20)

Seven opt-in features; no default changes. 538/538 suite green (518 prior +
20 new, tests first). Full guide: docs/dev-flexibility.md.

**1. Grid worlds as a scene type** (new src/scene/grid.ts; `kind: 'grid'`
layer in src/scene/layers.ts). What: a level as a cell map (width x depth
cells, cell size, origin, wall height; solid cells are full-height wall
columns), composited by marchScene in one FOV with SDF layers, nearest hit
wins. Why: the smallest world representation that still plays, defined as
data instead of meshes, with the whole layer system on top. How:
`makeGrid` / `gridSet` to author, `generateGrid(seed, ...)` to generate, a
`GridLayer { kind: 'grid', grid, color(cellX, cellZ, side, p) }` to render;
`raycastGrid` is public for dev-side queries. Raycasts run an exact DDA in
the ground plane: axis hit pinned at exactly 5, 45-degree diagonal entry at
exactly 1.5 * sqrt(2); grid + sphere composite pins the nearer surface both
ways.

**2. March policy as a choice** (`MarchOpts.policy` in src/scene/layers.ts).
What: `'sphere'` (default, existing adaptive sphere tracing) or `'fixed'`
(fixed-step marching at `MarchOpts.fixedStep`) for SDF layers; analytic
layers are exact under either. Why: fixed-step has flat predictable cost and
a deliberate retro quantization for grid-flavored games and weak hardware,
with the error published instead of hidden. How: pass
`{ policy: 'fixed', fixedStep: 0.3, steps: 2000 }` to marchScene or set the
FrameMarcher dial. Measured budget (unit sphere at distance 5, 16-ray fan):
fixed step 0.1 max error 0.0984, inside the guaranteed one-step bound;
step 0.3 on the axis ray errs exactly 0.2; sphere tracing max error 0.00214
on the same fan. Honest limit: fixed-step tunnels through features thinner
than the step.

**3. Resolution as runtime dials** (new src/render/frame.ts, `FrameMarcher`).
What: a scanline column renderer owning a live params object: columns,
steps, maxDist, eps, fovY, policy, fixedStep. Mutate a dial, render again,
no rebuild. Why: one game scales across hardware by turning dials, and
quality becomes a runtime decision a dev (or player) can make live. How:
`new FrameMarcher({ columns: 90 })`, `marcher.render(cam, layers)`, then
`marcher.params.columns = 45` and render again. Defaults
(`DEFAULT_FRAME_PARAMS`) reproduce direct marchScene results bit-identically
column for column (pinned); columns and steps dial changes move the counts
exactly as specified (pinned via telemetry on a constant field).

**4. March telemetry API** (new src/render/telemetry.ts; `MarchOpts.stats`
counter in layers). What: per-ray steps, hit distance, and cost (field
evaluations) plus a frame aggregate that is exactly the sum of the per-ray
values. Cost convention: 1 per field eval, +6 for an SDF normal on a hit,
1 for an analytic layer. Why: performance becomes measured instead of
folklore; devs build debug views and auto-quality from the same numbers,
and the XR cost model gets measured inputs. How: read `frame.telemetry`
from any FrameMarcher render, or pass `{ stats }` in MarchOpts to any
marchScene call. Ground truth pinned: one column vs a unit sphere at
distance 5 gives steps 2, distance exactly 4, cost 8; a 90-column frame on
that scene measures 1068 evals, 32 hits.

**5. Seed-regenerable levels** (src/scene/grid.ts). What:
`generateGrid(seed, width, depth, { density, border })` builds a world from
a seed via the canonical Pcg32; `GridLevel.regenerate(newSeed)` replaces
the world completely. Why: a level becomes a shareable number; same seed
is bit-identical on every run and port, so daily-seed and endless modes
are trivial and a mid-game reset carries nothing over. How:
`new GridLevel(7, 16, 16, { density: 0.3, border: true })`, then
`level.regenerate(99)`. Pinned: same seed deep-equals, different seeds
differ, border ring always walled, regeneration equals a fresh generate of
the new seed exactly.

**6. Hookable render stages** (`FrameHooks` in src/render/frame.ts). What:
the render is dataflow (samples, hits, columns) and two hooks expose the
seams: `hitTest(ctx)` may return a LayerHit to override a ray's hit or
undefined to decline; `shadeColumn(ctx)` maps a finished column to its
final color. Both receive full context (index, nx, ray, the engine's own
hit, telemetry). Why: devs insert their own math (custom hit rules,
per-column fog/tinting, stylized shading) without forking the engine. How:
pass hooks as the third argument to `marcher.render(cam, layers, hooks)`.
Pinned: a doubling shade hook doubles colors exactly, a forced hit lands
at exactly its depth, declining or absent hooks leave output identical to
plain rendering.

**7. Write-once dev math blocks** (new src/dev/math.ts, exported from the
package root as the `dev` namespace). What: eleven pure closed-form
functions for game logic: clamp, clamp01, lerp, remap, smoothstep,
pingpong, invFalloff, pulse, hash01, cellIndex, inBounds. Why: the
polyglot promise extends to games built on the engine; blocks are exact
arithmetic or ride canonical exact paths (pulse on the polynomial sine,
hash01 on the PCG hash, smoothstep on the quintic fade), so a dev formula
behaves identically in every port. How: `import { dev } from
'.../src/index.js'` and compose, e.g. `dev.hash01(dev.cellIndex(x, z, w))`
for per-cell deterministic variety. Pinned: reference values
(smoothstep(0, 1, 0.25) = 0.103515625 exactly; hash01(42) =
0.28497612476348877) and a bit-identical determinism sweep over every
function.

Honest limits: the frame marcher renders one horizontal scanline (ny = 0),
not a full framebuffer (the WebGL raymarcher remains the full-frame
renderer); grid walls are one height per world (no per-cell heights yet);
telemetry cost counts field evaluations, not wall-clock time.

## [1.8.1] - Robust-estimation follow-up: GM tightness, NIS under outliers (2026-10-19)

Owner follow-up oracle (docs/oracles/test_robust_followup.py) ported to TS;
495/495 suite green (492 prior + 3 new, tests first). Three findings.
(a) GM statistical efficiency vs tightness c on clean noise: c=3.0 and c=6.0
cost nothing measurable vs l2, but tight c=1.0 costs 35-68% efficiency (it
redescends on clean Gaussian residuals too); efficiency improves
monotonically as c loosens. (b) Hardest condition from near starts: direct
GM gets 0.0% failures at every c vs 16.7% for Huber, and tighter c gives
smaller median errors on dirty data. Together: tight c wins on dirty data
and costs on clean data; c=3.0 stays the balanced default. (c) NIS change
detector at perfect prediction: plain residuals false-alarm massively under
outliers (z in the thousands); trimmed residuals (|r| < 3s) cut the
false-alarm z by 250-350x and hold the band on clutter, but the smooth
flanks of the specular lobe leak through (z=7.78 on specular, 32.99 on
spec+clutter). Trimming is now the default in the JIT change-detector path
(nisChange/nisStatistic, src/inverse/jit.ts); the v1.5.0 true-jump
detection still passes with it. Honest limits: Lambertian toy; 100/48/50
trials per check; trimmed NIS does not fully solve smooth outlier
structures.

## [1.8.0] - Dimensional layering: 2D, 2.5D, 3D, 4D in one field of view (2026-10-19)

New module src/scene/layers.ts: every scene element declares a dimensionality
and all composite through one raymarch loop. layer2D (billboard flat fields),
layer25D (plane layers with parallax as exact arithmetic, pinned to 1e-12),
solid3D (existing SDF path, unchanged), field4D (time-varying fields; 4D means
3D plus time). Discrete gameplay layers: a PlaneStack of depth planes the
player inhabits and hops between as pure depth translation. Inverse solvers
stay uniform across dimensions (a sprite tint and a light azimuth are both just
parameters). 492/492 suite green (476 prior + 16 new, tests first).
Honest limits: 4D ghosting bound holds only under the v1.3.0 steady-state
measurement; the layer fitter is not yet wired to the robust costs;
PlaneStack has no character-controller coupling yet; mixed-march performance
unmeasured.

## [1.7.0] - Robust estimation upgrades (2026-10-19)

Owner validation tracks (docs/oracles/conditional_qr_oracle.py,
docs/oracles/robust_cost_head2head.py) ported to TS; 476/476 suite green
(460 prior + 16 new). Two questions answered with measured head-to-heads.
(1) Mute vs explain: Geman-McClure (redescending) joins Huber (convex) as
IRLS Gauss-Newton options, plus GNC-annealed GM and huber-then-GM. On the
JIT toy with specular/clutter outliers, direct GM wins outright (4.2% fail
vs 54.2% for l2 on the hardest far case; median |az| 0.0036 vs 0.0740);
GNC and huber>gm do not beat direct GM here. The third arm models the
specular lobe with validated GGX pieces instead of muting it: it halves
l2's bias floor but loses to GM muting, because the saturation clip is
unmodeled. Lesson pinned: explain beats mute only when the explanation is
complete. (2) Conditional QR safeguard: fire the QR branch iff
eps*kappa(J^T J) > 1e-3. Silent on the light fit, SH-9 hemisphere, and
30/15deg caps; fires on the ill-conditioned 5deg cap; QR error <= NE error
across kappa(J) = 1e1..1e12. Honest finding: at realistic noise the
narrow-cap problems are statistically unidentifiable anyway, so the real
remedy there is the centered ridge prior (verified: centered beats
zero-centered), not the factorization. The QR branch is confirmed not dead
code and confirmed rarely needed.
Honest limits: Lambertian toy, Blinn-Phong generator vs GGX third arm,
24 trials per cell (owner runs 150); tau = 1e-3 pre-chosen, untuned.

## [1.6.0] - TEV functional materials (2026-10-19)

Closed-form material compression: a chain of K combiner stages,
C_out = (A - B) * C + D, with slots drawn from previous-stage output,
fitted constants, or field terms (n.l, n.v, n.h powers, SDF value, noise
octave). Nothing neural. Tests written before implementation; the identity
suite is green before the tag. Design note in docs/tev-materials.md.

- **Forward evaluator** (`src/material/tev.ts`): `tevEvaluate` runs the
  K-stage chain; `polyChainWiring` builds an alternating add/mul pattern
  (polynomials in the cycled inputs, degree grows with K).
- **Inverse fit** (`tevFit`): damped Gauss-Newton with central
  finite-difference Jacobians and backtracking; warm-start slot for
  continuing a previous solution.
- **Measured**: K=8 reaches 20.48 dB PSNR against a 20 dB bar on the
  procedural reference (K=0 constant: 12.88 dB). Negative controls pass:
  constant output and field-stripped wiring both fail the bar.
- **Honest finding**: higher K fits better in-sample but extrapolates
  worse past the training range (K=8: 11.3x train error held-out vs
  K=4: 2.4x); the extrapolation test pins K=4 against a 4x bar.
## [1.5.0] - JIT inverse rendering (2026-10-19)

Owner validation track (docs/oracles/test_jit_inverse.py) ported to TS with real
assertions; 453/453 suite green (443 prior + 10 new). New module src/inverse/jit.ts:
per-frame MAP Gauss-Newton steps equal to Kalman updates (TS agrees with owner's
Python to < 1e-9), warm starts (3.18 iters, 0 failures over 39 drifting frames vs
cold 9.23 iters, 23% failed), NIS change detection (z > 6 flags the jump on the
first frame, re-solve re-locks), subsampling error within 30% of the Cramer-Rao
1/sqrt(m) bound, one-shot SH-9 solve (hemisphere cond 24.3, noise scales x10.1 per
x10), geometry parameters (ellipsoid squash, analytic Jacobian) in the JIT loop,
model-mismatch stress (unmodeled specular leaves a 0.017 rad bias floor, not
noise), and measured timing (~4 ms/frame on the toy, linear in pixels).
Honest limits: Lambertian-only toy with matched generator; timing measured on the
toy in Node, not a device frame budget.

## [1.4.1] - V10.5 spec deltas (2026-10-19)

Owner validation oracles (SH, error-state filter) applied as spec deltas;
GGX already clean. Tests written before implementation; the identity suite
is green before the tag. Zero new dependencies.

- **Error-state filter, world-frame form** (`src/xr/camera.ts`): replaced
  the body-frame (right-error) filter with the world-frame (left) error
  form per the owner oracle. F = [[I, -dt R_hat], [0, I]],
  H = [R_hat^T [g_w]_x, 0], injection qhat <- Exp(dx_theta) tensor qhat,
  bhat <- bhat + dx_b, no reset Jacobian and no reset step. The body-frame
  form was overconfident (mean NEES 20 vs ~6); the world-frame form holds
  NEES inside the 99% band. New exports: quatExp, quatToMat3,
  esfPredictF, esfUpdateH, esfApplyCorrection. 7 tests.
- **SH irradiance** (`src/inverse/forward.ts`): E(n) clamped at 0 at the
  output (sharp-lobe Gibbs undershoot reaches ~3% of peak); no windowing
  anywhere on irradiance (audit clean). Policy documented in code: SH-9
  for soft sky and diffuse environment only, sharp lights stay analytic.
  Added shIrradianceRaw, SH_C shader constants, and shIrradianceShader
  (polynomial form, matches the general form exactly). 6 tests.
- **GGX audit**: the visibility form V = 1/((nl+s_l)(nv+s_v)) is the only
  form in every specular path (cookTorranceGgx, reference renderer); no
  leftover clamps on n.l / n.v. No code change; the v1.2.0 oracle port
  already covers it.

## [1.4.0] - V10.5 "Game feel" (2026-10-19)

Three game systems, math-first, zero new dependencies (minor version per
semver). Tests written before implementation; the identity suite is green
before the tag. New docs in docs/game-feel.md; the README is untouched
pending the authorized catch-up.

- **Fixed-timestep loop** (`src/game/loop.ts`): accumulator, fixed
  dt = 1/60 s, spiral-of-death clamp (max 5 ticks per frame, debt
  dropped), render interpolation alpha in [0, 1]. Identical frame
  sequences give identical tick streams. 5 tests.
- **Capsule character controller** (`src/game/character.ts`): two-sphere
  capsule vs the SDF field, penetration resolved along the field
  gradient, ground band r + groundEps, walkable slopes n.y >= slopeLimit
  with steeper slopes sliding via gravity plus contact resolve. Coyote
  ticks, jump buffering, and early-release jump cut defined
  mathematically in ticks; jump apex pinned to the exact discrete model.
  9 tests.
- **Deterministic input replay** (`src/game/replay.ts`): seeded per-tick
  input log (move, jump pressed/held, look delta) replayed through the
  identical tick function; final state bit-identical (ULP 0). 2 tests.

## [1.3.0] - V10.4 "Integrate all" (2026-10-18)

Eight integrated subsystems (minor version per semver). Tests written
before implementation; the identity suite is green before the tag. The
validation ledger in docs/methods-provenance.md marks every formula as
validated or unvalidated; the two incoming owner oracles (SH
white-environment E=pi, error-state filter vs simulated gyro bias) do
not block the tag and will be ported on arrival.

- **Noise derivatives** (`src/math/noisegrad.ts`): analytic 3D
  value-noise gradient, fBm chain rule, ||grad N|| bound with
  brute-force verification. 5 tests.
- **Conservative audit** (`src/math/conservative.ts`, scale3 in
  `src/math/sdf.ts`): every node audited against |f| <= true distance.
  7 tests.
- **Terrain distance** (`src/geo/terrain-dist.ts`): conservative
  heightfield distance. 4 tests.
- **Cost model + safe over-relaxation** (`src/math/overrelax.ts`):
  R_dot = 2WH f_r (1-rho_fov), grazing N = L ln(d0/eps)/gamma; 33%
  fewer steps, zero tunneling. 4 tests.
- **Geometry gradients** (`src/inverse/geograd.ts`): dt*/dtheta,
  dn/dtheta, 2D silhouette identities; 3D normal speed UNVALIDATED and
  throws. 3 tests.
- **VARPRO** (`src/inverse/varpro.ts`): merged rho*E, QR, Golub-Pereyra
  + Kaufman, rank cutoff policy. 5 tests.
- **Temporal stability** (`src/render/temporal.ts`): Halton, EMA,
  history clamps (ghost 0.051 -> 0.000/0.003), One Euro, spring with
  polynomial exp. 7 tests.
- **Acoustics** (`src/audio/acoustics.ts`): Monte Carlo volume/area,
  Sabine/Eyring, FDN, SN3D/ACN ambisonics. 6 tests.

## [1.2.0] - V10.3 "Add all: to the engine" (2026-10-18)

New subsystems (minor version per semver). Tests written before
implementation; the identity suite is green before the tag. The
validation ledger in docs/methods-provenance.md marks every formula
as validated or unvalidated.

- **Lipschitz bookkeeping** (`src/math/lipschitz.ts`): per-operator
  bounds table (rigid, scale, min/max, sum, displacement, warp, twist
  with bounded-region r_max, polynomial smooth-min); tighter local
  bounds via interval arithmetic over the ray-segment box;
  violation counting over random pairs. Measured looseness: warp
  1.06x, noise displacement 1.48x, twist 2.23x, noise-gradient 1.78x.
- **Normals** (`src/math/normals.ts`): tetrahedron technique (4
  evaluations, measured O(h), not the remembered O(h^2)) and central
  differences (O(h^2)) kept for comparison.
- **Rigid bodies** (`src/math/rigid.ts`): Rodrigues exponential map,
  quaternion integration (unit after 1e6 steps), Euler equations,
  symplectic Euler (pendulum energy bounded).
- **SDF collision** (`src/physics/collide.ts`): penetration, impulse
  with restitution, Coulomb friction, XPBD contact; dropped sphere
  rests at y = r within 1e-6 (sleeping threshold); e = 1 return
  height within O(h).
- **XR cameras** (`src/xr/camera.ts`): per-eye FOV tangents and IPD
  origins, position+rotation reprojection from march depth, plus the
  error-state attitude filter (quaternion + gyro bias; the linear
  Kalman form is dropped). Error-state gyro-bias oracle incoming.
- **Procedural audio** (`src/audio/theory.ts`): equal temperament,
  additive synthesis, RBJ low-pass biquad (DC gain 1), Karplus-Strong,
  PolyBLEP saw, Woodworth ITD, distance gain, Doppler, occlusion via
  the soft-shadow march.
- **Solver upgrades** (`src/inverse/robust.ts`): Huber/IRLS, LM
  gain-ratio acceptance, sigmoid bounds, Gaussian pyramid,
  Eikonal regularizer, uncertainty with 8-bit sigma_n = 1/(255 sqrt(12))
  and effective n. Parameter reduction z = V_k^T (theta - theta_bar)
  with curated manual names only (`src/inverse/reduction.ts`).
- **Reference renderer** (`src/render/reference.ts`): rendering
  equation with GGX importance sampling; white-furnace test never
  exceeds 1, falls below 1 at high roughness (documented, no
  multiple-scattering compensation).
- **Determinism harness** (`src/math/fperror.ts`): Kahan and Knuth
  2Sum, ULP distance with a defined NaN/infinity policy, FNV-1a
  goldens ("" and "foobar" = 0xBF9CF968, BigInt oracle), fixed-tree
  reductions.
- **Rate-distortion allocation** (`src/inverse/rdalloc.ts`):
  D_i = sqrt(12 n D/(p s_i)), b_i from ranges, SVD-basis form;
  measured vs predicted MSE increase agree.
- **GGX oracle port** (`test/ggx-oracle.test.ts`,
  `docs/oracles/ggx_oracle.py`): all six identities (D normalization,
  Smith masking, reciprocity, visibility V form, sampler moments,
  directional albedo). The V form 1/((nl+s_l)(nv+s_v)) is now the
  normative Cook-Torrance implementation (finite at grazing).

## [1.1.0] - V10.2 "Faithful forward model" (2026-10-18)

New shading families, solvers, and subsystems (minor version per semver).
Every claim points to a test or a reproducible number; the identity suite
is green before the tag.

- **Step relaxation from Lipschitz bounds** (`src/math/sdf.ts`):
  t_{k+1} = t_k + f/L; omega = 1/L from composed per-operator bounds,
  0.85 when no bound is known; explicit omega clamps to 1/L without the
  `allowUnsafeOmega` opt-in. Unit-length ray direction asserted at
  marcher entry. Validated against a fine-step reference march on
  warped and displaced fields.
- **Band-limiting** (`src/math/bandlimit.ts`): distance-scaled hit
  epsilon eps(t) = t * delta; smoothstep fBm octave fade (zero slope at
  the joints, finite dw/dt); displaced-noise bound
  L <= L_f + A L_N sum (2a)^k w_k; PCG-based value noise for all new
  noise paths.
- **Forward model and loss** (`src/inverse/forward.ts`,
  `src/inverse/losses.ts`): sRGB transfer contract with linearize
  helper (fit in linear light); Lanczos resolve with weights summing
  to 1; Cook-Torrance GGX (floored alpha, n.l, n.v; D integrates to 1);
  9-coefficient SH diffuse (constant white gives E = pi; Lambertian
  out = rho E / pi); structural L2 + texture-statistics loss (Hann
  window, epsilon in log spectrum, histogram W2).
- **Conditioning** (`src/inverse/conditioning.ts`, `src/inverse/solvers.ts`):
  SVD of the column-normalized finite-difference Jacobian at each
  solution, singular values/condition number/warnings in the solve log;
  albedo-intensity and generalized bas-relief null directions tested as
  identities; Tikhonov mu; LM exact step and the hit-point gradient
  dt*/dtheta documented as the upgrade path.
- **Model selection** (`src/inverse/selection.ts`): AIC/BIC with
  effective sample size (resolve-filter correlation discounted and
  documented), PSNR, L1 proximal soft-threshold, rate-distortion
  reports (gzipped bytes vs PSNR).
- **Determinism** (`src/math/determinism.ts`): PCG RXS-M-XS hash with
  Math.imul throughout (published reference vectors), quintic fade,
  polynomial sin/cos to 1e-9, canonical float32 via f32(); audit table
  in docs/methods-provenance.md.
- **XR costs** (`src/render/foveation.ts`, `src/render/raymarch.ts`):
  foveated radial step-budget falloff in the shader; rotation-only late
  reprojection and radial lens distortion as documented math; AO and
  soft shadows reconciled to their normative forms.

## [1.0.1] - V10.1 (2026-10-18)

Verified technical-review adoptions, all additive. No behavior removed;
every V10 capability and test still stands.

- **Sphere-tracing safety** (`src/math/sdf.ts`): under-relaxation
  t += omega * f, omega default 0.85 (`SDF_OMEGA`), `stepScale` kept as
  an alias. Per-operator Lipschitz documentation: primitives, union,
  intersect, subtract, translate, and uniform scale preserve the true
  SDF bound; exponential smin is a safe lower bound for 1-Lipschitz
  children; twist, displacement, and repeat can overestimate and tunnel
  at omega = 1. Unit-tested: a twisted thin slab that tunnels at
  omega = 1.0 converges at omega = 0.85. GPU side (`src/render/raymarch.ts`):
  the step scale is now a live `uStepScale` uniform with `setStepScale()`,
  defaulting to 0.85; demo Tuning Deck exposes `uOmega` (0.5 to 1.0).
- **Slider monotonicity** (`src/world/semantic.ts`): every
  g(u) = a*u^2 + b*u + c_0 mapping is validated for monotonicity on
  [0,1] at build time (fold-back iff b * (2a + b) < 0); u is clamped,
  and fold-backs fail loudly with a console warning naming slider and
  coefficient. All five shipped sliders validate monotone; tests cover
  folding, monotone, and edge cases.
- **Solver upgrade path** (`src/inverse/solvers.ts`): Levenberg-Marquardt
  documented as the upgrade path for the sum-of-squares solvers, with
  the math sketched (Gauss-Newton, damping schedule, dual numbers for
  framework-free Jacobians). The working gradient-descent solvers are
  unchanged. Header documents solver smoothness: solvers use the
  unshadowed Lambert baseline, so shadow discontinuities never enter a
  solve; finite-difference cost (one extra render per parameter per step)
  is recorded as the reason geometry-scale solves need the
  implicit-function-theorem path.
- **Framing honesty** (`docs/mvp.md`, `docs/methods-provenance.md`):
  the distinctive claim is now the combination (zero asset files,
  polyglot core, distilling solves into closed-form math), not pillar
  novelty. "KBs of formulas" is measured: the V10 experience is
  34,478 bytes gzipped (11,174 page JS + 23,304 gen.wasm, plus ~5 KB
  HTML), with the reproduce command in the docs. Neural-free stated
  precisely: no ML framework at runtime; style weights ship as baked
  constants in the distillation bundle and the MLP evaluator is off
  when the bundle has none; the V10 math-first path is neural-free
  outright. README's style-MLP line reconciled: ML tooling lives
  foundry-side (Python) per the two-sided design.

## [1.0.0] - V10 (2026-10-18)

The math-first MVP. The engine is defined by its own capability checklist
now (see docs/mvp.md): SDF math rendering, inverse solvers, the Tuning
Deck, semantic world building, scripting, physics, audio, and unified
input. Zero asset dependence throughout: every pixel is math.

- **SDF math library** (`src/math/sdf.ts`): primitives (sphere as
  ||x|| - r, box, torus, capsule, plane), booleans (union as min(f1,f2),
  exponential smooth-min, subtract, intersect), domain warping (repeat,
  twist, displacement), seeded value-noise/fbm. Sphere tracing per spec:
  t_{k+1} = t_k + f(o + t_k d) until f(x) < epsilon (1e-3) or t exceeds max
  distance (100). The same AST compiles to GLSL, so CPU and GPU evaluate
  the identical field.
- **SDF raymarching renderer** (`src/render/raymarch.ts`): WebGL2 fragment
  raymarcher returning depth and normal per ray (normals via central
  differences of f), with soft shadows and ambient occlusion computed from
  the field itself. Shaded/depth/normal debug views.
- **Inverse solvers** (`src/inverse/solvers.ts`): classical least squares
  plus gradient descent, finite-difference gradients (documented 1e-5
  step), no autodiff, no neural pipelines. Inverse lighting (intensities
  and colors), inverse light position (drags light_pos until the render
  matches, the acceptance-demo solver), inverse material fit with honest
  R^2 gating. Every solve logs iterations and residual; bad fits report
  failure, never silently. Documented limits: Lambertian baseline, known
  sample geometry, no shadows in the solve.
- **Tuning Deck** (`src/ui/tuning.ts`): parameter panel with sliders, dials,
  and curve editors driving world math live. Replaces the
  asset-browser/inspector concept: there are no files, only numbers.
- **Semantic world building** (`src/world/semantic.ts`): Organicness,
  Sharpness, Warp, Spread, Density, each mapping u in [0,1] through
  g(u) = a*u^2 + b*u + c_0 to coefficient bundles, with (a, b, c_0)
  documented per slider. Composable SDF blocks (mound, pillar, arch,
  stone field).
- **docs/mvp.md**: the engine's own MVP capability checklist, each item
  with what it does, how the math achieves it, honest limits, and future
  work. **docs/methods-provenance.md**: IP hygiene ledger recording that
  every V10 method is classical public mathematics implemented from first
  principles.
- **Acceptance demo** (`demo/v10.html`, live on GitHub Pages): the 4-step
  recipe end to end - SDF world, raymarch, Lambert, then the inverse
  solver dragging the light to a "brighter" target with the iteration log
  showing convergence. Tuning Deck drives it live; V9 input schemes drive
  the camera.
- Full suite green: 272/272 TypeScript (226 baseline plus 46 new),
  87/87 Python. Zero new runtime dependencies.

Honest limits: raymarching is bounded by the step budget (features below
epsilon can be missed); the lighting solver inverts the Lambert baseline
only; no rigid-body engine yet; real-headset XR verification stays an
honest open item.

## [0.9.0] - V9 (2026-10-15)

Controls work on all device types. V9 adds a unified input system: one camera
rig that every input scheme drives, with no per-device camera hacks.

- **CameraRig** (`src/input/rig.ts`): owns position plus yaw/pitch and writes
  the scene camera node each frame. Two modes: free-fly (default) and orbit
  (the classic drag-to-orbit view, kept as an alternative; WASD pans the
  orbit target).
- **Desktop scheme**: WASD plus arrow-key fallback to move, mouse look via
  pointer lock (click the scene), drag deltas as fallback, Q/E and Space for
  down/up, scroll to zoom in orbit mode.
- **Touch scheme**: left-half virtual joystick to move with an on-screen
  joystick overlay, right-half drag to look. Auto-shown on touch devices.
- **XR scheme**: WebXR session support with controller input. Left
  thumbstick moves, right thumbstick turns and rises/sinks, trigger rises.
  Look comes from the headset in immersive mode. Locomotion reaches the
  renderer through a reference-space offset, and the demo auto-switches to
  the XR scheme on session start and back on session end.
- **Auto-detection** with manual override: the demo picks desktop, touch, or
  XR from device capabilities and offers a visible Controls selector plus
  on-screen help listing the active scheme's controls.
- Zero new runtime dependencies. Full suite green: 226/226 (200 existing
  plus 26 new input tests, no network in tests).

Honest limits: WebXR locomotion and controller input are implemented against
the WebXR spec and unit-tested with injected controller snapshots, but have
not been verified on a real headset yet. Pointer lock requires a user click
and is unavailable in some embedded browsers, where drag look remains.

## [0.8.0] - V8 (2026-10-13)

The engine gets ears - zero audio files. V7 let the user own what they made;
V8 lets them hear it. A full procedural audio engine with zero asset
dependence: every oscillator, grain, and reverb tail is math evaluated at
runtime, seeded and deterministic, like every pixel already was.

### Per-language contributions

- **TypeScript** (`src/audio/`): the mix graph (`graph.ts` - master, music,
  SFX, and voice buses; bus gains are the conductor's faders), the extended
  spatial graph (`spatial.ts` - entity-bound emitters, reverb zones,
  occlusion), the conductor (`score.ts` - game-state vector to per-language
  layer gains as pure, unit-testable functions), the WASM DSP bridge
  (`dsp.ts`), the TypeScript sample-rendering mirror of the C++ core
  (`synth.ts`), and the offline foundry bundle loader (`foundry.ts`). Web
  Audio is a browser platform API, not a dependency.
- **C++ → WASM** (`native/gen/dsp/`): the DSP core - polyBLEP oscillator
  bank, FM operator stacks, granular engine (grains over synthesized
  sources, never loaded samples), Karplus-Strong plucks, modal resonator
  bells, filter suite, and generated impulse responses. Pure functions of
  (seed, params), double-precision phase, EMSCRIPTEN_KEEPALIVE exports,
  same toolchain as the noise core.
- **Python** (`python/xrgen/`): composition keeps its role - it composes,
  never renders. `AdaptiveComposer` (seed plus state vector to score doc),
  the `score.py` arrangement library (progression families, voice-leading,
  density curves; TypeScript mirrors the determinism-critical subset), and
  the offline `audio_foundry.py` (IR design, spectrum analysis, long-texture
  baking into JSON parameter bundles).
- **C#**: the arp + hats layer gains density control - hats thin out at low
  energy, the arp climbs octaves with brightness.
- **Swift**: the sparkle pings gain the orbit - pan paths widen with
  attunement, so the listener hears the space open up.
- **Kotlin**: the sub pulse stays the anchor - one clean voice on the low
  end, its drop deepening as tension rises.

### The conductor (`src/audio/score.ts`, `src/audio/graph.ts`)

The engine no longer loops a track; it performs one. A game-state vector
(energy, tension, attunement, brightness, tempo) drives per-language layers
with per-bar crossfades. Layers enter and leave whole - nothing hard-cuts;
the music breathes. Scripts push state one-way through the caps
(`caps.audio.mood(partial)`); the host validates, owns every node, and
plays.

### First Light: the resonance moment

The hidden attunement score - six thresholds, one per engine language -
becomes the conductor's deepest input, and it is heard, never shown. Level
by level the world answers: the sub pulse enters (the world gains a
heartbeat); the pad filter opens with brightness (the air clears); the arp
fades in tempo-locked to the wind's rhythm regions; the sparkle orbit
widens (the space itself feels larger); a sparse pentatonic melody enters,
calling toward the gate; and at resonance every layer retunes to a
just-intonation lattice on the gate's root (174.6 Hz). The beating between
detuned voices - present all game as texture - resolves into consonance.
The world tunes itself when the player does, and the opening is heard
before it is seen. Fight the wind and the path runs in reverse: the layers
thin out, the tuning loosens. The ear learns the mechanic the eyes never
explain. No UI, no numbers - a scripted playthrough reaching resonance is
the acceptance test you can hear with your eyes closed. The attunement
script pushes `{attunement, energy, tension, brightness}` every frame and
publishes the gate's root frequency through world state (`gate:rootFreq`).

### Score schema v1.1 (backward compatible)

`ScoreKind` grows additively (`pluck | ping | riser | gust | granular`);
old documents validate unchanged. New optional event fields, all
range-clamped: `attack`, `decay`, `filterFreq`, `reverbSend`.

### Spatial audio (`src/audio/spatial.ts` extended)

Entity-bound emitters on the scene graph, reverb zones with generated IRs
(seeded, cached per zone), occlusion from the existing colliders. 32-voice
budget with (loudness × proximity) priority stealing, documented.

### Verification

Verification: TS suite - 200 tests green (24 new audio-v8 tests); Python
suite - 87 tests green (32 new audio-v8 tests); C++ DSP renders - native
determinism suite all-pass plus WASM smoke test of all 8 xr_dsp_* exports;
`tsc` clean; zero new runtime dependencies.
Honestly remaining: real-headset audio, on-device provider wiring
(AVAudioEnvironmentNode, Oboe), long-session drift.

### The arc

See it (V1), play it (V4), build it (V5), own it (V6/V7), hear it (V8).

## [0.7.0] - V7 (2026-10-12)

Bring your own chain. V6 built the complete ownership system off-chain;
V7 lets the user anchor it on-chain wherever they choose. The engine stays
chain-agnostic the way it stays NVIDIA-agnostic: the platform spends $0,
the user pays their own gas only when they choose to mint on-chain, and
if the RPC is down the engine and all off-chain ownership keep working.

### EVM adapter (`src/own/evm.ts`)

Implements the V6 `ChainAdapter` interface with raw JSON-RPC and zero new
dependencies. EIP-1193 wallet connect (the engine stores no keys, ever),
gas estimation with EIP-1559 and legacy support quoted as decimal strings
before anything is submitted. ERC-721-style metadata is built from the
manifest; the token URI points at the manifest content hash while the full
manifest stays off-chain where copying is free. Two honest anchor modes:
contract mint (hand-rolled Keccak-256 and ABI encoding, validated against
published vectors; tokenId parsed from Transfer logs, never invented) and
calldata anchoring (a 0-value transaction to self carrying the mint id, for
use with no contract). `verifyAnchor` re-reads the chain and returns false
on mismatch instead of throwing. Kept out of `src/own/index.ts`: the core
surface stays chain-free and the adapter loads only when the user opts in.

### Platform-easy anchoring flow (`src/own/flow.ts`, workshop panel)

A UI-agnostic state machine (`idle` to `connecting` to `estimating` to
`awaiting-confirm` to `submitting` to `confirming` to `done`/`failed`) that
cannot advance past cost confirmation without an explicit user confirm:
the user always sees the price before paying it. The workshop demo gains
an opt-in "anchor on chain" panel (chain picker, wallet connect, cost
display, receipt view) that lazy-loads the adapter through a dynamic
import only when opened. Nothing is signed or spent silently, ever.

### Verification

175/175 TypeScript tests green (32 new: 20 EVM adapter, 12 flow),
55/55 Python tests green, `tsc` clean, zero new runtime dependencies.
Adapter tests run against a mock JSON-RPC transport: no real chain, no
real gas, $0. Honestly remaining: a real on-chain anchor (needs the user's
own wallet and their own gas), real headset test, real DLSS frame capture.

## [0.6.0] - V6 (2026-10-12)

Ownership, fully off-chain, at $0. V5 made building real; V6 makes owning
real. The arc: V1 proved the math, V4 proved the game, V5 proved the
building, V6 proves the ownership. See it, play it, build it, own it.

### Provenance graph (`src/own/provenance.ts`)

Every entity traces to its author and the operations that created it. Pure
functions over the V5 op log: entity to author to creation ops to
modification history, content-hashed, idempotent under replay and shuffle.
The world remembers whose hands shaped it.

### Signed minting, off-chain (`src/own/mint.ts`, `ed25519.ts`, `sha512.ts`)

A mint is a signed manifest: author, author key, creation ops, content hash,
license terms, timestamp. Ed25519 signatures from a vendored pure-TypeScript
implementation (zero new dependencies, runs identically in browser and
node), verified against RFC 8032 test vectors and cross-checked both ways
against Node's built-in crypto. Portable JSON, verifiable by anyone, no
chain, no gas. `verifyMint` never throws on hostile input.

### Rights the runtime respects (`src/own/rights.ts`)

License terms (`use`, `remix`, `commercial`, `resell`) travel in the
manifest, with presets `LICENSE_OPEN`, `LICENSE_NONCOMMERCIAL`,
`LICENSE_PERSONAL`. `RightsGate` enforces them at the spawn/remix/resell
seams: a license that is not enforced is a badge.

### Public registry (`src/own/registry.ts`, `registry/registry.json`)

Append-only signed list of minted works, hosted free in the repo. Entries
sorted by mint id for deterministic bytes; duplicate mint ids rejected;
the registry signature covers the whole list.

### Chain adapter interface (`src/own/chain.ts`, designed, NOT built)

Types only: `ChainAdapter` (`connect`, `estimateCost`, `anchor`,
`verifyAnchor`) plus `AnchorReceipt`. The engine never depends on a chain;
V7 implements one adapter per chain, the user picks, the user pays their
own gas, the platform stays $0.

### Verification

- `npx tsc` clean, `npm test` 143/143 green (48 new V6 tests: 9
  provenance, 6 SHA-512, 16 Ed25519, 17 mint/rights/registry).
- Zero new runtime dependencies. No node builtins in the runtime modules.
- Not in V6: anything on-chain, wallet code, a marketplace.

## [0.5.0] - V5 (2026-10-11)

Build inside the play session. V4 proved a player can become a dev; V5 makes
every session a dev session. Not an editor, an instrument: you do not
construct the world, you play it.

### In-session build tools (`src/build/`)

The instrument worn on the hands, invoking only the V4 capability API:

- **Field brush**: bend the local wind. Seeded, bounded, deterministic local
  offsets layered over the global field, multi-directional with varying
  force. Pure function of (seed, params); cosine falloff, hard zero at the
  radius edge.
- **Rhythm tuning**: blend the live global tempo with overlapping local
  regions (convex combination, always bounded).
- **Entity seeding**: `rock-cluster`, `light-well`, `ember-vent`. Plant a
  seed and the math grows the entity. Never places an asset; there are none.
- **Live behavior scripting**: compile and attach behavior scripts to living
  entities in-session. Fresh `node:vm` realm on the host (empty global, no
  process/require/fetch/timers, `Math.random` throws per the Cause-and-Effect
  law, Math/JSON frozen, 500ms compile timeout), Proxy membrane sealing
  capability facades. Malicious scripts contained, engine keeps running.
- **Fluent Instrument API**: `brush.at(x,z).with({...})`,
  `seed(kind).at(x,y,z).plant(seed)`, `behavior.on(id).attach(src)`.
  Every action emits one BuildOp on the shared op schema.

### Distributed state graph (`src/state/`)

Operation-based deterministic replication. No central authority.

- Hash-chained op log (`prev` = FNV-1a of the previous op); `GENESIS_PREV`
  starts every actor chain.
- The total order **(t, actor, seq)** - Lamport time, actor id, per-actor
  sequence - IS the conflict resolution. Two ops on the same target both
  apply; the later in the order wins on every node, every time.
- Idempotent apply, snapshot/restore, `stateHash` convergence proofs.
- Session-membership rule: foreign-seed ops rejected, one seed one ocean.

### Session proof (`games/workshop/`)

A live build session on the public surface only: one terrain zone, sky dome,
320 ember particles sampling the wind (global field + brush offsets from the
op log, the honest causal chain). Six deterministic phases, byte-identical
screenshots across runs: pristine world, the brush bends the wind, a seed
becomes stone, the rhythm quickens, the stone learns to breathe, two
builders one ocean (two StateNodes, shuffled delivery, identical stateHash).
Zero console errors.

95/95 TypeScript tests, 55/55 Python tests, zero new runtime dependencies.

## [0.4.0] - V4 step 3 in progress (2026-10-10)

FIRST LIGHT: one real game, built as an external developer would build it
- game code lives in `games/first-light/` and touches ONLY the public API
(`src/script`, `src/world`, engine public surface). Every gap the game
needed became a documented API fix in `src/`, not a workaround. The V4
proof: the platform holds.

### The game

First-person walker across the three sample zones, linked by portals.
Visible goal: gather wind-blown embers, carry them to the dark gate.
Hidden goal: **attunement** - a hidden 0–100 score rewarding embodied
prediction (A: velocity aligned with the local wind; B: standing where an
ember current will carry an ember within seconds; C: holding still as a
gust front passes). Felt, never explained: no UI, no numbers, no hints.
The gate brightens per ember delivered but OPENS only at attunement
level 6 (resonance, not collection). A plain-sight portal in mote-hollow
- crossable only by moving with a gust - leads to the foundry: six
in-world levers (TypeScript=scene, C++/WASM=genesis, Python=biome,
C#=tempo, Swift=light, Kotlin=presence), each writing its domain live
through top-tier grants while the composed world re-derives downstream.
The 7th lever is the player's own body stirring the field, legible in
the foundry's wake rings.

`games/first-light/`: `main.ts` (host), `world-view.ts` (dressing),
`zones.ts` (3 sample zones + foundry), `shared.ts`, 8 scripts
(player/embers/motes/attunement/gate/secret/foundry/levers), own
tsconfig + vite build. `test/first-light.test.ts`: 16 tests -
attunement scoring up/down, level emissions, gate open condition, ember
delivery brightening, secret-portal adoption + crossing, lever→domain
wiring + grant denial, portal auto-adoption, probe, onEvent tap.
Verified in headless Chromium (SwiftShader): boot, movement, gate
resonance, secret-portal crossing, lever adjust (C# tempo 2.0→2.75),
zero console errors; screenshots in `games/first-light/dist-shots/`.

### API fixes (in `src/`, all additive)

- `world.spawn` accepts procedural **`body` descriptors**
  (`SpawnBody`: sphere/box/cone/torus/octahedron/prism + material:
  baseColor/effects/unlit). New `src/script/bodies.ts` (engine-side
  builder - one geometry/material path for every backend),
  `sanitizeBody()` in the sandbox (dims clamped, effects allow-listed,
  `generatedBy` forced to the script name for provenance), `spawn` in both
  backends extended (`SceneEntityBackend` attaches a `Mesh`,
  `MemoryEntityBackend` records bodies for tests). Rationale: scripts
  could place invisible transforms only; a game needs visible things, and
  procedural descriptors keep the zero-asset law (no meshes smuggled in).
- **Script-portal auto-adoption**: `ComposedWorld.adoptScriptPortals()`
  scans runtime entities tagged `portal` carrying links and stitches them
  into the loader's portal set (nearest zone), running in `update()` when
  the roster changes. Closes the step-2 gap entry.
- **`caps.probe.ground(x, z)`**: host-registered terrain sampler, new
  `probe` capability (added to `ALL_CAPABILITIES`). Scripts keep the
  player/embers/motes/gate planted on procedural ground without reading
  engine internals.
- **`RuntimeOptions.onEvent`**: host tap on script-originated events
  (HUD/progression feed); host→script traffic is not re-tapped.
- **`EntityHandle.id` now populated** by `makeHandle` (the interface
  promised it; the runtime never set it).
- `renderer.ts` **`sphereInFrustum` fix**: meshes whose bounding-sphere
  center sat behind the camera were culled even when the camera was
  *inside* the sphere - the normal case for a walker on a 120-unit
  terrain, which rendered as missing ground. Now: center-behind-camera
  culls only when the camera is strictly outside the sphere.
- `GlobalField.setPlayerState` **no longer bumps the field revision**:
  player state is a live sample-time input to the wind field, not a
  derivation parameter. Bumping it invalidated every zone's derivations
  each frame (and leaked the player's momentary position into the
  anchor-mean probes). The 7th lever still works - the wake is evaluated
  per sample.

### Fixed
- Gate/portal torus rings now stand vertical (quarter-X rotation); the
  gate revolves slowly about world Y.
- Motes part around the walker (a mote inside the near plane smeared
  across the frame).
- The sun is aimed from the front-top so camera-facing slopes read in
  diffuse instead of ambient + a specular streak.

## [0.4.0] - V4 step 2 in progress (2026-10-10)

World composition: independently authored zones stitch into one coherent
world over a single shared seeded wind field. Local generation, global
coherence - the architectural law made mechanical.

### Added
- `src/world/` - zone descriptors, portals, the composed world loader, and
  the shared wind field:
  - `types.ts`: `ZoneDescriptor` (seed + generator params + bounds + wind
    weights + portal list) as PLAIN JSON - an independent developer authors
    a zone without touching engine internals. `parseZoneDescriptor`
    validates strictly and REJECTS any `wind.seed`: per-zone wind derives
    from the global field, never from an independent per-zone seed (the law,
    enforced at the door). The six live domain parameter sets
    (`scene/genesis/biome/tempo/light/presence`, one lever per language).
  - `wind.ts`: the global seeded procedural vector field -
    `W(p,t) = gain * Σ_k env_k(p) * gust_k(p,t) * dir_k(p,t)`, four layers,
    each with its own wavelength (14/22/34/52 units), temporal frequency,
    flow axis, amplitude, phase, and fbm force envelope, all drawn from
    mulberry32 mixed with the global seed. Multi-directional at every point,
    force varying across subsections, time-varying, bit-deterministic. The
    player's embodied state (position/speed/rhythm) stirs the field locally
    - the 7th lever - deterministically.
  - `field.ts`: `GlobalField` owns one `WindField` plus the six live domain
    params. `setDomain()` validates, merges, bumps `revision`, and notifies
    listeners: the foundry endgame's mechanical foundation. Wind's global
    gains ride the `genesis` lever (deep generation owns the weather).
  - `zones.ts`: `Zone` binds a descriptor to the shared field. Local wind =
    `global(p_world, t) * gustScale + anchorMean * biasWeight`, where
    `anchorMean` is the global field averaged over a probe ring at the zone
    anchor - the zone's prevailing wind read off the ocean, never invented.
    Terrain/sky derive from the zone seed XOR the live genesis seed, so the
    levers reshape them deterministically.
  - `portals.ts` / `loader.ts`: portals as first-class entities
    (transform + tag + engine-side `PortalLink`); `ComposedWorld` validates
    and stitches descriptor arrays, spawns portal entities, and drives
    handoff - the traveler keeps its entity id/name/tag, lands at the
    target zone's spawn, world-state persists, `portal:exit`/`portal:enter`
    fire, and a cooldown prevents bounce-back. Dangling links never
    teleport. Seam continuity is structural: every zone samples the same
    `GlobalField`, so `seamSample()` is bit-identical across zones.
  - `samples.ts`: three sample zones (ember-reach, mote-hollow,
    shimmer-flats) with distinct local character over one ocean, chained by
    portals.
- Terrain is the water: `src/geo/terrain.ts` gained an optional `shimmer`
  hook - a directional ripple baked into heights plus a normal lean along
  the local wind - and `Zone.buildTerrain()`/`windShimmer()` drive it from
  the field, so the wind's structure reads on the land itself.
- Script runtime extensions (minimal, additive - no redesign):
  - `Caps.field`: `wind(position, time)` read-only sample (`field.read`
    grant), `params()` live parameter copy, `set(domain, patch)` foundry
    write (matching `field.write.<domain>` grant).
  - `world.spawn` accepts `portal: { targetZone, targetSpawn, radius?,
    label? }` - scripts spawn/link first-class portals through their
    `world` capability.
  - Host-side `ScriptRuntime` methods for the loader: `spawnHost`,
    `hostEntities`, `hostGetTransform`/`hostSetTransform`, `portalLink`;
    `RuntimeOptions.field` lets hosts share one `GlobalField` between
    scripts and zones (default: built from the runtime seed).
- `test/world.test.ts`: 15 tests - determinism (independent stacks, same
  seed: identical snapshots, field samples, terrain), seam coherence,
  local-wind derivation law, portal transition (identity/state/events/
  cooldown/dangling links), wind multi-directionality + time variance +
  player wake, six-domain re-derivation (revision bumps, downstream effects,
  determinism), terrain wind texture, descriptor validation, script
  integration (grant-gated read/write, script-spawned portals).

### Fixed
- `sphere()` in `src/geo/parametric.ts` had inverted triangle winding
  (faces pointed inward while normals pointed outward): demo orbs and
  `rock()` rendered inside-out under culling, and `skyDome()`'s documented
  winding reversal double-inverted, rendering zero sky fragments from
  inside. One-line winding correction in `sphere()`; verified numerically
  (face·stored-normal avg +0.99 for sphere, +0.995 for skyDome). Found while
  verifying: `torus()` has the opposite inconsistency (outward winding,
  inward normals - correct culling, inverted lighting); left untouched for
  the rendering-closeouts lane.

### API gaps found (for step 3, First Light)
- (carried from step 1) spawn can't attach geometry/materials - CLOSED in
  step 3 via procedural `body` descriptors; behaviors are per-script not
  per-entity - unchanged (scripts coordinate via events/state);
  no physics/renderer queries - PARTLY closed via `caps.probe.ground`
  (terrain sampling); audio one-way - unchanged; no deterministic
  scheduler - unchanged.
- (new) Portal entities spawned by scripts are not auto-adopted into the
  loader's stitched set - CLOSED in step 3 via
  `ComposedWorld.adoptScriptPortals()`.

## [0.4.0] - V4 step 1 (2026-10-10)

### Rendering closeouts (stretch, parallel lane)
- `python/xrgen/geometry.py`: geometry-reconstruction prototype
  (stdlib-only, the other half of inverse rendering). `unproject_points()`
  turns depth/normal G-buffers into world points; `fit_base_plane()`
  finds the dominant plane (smallest perpendicular RMSE over the three
  axis trials); `fit_displacement()` fits the canonical fbm-hhash detail
  function to the residuals by exact least squares, reusing
  `inverse._dnoise`, so the already-mirrored runtime detail evaluator
  needs no new mirror. `reconstruct_geometry()` emits an `xr-geom/1`
  JSON bundle. Quality gate: displacement R² >= 0.70, coverage >= 0.50,
  and median |cos| >= 0.95 between fitted-analytic and measured normals;
  bad fits are flagged, never silently shipped. 15 synthetic CPU tests
  in `python/test/test_geometry.py`, all green.
- `Renderer.captureGBuffer()` now EXECUTED on real WebGL2 (headless
  Chromium 152, SwiftShader): `EXT_color_buffer_float` present, shaders
  compiled, 3x RGBA32F targets rendered and read back. Analytic quad
  probe: coverage exactly as predicted, depth err 7.8e-7, shading err
  1.4e-6, normals exact, UV err 2.4e-5; unlit materials write shading
  exactly 1.0. Details in INVERSE.md.
- Real DLSS frame capture: no `nvidia-smi`, no RTX hardware on this
  machine. Not attempted, not faked; remains UNVERIFIED by design.
- Found by the G-buffer execution (verified, fix pending in `src/geo`):
  `sphere()` has inverted triangle winding, so with `CULL_FACE` enabled
  spheres render inside-out (measured nearest depth 5.555 vs 4.63
  analytic; harness-side reversal measures 4.637). Affects demo orbs and
  `rock()`; `skyDome()`'s winding reversal double-inverts, so the sky
  dome renders zero fragments from inside -- the demo sky gradient and
  stars are currently invisible. One-line winding fix pending.

Sandboxed scripting runtime: the engine becomes a platform. Game logic is
written by strangers against ONE frozen capability object - no WebGL, no
DOM, no engine internals.

### Added
- `src/script/` - the sandboxed execution runtime:
  - `api.ts`: the capability API. `Caps` is the single object a script ever
    receives: seeded `rng` (mulberry32, mixed per script so script
    determinism matches engine determinism), read-only `time`, `world`
    (spawn/find/query/destroy + a procedural world-state store), `events`
    (global + per-entity bus; host injects input), `audio` (one-way note
    sink in the shared score schema), `log`. All JSONValue across the
    boundary, copied both ways. Graduated `CapabilityName` grants
    (`world.spawn`, `world.query`, `world.state`, `events`, `audio`, …) so
    authorship can be tiered later; the endgame foundry top tier decomposes
    into six per-domain write grants (`field.write.scene/genesis/biome/
    tempo/light/presence`, one per engine language). A `field` namespace is
    reserved for step 2's read-only environmental ("wind") field query.
  - `runtime.ts`: `ScriptRuntime` loads defs, builds each a frozen Caps,
    drives them from the main loop, and drains composed audio. Entity
    handles are sealed closures (no forgeable identity - entity ids live in
    an engine-side WeakMap, never on the handle). `MemoryEntityBackend` for
    tests, `SceneEntityBackend` for live scenes. Threat model, stated
    honestly: V4 guarantees capability-closure, not malicious-actor
    containment; full realm isolation is future work.
  - `refScripts.ts`: the C# `ScriptProvider` behaviors ported as reference
    scripts - `floatScript` (bob+spin, behavioral port of `FloatScript`) and
    `arpScript`/`hatsScript` (bit-exact ports of `ScoreComposer`: own
    SplitMix64 via BigInt, C# banker's rounding on the time grid).
- `test/script.test.ts`: 17 tests - functional (spawn/react/determinism/
  events/state/audio sink/unload), C# parity (composed events vs the
  committed `gen/csharp-score.json`: exact on t/dur/kind/gain, ±0.005 on
  freq across the Math.Pow boundary), graduated grants, and adversarial
  sandbox-boundary tests (frozen graph, no internals reachable, forged
  handles, snapshot isolation, input validation).
- Demo: 19th pipeline overlay row - `script runtime (sandbox)` - and the
  `float` reference script driving a visible ember in the live scene.

### API gaps found (for step 3, First Light)
- Scripts cannot attach geometry/materials - `spawn` creates transform-only
  entities; visible bodies are host-side. A game needs `world.spawn` with a
  procedural-geometry/material descriptor, or a mesh-authoring capability.
- No per-entity behavior attachment: behaviors are per-script (one
  update fn), not per-entity. A game wants `handle.onUpdate(fn)` or
  behavior components.
- No physics/renderer queries through caps (raycasts, colliders, picking) -
  input is host-injected events only.
- Audio is one-way: scripts cannot read playback position or loop phase.
- No timers/async through caps (deliberate for determinism, but a game will
  want a deterministic scheduler).

## [0.3.0] - V3 (2026-10-10)

Inverse rendering: distill super-resolved frames into procedural math.
Two-sided design: the foundry runs once, offline; the runtime keeps zero
dependencies on NVIDIA, Google Colab, DLSS, or any ML framework.

### Added
- `python/xrgen/inverse.py`: foundry module (stdlib-only). `splat_to_uv()`
  reprojects screen pixels into texture space (nearest-depth wins);
  `strip_lighting()` recovers albedo as observed / shading in linear space;
  `fit_material()` / `fit_height_style()` distill recovered detail into the
  engine's own procedural params by least squares. `make_bundle()` emits a
  plain JSON bundle, the only thing that crosses to the runtime.
- Distillation quality gate: R² (variance explained). Bad fits are recorded
  as failed, never silently shipped.
- `src/render/gbuffer.ts` + `Renderer.captureGBuffer()`: foundry-only
  UV/depth/normal/shading capture, flag-gated, out of the hot path.
- New `distill` material effect in the shader builder.
- `src/bridge/distill.ts`: bundle validation, `applyDistillationBundle()`,
  and a float64 TypeScript reference with a bit-exact Python mirror check.
- `INVERSE.md`: the two-sided design, the zero-dependency invariant, and
  both execution paths (own GPU is the official foundry; free Colab is the
  fallback).
- `docs/colab/v3-distillation.ipynb`: Colab fallback notebook.
- README: V3 section stating the execution paths in plain words.

### Design notes
- Detail function uses a polynomial hash, not sin-hash: `Math.sin` differs
  by 1 ulp between CPython and V8, which would break the bit-exact mirror.
- The fitter takes source detail params as input (known: the engine
  rendered the frame). Seed discovery by random search was tested and
  fails; foreign inputs use a canonical seed and the R² score reports the
  mismatch honestly.
- Base color / bias confound is documented: reconstruction is exact,
  parameter identity is not promised.

### Verification
- Python: 40/40 pass (26 new inverse-rendering tests, all synthetic/CPU).
  Also green on Colab's free T4 (15 GB VRAM).
- TypeScript: 28/28 pass, including the bit-exact Python↔TS mirror check.
- `tsc` and `vite build` clean. End-to-end foundry on synthetic data:
  R² = 0.908, passed; hard-edge checker correctly flagged as failed fit.

### Not yet verified
- Real DLSS frame capture (needs an RTX setup).
- The G-buffer GL code path (no WebGL on the build machine; type-checked
  only).
- Neural inverse rendering remains optional future work, not the core path.

## [0.2.0] - V2 (2026-10-10)

Engine depth: physics core, richer procedural generation.

### Added
- `src/physics/particles.ts`: seeded particle system (semi-implicit Euler,
  gravity, drag, terrain-heightfield collision with bounce + friction).
- Renderer: dynamic geometry path (`Geometry.dynamic` + version counter) so
  per-frame systems like particles can update GPU buffers.
- `src/geo/sky.ts`: procedural sky dome (gradient + hashed stars, no textures).
- New `sky` material effect in the shader builder.
- `src/geo/rocks.ts`: noise-displaced rocks, seeded scatter on the terrain.
- Demo: ember risers from the gate, falling motes that bounce on the terrain,
  sky dome, rock field. Pipeline overlay labels the new systems.

## [0.1.0] - V1 (2026-10-10)

First public release. Live demo: https://frozen-in-flames.github.io/polyglot-procedural-engine/

### What shipped
- TypeScript host: scene graph, procedural materials, WebGL2 renderer, WebXR
  sessions (VR/AR), inline desktop fallback, spatial WebAudio.
- C++ → WASM generation core: seeded simplex noise, FBM, heightfields, 1D
  noise, plus a seeded DSP bass voice (`xr_dsp_voice`).
- Python `xrgen`: ML generation (seeded style-MLP terrain transfer, latent
  sampling, biome weights) and the chords + melody score composer; JSON-lines
  bridge; bit-exact TypeScript mirrors.
- C#: `ScriptProvider` (compiles clean) and the arp + hats score composer.
- Swift: `VisionOSProvider` + `VisionAudioDriver` (interface-conformant).
- Kotlin: `AndroidXRProvider` + `AndroidXrAudioDriver` (interface-conformant).
- "First Light" demo with a pipeline overlay labeling which language
  generated what. Zero asset files.
- WHY.md: problems solved and technical differentiation.

### Bug fixes
- Demo build used absolute asset paths (`/assets/...`): broke on file:// and
  subpath hosting. Fixed with relative Vite `base: './'`.
- WASM loader used a `HEAD` fetch probe, then a bare `'gen/gen.js'`
  specifier: failed on file:// and resolved against the bundle URL in
  `assets/` instead of the page. Now resolves `gen/gen.js` against
  `document.baseURI` at runtime with no build-time resolution.
- `validateScore` rejected the C# score's camelCase `loopDur`; now accepts
  both `loop_dur` and `loopDur`.
- C++ DSP voice ran phase accumulation in float32, which drifted audibly and
  broke the TS mirror (max diff 0.11). Moved to float64: mirror is bit-exact.
- TypeScript `latent()` consumed the sin half of Box-Muller pairs, diverging
  from Python's cos-only `Rng.normal()`. Fixed to match exactly.
