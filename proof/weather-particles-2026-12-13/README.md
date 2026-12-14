# Weather particle gameplay proof, Dec 13, 2026

`weather-particles-gameplay-2026-12-13.mp4` records v3.29.0 in the
integrated district. Precipitation particles, velocities, sizes, fog
density field, and wind are deterministic typed buffers generated
from seed, climate, tick, and player center. The renderer consumes
the buffer positions directly; random demo spawning was removed.

Measured capture climate was clear, so the buffer carried 36 ambient
particles with fog mean 0.018 and checksum 1042086719. Rain, snow,
storm, and fog kinds are covered by module tests through climate
binding and buffer structure.

Capture limits: fog density is data for rendering and gameplay, not
yet a volumetric shader pass. Hardware timing remains post-batch.
