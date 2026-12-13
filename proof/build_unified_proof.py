#!/usr/bin/env python3
"""Unified v3.8.0 proof video: real unified pipeline data + Kindling narration.
Modes: audio (kindling-asr venv), frames (system python PIL), all."""
import json, os, subprocess, sys, wave
from pathlib import Path
HERE = Path(__file__).resolve().parent
CERT = json.loads((HERE / "unified-certificate.json").read_text())
LEVEL = json.loads((HERE / "unified-level.json").read_text())
C = CERT["certificate"]
SENTENCES = [
    "This voice is synthesized. It is my voice.",
    "One pipeline joins both updates.",
    "Renders go in. A scene comes out.",
    "That scene becomes a playable level.",
    "Brushes and entities build the level.",
    "Animation stays in the scene.",
    "Error is measured and certified.",
    "Proof first, then publish.",
]
FPS, W, H = 12, 960, 540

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
        line = align_lyric_line(s, notes, language="en"); line["bpm"] = 160.0
        out = r.render_line("voice_aries", line, {}, seed=11)
        a = np.asarray(out["audio"]["samples"], dtype=np.float64)
        if a.ndim == 2: a = a.mean(axis=1)
        sr = out["audio"]["sample_rate"]
        idx = np.where(np.abs(a) > 0.01 * max(1e-9, np.abs(a).max()))[0]
        if len(idx):
            pad = int(0.08 * sr); a = a[max(0, idx[0]-pad): idx[-1]+pad]
        dur = len(a) / sr
        timings.append({"text": s, "start": round(t, 3), "dur": round(dur, 3)})
        chunks.append((t, a, sr)); t += dur + 0.35
    total = t + 0.6; sr = chunks[0][2]
    mix = np.zeros(int(total * sr))
    for start, a, _ in chunks:
        i = int(start * sr); mix[i:i+len(a)] += a
    mix = mix / max(1e-9, np.abs(mix).max()) * 0.89
    with wave.open(str(HERE / "unified-narration.wav"), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
        wf.writeframes((mix * 32767).astype("<i2").tobytes())
    (HERE / "unified-narration.txt").write_text(" ".join(SENTENCES) +
        "\nVoice: Aries Drake Hilton synthesized voice, Kindling learned "
        "renderer, natural pitch mode. Labeled synthesized, not a live recording.\n")
    (HERE / "unified-timings.json").write_text(json.dumps(
        {"total": total, "sentences": timings}, indent=1))
    print(f"audio {total:.1f}s sr={sr}")
    from faster_whisper import WhisperModel
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    mono16 = np.interp(np.arange(0, len(mix), sr/16000), np.arange(len(mix)), mix).astype(np.float32)
    segs, _ = model.transcribe(mono16, language="en", beam_size=1)
    hyp = " ".join(s.text.strip() for s in segs).strip()
    ref = " ".join(SENTENCES).lower()
    import re
    for k, v in {"219": "two hundred nineteen", "7": "seven", "12": "twelve"}.items():
        hyp = hyp.replace(k, v)
    norm = lambda x: re.findall(r"[a-z']+", x.lower())
    R, Hy = norm(ref), norm(hyp)
    d = [[0]*(len(Hy)+1) for _ in range(len(R)+1)]
    for i in range(len(R)+1): d[i][0] = i
    for j in range(len(Hy)+1): d[0][j] = j
    for i in range(1, len(R)+1):
        for j in range(1, len(Hy)+1):
            d[i][j] = min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1]+(R[i-1] != Hy[j-1]))
    wer = d[len(R)][len(Hy)] / len(R)
    (HERE / "unified-intelligibility-report.txt").write_text(
        f"WER {wer:.3f} (faster-whisper base.en, reference {len(R)} words)\n"
        f"Transcript: {hyp}\nVoice: Aries Drake Hilton synthesized voice "
        "(Kindling learned renderer, natural pitch), labeled synthesized. "
        "base.en ASR inflates WER; comparative, not absolute.\n")
    print(f"WER {wer:.3f} hyp: {hyp}")

