# Polyglot batch plan (owner direction, Dec 13, 2026)

Hardware proofs are bypassed until a large batch of updates is done.
Features first, measured by tests and playable demos; hardware test
(AWS GPU / IWER / headset) runs once after the batch.

Cadence: one measured release per hour. Each release: central
capability implemented, tests exercising the capability, playable
demo where relevant, release notes Completed / Why / Proof / Limits.

## Batch queue (10+ updates)

1. v3.21.0 Behavior trees + utility AI, climate, city districts,
   adaptive music director, accessibility profiles. (this release)
2. v3.22.0 Integrated world: v3.6-v3.21 systems in one playable
   3D district. (shipped)
3. v3.23.0 Procedural character generator: seeded body proportions,
   palette, outfit layers, name/voice assignment hooks. (shipped)
4. v3.24.0 Quest generation from world state: objectives bound to
   city/climate/faction data with solvability validation. (shipped)
5. v3.25.0 Vehicle and mount physics profiles: arcade handling model,
   terrain grip from climate modifiers. (shipped)
6. v3.26.0 Procedural dungeon-to-city link: multi-level world graph
   with portal travel times and fast-travel validation. (shipped)
7. v3.27.0 Dialogue generation: seeded conversation graphs with
   faction, reputation, and climate-aware lines, lip-sync timing. (shipped)
8. v3.28.0 Economy simulation: supply/demand pricing across city
   districts, trade routes, shortage events. (shipped)
9. v3.29.0 Particle and weather rendering data: precipitation,
   fog density fields, wind-blown particles as deterministic buffers. (shipped)
10. v3.30.0 Save-game cloud sync format: delta encoding, conflict
   resolution, checksum chain. (shipped)
11. v3.31.0 Mod package format: manifest, dependency resolution,
    sandboxed script permissions, load order validation. (this release)
12. v3.32.0 Replay and spectator system: input recording, seek,
    ghost comparison, deterministic re-simulation check.
13. Post-batch: hardware test session (AWS G4dn or IWER), simulator
    proof, frame timing on real GPU, recorded.

## Rules

- No hardware proof blocks a feature release in this batch.
- Ship standard holds: capability implemented and proven by tests
  that exercise it; limits stated in release notes.
- Deterministic, seeded, zero asset files, standalone: no new
  third-party dependencies.
