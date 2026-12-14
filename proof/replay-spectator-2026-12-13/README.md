# Replay and spectator gameplay proof, Dec 13, 2026

`replay-spectator-gameplay-2026-12-13.mp4` records v3.32.0 in the
integrated district. Every simulation step records clamped delta
time, movement input, heading input, resulting player position,
player heading, gold, and level. Danger changes, drive-mode toggles,
and interactions record as discrete actions at their tick.

Each frame links into a chained checksum. Replay export is JSON with
format `ppe-replay/1`; parsing verifies the chain and rejects
tampered frames. Seek returns the recorded ghost transform at or
before a tick. The pink ghost ring in the 3D district trails the
player path by 90 ticks by default and follows spectator seek when
set through the demo API.

Measured capture: 432 replay frames, replay checksum 776083482, 358
entities, 26 active version systems. Integrated tests re-simulate
120 frames with danger, drive toggle, and interaction actions in a
fresh world and verify checksum, final position, gold, and level.

Capture limits: replay records player input, discrete actions, and
player progression checks. It does not record full NPC, economy, or
entity state per frame; those systems must remain deterministic from
seed and recorded inputs. Network spectator transport is not included.
