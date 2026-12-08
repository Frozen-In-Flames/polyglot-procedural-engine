#!/usr/bin/env python3
"""Shared score-contract check for the polyglot audio drivers.

Every language's audio driver composes a different layer (voice) of
the score, so event lists differ by design. What the contract
shares, and what this script asserts for one driver's score JSON:

  * loopDur for the default composition (4 bars at 96 bpm) is the
    canonical 10.0 seconds, matching the committed C# score
    document;
  * every event carries exactly the shared schema fields with
    sane ranges: 0 <= t < loopDur, dur > 0, freq > 0,
    kind in the shared kind set, 0 < gain <= 1.

Usage: score_parity_check.py <score.json> [reference-score.json]
The reference defaults to demo/public/gen/csharp-score.json.
Exits nonzero on the first failed assertion.
"""

import json
import sys

KINDS = {"tone", "pad", "bass", "noise", "pluck", "ping", "riser",
         "gust", "granular"}


def main() -> int:
    score_path = sys.argv[1]
    ref_path = (sys.argv[2] if len(sys.argv) > 2
                else "demo/public/gen/csharp-score.json")
    with open(score_path) as fh:
        score = json.load(fh)
    with open(ref_path) as fh:
        ref = json.load(fh)

    assert score["seed"] == ref["seed"], (
        f"seed {score['seed']} != canonical {ref['seed']}")
    assert abs(score["loopDur"] - ref["loopDur"]) < 1e-9, (
        f"loopDur {score['loopDur']} != canonical {ref['loopDur']}")
    events = score["events"]
    assert events, "no events composed"
    for e in events:
        assert set(e) == {"t", "dur", "freq", "kind", "gain"}, e
        assert 0.0 <= e["t"] < score["loopDur"], e
        assert e["dur"] > 0, e
        assert e["freq"] > 0, e
        assert e["kind"] in KINDS, e
        assert 0.0 < e["gain"] <= 1.0, e
    print(f"score contract OK: {len(events)} events, "
          f"loopDur {score['loopDur']}, seed {score['seed']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
