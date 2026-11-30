# Spatial Web Desktop (v3.5.0)

A desktop arrangement of window-like panels as real geometry in
the SDF raymarcher: five rounded-box panels on a seeded arc at
reading distance, each showing live procedural content, managed
in 3D (pick, focus, drag, collapse, close) as scene state.

It is a demo scene, not an operating system: no kernel, no
processes, no real file system. The name states what ships: a
desktop-style arrangement (desktop), placed and managed in 3D
space (spatial), delivered as a page in a browser (web).

## Composition

`makeDesktopState(seed)` in `src/scene/desktop.ts` assembles,
deterministically:

- **Panels as SDF geometry**: each panel is a `roundBox` node
  (new in v3.5.0, a true distance graded against an independent
  reference) under `translate` and the new `rotateY` operator,
  unioned with a ground plane into the one tree the raymarcher
  marches. The tree is built only of true distances, so its
  Lipschitz bound is exactly 1 and the marcher steps the full
  field value. The same tree compiles to GLSL through
  `sdfToGlsl`; the demo renders it with the CPU reference
  marcher, the Living World demo's discipline.
- **Console panel**: a scrolling readout of real engine state
  (seed, tick, frame cost, ray count, state digest, the event
  log), typeset in a procedural 3x5 microfont defined as data in
  code. The values are the scene's own; nothing is canned.
- **Files panel**: a folder tree generated from the seed (fixed
  shape, seeded names), drawn as nested geometry: one thin box
  per tree entry standing proud of the panel face. A displayed
  tree, not a file system.
- **Paint panel**: pointer strokes are held as data (polylines
  in panel UV space) and read back as the surface's emission:
  painting changes what the surface emits, in a seeded palette
  cycle.
- **Text panel**: lines generated from the scene's own data
  (seed, roster, stroke count), typeset in the same microfont.
  A reading surface; it edits nothing.
- **Motion panel**: a procedural motion field, two orbiting
  glow blobs over a seeded noise drift, a pure function of
  (u, v, tick). Playback of generated motion only.
- **Environment**: a ground plane and a star field generated
  from the seed (direction cells hashed with the canonical
  hash, twinkling by tick), the backdrop re-derived in the
  engine's math.

## Window management in 3D

Picking is a march against the panel SDFs: a ray through a
panel's center selects that panel, a ray between panels
selects none (both graded). Focus moves the panel toward the
viewer along its facing direction and brightens it. Drag moves
its center in its own plane, clamped to the desktop bounds.
Collapse shrinks it to its header band in place (top edge
fixed). Closing removes it from the field entirely; the dock
(a DOM HUD row, the existing demos' control pattern) reopens
it.

## Determinism: the sheet

The arrangement is a function of a seed plus a sparse event
sheet (`ppe-desktop-sheet` v1: focus, drag, collapse, open,
paint events with ticks), evaluated by the pure fold
`evaluateDesktopSheet`, in the Director discipline of v3.4.0.
Validation is total and coercion-free in the parser and in the
evaluator alike: unknown panels, unknown event types,
non-finite offsets, negative ticks, duplicate step events and
out-of-range paint points are rejected, never absorbed. The
demo records every interaction onto the sheet, and its replay
performs the sheet from a fresh desktop; the end digest is
printed next to the live one. In the suite, pure evaluation
and live folding agree digest for digest, and a corrupted
sheet fails in both the parser and the evaluator.

Shading note: the marcher is not asked for normals on this
scene (`marchRay` gained a `normals: false` opt in v3.5.0).
Every surface here carries a closed-form normal (the plane's
axis; the rounded box's own gradient, which is also how the
files rows shade), so the demo shades analytically and saves
the six difference evaluations per hit.

## Honest limits

- Panel titles and body text render in-scene through the
  microfont (the procedural glyph path the build set out to
  prove); the dock and control panels are DOM HUD, as in every
  shipped demo.
- Layout state is seed-defined only: no localStorage
  persistence. A saved sheet is the persistence story, and it
  is described as what it is.
- The scene is true 3D and the engine supports WebXR, but this
  page ships as a browser page, like Living World did; no
  headset run has verified an XR session of this scene.
- Render cost is the CPU march's: the demo adapts its
  resolution and prints the live frame cost in the state panel
  and on the console panel itself.