def frames():
    from PIL import Image, ImageDraw, ImageFont
    meta = json.loads((HERE / "unified-timings.json").read_text())
    total, sents = meta["total"], meta["sentences"]
    brushes, entities = LEVEL["brushes"], LEVEL["entities"]
    assert C["playable"]["collisions"] == 0 and C["playable"]["triggerEntered"]
    def font(sz, bold=False):
        for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold
                  else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
            if os.path.exists(p): return ImageFont.truetype(p, sz)
        return ImageFont.load_default()
    F = {k: font(v, k in ("t", "h")) for k, v in [("t",34),("h",24),("b",19),("s",16)]}
    xs = [b["min"][0] for b in brushes] + [b["max"][0] for b in brushes]
    zs = [b["min"][2] for b in brushes] + [b["max"][2] for b in brushes]
    PX, PY, PS = 70, 110, 380
    def mp(x, z):
        return (PX + (x-min(xs))/(max(xs)-min(xs))*PS,
                PY + (z-min(zs))/(max(zs)-min(zs))*PS)
    titles = ["Synthesized voice, labeled", "One unified pipeline",
              "Inverse rendering", "Playable BSP level", "Brushes and entities",
              "Animation preserved", "Error certificate", "Proof first, then publish"]
    stats = ["Kindling learned renderer, natural pitch",
             "unifiedPipeline: captures or .blend in, scene + level out",
             f"image RMSE {C['imageRmse']:.2e}, coverage {C['coverage']}",
             f"BSP {C['bsp']['nodes']} nodes, {C['bsp']['leaves']} leaves, depth {C['bsp']['depth']}",
             f"{C['brushes']} brushes, {C['entities']} entities incl. path corners",
             f"{C['animationChannels']} animation channels, duration {C['duration']}s",
             "xr-unified-certificate/1, per-frame light error recorded",
             "v3.8.0, clean-room, no third-party code or assets"]
    outdir = Path("/tmp/unified-frames"); outdir.mkdir(exist_ok=True)
    for f in outdir.glob("*.png"): f.unlink()
    nframes = int(total * FPS)
    for fi in range(nframes):
        t = fi / FPS
        si = max(i for i, s in enumerate(sents) if t >= s["start"] - 0.4)
        prog = min(1.0, max(0.0, (t - sents[si]["start"]) / max(0.1, sents[si]["dur"])))
        img = Image.new("RGB", (W, H), (10, 14, 24)); d = ImageDraw.Draw(img, "RGBA")
        d.text((40, 26), "Polyglot Procedural Engine v3.8.0", font=F["t"], fill=(140,220,255))
        d.text((40, 68), "Unified inverse pipeline: Blender inverse rendering + BSP level",
               font=F["b"], fill=(200,215,235))
        d.rectangle([PX, PY, PX+PS, PY+PS], outline=(90,120,160), width=2)
        reveal = 1.0 if si >= 3 else (prog if si == 2 else 0.25)
        for b in brushes[:int(len(brushes)*reveal)]:
            x0, y0 = mp(b["min"][0], b["min"][2]); x1, y1 = mp(b["max"][0], b["max"][2])
            d.rectangle([x0, y0, max(x1, x0+1), max(y1, y0+1)], fill=(70,160,220,120))
        if si >= 4:
            cols = [(80,255,140),(255,230,120),(255,120,200),(255,160,80),(160,200,255)]
            for ei, e in enumerate(entities):
                x, y = mp(e["origin"][0], e["origin"][2])
                col = cols[ei % len(cols)]
                d.ellipse([x-6,y-6,x+6,y+6], fill=col, outline=(0,0,0))
                if ei < 4: d.text((x+9, y-8+(ei-1)*16 if ei >= 2 else y-8),
                                  e["classname"], font=F["s"], fill=col)
        if si >= 5:
            d.text((PX+8, PY+PS-28), "TRIGGER FIRED, 0 COLLISIONS", font=F["h"], fill=(80,255,140))
        X = 500
        d.text((X, 120), titles[si], font=F["h"], fill=(255,255,255))
        words, lines, cur = stats[si].split(), [], ""
        for w_ in words:
            if len(cur)+len(w_) > 34: lines.append(cur); cur = w_
            else: cur = (cur+" "+w_).strip()
        lines.append(cur)
        for i, ln in enumerate(lines):
            d.text((X, 160+i*26), ln, font=F["b"], fill=(200,215,235))
        if si == 6:
            d.text((X, 260), "capture -> editable scene", font=F["b"], fill=(140,220,255))
            d.text((X, 292), "-> brushes + entities -> level", font=F["b"], fill=(140,220,255))
            d.text((X, 324), "seed + parameters regenerate", font=F["b"], fill=(140,220,255))
        d.text((40, H-64), sents[si]["text"], font=F["b"], fill=(255,240,200))
        d.text((40, H-34), "Narration: Aries Drake Hilton synthesized voice (Kindling), labeled synthesized",
               font=F["s"], fill=(150,165,190))
        img.save(outdir / f"f{fi:05d}.png")
    print(f"{nframes} frames")
    subprocess.run(["ffmpeg","-y","-framerate",str(FPS),"-i",str(outdir/"f%05d.png"),
                    "-i",str(HERE/"unified-narration.wav"),"-c:v","libx264",
                    "-pix_fmt","yuv420p","-c:a","aac","-shortest",
                    str(HERE/"unified-proof-video.mp4")], check=True, capture_output=True)
    print("muxed", HERE/"unified-proof-video.mp4")

if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode in ("audio", "all"): audio()
    if mode in ("frames", "all"): frames()
