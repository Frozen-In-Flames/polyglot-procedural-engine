# Character generator gameplay proof, Dec 13, 2026

`character-generator-gameplay-2026-12-13.mp4` records the v3.23.0
integrated demo in headless Chromium with real keyboard, mouse-drag,
and button input. The generated cast is visible in the HUD and drives
the 3D NPC bodies: Orin Bloom, Remy Glass, Cato Stone, Orin Cinder,
Ezra Marsh, and Jules Field. Each record carries seeded proportions,
palette, hair style, five outfit layers, gait parameters, traits, and
a voice assignment hook. The guide uses `voice_aries`.

Measured state is in `measured.json`. Player position moved from
`[0, 0, 34]` to `[1.37, 0, 43.60]` during capture. The world reported
345 3D entities, 17 active version systems, and `castValid: true`.

Capture limits: 38 frames encoded at 6 fps from headless Chromium with
SwiftShader software GL. This proves generated character data drives
the playable scene. It does not measure device GPU or headset timing.
