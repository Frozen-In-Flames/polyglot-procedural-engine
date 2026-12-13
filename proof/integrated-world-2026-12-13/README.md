# Integrated world gameplay proof, Dec 13, 2026

`integrated-world-gameplay-2026-12-13.mp4` records the v3.22.0 integrated
demo running in headless Chromium. Input was real CDP keyboard, mouse-drag,
and button events: WASD movement, camera orbit, sound on, raise danger,
deuteranopia palette, calm city, typical palette, and two interactions.

Measured state is in `measured.json`, extracted from the live page state
during capture. Player position moved from `[0, 0, 34]` to
`[5.55, 0, 75.39]`. At danger `0.95`, all six NPC choices were `flee` and
adaptive music state was `combat` at 104 BPM. Interaction destroyed one
voxel cell and reduced sentinel HP to 52. The world contained 345 3D
entities and 16 active version systems, v3.6.0 through v3.21.0.

Capture limits: 86 distinct frames over 65.8 seconds in headless Chromium
with SwiftShader software GL, encoded at 6 fps for a 14.33 second video.
This proves the integrated scene and state transitions run. It does not
measure device GPU or headset timing.
