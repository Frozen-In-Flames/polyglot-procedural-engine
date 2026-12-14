# Economy simulation gameplay proof, Dec 13, 2026

`economy-simulation-gameplay-2026-12-13.mp4` records v3.28.0 in the
integrated district. Five district markets price food, parts,
medicine, energy, and materials from supply, demand, stock scarcity,
season, and weather. Trade routes use world-graph travel time and
execute only when arbitrage covers travel cost. Shortage events feed
the world event log and HUD.

Measured capture: price index moved to 1.24 during play, total stock
2084 at spawn, 354 entities, 22 active version systems.

Capture limits: market model is deterministic simulation, not a
calibrated real economy. Player shop UI is not in this release;
trade API is tested at module level.
