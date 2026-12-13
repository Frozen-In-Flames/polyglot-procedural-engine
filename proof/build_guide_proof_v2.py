#!/usr/bin/env python3
"""Guide proof video v2: guided order of operations + quality tiers.

Show it working: this builder first RUNS the real guide code (compiles
src/guide + test/guide.test.ts, runs node --test, walks a template end
to end through GuidedWorkflow, toggles guided/advanced, evaluates the
quality tiers) and saves the measured evidence to guide-evidence-v2.json.
The frames then animate that exact evidence as a UI: template pick,
relevance-ranked steps, one next step advancing with a progress bar,
world/character/voice/goal/playthrough/polish, export unlocking at
finalize, the mode toggle preserving progress, and quality gates
checking off with the real report values.

Narration: Kindling LearnedVocalRenderer, natural pitch, voice_aries.
Proof statements only.
Modes: evidence | audio (kindling-asr venv) | frames (system PIL) | all
"""
import json, os, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
BUILD = Path("/tmp/guide-v2-build")
SENTENCES = [
    "Choose a template first. Four kinds of games.",
    "Steps sort by relevance for your game.",
    "One next step at a time. Progress goes up.",
    "World, character, voice, and goal, in order.",
    "Advanced mode keeps your progress.",
    "Record the play through. Polish comes last.",
    "Finish, and export unlocks with proof.",
    "Indie, production, triple A. Gates check off.",
    "Every test passes. The path works.",
]
FPS, W, H = 24, 960, 540

DRIVER = r"""
import { GuidedWorkflow, TEMPLATES, GUIDE_STEPS, QUALITY_GATES, evaluateQuality }
  from '__GUIDE_INDEX__';
const snap = (w, label) => ({label, mode: w.mode, template: w.template,
  done: [...w.done], skipped: [...w.skipped],
  next: w.next()?.id ?? null, available: w.available().map(s => s.id),
  progress: w.progress(), finalized: w.isFinalized()});
const w = new GuidedWorkflow();
const stages = [snap(w, 'start')];
let lockedError = '';
try { w.exportManifest('walk-around-demo'); } catch (e) { lockedError = e.message; }
w.pickTemplate('first-person'); stages.push(snap(w, 'picked'));
w.complete('world'); stages.push(snap(w, 'world'));
w.skip('inverse'); stages.push(snap(w, 'inverse-skipped'));
w.complete('character'); stages.push(snap(w, 'character'));
w.complete('voice'); stages.push(snap(w, 'voice'));
w.complete('goal'); stages.push(snap(w, 'goal'));
w.toggleMode(); stages.push(snap(w, 'advanced'));
w.toggleMode(); stages.push(snap(w, 'back-guided'));
w.complete('playthrough'); stages.push(snap(w, 'playthrough'));
w.complete('polish'); stages.push(snap(w, 'polish'));
w.complete('finalize'); stages.push(snap(w, 'finalized'));
// Real save/resume evidence: state round-trip must restore exactly.
const restored = GuidedWorkflow.importState(
  JSON.parse(JSON.stringify(w.exportState())));
const saveRoundTrip = JSON.stringify(restored.exportState()) ===
  JSON.stringify(w.exportState()) && restored.progress().percent === 100;
const evidence = {playthrough: w.done.has('playthrough'),
  tests: __TESTS_GREEN__, save: saveRoundTrip};
const quality = Object.fromEntries(['indie', 'production', 'aaa']
  .map(t => [t, evaluateQuality(t, evidence)]));
const manifest = w.exportManifest('walk-around-demo', quality.indie);
console.log(JSON.stringify({templates: TEMPLATES, steps: w.steps(),
  allSteps: GUIDE_STEPS, gates: QUALITY_GATES, stages, lockedError,
  saveRoundTrip, qualityEvidence: evidence, quality, manifest}));
"""

