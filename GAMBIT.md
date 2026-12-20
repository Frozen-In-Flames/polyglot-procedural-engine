# Gambit Vanguard in Polyglot Procedural Engine (v3.38.2)

Developed by Aries Drake Hilton.

Tactical chess where a capture drops both pieces into a 1v1
first-person arena duel. Win the duel as attacker and the capture
stands; lose and your piece falls. Defender holds the square if the
45 second duel clock expires. The duel winner picks one of three
perks, and the perk stays with that piece for the match. Match ends
when a king falls in a duel.

## How it is built from engine tools

- Board, movement, turns, capture contest, duel simulation, perks,
  and opponent AI: the v3.37.0 tactics engine system
  (`src/tactics/index.ts`, see `TACTICS.md`). Chess is data on top:
  piece patterns, weapon table, perk table, campaign chapters in
  `src/gambit/index.ts`.
- Genre Blocks: the `gambit-vanguard` preset graph (Turn-based
  board, Board opponent AI, Piece weapons, Capture duel, Perk pick
  on win, Chapter campaign, Score HUD) is executed by
  `executeGraph` at startup; the demo status line reports the
  systems in wire order. Drag the same blocks in the blocks demo to
  remix the recipe.
- Fixed-timestep loop: `src/game/loop.ts` drives duel and AI ticks.
- Rendering: zero-asset canvas. Tilted 3D board with polygon picking;
  raycast first-person arena with pillars, enemy billboard,
  projectiles, weapon view model, HUD.
- Music: VariTheory theme, D natural minor at 100 BPM, note data in
  `src/gambit/theme.ts` verified against the source MIDI in the
  standalone game repository, performed live with WebAudio. No audio
  files.

## Content

Weapons: Pawn Pulse Carbine, Bishop Chrono Beam Railgun, Knight Volt
Scattergun, Rook Heavy Fortress Mortar, Queen Twin Plasma Repeater,
King Imperial Gilded Hand-Cannon. Perks: Nanite Plating,
Hyper-Chamber, Hollow-Point Rounds, Kinetic Thrusters, Vampiric
Core, Extended Capacitor. Campaign: Chapter I The Ivory Bastion
(skirmish), Chapter II Crimson Citadel, Chapter III Void
Grandmaster, with enemy HP, fire rate, speed, and AI aggression
scaling per chapter. Pawn promotion to Queen.

## Claims, implications, methods, proofs

Claim: the full game loop runs on engine systems plus data.
Implication: new capture-contest games are data and presentation.
Method: tactics system, blocks runtime, fixed-timestep loop,
procedural rendering and audio.
Proof: `test/gambit.test.ts` exercises setup, scaling, weapons,
capture to duel, perk persistence, timer, king fall, graph runtime.
Demo verified live on GitHub Pages with screenshot proof.

## Honest limits

Single player against the Grandmaster AI in this build. LAN WebRTC
multiplayer from the standalone game is not included here. No
castling or en passant. The duel arena is a raycast arena, not the
standalone game's full 3D scene.

## Controls

Board: click or tap your piece, then a highlighted square. White
pieces are white, Black pieces are black, on the board and in the
duel.

Duel, desktop: WASD or arrows move, drag mouse or Q/E turn, click or
Space fire, R reload.

Duel, touch: two virtual joysticks side by side. Left WALK stick
walks and strafes (analog, push farther to move faster). Right AIM
stick, beside WALK and left of FIRE, turns at an analog rate
(left/right) and pitches the view (up/down). Hold FIRE, tap Reload.
Walk, aim, and fire work at the same time, each tracked by its own
touch. Dragging the arena also turns. The arena scrolls into view
when a duel starts.
