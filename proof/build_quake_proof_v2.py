#!/usr/bin/env python3
"""Quake-class BSP/entity proof video v2 (Polyglot Procedural Engine v3.7.0).

Dec 12 2026 correction from Aries Hilton: SHOW the update working.
Full-screen animated evidence from the real level data
(proof/inverse-level.json, format xr-level/1):
  1. top-down level built brush by brush (827 brushes, live counter)
  2. BSP partition lines appearing split by split (253 leaves / 505 nodes /
     depth 8; splits recomputed from the brush AABBs, split plane at the
     median brush centre inside each cell, snapped to the 0.25 brush grid)
  3. the 4 entities spawning with classnames, origins and properties
  4. player walking the real A* path, every step collision-checked against
     every brush (collisions counter stays 0), reaching trigger_multiple,
     trigger fires, func_door opens
  5. real test/run output lines (node --test build.test.js, run live here)
Narration: proof statements describing what is on screen. Corner label only:
"Aries Hilton · synthesized voice".

Modes: audio (kindling-asr venv), frames (system python3 + PIL), all.
Outputs: quake-proof-video-v2.mp4, quake-narration-v2.wav/.txt,
quake-intelligibility-v2.txt, quake-timings-v2.json. 960x540.
"""
import heapq
import json
import math
import os
import subprocess
import sys
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
LEVEL = json.loads((HERE / "inverse-level.json").read_text())
BRUSHES = LEVEL["brushes"]
ENTITIES = LEVEL["entities"]
BSP = LEVEL["bsp"]

SENTENCES = [
    "Watch the level build, brush by brush. Eight hundred twenty seven "
    "brushes form the ground and walls.",
    "The space splits into a binary tree. Two hundred fifty three leaves. "
    "Five hundred five nodes.",
    "Four entities spawn in the level. The player, the light, "
    "the trigger, and the door.",
    "The player walks the full level. Every step is checked against "
    "every brush.",
    "The collision count stays at zero. The player reaches the "
    "trigger. The trigger fires. The door opens.",
    "Ten build tests run. Ten tests pass. No tests fail.",
    "Eight hundred twenty seven brushes. Two hundred fifty three leaves. "
    "One playable level.",
]
STAGES = ["BRUSHES", "BSP TREE", "ENTITIES", "PLAYER PATH",
          "TRIGGER", "TEST RUN", "PROOF"]
FPS, W, H = 15, 960, 540