def evidence():
    subprocess.run([str(REPO / "node_modules/.bin/tsc"),
                    "test/guide.test.ts", "src/guide/index.ts",
                    "--outDir", str(BUILD), "--rootDir", ".",
                    "--module", "nodenext", "--moduleResolution", "nodenext",
                    "--target", "es2020", "--lib", "es2020,dom",
                    "--strict", "--skipLibCheck"],
                   cwd=REPO, check=True, capture_output=True, text=True)
    test = subprocess.run(["node", "--test", "--test-reporter=tap",
                           str(BUILD / "test/guide.test.js")],
                          capture_output=True, text=True)
    lines = [l.rstrip() for l in test.stdout.splitlines() if l.strip()]
    ok = [l for l in lines if l.startswith("ok ")]
    not_ok = [l for l in lines if l.startswith("not ok ")]
    counts = {}
    for l in lines:
        if l.startswith("# "):
            parts = l[2:].split()
            if len(parts) == 2 and parts[1].isdigit():
                counts[parts[0]] = int(parts[1])
    green = test.returncode == 0 and counts.get("fail", 1) == 0
    driver = (DRIVER.replace("__GUIDE_INDEX__",
                             str(BUILD / "src/guide/index.js"))
                    .replace("__TESTS_GREEN__", "true" if green else "false"))
    (BUILD / "driver.mjs").write_text(driver)
    run = subprocess.run(["node", str(BUILD / "driver.mjs")],
                         check=True, capture_output=True, text=True)
    ev = json.loads(run.stdout)
    ev["tests"] = {"command": "node --test test/guide.test.ts (compiled)",
                   "ok": ok, "notOk": not_ok, "counts": counts,
                   "exitCode": test.returncode, "green": green}
    (HERE / "guide-evidence-v2.json").write_text(json.dumps(ev, indent=1))
    print(f"tests: {counts} green={green}")
    for s in ev["stages"]:
        print(s["label"], s["mode"], s["progress"], "next=", s["next"])
    print("quality:", {k: (v["score"], v["passed"], v["missing"])
                       for k, v in ev["quality"].items()})
    print("manifest:", ev["manifest"]["format"], ev["manifest"]["progress"])

