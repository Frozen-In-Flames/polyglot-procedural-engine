#!/usr/bin/env bash
# Golden-path stability surface: the small set that must stay green
# every release. A red golden path blocks release regardless of
# new demo work. Surfaces covered:
#   math core            sdf, solvers, determinism
#   fixed timestep       gamefeel (loop, character, replay)
#   procedural audio     audio, audio-theory
#   playable template    gambit, tactics, director, contract,
#                        contract-integrated (Integrated World on
#                        polyglot-world/1, file replay, session)
#
# Emits the qualification-checklist metrics as one JSON line:
# pass count, fail count, wall time, and Gambit duel frame time.
set -euo pipefail
cd "$(dirname "$0")/.."
START_MS=$(python3 -c 'import time; print(int(time.time()*1000))')
npm run --silent pretest
OUT=$(node --test \
  dist-test/test/sdf.test.js \
  dist-test/test/solvers.test.js \
  dist-test/test/determinism.test.js \
  dist-test/test/gamefeel.test.js \
  dist-test/test/audio.test.js \
  dist-test/test/audio-theory.test.js \
  dist-test/test/gambit.test.js \
  dist-test/test/tactics.test.js \
  dist-test/test/director.test.js \
  dist-test/test/contract.test.js \
  dist-test/test/contract-integrated.test.js 2>&1) || { echo "$OUT"; exit 1; }
echo "$OUT" | tail -20
END_MS=$(python3 -c 'import time; print(int(time.time()*1000))')
PASS=$(echo "$OUT" | grep -E 'pass [0-9]+' | tail -1 | grep -oE '[0-9]+' | tail -1)
FAIL=$(echo "$OUT" | grep -E 'fail [0-9]+' | tail -1 | grep -oE '[0-9]+' | tail -1)
FRAME=$(node scripts/gambit-frame-time.mjs)
FRAME="$FRAME" PASS="${PASS:-0}" FAIL="${FAIL:-0}" WALL=$((END_MS-START_MS)) python3 -c "
import json, os
print('GOLDEN_METRICS ' + json.dumps({
  'pass': int(os.environ['PASS']), 'fail': int(os.environ['FAIL']),
  'wallMs': int(os.environ['WALL']),
  'gambitDuelFrame': json.loads(os.environ['FRAME']),
}))"
