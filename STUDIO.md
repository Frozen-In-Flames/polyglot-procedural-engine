# Polyglot Procedural Studio (v3.15.0)

One editor surface for the engine: viewport, outliner, inspector,
timeline, material graph, renderer capability, paste-code
multiplayer, and genre exports. Demo: `demo/studio.html`.

## What shipped

- **Unified editor UI** (`demo/studio.ts` on `src/editor/`): drag
  entities in the viewport, select from the outliner, edit position,
  scale, and color in the inspector (snapping on), scrub/play the
  timeline, add keyframes, undo/redo, add boxes and orbs live.
- **Material graph editor** (`src/material/graph.ts`): typed nodes
  (const, color, uv, value noise, add, mul, mix, scaleColor,
  fresnel, surface output), cycle and type validation, deterministic
  CPU evaluation, GLSL and WGSL code generation, serialize/parse.
  The demo previews the Ice and Fire graph and recompiles on edit.
- **WebGPU renderer path** (`src/render/webgpu.ts`): capability
  detection with an honest fallback ladder (WebGPU, WebGL2,
  Canvas2D), generated WGSL SDF raymarcher that accepts material
  graph WGSL, pipeline descriptors, real device init when the
  browser provides an adapter. No adapter, no claim: headless and
  SwiftShader environments fall back and say so.
- **WebRTC signaling UI** (`src/net/signaling.ts`): paste-code
  host/guest sessions, no signaling server. Codes bundle the
  description plus gathered ICE as base64url. The demo runs the
  exact flow over an in-page loopback pair; two browsers use the
  same class with real RTCPeerConnection.
- **Native Quest APK/OpenXR shell** (`src/quest/apk.ts`): generates
  a complete original Android project (Gradle, manifest with VR
  intent, CMake, C++ OpenXR skeleton, seed project JSON). Building
  the APK needs Android SDK/NDK plus the Khronos OpenXR loader;
  the checklist states each remaining step instead of claiming a
  binary that does not exist yet.
- **Probe GI** (`src/render/probes.ts`): irradiance probe grid,
  six-direction bake, trilinear sampling with normal weighting.
  The Studio viewport tints ground contact from probe samples.
- **Genre exports** (`src/interop/`): A-Frame, Three.js mesh path,
  Babylon, PlayCanvas, Phaser 2D, Godot scene, GDevelop event
  sheet, Bevy ECS manifest, plus Cube2-class voxel editing ops
  (clean-room) with undo. Every target ranked by feasibility with
  its license; visual logic, cluster LOD, and seed share codes
  shipped in v3.14.0 and surface in the Studio status line.

## Honest remaining

- APK binary build and store submission (toolchain and owner
  account steps, checklist in `apkShellChecklist()`).
- Hardware WebGPU frame timing on a real GPU adapter.
- Matchmaking service beyond paste codes.
- AAA content volume.
