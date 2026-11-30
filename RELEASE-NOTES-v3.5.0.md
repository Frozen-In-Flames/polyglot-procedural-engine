# Frozen In Flames - Polyglot Procedural Engine v3.5.0

## Spatial Web Desktop: panels as raymarched geometry

**What is new.** A new demo scene, live at the demo URL below:
a desktop arrangement of five window-like panels standing in a
shallow arc at reading distance, rendered by the engine's SDF
raymarcher. The panels are not DOM elements and not textures.
Each one is a rounded-box SDF primitive in the scene tree, lit
and shaded like any other geometry in the engine, over a ground
plane and a generated star field.

Each panel shows live procedural content the engine generates:

1. **Console** - a scrolling readout of real engine state:
   seed, tick, frame cost, ray count, the state digest, and the
   recent event log, typeset in a procedural 3x5 microfont
   defined as data in code.
2. **Files** - a folder tree generated from the seed, drawn as
   nested geometry: one thin box per tree entry standing proud
   of the panel face. A displayed tree, not a file system.
3. **Paint** - a surface the pointer paints into. Strokes are
   held as data and read back as the surface's emission, so
   painting changes what the surface emits.
4. **Text** - lines generated from the scene's own data (the
   seed, the panel roster, the stroke count), typeset in the
   same microfont. A reading surface; it edits nothing.
5. **Motion** - a procedural motion field, two orbiting glow
   blobs over a seeded noise drift, a pure function of the
   tick. Playback of generated motion only.

Window management is scene state, not screen illusion. Picking
is a march against the panel SDFs. Focus moves a panel toward
the viewer along its facing direction and brightens it. Drag
moves its center in its own plane, clamped to the desktop
bounds. Collapse shrinks it to its header band in place.
Closing removes it from the field entirely; a dock row in the
page's HUD reopens it.

Under the scene, two new SDF operators and one marcher option:

- `roundBox`, the classical rounded-box distance (a true
  distance, Lipschitz 1), with CPU evaluation and GLSL codegen.
- `rotateY`, rotation about the Y axis as an isometry:
  distances and the child's Lipschitz bound pass through.
- `marchRay` gains a `normals: false` opt for hosts whose
  surfaces carry closed-form normals, as every surface in this
  scene does (the plane's axis, the rounded box's own
  gradient). Default behavior is unchanged.

The whole arrangement is a function of a seed plus a sparse
event sheet (`ppe-desktop-sheet` v1: focus, drag, collapse,
open, and paint events), evaluated by a pure fold in the
Director discipline of v3.4.0. The demo records every
interaction onto the sheet; save it, load it, and replay it,
and the desktop performs the same performance again, digest
for digest. Validation is total and coercion-free in the
parser and in the evaluator alike: a corrupted sheet fails
instead of performing garbage.

**Why it was added.** Every shipped demo proves one claim
about procedural worlds; none had yet proved the raymarcher
can host an interface. If panels are real geometry, they pick,
focus, drag, occlude, and shade like anything else in the
world, and what they display can be the engine's own live
output. This release is that proof, built to the engine's
standard: the math first, the claims no larger than the
mechanism.

**Scope, stated plainly.** This is a procedural demo scene,
not an operating system: no kernel, no processes, no real
file system, and nothing in the build claims one. The text
panel is not a text editor and the motion panel is not a
video editor. No Three.js, no Tailwind, no CDN assets of any
kind: the zero-asset invariant governs every part of the
build. Layout state is seed-defined only; a saved sheet is
the persistence story. The scene is true 3D and the engine
supports WebXR, but this page ships as a browser page, and no
headset run has verified an XR session of it.

**Verification.** A new suite, `test/desktop.test.ts` (17
tests), grades the two operators against independent
references (the rounded box at 400 sampled points; rotation
by distance invariance), layout and digest determinism,
picking through panel centers, the tree rows as counted SDF
geometry, microfont coverage and unambiguity, paint emission
locality, motion determinism, and sheet replay equality.
Negative controls pin the machinery to the claims: a ray
between panels selects none; a closed panel leaves the
field; a corrupted sheet (unknown panel, non-finite offset,
negative tick, out-of-range paint point) is rejected by the
parser and by the evaluator. Totals: TypeScript 694 to 711
tests, all passing; the project build is clean. The
production demo build was exercised headlessly through the
page's own code paths: the scene builds from the seed, frames
shade per pixel with all five panels rendering their live
content, each panel picks through its center, focus and drag
apply as events, a paint stroke lands as emission, and the
digest moves exactly as the sheet requires. The files served
from the live demo URL were then confirmed byte-identical to
that verified production build.

**Demo.** https://frozen-in-flames.github.io/polyglot-procedural-engine/desktop.html

Developed by Aries Drake Hilton.
