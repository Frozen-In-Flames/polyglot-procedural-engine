# Unified playthrough — relevance audit 2026-12-30

One journey, every system: `demo/play.html`. Playable stop full-bleed,
minimal top bar (chapter, title, one instruction, Back, Done → Next),
journey list and relevance behind the Journey menu, closed by default.
Progress saves on device (`polyglot-journey/1`), arrow keys work.

## Coverage
- 80 unique versions (79 git tags + changelog-only 3.12.0; 0.4.0 has
  three changelog entries, one version). Every version assigned to
  exactly one primary stop in `src/unified/journey.ts`, enforced by
  `test/unified.test.ts` (also checks every changelog version assigned
  and every stop surface exists).
- 26 stops in 6 chapters: Play, Build, Inverse, Senses, Systems, Archive.
  Every demo surface except this hub and the surfaces index is a stop.
- Relevance per stop: core (math/render/audio/living/import), template
  (integrated, gambit, blocks, guide, studio, director), experimental
  (anim, desktop, blender, deadramp, senses, systems), study
  (completeness, version history), superseded (V10 archive, carried by
  First Light today).
- Tag-only versions with no changelog entry (1.9.x, 3.8.0–3.11.0,
  3.20.0, 3.40.0) are assigned to the stop carrying their result.
- Private by rule: rominverse genome checklist/pages and trademark
  titles stay local, excluded from the public journey.

## Why this shape
Surfaces were a link list; versions were a separate loader; modules
were discoverable only from source. The journey makes relevance the
navigation: each stop says what to do, which versions it carries, and
what it is (core/template/experimental/study/superseded), and Done
moves to the next system in dependency order — play the world, build
in it, inverse-render into it, sense it, then the systems underneath,
then the archive it grew from.

## Audit findings (docs/audit-*.json)
- Versions: 82 entries (73 changelog + 9 tag-only): core 25, template 22,
  experimental 29, superseded 4, duplicate 2.
- Modules: 55 audited, core 19, template 22, experimental 12, orphan 2;
  14 unexported before this pass. Now exported as namespaces from
  src/index.ts (aaa, biosignals, genreBlocks, companies, gambit,
  innovators, quantum, sensors, state, synesthesia, tactics, unified);
  build/own have no index and stay internal by design.
- Surfaces: 28 pages, no broken links, no exact duplicates; 8 orphans
  (v10, blender-inverse, voice, guide, complete, quest, studio, ceiling)
  now linked from surfaces.html and all are journey stops; 9 pages open
  with panels visible, journey hub itself is playable-first closed-menu.
