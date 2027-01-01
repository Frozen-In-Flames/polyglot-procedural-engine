#!/usr/bin/env bash
set -u; cd "$(dirname "$0")/.."
node scripts/gen-golden.mjs >/dev/null || exit 1
check(){ python3 - "$1" <<'PY'
import json,sys
gold=json.load(open('parity/golden-vectors.json')); got=json.loads(sys.argv[1])
assert len(gold)==len(got), (len(gold),len(got))
for g,a in zip(gold,got):
 assert g[0]==a[0] and all(abs(float(x)-float(y))==0 for x,y in zip(g[1:],a[1:])), (g,a)
print('parity exact:',len(gold),'vectors')
PY
}
echo "python:"; check "$(python3 parity/determinism.py)" || exit 1
echo "cpp:"; g++ -O2 -ffp-contract=off -o /tmp/parity-cpp parity/determinism.cpp && check "$(/tmp/parity-cpp)" || exit 1
for t in dotnet swift kotlinc; do command -v $t >/dev/null && echo "$t present (source in parity/, not auto-run)" || echo "$t UNCOMPILED (toolchain absent)"; done
