# Canonical world contract: polyglot-world/1

Polyglot Procedural Runtime is a deterministic, zero-asset world engine.
The math builds the world, so a world does not travel as asset files. It
travels as this contract: seed + parameter sheet + op log. That triple is
the only portable unit and the asset replacement.

```json
{
  "contract": "polyglot-world/1",
  "seed": 20261219,
  "sheet": { "world": {}, "systems": {}, "accessibility": {}, "audio": {} },
  "ops": [ { "t": 0, "op": "gambit.move", "args": {} } ],
  "session": { "type": "desktop" }
}
```

## Rules

- Same seed, sheet, and op log reproduce the same world state. Determinism
  is tested, not claimed: `test/contract.test.ts` proves save, reload, and
  replay to the identical state hash.
- Session type (`desktop`, `webxr`, `mobile`, `headless`) is recorded but
  never changes world semantics. The contract hash excludes session, so a
  world authored on desktop and replayed in WebXR hashes identically.
- Ops carry non-decreasing integer ticks and JSON-only args. Nothing is
  coerced: a contract that parses replays exactly as written.
- Serialization is canonical JSON (keys sorted at every depth), so equal
  contracts save to identical bytes.
- State hash is FNV-1a 64-bit over canonical JSON: an equality check for
  replay parity across languages and sessions, not a cryptographic digest.
- Exports to other engines are projections of the contract, never the
  source of truth.

## Surfaces on the contract

- **Director takes** (`src/contract/director.ts`): take to contract to take
  is exact; each director event is one `director.<channel>` op, tick rate
  and duration ride in `sheet.systems.director`. Evaluated replay hashes
  identically after save and reload.
- **Gambit Vanguard** (`src/contract/gambit.ts`), the reference playable
  template: ops `gambit.move`, `gambit.ai-move`, `gambit.duel-step`,
  `gambit.resolve-duel`, `gambit.perk`. A recorded match, including a
  capture duel settled by recorded fixed-step inputs, replays from seed
  and op log to the identical state hash.

## Stability surface

Golden path, green every release or the release blocks:
`npm run test:golden` (math core, fixed timestep, procedural audio,
Gambit template, Director takes, contract).

## Not yet proven

- Integrated world on the contract (next template migration).
- Real headset session: WebXR is a session backend against the same seed
  and sheet; frame time, input latency, comfort, and replay parity on a
  physical Quest remain unproven until a hardware session is recorded.
- Native Swift and Kotlin providers stay stubs until the browser path is
  measured.
