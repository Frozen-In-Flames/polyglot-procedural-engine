# Guided order of operations (v3.10.0)

What is new and why: most unfinished games die from order, not talent.
People polish before anything works, or face an engine learning curve
before making anything. PPE now sorts features by relevancy per
template and shows one next step at a time, in plain language, zero
game-dev experience assumed.

Path: pick a template (walk-around, jumping, story, sandbox), make a
world, optionally recover a scene by inverse rendering, add a
character, give voices (Kindling default, upload your own), set the
goal or write dialogue, record a playthrough proving it can be
finished, polish last, finalize and export the game bundle with proof.

Rules enforced by the state machine: prerequisites cannot be skipped,
optional steps can, relevance ranking picks the next step, export is
locked until finalized. Demo: guide.html, progress saved locally.

Guided/advanced toggle: advanced mode gives full control and free
feature use in any order; toggling back resumes the guided path with
all state preserved.

## Quality infrastructure (v3.11.0)
The relevance-ordered path is the on-ramp; measured quality gates are
the ceiling. Indie tier requires a completed recorded playthrough and
green tests. Production adds frame budget, accessibility, and save
round-trip evidence. The AAA tier adds localization readiness, opt-in
telemetry, platform certification review, and content volume against
the production plan. Export carries the quality report, and the claim
is exactly what the evidence supports: gates satisfied, or the named
gaps. Infrastructure makes high quality reachable and verifiable; it
does not fabricate the claim.
