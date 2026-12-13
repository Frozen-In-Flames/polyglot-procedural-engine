# v3.21.0 batch systems, 3D gameplay proof (Dec 13, 2026)

Video: `v321-3d-gameplay-2026-12-13.mp4` (960x540, 15.2 s, 91 captured
frames at 6 fps playback, sha256
`8f185233a49e8d4f20c3ad84c23334bf448c4f85d6c092f7b6fe6e8396fd9a03`).

What is on screen, all inside the engine 3D scene (`demo/batch.html`,
engine WebGL2 Renderer, scene-graph meshes, zero asset files):

- Generated city district seed 2026: 20 blocks, 61 box buildings by
  zone color, road slabs with center lines, park trees, landmark rings.
  Road graph validated connected 30/30 intersections.
- Third-person avatar walked with real WASD key events, building
  collision, camera orbited with real mouse drag.
- Six NPCs run behavior trees (danger branch over utility-AI leaf) on
  blackboards and walk the road graph. Choice rings: orange eat, blue
  rest, purple work, green flee. Raising danger switches all six to
  flee; calming returns utility choices.
- Climate clock runs day 100 summer morning into afternoon: sun light
  direction and intensity from the climate sample, weather, traction,
  visibility, and stamina in the HUD match the scene.
- Adaptive music director bars advance explore to combat under danger
  (bar 5 combat 104 bpm in the log), stem gains on screen, chord
  playback enabled by the Sound button.
- Accessibility: deuteranopia palette preview recolors every material
  through color-vision simulation mid-run, then back to typical.
  Subtitle line narrates each change. Reduced-motion toggle and
  on-screen pad included.

Driver: `drive.mjs` (CDP, real key/mouse/button events). State log:
`drive-log.txt` (avatar and NPC positions, choices, climate, music bar
at four checkpoints). Capture ran about 1.7 fps in headless Chromium on
SwiftShader software GL, so 91 frames play at 6 fps, about 3.6x capture
speed. That is the recorder, not a device GPU. The live demo is the
real-time surface.
