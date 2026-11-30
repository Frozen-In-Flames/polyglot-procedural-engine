# Spatial Web Desktop (v3.5.1)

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

## Framing: the arrangement and the camera (v3.5.1)

v3.5.0 framed the scene with one fixed camera rig. A browser
click-through at 1919x998 found the arc wider than the frame:
the outer panels (console, motion) ran off the left and right
edges and under the page's HUD cards. The framing is now a
function of the viewport, in two parts.

**The arrangement is a viewport class.** `desktopLayout`
takes an arrangement: `arc` (the original shallow arc) for
aspects at or above 1.05, and `stack` below it: the five
panels in a vertical column facing the viewer, console on
top, clear of the ground plane. The rule is a measurement,
not a taste: fitted to a portrait frame, an arc panel's
projected height falls with the aspect and crosses the
legibility floor (`DESKTOP_MIN_PANEL_NDC`, 0.14 of the frame
height in NDC units) before phone aspects (0.11 at 390x844),
while the stack holds 0.32 at every narrow aspect and fills
a tall frame the arc would leave mostly empty. The
arrangement is part of the evaluated state: sheet v2 carries
it, the digest keys on it, and the same seed under the same
viewport class reproduces the same desktop. Sheet v1 still
parses and evaluates, as the arc it always implied. In the
demo, crossing the class boundary by resizing re-evaluates
the recorded performance under the new arrangement: same
seed, same events, new class.

**The camera is a pure fit, not state.** The camera never
enters the digest. `desktopCameraForAspect(state, aspect,
rect)` stands the camera on its arrangement's view axis at
the smallest distance at which every panel corner (the base
arrangement, and each panel focused in turn, the largest a
panel gets without a drag) projects inside a frame
rectangle, then centers the projected bounds in that
rectangle with a lens shift. The rectangle is the host's to
give: the demo measures the region its own DOM overlays
leave free (cards from above, dock and hint from below), so
panels are framed clear of the HUD as well as inside the
window. The demo's render resolution follows the window
aspect too; the v3.5.0 levels were fixed 16:9 and stretched,
which is part of why the graded frame and the shown frame
disagreed.

## Honest limits

- Panel titles and body text render in-scene through the
  microfont (the procedural glyph path the build set out to
  prove); the dock and control panels are DOM HUD, as in every
  shipped demo.
- The fit frames the arrangement as built and as focused. A
  drag is the user's own move and can carry a panel partly
  out of frame, as a dragged window leaves a screen edge;
  the drag clamps bound how far.
- On narrow windows the page loads with its HUD cards
  closed, so the stack gets the frame; the cards return from
  the Menu button, and the camera refits to the rectangle
  they leave when they open.
- Layout state is seed-defined only: no localStorage
  persistence. A saved sheet is the persistence story, and it
  is described as what it is.
- The scene is true 3D and the engine supports WebXR, but this
  page ships as a browser page, like Living World did; no
  headset run has verified an XR session of this scene.
- Render cost is the CPU march's: the demo adapts its
  resolution and prints the live frame cost in the state panel
  and on the console panel itself.