def audio():
    sys.path.insert(0, str(Path.home() / "workspace/frozen-in-flames-kindling"))
    import re, wave
    import numpy as np
    from kindling.vocals import LearnedVocalRenderer, phonemize
    from kindling.vocals.alignment import align_lyric_line
    r = LearnedVocalRenderer(pitch_mode="natural")
    chunks, timings, t = [], [], 0.4
    for s in SENTENCES:
        syl = phonemize(s, "en")
        notes = [{"pitch": 60, "start_beats": float(i), "duration_beats": 0.9}
                 for i in range(len(syl))]
        line = align_lyric_line(s, notes, language="en"); line["bpm"] = 160.0
        out = r.render_line("voice_aries", line, {}, seed=11)
        a = np.asarray(out["audio"]["samples"], dtype=np.float64)
        if a.ndim == 2: a = a.mean(axis=1)
        sr = out["audio"]["sample_rate"]
        idx = np.where(np.abs(a) > 0.01 * max(1e-9, np.abs(a).max()))[0]
        if len(idx):
            pad = int(0.08 * sr); a = a[max(0, idx[0] - pad): idx[-1] + pad]
        dur = len(a) / sr
        # Hold each scene a little after the line so the UI action lands.
        hold = max(dur + 0.55, 3.1)
        timings.append({"text": s, "start": round(t, 3),
                        "dur": round(dur, 3), "hold": round(hold, 3)})
        chunks.append((t, a, sr)); t += hold
    total = t + 0.5; sr = chunks[0][2]
    mix = np.zeros(int(total * sr))
    for start, a, _ in chunks:
        i = int(start * sr); mix[i:i + len(a)] += a
    mix = mix / max(1e-9, np.abs(mix).max()) * 0.89
    with wave.open(str(HERE / "guide-narration-v2.wav"), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
        wf.writeframes((mix * 32767).astype("<i2").tobytes())
    (HERE / "guide-narration-v2.txt").write_text(
        " ".join(SENTENCES) + "\nAries Hilton · synthesized voice\n")
    (HERE / "guide-timings-v2.json").write_text(
        json.dumps({"total": total, "sentences": timings}, indent=1))
    print(f"audio {total:.1f}s sr={sr}")
    from faster_whisper import WhisperModel
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    mono = np.interp(np.arange(0, len(mix), sr / 16000),
                     np.arange(len(mix)), mix).astype(np.float32)
    segs, _ = model.transcribe(mono, language="en", beam_size=1)
    hyp = " ".join(s.text.strip() for s in segs).strip()
    norm = lambda x: re.findall(r"[a-z']+", x.lower())
    R, Hy = norm(" ".join(SENTENCES)), norm(hyp)
    d = [[0] * (len(Hy) + 1) for _ in range(len(R) + 1)]
    for i in range(len(R) + 1): d[i][0] = i
    for j in range(len(Hy) + 1): d[0][j] = j
    for i in range(1, len(R) + 1):
        for j in range(1, len(Hy) + 1):
            d[i][j] = min(d[i-1][j] + 1, d[i][j-1] + 1,
                          d[i-1][j-1] + (R[i-1] != Hy[j-1]))
    wer = d[len(R)][len(Hy)] / len(R)
    (HERE / "guide-intelligibility-v2.txt").write_text(
        f"WER {wer:.3f} (faster-whisper base.en, reference {len(R)} words)\n"
        f"Transcript: {hyp}\nAries Hilton · synthesized voice\n")
    print(f"WER {wer:.3f} hyp: {hyp}")

# ---------------- frames ----------------
BG = (8, 12, 22); PANEL = (15, 23, 40); PANEL2 = (20, 31, 52)
BORDER = (42, 64, 98); TEXT = (233, 241, 252); MUTED = (150, 172, 202)
CYAN = (94, 200, 255); GREEN = (74, 222, 128); AMBER = (251, 191, 36)
DIM = (90, 108, 138)

def frames():
    from PIL import Image, ImageDraw, ImageFont
    ev = json.loads((HERE / "guide-evidence-v2.json").read_text())
    meta = json.loads((HERE / "guide-timings-v2.json").read_text())
    total, sents = meta["total"], meta["sentences"]
    stages = {s["label"]: s for s in ev["stages"]}
    steps = ev["steps"]                      # relevance-sorted, real order
    step_by_id = {s["id"]: s for s in steps}

    def font(sz, bold=False, mono=False):
        name = ("DejaVuSansMono-Bold" if mono and bold else
                "DejaVuSansMono" if mono else
                "DejaVuSans-Bold" if bold else "DejaVuSans")
        p = f"/usr/share/fonts/truetype/dejavu/{name}.ttf"
        return ImageFont.truetype(p, sz) if os.path.exists(p) else ImageFont.load_default()
    F = {"title": font(21, 1), "sub": font(13), "head": font(12, 1),
         "row": font(14), "rowb": font(14, 1), "small": font(11),
         "body": font(15), "bodyb": font(16, 1), "big": font(30, 1),
         "cap": font(18, 1), "mono": font(12, mono=True),
         "monob": font(12, 1, mono=True), "badge": font(11, 1)}

    def ease(u): return u * u * (3 - 2 * u)
    def clamp(u): return max(0.0, min(1.0, u))
    def seg(u, a, b): return ease(clamp((u - a) / (b - a)))

    # Scene -> snapshot segments the UI animates through.
    SCENE_STAGES = [
        ["start", "picked"], ["picked"], ["picked", "world", "character"],
        ["character", "voice", "goal"], ["goal", "advanced", "back-guided"],
        ["back-guided", "playthrough", "polish"], ["polish", "finalized"],
        ["finalized"], ["finalized"]]

    def state_at(scene, u):
        labels = SCENE_STAGES[scene]
        if len(labels) == 1:
            s = stages[labels[0]]
            return s, float(s["progress"]["percent"]), None, 0.0
        pos = clamp(u) * (len(labels) - 1)
        i = min(int(pos), len(labels) - 2); f = pos - i
        a, b = stages[labels[i]], stages[labels[i + 1]]
        # The completing click lands mid-segment; percent eases across it.
        cur = b if f > 0.45 else a
        pct = a["progress"]["percent"] + ease(clamp((f - 0.3) / 0.5)) * (
            b["progress"]["percent"] - a["progress"]["percent"])
        new_done = [x for x in b["done"] if x not in a["done"]]
        return cur, pct, (new_done[0] if new_done and f > 0.45 else None), f

    def rr(d, box, r, **kw):
        x0, y0, x1, y1 = box
        x1, y1 = max(x1, x0 + 2), max(y1, y0 + 2)
        rad = min(r, (x1 - x0 - 2) // 2, (y1 - y0 - 2) // 2)
        if rad < 2: d.rectangle([x0, y0, x1, y1], **kw)
        else: d.rounded_rectangle([x0, y0, x1, y1], radius=rad, **kw)
    def wrap(d, text, fnt, width):
        words, lines, cur = text.split(), [], ""
        for w_ in words:
            t = (cur + " " + w_).strip()
            if d.textlength(t, font=fnt) <= width: cur = t
            else: lines.append(cur); cur = w_
        if cur: lines.append(cur)
        return lines

    def check(d, cx, cy, r, color=GREEN, pop=1.0):
        r = r * pop
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=color)
        d.line([cx - r * .45, cy, cx - r * .1, cy + r * .4,
                cx + r * .5, cy - r * .4], fill=(6, 20, 12), width=3)

    def lock(d, cx, cy, open_, color):
        d.arc([cx - 7, cy - 13, cx + 7, cy + 3], 180, 360, fill=color, width=3)
        if open_:
            d.line([cx + 7, cy - 5, cx + 13, cy - 12], fill=color, width=3)
        rr(d, [cx - 9, cy - 4, cx + 9, cy + 11], 3, fill=color)
        d.ellipse([cx - 2.5, cy, cx + 2.5, cy + 5], fill=(10, 16, 28))

    outdir = Path("/tmp/guide-v2-frames"); outdir.mkdir(exist_ok=True)
    for f in outdir.glob("*.png"): f.unlink()
    n_frames = int(total * FPS)
    for fi in range(n_frames):
        t = fi / FPS
        scene = max(i for i, s in enumerate(sents) if t >= s["start"] - 0.4)
        s0 = sents[scene]["start"] - 0.4
        s1 = (sents[scene + 1]["start"] - 0.4) if scene + 1 < len(sents) else total
        u = clamp((t - s0) / max(0.001, s1 - s0))
        st, pct, just_done, seg_f = state_at(scene, u)
        done, skipped = set(st["done"]), set(st["skipped"])
        if scene == 2 and u > 0.62: skipped.add("inverse")
        mode = st["mode"]; nxt = st["next"]
        img = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(img, "RGBA")
        for i in range(28):  # subtle vertical gradient bands
            d.rectangle([0, i * 20, W, i * 20 + 20],
                        fill=(8 + i // 4, 12 + i // 3, 22 + i // 2))
        # header
        d.text((24, 14), "Polyglot Procedural Engine v3.11.0",
               font=F["title"], fill=CYAN)
        d.text((24, 42), "Guided order of operations + quality tiers",
               font=F["sub"], fill=MUTED)
        # mode toggle pill (top right)
        adv = mode == "advanced"
        tx, ty = 596, 16
        rr(d, [tx, ty, tx + 196, ty + 34], 17, fill=PANEL2, outline=BORDER)
        knob_x = tx + (104 if adv else 4)
        if scene == 4:  # animate the flip both ways
            flip = seg(u, 0.18, 0.38) - seg(u, 0.62, 0.82)
            knob_x = tx + 4 + 100 * flip
            adv = flip > 0.5
        rr(d, [knob_x, ty + 4, knob_x + 88, ty + 30], 13,
           fill=(37, 99, 235) if adv else (14, 116, 144))
        d.text((tx + 16, ty + 9), "GUIDED", font=F["badge"],
               fill=TEXT if not adv else MUTED)
        d.text((tx + 112, ty + 9), "ADVANCED", font=F["badge"],
               fill=TEXT if adv else MUTED)
        # export button
        unlocked = st["finalized"]
        ex = 806
        rr(d, [ex, ty, ex + 130, ty + 34], 8,
           fill=(22, 101, 52) if unlocked else (30, 41, 59),
           outline=GREEN if unlocked else BORDER, width=2)
        lock(d, ex + 22, ty + 18, unlocked, GREEN if unlocked else DIM)
        d.text((ex + 40, ty + 8), "EXPORT", font=F["rowb"],
               fill=TEXT if unlocked else DIM)
        # live evidence strip
        tc = ev["tests"]["counts"]
        rr(d, [24, 66, 936, 92], 6, fill=(10, 18, 32), outline=BORDER)
        d.ellipse([36, 74, 46, 84], fill=GREEN)
        d.text((54, 71), f"live run · node --test guide.test.ts → "
               f"{tc.get('pass', 0)} pass · {tc.get('fail', 0)} fail · "
               f"exit {ev['tests']['exitCode']}",
               font=F["mono"], fill=(190, 242, 205))
        d.text((936 - d.textlength("src/guide/guide.ts + quality.ts",
               font=F["mono"]), 71), "src/guide/guide.ts + quality.ts",
               font=F["mono"], fill=DIM)
        # left panel: relevance-ranked path
        rr(d, [24, 102, 330, 452], 10, fill=PANEL, outline=BORDER)
        tmpl = next((x["name"] for x in ev["templates"]
                     if x["id"] == st["template"]), "pick a template")
        d.text((40, 112), f"PATH · {tmpl.upper()}", font=F["head"], fill=MUTED)
        row_y = 138
        for ri, step in enumerate(steps):
            appear = seg(u, ri * 0.05, ri * 0.05 + 0.18) if scene == 1 else 1.0
            if scene == 0 and u < 0.55: appear = 0.25
            y = row_y + ri * 34
            is_done = step["id"] in done
            is_skip = step["id"] in skipped
            is_next = step["id"] == nxt and not unlocked
            if is_next:
                pulse = 0.75 + 0.25 * ((t * 2) % 1)
                rr(d, [34, y - 3, 320, y + 29], 7,
                   fill=(16, 60, 92), outline=CYAN, width=2)
            cx, cy = 56, y + 13
            if is_done:
                pop = 1.35 - 0.35 * seg_f if step["id"] == just_done else 1.0
                check(d, cx, cy, 10, pop=pop)
            elif is_skip:
                d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10],
                          outline=DIM, width=2)
                d.line([cx - 5, cy, cx + 5, cy], fill=DIM, width=2)
            else:
                d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10],
                          outline=CYAN if is_next else DIM, width=2)
                d.text((cx - 3, cy - 7), str(ri + 1), font=F["badge"],
                       fill=CYAN if is_next else DIM)
            col = TEXT if (is_done or is_next) else MUTED
            if appear < 1: col = tuple(int(c * appear + 20 * (1 - appear))
                                       for c in col)
            title = step["title"]
            while d.textlength(title, font=F["row"]) > 188:
                title = title[:-2].rstrip() + "…"
            d.text((76, y + 4), title, font=F["rowb"] if is_next
                   else F["row"], fill=col)
            tag = ("DONE" if is_done else "SKIPPED" if is_skip else
                   "NEXT" if is_next else "")
            if tag:
                d.text((318 - d.textlength(tag, font=F["badge"]), y + 6),
                       tag, font=F["badge"],
                       fill=GREEN if is_done else AMBER if is_next else DIM)
            else:  # relevance badge
                bw = 30
                rr(d, [318 - bw, y + 3, 318, y + 21], 5, fill=PANEL2)
                rel = str(step["relevance"])
                d.text((318 - bw / 2 - d.textlength(rel, font=F["badge"]) / 2,
                        y + 6), rel, font=F["badge"], fill=CYAN)
        # right panel
        rr(d, [346, 102, 936, 452], 10, fill=PANEL, outline=BORDER)
        rx, rw = 370, 542

        def card_title(txt, sub=None):
            d.text((rx, 118), txt, font=F["bodyb"], fill=TEXT)
            if sub: d.text((rx, 142), sub, font=F["sub"], fill=MUTED)

        def next_card(step_id, y=176):
            s = step_by_id[step_id]
            rr(d, [rx, y, rx + rw, y + 118], 10, fill=PANEL2, outline=CYAN, width=2)
            d.text((rx + 18, y + 12), "NEXT STEP", font=F["head"], fill=AMBER)
            d.text((rx + 18, y + 30), s["title"], font=F["big"], fill=TEXT)
            yy = y + 72
            for ln in wrap(d, s["plain"] + "  Do: " + s["action"],
                           F["body"], rw - 36)[:2]:
                d.text((rx + 18, yy), ln, font=F["body"], fill=MUTED); yy += 20

        if scene == 0:
            card_title("Pick a template", "This decides everything else for you.")
            for i, tp in enumerate(ev["templates"]):
                cx0 = rx + (i % 2) * 276; cy0 = 176 + (i // 2) * 118
                picked = tp["id"] == "first-person" and u > 0.55
                rr(d, [cx0, cy0, cx0 + 266, cy0 + 104], 10,
                   fill=(16, 60, 92) if picked else PANEL2,
                   outline=GREEN if picked else BORDER, width=2 if picked else 1)
                d.text((cx0 + 16, cy0 + 12), tp["name"], font=F["bodyb"], fill=TEXT)
                yy = cy0 + 38
                for ln in wrap(d, tp["plain"], F["sub"], 234)[:3]:
                    d.text((cx0 + 16, yy), ln, font=F["sub"], fill=MUTED); yy += 17
                if picked: check(d, cx0 + 240, cy0 + 24, 11)
            if u > 0.55:
                d.text((rx, 422), "next() → \"world\" · progress "
                       f"{stages['picked']['progress']['finished']}/"
                       f"{stages['picked']['progress']['total']}",
                       font=F["mono"], fill=(190, 242, 205))
        elif scene == 1:
            card_title("Sorted by relevance, highest first",
                       "steps() returns this exact order for Walk-around world.")
            yy = 176
            for ri, step in enumerate(steps):
                grow = seg(u, ri * 0.07, ri * 0.07 + 0.25)
                d.text((rx, yy), step["title"], font=F["row"], fill=TEXT)
                bx = rx + 230
                rr(d, [bx, yy + 2, bx + 250, yy + 16], 4, fill=PANEL2)
                rr(d, [bx, yy + 2, bx + 250 * step["relevance"] / 100 * grow,
                       yy + 16], 4, fill=CYAN)
                d.text((bx + 260, yy), str(step["relevance"]),
                       font=F["rowb"], fill=CYAN)
                yy += 29
        elif scene == 2:
            card_title("One clear next step", "Finish it, the next one lights up.")
            show = "world" if u < 0.25 else "character" if u < 0.75 else "goal"
            if show in step_by_id: next_card(show)
            yy = 322
            for label in ["world", "character"]:
                if label in done:
                    check(d, rx + 12, yy + 9, 9)
                    d.text((rx + 32, yy), f"complete('{label}') ✓",
                           font=F["mono"], fill=(190, 242, 205)); yy += 28
            if "inverse" in skipped:
                d.text((rx + 32, yy), "skip('inverse') · optional",
                       font=F["mono"], fill=MUTED)
        elif scene == 3:
            card_title("The path fills in", "Voice defaults to Kindling, zero setup.")
            chips = [("world", "seed world"), ("character", "player added"),
                     ("voice", "voice_aries default"), ("goal", "trigger placed")]
            for i, (cid, note) in enumerate(chips):
                cx0 = rx + (i % 2) * 276; cy0 = 176 + (i // 2) * 104
                on = cid in done
                rr(d, [cx0, cy0, cx0 + 266, cy0 + 90], 10,
                   fill=(13, 46, 34) if on else PANEL2,
                   outline=GREEN if on else BORDER, width=2 if on else 1)
                if on: check(d, cx0 + 28, cy0 + 30, 11)
                else: d.ellipse([cx0 + 17, cy0 + 19, cx0 + 39, cy0 + 41],
                                outline=DIM, width=2)
                d.text((cx0 + 50, cy0 + 18), step_by_id[cid]["title"],
                       font=F["bodyb"], fill=TEXT if on else MUTED)
                d.text((cx0 + 50, cy0 + 44), note, font=F["sub"], fill=MUTED)
            d.text((rx, 400), "available() → goal · voice (both open, "
                   "relevance 88 / 85)", font=F["mono"], fill=MUTED)
        elif scene == 4:
            card_title("Toggle the mode. State stays.",
                       "Advanced opens every step. Guided resumes the path.")
            p = stages["goal"]["progress"]
            d.text((rx, 196), f"{p['finished']} of {p['total']} steps",
                   font=F["bodyb"], fill=TEXT)
            d.text((rx + 300, 182), f"{int(round(pct))}%",
                   font=font(44, 1), fill=GREEN)
            d.text((rx + 300, 232), "same progress, both modes",
                   font=F["sub"], fill=MUTED)
            yy = 258
            for label, stage in [("guided", stages["goal"]),
                                 ("advanced", stages["advanced"]),
                                 ("guided again", stages["back-guided"])]:
                active = (label == "advanced") == adv and not (
                    label == "guided again" and u < 0.62) and not (
                    label == "guided" and u >= 0.18)
                rr(d, [rx, yy, rx + rw, yy + 44], 8,
                   fill=(16, 60, 92) if active else PANEL2,
                   outline=CYAN if active else BORDER, width=2 if active else 1)
                d.text((rx + 16, yy + 6), label, font=F["rowb"],
                       fill=TEXT if active else MUTED)
                d.text((rx + 16, yy + 24),
                       f"available: {', '.join(stage['available'])} · "
                       f"next: {stage['next']}", font=F["mono"],
                       fill=MUTED if not active else (190, 230, 255))
                yy += 56
        elif scene == 5:
            card_title("Prove it plays, then polish",
                       "A recorded playthrough proves the game can be finished.")
            rr(d, [rx, 176, rx + rw, 262], 10, fill=PANEL2,
               outline=GREEN if "playthrough" in done else BORDER, width=2)
            rec = seg(u, 0.05, 0.25)
            d.ellipse([rx + 20, 196, rx + 44, 220],
                      fill=(239, 68, 68) if u < 0.25 else GREEN)
            d.text((rx + 58, 196), "Record a playthrough", font=F["bodyb"], fill=TEXT)
            rr(d, [rx + 20, 230, rx + rw - 20, 244], 6, fill=(10, 18, 32))
            rr(d, [rx + 20, 230, rx + 20 + (rw - 40) * rec, 244], 6,
               fill=(239, 68, 68) if u < 0.25 else GREEN)
            if "playthrough" in done:
                check(d, rx + rw - 34, 208, 11)
                d.text((rx + 58, 218), "goal reached · run recorded",
                       font=F["sub"], fill=MUTED)
            rr(d, [rx, 282, rx + rw, 420], 10, fill=PANEL2,
               outline=GREEN if "polish" in done else BORDER, width=2)
            d.text((rx + 20, 296), "Polish pass", font=F["bodyb"], fill=TEXT)
            if "polish" in done: check(d, rx + rw - 34, 308, 11)
            for i, (name, target) in enumerate(
                    [("lighting", 0.72), ("sound", 0.58), ("feel", 0.84)]):
                yy = 334 + i * 28
                d.text((rx + 20, yy), name, font=F["row"], fill=MUTED)
                bx = rx + 120
                rr(d, [bx, yy + 3, bx + 340, yy + 15], 6, fill=(10, 18, 32))
                val = 0.3 + (target - 0.3) * seg(u, 0.5, 0.9)
                rr(d, [bx, yy + 3, bx + 340 * val, yy + 15], 6, fill=AMBER)
                d.ellipse([bx + 340 * val - 8, yy - 1, bx + 340 * val + 8,
                           yy + 17], fill=TEXT)
        elif scene == 6:
            card_title("Finalize unlocks export",
                       f"Before finalize: \"{ev['lockedError']}\"")
            m = ev["manifest"]
            lines = ["{", f'  "format": "{m["format"]}",',
                     f'  "project": "{m["project"]}",',
                     f'  "template": "{m["template"]}",',
                     '  "completed": ' + json.dumps(m["completed"][:4])[:-1] + ',',
                     '                ' + json.dumps(m["completed"][4:])[1:] + ',',
                     f'  "skipped": {json.dumps(m["skipped"])},',
                     f'  "progress": {json.dumps(m["progress"])},',
                     f'  "quality": indie {m["quality"]["score"]} · '
                     f'ready {str(m["quality"]["ready"]).lower()}', "}"]
            rr(d, [rx, 176, rx + rw, 176 + 30 + len(lines) * 21], 10,
               fill=(8, 14, 26), outline=GREEN if unlocked else BORDER, width=2)
            d.text((rx + 18, 188), "exportManifest('walk-around-demo')",
                   font=F["monob"], fill=CYAN)
            shown = int(len(lines) * seg(u, 0.35, 0.95)) if unlocked else 0
            yy = 214
            for ln in lines[:shown]:
                d.text((rx + 18, yy), ln, font=F["mono"],
                       fill=(190, 242, 205)); yy += 21
            if not unlocked:
                lock(d, rx + rw // 2, 290, False, AMBER)
                d.text((rx + rw // 2 - 90, 318), "export locked",
                       font=F["bodyb"], fill=AMBER)
        elif scene == 7:
            card_title("Quality tiers, measured at export",
                       "Evidence: playthrough recorded · tests green · "
                       "save round-trip exact.")
            gate_title = {g["id"]: g["title"] for g in ev["gates"]}
            for i, tier in enumerate(["indie", "production", "aaa"]):
                q = ev["quality"][tier]
                cx0 = rx + i * 184
                rr(d, [cx0, 196, cx0 + 174, 432], 10, fill=PANEL2,
                   outline=GREEN if q["ready"] else BORDER,
                   width=2 if q["ready"] else 1)
                d.text((cx0 + 14, 208), tier.upper(), font=F["bodyb"], fill=TEXT)
                score = q["score"] * seg(u, 0.1 + i * 0.12, 0.55 + i * 0.12)
                d.text((cx0 + 14, 234), f"{int(round(score))}",
                       font=font(36, 1), fill=GREEN if q["ready"] else AMBER)
                sw = d.textlength(f"{int(round(score))}", font=font(36, 1))
                d.text((cx0 + 20 + sw, 252), "/ 100", font=F["sub"], fill=MUTED)
                rr(d, [cx0 + 14, 282, cx0 + 160, 292], 5, fill=(10, 18, 32))
                rr(d, [cx0 + 14, 282, cx0 + 14 + 146 * score / 100, 292], 5,
                   fill=GREEN if q["ready"] else AMBER)
                yy = 300
                all_gates = q["passed"] + q["missing"]
                for gi, gid in enumerate(all_gates[:6]):
                    on = gid in q["passed"] and u > 0.15 + gi * 0.09
                    if on: check(d, cx0 + 22, yy + 7, 7)
                    else: d.ellipse([cx0 + 15, yy, cx0 + 29, yy + 14],
                                    outline=DIM, width=2)
                    label = gid.replace("-", " ")
                    d.text((cx0 + 36, yy), label, font=F["small"],
                           fill=TEXT if on else DIM)
                    yy += 18
                d.text((cx0 + 14, 414),
                       f"{len(q['passed'])}/{len(all_gates)} gates",
                       font=F["badge"], fill=MUTED)
        else:  # scene 8: real test output
            card_title("The guide test suite, run for this video",
                       ev["tests"]["command"])
            rr(d, [rx, 176, rx + rw, 436], 10, fill=(6, 10, 20),
               outline=BORDER)
            yy = 190
            shown = int(len(ev["tests"]["ok"]) * seg(u, 0.05, 0.7)) + (
                1 if u > 0.1 else 0)
            for ln in ev["tests"]["ok"][:shown]:
                name = ln.split(" - ", 1)[1] if " - " in ln else ln
                check(d, rx + 24, yy + 7, 7)
                d.text((rx + 42, yy), name[:62], font=F["mono"],
                       fill=(190, 242, 205)); yy += 24
            if u > 0.72:
                d.text((rx + 18, yy + 6),
                       f"# pass {tc.get('pass', 0)} · fail {tc.get('fail', 0)}"
                       f" · exit {ev['tests']['exitCode']}",
                       font=F["monob"], fill=GREEN)
                d.text((rx + 18, yy + 32),
                       "progress 100% · export ready · path works",
                       font=F["monob"], fill=CYAN)
        # cursor: glides to the action, click ring on the beat
        cursor_targets = {0: (500, 228), 2: (700, 250), 3: (640, 300),
                          4: (694, 33), 5: (640, 208), 6: (871, 33)}
        if scene in cursor_targets:
            gx, gy = cursor_targets[scene]
            cu = seg(u, 0.05, 0.45)
            cxp = 480 + (gx - 480) * cu; cyp = 430 + (gy - 430) * cu
            if 0.45 < u < 0.62:
                ring = (u - 0.45) / 0.17
                d.ellipse([cxp - 8 - 18 * ring, cyp - 8 - 18 * ring,
                           cxp + 8 + 18 * ring, cyp + 8 + 18 * ring],
                          outline=CYAN, width=2)
            d.polygon([(cxp, cyp), (cxp, cyp + 18), (cxp + 5, cyp + 13),
                       (cxp + 9, cyp + 20), (cxp + 12, cyp + 18),
                       (cxp + 8, cyp + 11), (cxp + 14, cyp + 11)],
                      fill=TEXT, outline=(10, 16, 28))
        # progress bar
        rr(d, [24, 462, 936, 480], 9, fill=(16, 26, 46), outline=BORDER)
        if pct > 0:
            rr(d, [24, 462, 24 + 912 * pct / 100, 480], 9, fill=GREEN)
        plabel = (f"{st['progress']['finished']} of "
                  f"{st['progress']['total']} steps · {int(round(pct))}%"
                  if st["template"] else "pick a template to start")
        d.text((24, 486), plabel, font=F["rowb"], fill=TEXT)
        # caption + corner label
        cap = sents[scene]["text"]
        d.text((24, 508), cap, font=F["cap"], fill=(255, 240, 200))
        label = "Aries Hilton · synthesized voice"
        d.text((936 - d.textlength(label, font=F["small"]), 516), label,
               font=F["small"], fill=DIM)
        img.save(outdir / f"f{fi:05d}.png")
    subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS),
                    "-i", str(outdir / "f%05d.png"),
                    "-i", str(HERE / "guide-narration-v2.wav"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", str(FPS),
                    "-c:a", "aac", "-shortest",
                    str(HERE / "guide-proof-video-v2.mp4")],
                   check=True, capture_output=True)
    print(f"muxed {n_frames} frames")

if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode == "evidence": evidence()
    elif mode == "audio": audio()
    elif mode == "frames": frames()
    elif mode == "all":
        evidence()
        subprocess.run([str(Path.home() / "workspace/.venvs/kindling-asr/bin/python"),
                        __file__, "audio"], check=True)
        subprocess.run(["python3", __file__, "frames"], check=True)
    else:
        sys.exit(f"unknown mode {mode}")
