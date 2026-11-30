# Frozen In Flames - Polyglot Procedural Engine v3.5.1

## Spatial Web Desktop: responsive framing

**What was wrong.** v3.5.0 framed the Spatial Web Desktop
with one fixed camera rig, and the demo rendered at a fixed
16:9 resolution stretched to the window. A real-browser
click-through at 1919x998 found the five-panel arc wider
than the viewport: the far-left console panel was cut off
by the left edge and largely hidden behind the top-left
info card, and the far-right motion panel was cut off by
the right edge and partly hidden behind the state card.
Measured against the engine's own projection, the outer
panels reached 1.13 times the frame half-width at the
render aspect. At a portrait phone aspect (390x844) the
same rig put them at 4.4 times the frame width. Everything
else in the scene worked; the framing did not.

**What changed.** The framing is now a function of the
viewport, in two parts, both inside the engine's existing
discipline (pure evaluation, seed determinism, zero assets,
SDF raymarching only):

1. **The arrangement is a viewport class.** The layout now
   takes an arrangement: `arc`, the original shallow arc,
   for aspects at or above 1.05; and `stack`, five panels
   in a vertical column facing the viewer, below it. The
   boundary is a measurement, not a preference: fitted to
   a portrait frame, an arc panel's projected height falls
   with the aspect and crosses the legibility floor of
   0.14 of the frame height before phone aspects (0.11 at
   390x844), while the stack holds 0.32 at every narrow
   aspect and fills a tall frame the arc leaves mostly
   empty. The arrangement is part of the evaluated state:
   the scene sheet goes to version 2 to carry it, the
   state digest keys on it, and the same seed under the
   same viewport class reproduces the same desktop, digest
   for digest. Version 1 sheets still parse and evaluate,
   as the arc they always implied. The arc layout itself
   is byte-identical to v3.5.0.

2. **The camera is a pure fit, never state.** A new
   function, `desktopCameraForAspect`, stands the camera
   on the arrangement's view axis at the smallest distance
   at which every panel corner (the base arrangement, and
   each panel focused in turn: the largest a panel gets
   without a drag) projects inside a frame rectangle, and
   centers the projected bounds in that rectangle with a
   lens shift. The rectangle belongs to the host: the demo
   measures the region its own DOM overlays leave free
   (the two cards from above, the dock and the hint from
   below), so the panels are framed clear of the HUD cards
   as well as inside the window. The demo also renders at
   the window's own aspect instead of stretching a fixed
   16:9 render, refits when cards open or close, and when
   a resize crosses the class boundary it re-evaluates the
   recorded performance under the new arrangement: same
   seed, same events, new class. On narrow windows the
   page loads with its HUD cards closed so the stack gets
   the frame; the Menu button brings them back, and the
   camera refits around them. The marcher's reach for this
   scene rises from 10 to 24 world units, so the march
   still sees the whole arrangement from the farthest
   fitted camera.

**Why.** The desktop's claim is that panels are real
geometry and behave like it: they pick, focus, drag,
occlude, and shade like anything else in the world. A rig
that frames two of the five panels outside the window
breaks that claim at the first thing a visitor does, which
is look at it. Framing is part of the scene's honesty, and
it is now graded like the rest of the scene: the fit is a
pure function with stated inputs, and the suite measures
it at stated aspects against the rig it replaced.

**Verification.** Seven new tests in `test/desktop.test.ts`
grade the arrangement rule and its boundary, the stack
layout (a column facing the viewer, clear of the ground),
the camera fit at seven aspects (1919x998, 16:9, 4:3,
1.05, 1.0, 0.75, 390x844) with every panel's projected
bounds inside the frame in the base and every focused
state, a caller-supplied frame rectangle, fit determinism,
and sheet v2 round-trip, replay equality, and digest
keying. Two negative controls pin the claims to the
machinery: the v3.5.0 fixed camera fails the same frame
check at the same aspects, and the fitted arc at 390x844
falls under the legibility floor that the fitted stack
holds. Totals: 718 tests, all passing; the project build
is clean.

The production demo build was exercised headlessly through
the page's own code paths (no browser was driven; the
overlay extents were budgeted worst-case from the page's
CSS, since the live page measures them from the DOM at
runtime). At 1919x998 with the cards open, every panel
corner lands inside the rectangle those extents leave
free, a marched frame shows all five panels rendering
with their screen bounds clear of every frame edge, each
panel picks through its center, and a sheet v2 performance
replays digest-equal to its live fold. At 390x844 the
stack passes the same checks in the portrait frame. The
files served from the live demo URL were then confirmed
byte-identical to that verified production build.

**Demo.** https://frozen-in-flames.github.io/polyglot-procedural-engine/desktop.html

Developed by Aries Drake Hilton.
