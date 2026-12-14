# Mod package gameplay proof, Dec 13, 2026

`mod-packages-gameplay-2026-12-13.mp4` records v3.31.0 in the
integrated district. Two declarative sample packages load through
manifest validation, dependency resolution, permission checks, and
deterministic load order: frozen-beacons, then district-banners.

Visible result in the playable 3D world: a spawn beacon ring, west
and east mod banners near spawn, and a recolored gate. HUD reports
load order, spawned entity ids, and recolored entity ids.

Measured capture: 2 mods applied, 3 mod entities spawned, 357 total
entities, 25 active version systems, no rejected actions.

Module tests cover permission denial, script-field rejection,
missing dependencies, dependency cycles, deterministic load order,
sandboxed spawn and recolor actions, and integrated entity presence.

Capture limits: packages are declarative actions only. Arbitrary
script execution, package downloading, signing, and a mod store are
not included. Permission scope is spawn, recolor, and event emission.
