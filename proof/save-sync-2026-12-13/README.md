# Save sync gameplay proof, Dec 13, 2026

`save-sync-gameplay-2026-12-13.mp4` records v3.30.0 in the integrated
district. The integrated world exports a checksummed save snapshot of
player position, heading, stamina, health, gold, level, drive mode,
faction reputation, generated quest index, and objective index. The
HUD reports the live snapshot checksum, delta change count, delta byte
size, and full snapshot byte size against the spawn base save.

Measured capture: base checksum 894999244 across 12 flattened paths.
End state checksum 283931411, 5 delta changes, 336 delta bytes, 379
full bytes, 354 entities, 24 active version systems.

Module tests cover delta round trip, checksum chain verification,
tamper rejection, vector-clock conflict resolution, and integrated
export/import restoring player position.

Capture limits: this release defines and proves the sync format and
integrated export/import path. It does not operate a hosted cloud
service, account system, or network transport. Full world entity state
is not serialized; the saved slice is player progression state.
