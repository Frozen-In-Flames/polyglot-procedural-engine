# Tactics and Genre Blocks runtime (v3.37.0)

Engine feature, separate from any game built on it.

## What was added and why

Genre Blocks (v3.36.0) could drag, wire, validate, and generate code,
but Play did not execute a graph, and the engine had no turn-based
board, capture contest, or arena duel system. Games in that shape had
to be built outside the engine. v3.37.0 closes that gap generically.

- `src/tactics/index.ts`: data-driven board play. Piece kinds are
  data: leaper offsets, slider directions, and stepper rules (forward
  move, double step from home rank, diagonal captures). `Board`
  computes legal moves, alternates turns, and resolves a capture
  contest outcome: attacker win takes the square, attacker loss falls
  and the defender holds. `Duel` simulates a 1v1 projectile arena
  with weapon stats (damage, fire rate, spread, projectile speed and
  count, magazine, reload), stacking perk modifiers (damage, fire
  rate, speed, magazine, reload, vampiric heal on hit), movement, and
  a timer where the defender holds on expiry. `chooseAiMove` is a
  seeded heuristic opponent that captures by piece value and advances
  otherwise. Deterministic with `seededRng`.
- Genre Blocks runtime: `executeGraph` topologically orders nodes by
  wires, rejects cycles, and instantiates each block as a live system
  descriptor with parameters and a merged config. Play in the blocks
  demo now executes the graph and reports the systems in wire order.
- New blocks: Turn-based board, Capture duel, Piece weapons, Perk
  pick on win, Chapter campaign, Board opponent AI (strategy genre).

## Claims, implications, methods, proofs

Claim: a capture-contest board game can be assembled from engine
systems and a Genre Blocks graph that actually runs.
Implication: the game layer becomes data (pieces, weapons, perks,
chapters) instead of a separate codebase.
Method: generic tactics module plus graph runtime, both zero-asset
and deterministic under seed.
Proof: `test/tactics.test.ts` exercises movement patterns, capture
contest outcomes, illegal move and wrong-turn rejection, projectile
elimination, defender-holds timer, perk stacking and vampiric heal,
and seeded AI capture preference. `test/blocks-runtime.test.ts`
exercises the new blocks, runtime wire order, and cycle rejection.

## Honest limits

The duel simulation is a 2D arena model; rendering, input devices,
and networking belong to the game layer. No castling, en passant, or
promotion rules are built in; stepper promotion is game data policy.
Multiplayer transport is not part of this system.