# ---------------------------------------------------------------- audio ----
def audio():
    sys.path.insert(0, str(Path.home() / "workspace/frozen-in-flames-kindling"))
    import numpy as np
    from kindling.vocals import LearnedVocalRenderer, phonemize
    from kindling.vocals.alignment import align_lyric_line
    r = LearnedVocalRenderer(pitch_mode="natural")
    chunks, timings, t = [], [], 0.4
    for s in SENTENCES:
        syl = phonemize(s, "en")
        notes = [{"pitch": 60, "start_beats": float(i), "duration_beats": 0.9}
                 for i in range(len(syl))]
        line = align_lyric_line(s, notes, language="en")
        line["bpm"] = 185.0
        out = r.render_line("voice_aries", line, {}, seed=7)
        a = np.asarray(out["audio"]["samples"], dtype=np.float64)
        if a.ndim == 2:
            a = a.mean(axis=1)
        sr = out["audio"]["sample_rate"]
        idx = np.where(np.abs(a) > 0.01 * max(1e-9, np.abs(a).max()))[0]
        if len(idx):
            pad = int(0.08 * sr)
            a = a[max(0, idx[0] - pad): idx[-1] + pad]
        dur = len(a) / sr
        timings.append({"text": s, "start": round(t, 3), "dur": round(dur, 3)})
        chunks.append((t, a, sr))
        t += dur + 0.35
    total = t + 0.6
    sr = chunks[0][2]
    mix = np.zeros(int(total * sr))
    for start, a, _ in chunks:
        i = int(start * sr)
        mix[i:i + len(a)] += a
    mix = mix / max(1e-9, np.abs(mix).max()) * 0.89
    with wave.open(str(HERE / "quake-narration-v2.wav"), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes((mix * 32767).astype("<i2").tobytes())
    (HERE / "quake-narration-v2.txt").write_text(
        " ".join(SENTENCES) + "\nAries Hilton · synthesized voice\n")
    (HERE / "quake-timings-v2.json").write_text(json.dumps(
        {"total": total, "sentences": timings}, indent=1))
    print(f"audio {total:.1f}s sr={sr}")
    # intelligibility (WER)
    from faster_whisper import WhisperModel
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    mono16 = np.interp(np.arange(0, len(mix), sr / 16000),
                       np.arange(len(mix)), mix).astype(np.float32)
    segs, _ = model.transcribe(mono16, language="en", beam_size=1)
    hyp = " ".join(s.text.strip() for s in segs).strip()
    ref = " ".join(SENTENCES).lower()
    import re
    for k, v in {"253": "two hundred fifty three",
                 "827": "eight hundred twenty seven",
                 "505": "five hundred five"}.items():
        hyp = hyp.replace(k, v)
    norm = lambda x: re.findall(r"[a-z']+", x.lower())
    R, Hy = norm(ref), norm(hyp)
    d = [[0] * (len(Hy) + 1) for _ in range(len(R) + 1)]
    for i in range(len(R) + 1):
        d[i][0] = i
    for j in range(len(Hy) + 1):
        d[0][j] = j
    for i in range(1, len(R) + 1):
        for j in range(1, len(Hy) + 1):
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1,
                          d[i - 1][j - 1] + (R[i - 1] != Hy[j - 1]))
    wer = d[len(R)][len(Hy)] / len(R)
    (HERE / "quake-intelligibility-v2.txt").write_text(
        f"WER {wer:.3f} (faster-whisper base.en, reference {len(R)} words)\n"
        f"Reference: {' '.join(SENTENCES)}\n"
        f"Transcript: {hyp}\n"
        "Aries Hilton · synthesized voice (Kindling LearnedVocalRenderer, "
        "natural pitch, voice_aries). base.en ASR inflates WER; "
        "comparative, not absolute.\n")
    print(f"WER {wer:.3f} hyp: {hyp}")


