#!/usr/bin/env bash
# Golden-path stability surface: the small set that must stay green
# every release. A red golden path blocks release regardless of
# new demo work. Surfaces covered:
#   math core            sdf, solvers, determinism
#   fixed timestep       gamefeel (loop, character, replay)
#   procedural audio     audio, audio-theory
#   playable template    gambit, tactics, director, contract
set -euo pipefail
cd "$(dirname "$0")/.."
npm run --silent pretest
node --test \
  dist-test/test/sdf.test.js \
  dist-test/test/solvers.test.js \
  dist-test/test/determinism.test.js \
  dist-test/test/gamefeel.test.js \
  dist-test/test/audio.test.js \
  dist-test/test/audio-theory.test.js \
  dist-test/test/gambit.test.js \
  dist-test/test/tactics.test.js \
  dist-test/test/director.test.js \
  dist-test/test/contract.test.js
