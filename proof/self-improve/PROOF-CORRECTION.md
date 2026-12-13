# Proof correction, Dec 13, 2026

The v3.20.0 self-improvement demo shipped as an energy graph with no
playable scene. That violated the standing proof standard set Dec 12,
2026: proof shows the engine running, playable scene first, charts
only after the scene and only plotting what the scene shows. The
graph-only demo and its screenshot made measured, working code look
unproven.

Correction: demo/self-improve.html now renders the actual generated
world for each generation, playable with WASD, arrow keys, or the
touch pad. The five NPCs walk the measured path in that world.
Stepping a generation regenerates the world from the exact promoted
candidate genome in the certificate. The energy chart is below the
scene and marks the generation on screen. proof/self-improve/demo.png
is a screenshot of the playable scene at generation 12, replacing the
graph screenshot in the repo and on the v3.20.0 release.

Measured on screen, seed 2026, walk-around: initial world energy
19.887 with the path to the goal blocked; generation 12 energy 4.154
with the path reachable.
