# Blender port + inverse rendering export (v3.6.0)

Code from browser-mobile-3d-scene-editor (same author) ported into PPE so
the engine saves Blender scenes, inverse renderings, and animations.

## What was ported (`src/blender/`)

- `blend.ts` - .blend parser: SDNA blocks, mesh geometry (modern
  CustomData layers and legacy arrays), UVs, armature bones, object
  transforms, camera/light/material inventory. Z-up to Y-up conversion.
- `scene.ts` - scene model: objects, collections, keyframe animation
  (`insertKeyframe`, `sampleTransform`), normals, bounds, euler/quaternion.
- `glb.ts` - GLB import/export, extended in PPE with glTF animation
  channels (translation/rotation/scale) for mesh, camera, and light
  nodes; animation round-trips back into keyframes on import.
- `bpy.ts` - Blender Python reconstruction script: meshes, vertex colors,
  UVs, armatures, Principled materials, cameras, lights, keyframes at
  24 fps, scene frame range, optional `save_as_mainfile` writing a
  `.blend` file when run in Blender.
- `index.ts` - `blendToScene(bytes)`: .blend file to editable PPE Scene.

## Inverse rendering export (`src/blender/inverse.ts`)

From a capture (linear RGB + G-buffers: depth, normals, UV,
shading-without-albedo, as `Renderer.captureGBuffer` produces) recover an
editable scene: geometry proxy mesh from unprojected depth, per-vertex
albedo by lighting strip, point light position by grid search with
intensity/ambient by least squares, camera from capture metadata.
`exportInverseBundle` emits GLB (with animation), Blender reconstruction
script, and scene JSON (`xr-inverse-export/1`) with measured errors.
`animateRecoveredLight` keys the recovered light on an orbit so the
inverse rendering saves as animation too.

Measured on synthetic ground truth (96x72 capture, known displaced plane,
known light at [2, 1.5, 1], intensity 0.9, ambient 0.15): recovered light
[2.0625, 1.5, 1.0625], intensity 0.899, ambient 0.151, image RMSE
7.4e-4, coverage 1.0, reprojection RMSE ~0 px. Proof artifacts in
`proof/` (GLB, reconstruction script, scene JSON, proof video). Demo:
`demo/blender-inverse.html`.

## Innovation: Temporal Inverse Keyframing with Error Certificate

Original PPE design, classical math only (least squares + grid search, no
neural pipeline, no third-party code; license-respecting study only). A
sequence of captures becomes one editable animated scene: geometry and
albedo recovered once, light and camera recovered per frame and written
as keyframes, plus an error certificate (`xr-inverse-certificate/1`)
recording per-frame measured reconstruction error. This removes the
manual re-lighting and re-keyframing pass after an inverse render, which
is the time it saves. Tested with a moving light across three frames:
per-frame light position error under 0.4, max image RMSE under 0.01.

## BSP/entity level prior (v3.7.0)

Classic spatial partitioning and entity logic, clean-room, integrated
with inverse rendering: recovered occupancy points are partitioned by a
BSP tree (empty-space gap splits separate disjoint solids, then median
subdivision), voxel occupancy merges greedily into editable brush boxes,
recovered camera/light become entities (`info_player_start`, `light`,
`trigger_multiple`, `func_door`), and the level exports playable: JSON
(`xr-level/1`), GLB with door/light animation, Blender reconstruction
script. `simulatePlayer` walks a path with collision and trigger checks.
Measured on synthetic ground truth (floor, two walls, platform):
occupancy IoU 0.997, 827 brushes, BSP 253 leaves depth 8, player path
0 collisions, trigger entered. Proof video narrated in Aries Drake
Hilton's synthesized voice (Kindling learned renderer, labeled
synthesized), WER 0.302 with faster-whisper base.en against the script
in `proof/narration.txt`; report in `proof/intelligibility-report.txt`.

## Unified inverse pipeline (v3.8.0)

`unifiedPipeline(input)` in `src/blender/unified.ts` combines both updates
in one pipeline: capture sequence or .blend bytes in; editable
inverse-rendered scene plus playable BSP level out, merged into one
animated scene. Entities are placed from recovered lights (animated lights
also emit `path_corner` chains from their keyframes) and keyframed movers
(`func_door`), alongside `info_player_start` and `trigger_multiple`.
`exportUnifiedBundle` emits GLB with animation, level JSON, Blender
reconstruction script, and `xr-unified-certificate/1` with measured image
RMSE, coverage, BSP stats, brush/entity counts, animation channels, and
playable simulation result. Measured on three synthetic captures with a
moving light: 219 brushes, BSP 127 nodes / 64 leaves / depth 6, 7
entities, 12 animation channels, image RMSE 1.43e-3, coverage 1.0,
0 collisions, trigger entered. Proof video narrated in Aries Drake
Hilton's synthesized voice (Kindling, labeled synthesized), WER 0.413
faster-whisper base.en; report in
`proof/unified-intelligibility-report.txt`. Demo downloads unified GLB,
level JSON, and certificate.

## Honest limits

Lambert + ambient lighting model; no shadows, specular, or occlusion
reasoning. Geometry is the observed surface only; the unseen side is not
invented. Camera comes from capture metadata, validated by reprojection
error, not solved from pixels alone. .blend import does not reconstruct
modifiers, geometry nodes, shader nodes, shape keys, or packed textures.
The reconstruction script is verified as generated text and by GLB
round-trip; running it inside desktop Blender to write the .blend is the
same path the editor verified headless, not re-run in this release.