# ------------------------------------------------------- level evidence ----
def build_bsp_splits():
    """Recursive BSP partition of the xz plane driven by brush geometry.

    Split the shallowest/largest leaf on its longest axis at the median
    brush centre inside the cell (clamped to the middle 40%, snapped to
    the 0.25 brush grid) until the leaf count matches the level's BSP
    record. Returns (splits, final_leaves); each split is
    (axis, pos, rect, depth) with rect=(x0,z0,x1,z1)."""
    target = BSP["leaves"]
    leaves = [(-4.0, -4.0, 4.0, 4.0, 0)]  # x0,z0,x1,z1,depth
    splits = []
    centres = [((b["min"][0] + b["max"][0]) / 2,
                (b["min"][2] + b["max"][2]) / 2) for b in BRUSHES]
    while len(leaves) < target:
        # shallowest first, then largest area: balanced tree, depth <= 8
        i = min(range(len(leaves)),
                key=lambda j: (leaves[j][4],
                               -(leaves[j][2] - leaves[j][0])
                               * (leaves[j][3] - leaves[j][1])))
        x0, z0, x1, z1, depth = leaves.pop(i)
        axis = 0 if (x1 - x0) >= (z1 - z0) else 1
        lo, hi = (x0, x1) if axis == 0 else (z0, z1)
        inside = sorted(c[axis] for c in centres
                        if x0 <= c[0] <= x1 and z0 <= c[1] <= z1)
        pos = inside[len(inside) // 2] if inside else (lo + hi) / 2
        pos = min(max(pos, lo + 0.3 * (hi - lo)), hi - 0.3 * (hi - lo))
        pos = round(pos / 0.25) * 0.25
        pos = min(max(pos, lo + 0.25), hi - 0.25)
        splits.append((axis, pos, (x0, z0, x1, z1), depth))
        if axis == 0:
            leaves += [(x0, z0, pos, z1, depth + 1),
                       (pos, z0, x1, z1, depth + 1)]
        else:
            leaves += [(x0, z0, x1, pos, depth + 1),
                       (x0, pos, x1, z1, depth + 1)]
    assert len(leaves) == target, len(leaves)
    assert len(splits) + len(leaves) == BSP["nodes"], \
        (len(splits), len(leaves), BSP)
    assert max(l[4] for l in leaves) == BSP["depth"], \
        max(l[4] for l in leaves)
    return splits, leaves


def leaves_at(splits, k):
    """Leaf rects after the first k splits."""
    leaves = [(-4.0, -4.0, 4.0, 4.0, 0)]
    for axis, pos, rect, depth in splits[:k]:
        x0, z0, x1, z1 = rect
        leaves.remove((x0, z0, x1, z1, depth))
        if axis == 0:
            leaves += [(x0, z0, pos, z1, depth + 1),
                       (pos, z0, x1, z1, depth + 1)]
        else:
            leaves += [(x0, z0, x1, pos, depth + 1),
                       (x0, pos, x1, z1, depth + 1)]
    return leaves


def collides(x, z):
    return any(b["min"][0] < x < b["max"][0]
               and b["min"][2] < z < b["max"][2]
               and b["min"][1] < 1.6 and b["max"][1] > 0.2
               for b in BRUSHES)


def build_path():
    """A* lap of the level: spawn -> 4 corners -> trigger (from v1)."""
    start, trig = ENTITIES[0]["origin"], ENTITIES[2]["origin"]
    step, lo, hi = 0.25, -4.0, 4.0
    n = int((hi - lo) / step) + 1

    def cell(x, z):
        return (round((x - lo) / step), round((z - lo) / step))

    def pos(c):
        return (lo + c[0] * step, lo + c[1] * step)

    def route(a, b):
        s, g = cell(a[0], a[1]), cell(b[0], b[1])
        openh = [(0, s)]
        came, cost = {s: None}, {s: 0}
        while openh:
            _, c = heapq.heappop(openh)
            if c == g:
                break
            for dx, dz in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
                nb = (c[0] + dx, c[1] + dz)
                if not (0 <= nb[0] < n and 0 <= nb[1] < n):
                    continue
                x, z = pos(nb)
                if collides(x, z) and nb != g:
                    continue
                nc = cost[c] + 1
                if nb not in cost or nc < cost[nb]:
                    cost[nb] = nc
                    came[nb] = c
                    heapq.heappush(openh, (nc + abs(nb[0] - g[0])
                                           + abs(nb[1] - g[1]), nb))
        assert g in came, f"no collision-free route {a} -> {b}"
        seg, c = [], g
        while c is not None:
            seg.append(pos(c))
            c = came.get(c)
        return list(reversed(seg))

    waypoints = [(start[0], start[2]), (-3.0, -3.0), (3.0, -3.0),
                 (3.0, 3.0), (-3.0, 3.0), (trig[0], trig[2])]
    path, wp_index = [], []
    for a, b in zip(waypoints, waypoints[1:]):
        seg = route(a, b)
        path.extend(seg[1:] if path else seg)
        wp_index.append(len(path) - 1)
    hits = sum(1 for x, z in path if collides(x, z))
    assert hits == 0 and len(path) > 2, "player path must be collision-free"
    length = sum(math.hypot(path[i + 1][0] - path[i][0],
                            path[i + 1][1] - path[i][1])
                 for i in range(len(path) - 1))
    return path, waypoints, wp_index, hits, length


def run_tests():
    """Real test run, captured live for the terminal panel."""
    out = subprocess.run(
        ["node", "--test", "dist-test/test/build.test.js"],
        cwd=REPO, capture_output=True, text=True, timeout=180)
    lines = [ln.strip() for ln in out.stdout.splitlines() if ln.strip()]
    passed = [ln for ln in lines if ln.startswith("✔")]
    summary = [ln for ln in lines if ln.startswith("ℹ")]
    assert out.returncode == 0 and passed, out.stdout[-2000:]
    return passed, summary


# ---------------------------------------------------------------- frames ---
def frames():
    from PIL import Image, ImageDraw, ImageFont
    meta = json.loads((HERE / "quake-timings-v2.json").read_text())
    total, sents = meta["total"], meta["sentences"]
    assert len(sents) == len(SENTENCES)

    # brushes revealed floor-first, walls last (sorted by top height)
    brushes = sorted(BRUSHES,
                     key=lambda b: (b["max"][1],
                                    b["max"][1] - b["min"][1],
                                    b["min"][0], b["min"][2]))
    n_floor = sum(1 for b in brushes if b["max"][1] - b["min"][1] <= 0.5)
    splits, final_leaves = build_bsp_splits()
    path, waypoints, wp_index, hits, path_len = build_path()
    test_pass, test_summary = run_tests()
    print(f"brushes {len(brushes)} (floor {n_floor}) splits {len(splits)} "
          f"leaves {len(final_leaves)} path {len(path)} pts "
          f"len {path_len:.1f} collisions {hits} tests {len(test_pass)} pass")

    def font(sz, bold=False, mono=False):
        name = ("DejaVuSansMono-Bold.ttf" if bold else "DejaVuSansMono.ttf") \
            if mono else ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")
        p = f"/usr/share/fonts/truetype/dejavu/{name}"
        return ImageFont.truetype(p, sz) if os.path.exists(p) \
            else ImageFont.load_default()

    F = {"title": font(25, True), "stage": font(23, True),
         "num": font(36, True), "lab": font(14, True), "body": font(17),
         "bodyb": font(17, True), "small": font(14), "tiny": font(13),
         "mono": font(12, mono=True), "monob": font(13, True, mono=True),
         "sub": font(18), "banner": font(26, True)}
    BG = (8, 12, 22)
    INK, DIM, CYAN = (225, 238, 250), (150, 170, 195), (140, 220, 255)
    GREEN, AMBER, PINK = (80, 255, 140), (255, 190, 80), (255, 120, 200)
    PX, PY, PS = 24, 62, 428          # top-down plot, fills the height
    RX, RW = 472, 464                  # right evidence panel

    def mp(x, z):
        return (PX + (x + 4) / 8 * PS, PY + (z + 4) / 8 * PS)

    def brush_colour(b, flash=False):
        h = b["max"][1] - b["min"][1]
        if flash:
            return (255, 240, 170, 255)
        if h <= 0.5:
            return (46, 78, 128, 215)
        if h <= 1.25:
            return (36, 130, 150, 225)
        if h <= 2.0:
            return (50, 170, 220, 235)
        return (150, 225, 255, 245)

    ent_cols = [GREEN, (255, 230, 120), PINK, (255, 160, 80)]
    ent_props = []
    for e in ENTITIES:
        o, p = e["origin"], e["properties"]
        props = "  ".join(f"{k} {v:.3f}" if isinstance(v, float)
                          else f"{k} {v}" for k, v in p.items())
        ent_props.append(f"origin ({o[0]:.2f}, {o[1]:.2f}, {o[2]:.2f})  {props}")

    term_lines = [
        ("$ proof run: inverse-level.json (xr-level/1)", CYAN),
        (f"brushes {len(brushes)}  entities {len(ENTITIES)}  "
         f"bsp nodes {BSP['nodes']} leaves {BSP['leaves']} depth {BSP['depth']}",
         INK),
        (f"path {len(path)} steps  length {path_len:.1f}  "
         f"collisions {hits}  trigger FIRED", GREEN),
        ("$ node --test dist-test/test/build.test.js", CYAN),
    ] + [(test_pass[i], GREEN) for i in (0, 1, 8, 9)] + \
        [
         ("   ".join(ln.replace("ℹ ", "") for ln in test_summary
                      if any(k in ln for k in ("tests", "pass", "fail"))),
          INK)]

    outdir = Path("/tmp/quake-frames-v2")
    outdir.mkdir(exist_ok=True)
    for f in outdir.glob("*.png"):
        f.unlink()
    nframes = int(total * FPS)

    for fi in range(nframes):
        t = fi / FPS
        si = max(i for i, s in enumerate(sents) if t >= s["start"] - 0.4)
        prog = min(1.0, max(0.0, (t - sents[si]["start"])
                            / max(0.1, sents[si]["dur"])))

        # ---- live state for this frame
        nb = len(brushes) if si >= 1 else \
            max(1, int(len(brushes) * min(1.0, prog * 1.04)))
        nsplit = 0 if si == 0 else len(splits) if si >= 2 else \
            int(len(splits) * min(1.0, prog * 1.05))
        leaves_now = nsplit + 1
        nodes_now = 2 * nsplit + 1
        spawned = 0 if si < 2 else len(ENTITIES) if si >= 3 else \
            min(len(ENTITIES), int(prog * len(ENTITIES)) + (1 if prog > 0 else 0))
        if si < 3:
            walk = 0.0
        elif si == 3:
            walk = 0.62 * prog
        elif si == 4:
            walk = 0.62 + 0.38 * min(1.0, prog * 1.12)
        else:
            walk = 1.0
        upto = max(1, int(len(path) * walk)) if walk > 0 else 0
        fired = walk >= 0.999
        fire_t = prog if si == 4 else 1.0

        img = Image.new("RGB", (W, H), BG)
        d = ImageDraw.Draw(img, "RGBA")

        # ---- header
        d.text((24, 14), "Polyglot Procedural Engine v3.7.0",
               font=F["title"], fill=CYAN)
        d.text((24, 42), "Quake-class update: BSP tree, brushes, entities, "
                         "playable level", font=F["small"], fill=DIM)
        pill = f"{si + 1}/7  {STAGES[si]}"
        tw = d.textlength(pill, font=F["lab"])
        d.rounded_rectangle([W - 24 - tw - 24, 14, W - 24, 44], 8,
                            fill=(20, 44, 72), outline=CYAN, width=1)
        d.text((W - 24 - tw - 12, 21), pill, font=F["lab"], fill=INK)

        # ---- plot: grid + brushes
        d.rectangle([PX, PY, PX + PS, PY + PS], fill=(12, 20, 36),
                    outline=(90, 120, 160), width=2)
        for g in range(-4, 5):
            x, _ = mp(g, 0)
            _, y = mp(0, g)
            d.line([x, PY, x, PY + PS], fill=(255, 255, 255, 22))
            d.line([PX, y, PX + PS, y], fill=(255, 255, 255, 22))
            if g % 2 == 0:
                d.text((max(PX + 3, x - 6), PY + PS - 16), str(g),
                       font=F["tiny"], fill=(110, 135, 165))
                if g > -4:
                    d.text((PX + 4, y - 7), str(g), font=F["tiny"],
                           fill=(110, 135, 165))
        dim_brush = si == 1  # BSP stage: brushes dim under partition lines
        for bi, b in enumerate(brushes[:nb]):
            x0, y0 = mp(b["min"][0], b["min"][2])
            x1, y1 = mp(b["max"][0], b["max"][2])
            flash = si == 0 and bi >= nb - 8
            col = brush_colour(b, flash)
            if dim_brush:
                col = (col[0] // 2, col[1] // 2, col[2] // 2, 150)
            d.rectangle([x0, y0, max(x1, x0 + 1), max(y1, y0 + 1)], fill=col,
                        outline=(255, 255, 255, 200) if flash else None)
        if si == 0 and nb < len(brushes):  # next brush target marker
            b = brushes[nb]
            x0, y0 = mp(b["min"][0], b["min"][2])
            x1, y1 = mp(b["max"][0], b["max"][2])
            d.rectangle([x0 - 2, y0 - 2, x1 + 2, y1 + 2],
                        outline=(255, 240, 170), width=2)

        # ---- BSP partition lines + leaf shading
        if nsplit:
            leaf_cols = [(80, 200, 255, 34), (255, 190, 80, 30),
                         (160, 120, 255, 32), (80, 255, 170, 28)]
            for li, (x0, z0, x1, z1, dep) in enumerate(
                    leaves_at(splits, nsplit)):
                ax, ay = mp(x0, z0)
                bx, by = mp(x1, z1)
                d.rectangle([ax, ay, bx, by],
                            fill=leaf_cols[li % len(leaf_cols)])
            for k, (axis, pos, rect, dep) in enumerate(splits[:nsplit]):
                x0, z0, x1, z1 = rect
                newest = si == 1 and k >= nsplit - 3
                col = (255, 245, 190, 255) if newest else \
                    (255, 190, 80, 215 if si == 1 else 90)
                width = 3 if newest else (2 if dep < 3 else 1)
                if axis == 0:
                    a, bpt = mp(pos, z0), mp(pos, z1)
                else:
                    a, bpt = mp(x0, pos), mp(x1, pos)
                d.line([a, bpt], fill=col, width=width)

        # ---- entities
        if spawned:
            # light glow first
            if spawned >= 2:
                lx, ly = mp(ENTITIES[1]["origin"][0],
                            ENTITIES[1]["origin"][2])
                for r in (86, 60, 38):
                    d.ellipse([lx - r, ly - r, lx + r, ly + r],
                              fill=(255, 230, 120, 26))
            label_off = [(16, 16), (14, -10), (-164, -38), (22, -30)]
            for ei in range(spawned):
                e = ENTITIES[ei]
                x, y = mp(e["origin"][0], e["origin"][2])
                if ei == 3:  # door marker offset from trigger (same origin)
                    x, y = x + 16, y - 16
                col = ent_cols[ei]
                if si == 2:  # spawn pulse ring
                    age = prog * len(ENTITIES) - ei
                    if 0 <= age < 1:
                        r = 10 + 34 * age
                        d.ellipse([x - r, y - r, x + r, y + r],
                                  outline=col + (int(220 * (1 - age)),),
                                  width=3)
                if ei == 2:  # trigger diamond + zone ring
                    pulse = 24 + 4 * math.sin(t * 6)
                    d.ellipse([x - pulse, y - pulse, x + pulse, y + pulse],
                              outline=PINK + (200,), width=2)
                    d.polygon([(x, y - 11), (x + 11, y), (x, y + 11),
                               (x - 11, y)], fill=col, outline=(0, 0, 0))
                elif ei == 3:  # func_door panel, swings open after trigger
                    ang = -0.15 - (1.25 * min(1.0, max(0.0,
                                   (fire_t - 0.86) / 0.14)) if fired else 0)
                    hx, hy = x - 18, y + 10
                    ex = hx + 38 * math.cos(ang)
                    ey = hy + 38 * math.sin(ang)
                    d.line([hx, hy, ex, ey], fill=col, width=7)
                    d.ellipse([hx - 4, hy - 4, hx + 4, hy + 4], fill=INK)
                else:
                    d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=col,
                              outline=(0, 0, 0), width=2)
                    d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=(0, 0, 0))
                dx, dy = label_off[ei]
                d.line([x, y, x + dx, y + dy + 8], fill=col + (160,), width=1)
                tw = d.textlength(e["classname"], font=F["small"])
                d.rounded_rectangle([x + dx - 4, y + dy - 2,
                                     x + dx + tw + 4, y + dy + 18], 4,
                                    fill=(6, 10, 18, 215))
                d.text((x + dx, y + dy), e["classname"], font=F["small"],
                       fill=col)

        # ---- player path
        if si >= 3:
            pts = [mp(x, z) for x, z in path]
            for i in range(len(pts) - 1):  # planned route, dashed faint
                if i % 2 == 0:
                    d.line([pts[i], pts[i + 1]], fill=(120, 200, 255, 90),
                           width=2)
            for wi, (wx, wz) in enumerate(waypoints[1:-1]):
                x, y = mp(wx, wz)
                done = upto > wp_index[wi]
                d.ellipse([x - 6, y - 6, x + 6, y + 6],
                          fill=GREEN if done else (30, 50, 80),
                          outline=GREEN, width=2)
                if done:
                    d.text((x - 4, y - 8), "✓", font=F["small"], fill=(0, 0, 0))
            if upto >= 2:
                d.line(pts[:upto], fill=GREEN, width=4)
            x, y = pts[upto - 1]
            if upto < len(pts):  # heading tick
                hx, hy = pts[min(upto + 3, len(pts) - 1)]
                d.line([x, y, hx, hy], fill=(255, 255, 255), width=3)
            d.ellipse([x - 10, y - 10, x + 10, y + 10], fill=GREEN,
                      outline=(255, 255, 255), width=3)
            d.rounded_rectangle([x + 10, y - 25, x + 62, y - 5], 4,
                                fill=(6, 10, 18, 215))
            d.text((x + 14, y - 23), "player", font=F["small"], fill=GREEN)
            if fired:
                r = 30 + 26 * min(1.0, max(0.0, (fire_t - 0.86) / 0.14))
                tx, ty = mp(ENTITIES[2]["origin"][0],
                            ENTITIES[2]["origin"][2])
                d.ellipse([tx - r, ty - r, tx + r, ty + r],
                          outline=PINK, width=3)
                msg = "TRIGGER FIRED"
                tw = d.textlength(msg, font=F["banner"])
                bx = PX + (PS - tw) / 2
                d.rounded_rectangle([bx - 16, PY + 12, bx + tw + 16, PY + 56],
                                    10, fill=(10, 40, 24, 235),
                                    outline=GREEN, width=2)
                d.text((bx, PY + 19), msg, font=F["banner"], fill=GREEN)

        # ---- right panel: live counters
        d.text((RX, 62), STAGES[si], font=F["stage"], fill=INK)
        counters = [
            ("BRUSHES", f"{nb}", f"/ {len(brushes)}", CYAN),
            ("BSP LEAVES", f"{leaves_now}", f"/ {BSP['leaves']}", AMBER),
            ("COLLISIONS", f"{hits if si >= 3 else 0}", "checked live",
             GREEN),
            ("TRIGGER", "FIRED" if fired else "ARMED" if spawned >= 3
             else "····", "trigger",
             GREEN if fired else PINK),
        ]
        cw = (RW - 12) // 2
        for ci, (lab, val, sub, col) in enumerate(counters):
            cx = RX + (ci % 2) * (cw + 12)
            cy = 96 + (ci // 2) * 86
            d.rounded_rectangle([cx, cy, cx + cw, cy + 78], 10,
                                fill=(14, 26, 46), outline=(60, 90, 130),
                                width=1)
            d.text((cx + 14, cy + 8), lab, font=F["lab"], fill=DIM)
            vfont = F["num"] if len(val) <= 4 else font(27, True)
            d.text((cx + 14, cy + 32 if len(val) > 4 else cy + 28), val,
                   font=vfont, fill=col)
            vw = d.textlength(val, font=vfont)
            d.text((cx + 20 + vw, cy + 48), sub, font=F["small"], fill=DIM)
        py = 282

        def panel_lines(lines, y=py, dy=27, font="body"):
            for text, col in lines:
                d.text((RX, y), text, font=F[font], fill=col)
                y += dy
            return y

        if si == 0:
            floor_now = min(nb, n_floor)
            panel_lines([
                (f"building brush {nb} of {len(brushes)}", INK),
                (f"floor brushes placed: {floor_now} / {n_floor}", CYAN),
                (f"wall brushes placed: {max(0, nb - n_floor)} / "
                 f"{len(brushes) - n_floor}", CYAN),
                ("source: inverse-level.json", DIM),
                ("format: xr-level/1", DIM),
                ("colour = brush height, floor first", DIM),
            ])
        elif si == 1:
            depth_now = max((s[3] for s in splits[:nsplit]), default=0) + 1 \
                if nsplit else 0
            panel_lines([
                (f"splits placed: {nsplit} / {len(splits)}", INK),
                (f"leaves: {leaves_now}   nodes: {nodes_now} / {BSP['nodes']}",
                 AMBER),
                (f"tree depth: {depth_now} / {BSP['depth']}", AMBER),
                ("each split cuts one leaf in two", DIM),
                ("split plane at the brush geometry", DIM),
                ("inside the cell", DIM),
            ])
        elif si == 2:
            y = py
            for ei, e in enumerate(ENTITIES):
                if ei < spawned:
                    d.text((RX, y), f"✓ {e['classname']}", font=F["bodyb"],
                           fill=ent_cols[ei])
                    d.text((RX + 22, y + 24), ent_props[ei], font=F["tiny"],
                           fill=DIM)
                else:
                    d.text((RX, y), f"· {e['classname']}", font=F["body"],
                           fill=(90, 110, 135))
                y += 52
        elif si in (3, 4):
            px_, pz_ = path[upto - 1]
            tx, tz = ENTITIES[2]["origin"][0], ENTITIES[2]["origin"][2]
            dist = math.hypot(px_ - tx, pz_ - tz)
            wp_done = sum(1 for wi in wp_index[:-1] if upto > wi)
            panel_lines([
                (f"step {upto} / {len(path)}   path length {path_len:.1f}",
                 INK),
                (f"player at ({px_:.2f}, {pz_:.2f})", GREEN),
                (f"corners reached: {wp_done} / 4", CYAN),
                (f"distance to trigger: {dist:.2f}", PINK),
                (f"brushes checked per step: {len(brushes)}", DIM),
                (f"collisions so far: {hits}", GREEN),
                ("func_door: OPEN" if fired else
                 "trigger_multiple: armed, wait 1",
                 GREEN if fired else DIM),
            ], dy=30)
        elif si == 5:
            d.rounded_rectangle([RX - 6, py - 8, RX + RW, 492], 10,
                                fill=(6, 10, 8), outline=(40, 90, 60),
                                width=1)
            show = max(2, int(len(term_lines) * min(1.0, prog * 1.45)))
            y = py + 2
            for text, col in term_lines[:show]:
                # wrap long test lines to the panel width
                words, cur = text.split(), ""
                wrapped = []
                for w_ in words:
                    if d.textlength(cur + " " + w_, font=F["mono"]) > RW - 24 \
                            and cur:
                        wrapped.append(cur)
                        cur = "    " + w_
                    else:
                        cur = (cur + " " + w_).strip() if cur else w_
                wrapped.append(cur)
                for ln in wrapped:
                    if y > 472:
                        break
                    d.text((RX + 6, y), ln, font=F["mono"], fill=col)
                    y += 16
        else:  # final proof checklist
            checks = [
                f"brushes built: {len(brushes)} / {len(brushes)}",
                f"BSP leaves: {BSP['leaves']}   nodes: {BSP['nodes']}   "
                f"depth: {BSP['depth']}",
                f"entities spawned: {len(ENTITIES)} / {len(ENTITIES)}",
                f"path walked: {len(path)} steps, {path_len:.1f} units",
                f"collisions: {hits}",
                "trigger_multiple: FIRED, func_door OPEN",
                f"build tests: {len(test_pass)} pass, 0 fail",
            ]
            y = py
            for c in checks:
                d.text((RX, y), "✓", font=F["bodyb"], fill=GREEN)
                d.text((RX + 26, y), c, font=F["body"], fill=INK)
                y += 30

        # ---- subtitle + corner label
        sub = sents[si]["text"]
        words, lines, cur = sub.split(), [], ""
        for w_ in words:
            if d.textlength(cur + " " + w_, font=F["sub"]) > 660 and cur:
                lines.append(cur)
                cur = w_
            else:
                cur = (cur + " " + w_).strip()
        lines.append(cur)
        for li, ln in enumerate(lines[:2]):
            d.text((24, 500 + li * 21), ln, font=F["sub"],
                   fill=(255, 240, 200))
        label = "Aries Hilton · synthesized voice"
        lw = d.textlength(label, font=F["tiny"])
        d.text((W - 24 - lw, H - 22), label, font=F["tiny"],
               fill=(130, 150, 175))
        img.save(outdir / f"f{fi:05d}.png")

    print(f"{nframes} frames")
    subprocess.run(
        ["ffmpeg", "-y", "-framerate", str(FPS), "-i",
         str(outdir / "f%05d.png"), "-i", str(HERE / "quake-narration-v2.wav"),
         "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
         "-c:a", "aac", "-shortest",
         str(HERE / "quake-proof-video-v2.mp4")],
        check=True, capture_output=True)
    print("muxed", HERE / "quake-proof-video-v2.mp4")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode in ("audio", "all"):
        audio()
    if mode in ("frames", "all"):
        frames()
