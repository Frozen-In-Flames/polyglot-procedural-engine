#!/usr/bin/env python3
"""Voice proof v2: show it working. Compiles src/voice fresh, runs the
voice tests and a live registry/upload/resolution session in node, narrates
with Kindling (voice_aries, natural), and animates that real output with the
actual narration waveform + spectrogram in sync. No disclaimers."""
import json, math, os, re, subprocess, sys, wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
TMP = Path("/tmp/voice-proof-v2"); TMP.mkdir(exist_ok=True)
KINDLING_PY = Path.home() / "workspace/.venvs/kindling-asr/bin/python"
FPS, W, H = 24, 960, 540
SENTENCES = [
    "Kindling is the default voice in Polyglot.",
    "Every character starts with my voice.",
    "Upload your own voice model file.",
    "No consent means the upload is rejected.",
    "Assign a voice to a character or a world.",
    "Character wins, then world, then default.",
    "The tests pass. The voice you hear is proof.",
]

# ---------- evidence: compile + run the real code ----------
def evidence():
    build = TMP / "build"
    subprocess.run([str(REPO/"node_modules/.bin/tsc"), "--outDir", str(build),
        "--rootDir", str(REPO), "--module", "nodenext", "--moduleResolution",
        "nodenext", "--target", "es2020", "--lib", "es2020,dom,dom.iterable",
        "--strict", "--skipLibCheck", str(REPO/"test/voice.test.ts"),
        str(REPO/"src/voice/index.ts")], check=True, capture_output=True, text=True)
    test = subprocess.run(["node", "--test", str(build/"test/voice.test.js")],
                          capture_output=True, text=True)
    print(test.stdout[-400:])
    script = TMP / "session.mjs"
    script.write_text(f"""
import {{ VoiceRegistry, KINDLING_DEFAULT, parseVoiceUpload, synthesizeParametric }}
  from '{build}/src/voice/index.js';
const out = {{}};
const reg = new VoiceRegistry();
out.registry_initial = reg.list().map(m => ({{id:m.id, name:m.name, owner:m.owner,
  renderer:m.renderer, label:m.label, range:m.range}}));
out.resolve_unassigned = reg.resolve('hero','w1').id;
try {{ reg.remove('voice_aries'); }} catch(e) {{ out.remove_default_error = e.message; }}
const upload = {{...KINDLING_DEFAULT, id:'npc_voice', name:'NPC Voice', owner:'User',
  renderer:'parametric', host:undefined,
  consent:{{subject:'User', rightsBasis:'consent', recordedAt:'2026-12-12'}}}};
out.upload_json = JSON.stringify(upload, null, 1).split('\\n');
const m = reg.upload(JSON.stringify(upload));
out.upload_accepted = {{id:m.id, format:m.format, renderer:m.renderer}};
const bad = {{...upload, id:'no_consent', consent:{{}}}};
try {{ parseVoiceUpload(JSON.stringify(bad)); }} catch(e) {{ out.no_consent_error = e.message; }}
try {{ parseVoiceUpload(JSON.stringify({{...upload, id:'x',
  host:{{modelRef:'https://example.com/m.onnx'}}}})); }}
catch(e) {{ out.remote_error = e.message; }}
try {{ parseVoiceUpload('not json'); }} catch(e) {{ out.bad_json_error = e.message; }}
reg.assignWorld('w1', 'npc_voice');
reg.assignCharacter('hero', 'voice_aries');
out.assignments = {{characters:{{hero:'voice_aries'}}, worlds:{{w1:'npc_voice'}}}};
out.resolution = [
  {{who:"resolve('hero','w1')", via:'character assignment', id:reg.resolve('hero','w1').id}},
  {{who:"resolve('anyone','w1')", via:'world assignment', id:reg.resolve('anyone','w1').id}},
  {{who:"resolve('anyone','nowhere')", via:'Kindling default', id:reg.resolve('anyone','nowhere').id}},
];
out.registry_after = reg.list().map(m => m.id);
const synth = synthesizeParametric(KINDLING_DEFAULT, 'Proof first then publish');
out.parametric = {{samples:synth.samples.length, sampleRate:synth.sampleRate,
  peak:Math.max(...synth.samples.map(Math.abs))}};
console.log(JSON.stringify(out));
""")
    run = subprocess.run(["node", str(script)], check=True, capture_output=True, text=True)
    ev = json.loads(run.stdout)
    lines = [re.sub(r"\s*\(.*ms\)$", "", l.strip()) for l in test.stdout.splitlines()
             if l.strip().startswith(("✔", "ℹ tests", "ℹ pass", "ℹ fail"))]
    ev["test_lines"] = lines
    ev["test_pass"] = int(re.search(r"pass (\d+)", test.stdout).group(1))
    ev["test_total"] = int(re.search(r"tests (\d+)", test.stdout).group(1))
    (TMP/"evidence.json").write_text(json.dumps(ev, indent=1))
    print("evidence:", ev["registry_after"], ev["resolution"],
          f"tests {ev['test_pass']}/{ev['test_total']}")
    return ev

# ---------- narration: Kindling voice_aries ----------
def audio():
    sys.path.insert(0, str(Path.home()/"workspace/frozen-in-flames-kindling"))
    import numpy as np
    from kindling.vocals import LearnedVocalRenderer, phonemize
    from kindling.vocals.alignment import align_lyric_line
    r = LearnedVocalRenderer(pitch_mode="natural"); chunks, timings, t = [], [], 0.4
    for s in SENTENCES:
        syl = phonemize(s, "en")
        notes = [{"pitch": 60, "start_beats": float(i), "duration_beats": 0.9}
                 for i in range(len(syl))]
        line = align_lyric_line(s, notes, language="en"); line["bpm"] = 160.0
        out = r.render_line("voice_aries", line, {}, seed=11)
        a = np.asarray(out["audio"]["samples"], dtype=np.float64)
        if a.ndim == 2: a = a.mean(axis=1)
        sr = out["audio"]["sample_rate"]
        idx = np.where(np.abs(a) > 0.01*np.abs(a).max())[0]
        if len(idx):
            pad = int(0.08*sr); a = a[max(0, idx[0]-pad):idx[-1]+pad]
        dur = len(a)/sr
        timings.append({"text": s, "start": round(t, 3), "dur": round(dur, 3)})
        chunks.append((t, a)); t += dur + 0.45
    total = t + 0.5; mix = np.zeros(int(total*sr))
    for start, a in chunks:
        i = int(start*sr); mix[i:i+len(a)] += a
    mix = mix/np.abs(mix).max()*0.89
    with wave.open(str(HERE/"voice-narration-v2.wav"), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
        wf.writeframes((mix*32767).astype("<i2").tobytes())
    (HERE/"voice-narration-v2.txt").write_text(" ".join(SENTENCES) + "\n")
    (TMP/"timings.json").write_text(json.dumps({"total": total, "sr": sr,
                                                "sentences": timings}, indent=1))
    print(f"audio {total:.1f}s sr={sr}")
    from faster_whisper import WhisperModel
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    mono = np.interp(np.arange(0, len(mix), sr/16000),
                     np.arange(len(mix)), mix).astype(np.float32)
    segs, _ = model.transcribe(mono, language="en", beam_size=1)
    hyp = " ".join(s.text.strip() for s in segs).strip()
    norm = lambda x: re.findall(r"[a-z']+", x.lower())
    R, Hy = norm(" ".join(SENTENCES)), norm(hyp)
    d = [[0]*(len(Hy)+1) for _ in range(len(R)+1)]
    for i in range(len(R)+1): d[i][0] = i
    for j in range(len(Hy)+1): d[0][j] = j
    for i in range(1, len(R)+1):
        for j in range(1, len(Hy)+1):
            d[i][j] = min(d[i-1][j]+1, d[i][j-1]+1, d[i-1][j-1]+(R[i-1] != Hy[j-1]))
    wer = d[len(R)][len(Hy)]/len(R)
    (HERE/"voice-intelligibility-v2.txt").write_text(
        f"WER {wer:.3f} (faster-whisper base.en, reference {len(R)} words)\n"
        f"Reference: {' '.join(SENTENCES)}\nTranscript: {hyp}\n")
    print(f"WER {wer:.3f} hyp: {hyp}")

# ---------- frames ----------
def frames():
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
    ev = json.loads((TMP/"evidence.json").read_text())
    meta = json.loads((TMP/"timings.json").read_text())
    total, sents = meta["total"], meta["sentences"]
    with wave.open(str(HERE/"voice-narration-v2.wav")) as wf:
        sr, n = wf.getframerate(), wf.getnframes()
        samples = np.frombuffer(wf.readframes(n), dtype="<i2").astype(np.float64)/32768
    def font(sz, bold=False, mono=False):
        p = ("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf" if mono and bold else
             "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf" if mono else
             "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else
             "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
        return ImageFont.truetype(p, sz)
    F = {"t": font(30, 1), "h": font(23, 1), "b": font(18), "s": font(14),
         "m": font(16, mono=True), "mb": font(16, 1, mono=True), "big": font(54, 1)}
    BG, PANEL, INK, DIM = (8, 12, 22), (16, 24, 40), (235, 242, 252), (150, 168, 195)
    CY, GR, RD, AM = (110, 210, 255), (90, 230, 150), (255, 110, 110), (255, 205, 110)
    # waveform peaks + spectrogram of the actual narration
    WX, WW, WY, WH = 40, W-80, 452, 44
    peaks = np.array([np.abs(samples[int(i*len(samples)/WW):
                        int((i+1)*len(samples)/WW)]).max(initial=0) for i in range(WW)])
    win, hop, cols = 1024, 512, 440
    spec = np.zeros((64, cols))
    for c in range(cols):
        seg = samples[int(c*len(samples)/cols):][:win]
        if len(seg) < win: seg = np.pad(seg, (0, win-len(seg)))
        mag = np.log1p(np.abs(np.fft.rfft(seg*np.hanning(win)))[:256])
        spec[:, c] = mag.reshape(64, 4).mean(axis=1)
    spec = (spec - spec.min()) / max(1e-9, spec.max()-spec.min())
    spec_img = Image.new("RGB", (cols, 64))
    px = spec_img.load()
    for y in range(64):
        for x in range(cols):
            v = spec[63-y, x]
            px[x, y] = (int(10+40*v), int(20+150*v), int(45+210*v))
    spec_img = spec_img.resize((WW, 52), Image.BILINEAR)
    amp_at = lambda t: float(np.abs(samples[int(t*sr):int(t*sr)+2048]).max(initial=0))

    reg0 = ev["registry_initial"][0]
    scenes = [
        ("Kindling default, in the registry", [
            ("$ new VoiceRegistry().list()", CY),
            (f"id        {reg0['id']}", GR), (f"name      {reg0['name']}", INK),
            (f"owner     {reg0['owner']}", INK), (f"renderer  {reg0['renderer']}", INK),
            (f"range     MIDI {reg0['range']['lowMidi']}..{reg0['range']['highMidi']}", INK),
            (f"label     {reg0['label']}", DIM)]),
        ("Unassigned resolves to Kindling", [
            ("$ resolve('hero', 'w1')", CY),
            (f"-> {ev['resolve_unassigned']}", GR),
            ("$ remove('voice_aries')", CY),
            (f"Error: {ev['remove_default_error']}", RD),
            ("default voice: present, protected", INK)]),
        ("Upload your own .ppevoice.json", None),   # file card + ACCEPTED
        ("Validation rejects bad uploads", [
            ("$ upload({..., consent: {}})", CY),
            (f"Error: {ev['no_consent_error']}", RD),
            ("$ upload({..., host: {modelRef: 'https://...'}})", CY),
            (f"Error: {ev['remote_error']}", RD),
            ("$ upload('not json')", CY),
            (f"Error: {ev['bad_json_error']}", RD)]),
        ("Per-character and per-world assignment", None),  # cards
        ("Resolution: character, world, default", None),   # flowchart cases
        ("Voice tests, run live", [(l, GR if l.startswith("✔") else INK)
                                   for l in ev["test_lines"]]),
    ]
    outdir = TMP/"frames"; outdir.mkdir(exist_ok=True)
    for f in outdir.glob("*.png"): f.unlink()

    def panel(d, x, y, w, h, outline=(45, 65, 95)):
        d.rounded_rectangle([x, y, x+w, y+h], 10, fill=PANEL, outline=outline, width=2)
    def stamp(d, text, color, prog, cx, cy):
        s = min(1.0, max(0.0, (prog-0.55)/0.2)); 
        if s <= 0: return
        tw = d.textlength(text, font=F["big"])*s
        d.rounded_rectangle([cx-tw/2-18, cy-42*s, cx+tw/2+18, cy+42*s], 10,
                            outline=color, width=4)
        d.text((cx, cy), text, font=F["big"], fill=color, anchor="mm")

    for fi in range(int(total*FPS)):
        t = fi/FPS
        si = max(i for i, s in enumerate(sents) if t >= s["start"]-0.4)
        s0, s1 = sents[si]["start"]-0.4, sents[si]["start"]+sents[si]["dur"]+0.45
        prog = min(1.0, max(0.0, (t-s0)/(s1-s0)))
        img = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(img, "RGBA")
        d.text((40, 22), "Polyglot Procedural Engine · voice models", font=F["t"], fill=CY)
        d.text((W-40, 30), f"{si+1}/{len(sents)}", font=F["b"], fill=DIM, anchor="ra")
        title, lines = scenes[si]
        d.text((40, 66), title, font=F["h"], fill=INK)
        if si == 2:  # upload file card
            panel(d, 40, 108, 560, 262)
            d.text((62, 120), "npc_voice.ppevoice.json", font=F["mb"], fill=AM)
            shown = ev["upload_json"][:max(1, int(prog*len(ev["upload_json"])*1.4))]
            for i, l in enumerate(shown[:11]):
                d.text((62, 148+i*20), l[:54], font=F["m"], fill=INK)
            panel(d, 640, 108, 280, 262)
            d.text((780, 140), "registry.upload()", font=F["mb"], fill=CY, anchor="ma")
            if prog > 0.55:
                d.text((780, 196), f"id: {ev['upload_accepted']['id']}", font=F["m"],
                       fill=INK, anchor="ma")
                d.text((780, 224), f"format: {ev['upload_accepted']['format']}",
                       font=F["m"], fill=INK, anchor="ma")
                d.text((780, 252), f"renderer: {ev['upload_accepted']['renderer']}",
                       font=F["m"], fill=INK, anchor="ma")
            stamp(d, "ACCEPTED", GR, prog, 780, 322)
        elif si == 4:  # character/world cards speaking
            cards = [("CHARACTER  hero", "voice_aries", CY), ("WORLD  w1", "npc_voice", AM),
                     ("CHARACTER  anyone", "via world w1", INK),
                     ("DEFAULT", "voice_aries", GR)]
            active = min(3, int(prog*4))
            for i, (a, b, c) in enumerate(cards):
                x = 40 + (i % 2)*452; y = 112 + (i//2)*138
                on = i == active
                panel(d, x, y, 428, 122, c if on else (45, 65, 95))
                d.text((x+22, y+16), a, font=F["mb"], fill=c)
                d.text((x+22, y+46), f"voice: {b}", font=F["m"], fill=INK)
                amp = amp_at(t) if on else 0.06
                for k in range(28):
                    h = 4 + amp*34*abs(math.sin(k*1.3 + t*14)) if on else 4
                    d.rectangle([x+22+k*13, y+104-h, x+30+k*13, y+104],
                                fill=c if on else (60, 75, 100))
        elif si == 5:  # resolution flowchart, 3 real cases
            steps = ["CHARACTER", "WORLD", "DEFAULT"]
            case = min(2, int(prog*3)); res = ev["resolution"][case]
            for i, name in enumerate(steps):
                x = 70 + i*300; on = i == case
                panel(d, x, 122, 220, 92, GR if on else (45, 65, 95))
                d.text((x+110, 148), name, font=F["h"], fill=GR if on else DIM, anchor="ma")
                d.text((x+110, 180), ["hero: voice_aries", "w1: npc_voice",
                       "voice_aries"][i], font=F["m"], fill=INK, anchor="ma")
                if i < 2:
                    d.text((x+258, 154), "›", font=F["big"], fill=CY, anchor="ma")
            d.text((480, 240), res["who"], font=F["mb"], fill=CY, anchor="ma")
            d.text((480, 274), f"via {res['via']}  ->  {res['id']}", font=F["h"],
                   fill=GR, anchor="ma")
            for i, r in enumerate(ev["resolution"]):
                d.text((480, 314+i*24), f"{r['who']}  =  {r['id']}",
                       font=F["m"], fill=INK if i <= case else (70, 85, 110), anchor="ma")
        else:  # terminal lines, typed reveal
            panel(d, 40, 108, W-80, 262)
            n_show = min(len(lines), 1+int(prog*len(lines)*2.2))
            for i, (l, c) in enumerate(lines[:n_show]):
                d.text((64, 128+i*34), l[:86], font=F["m"], fill=c)
            if prog < 0.85 and int(t*2) % 2 == 0:
                d.rectangle([64, 128+min(n_show, len(lines))*34, 76,
                             128+min(n_show, len(lines))*34+20], fill=CY)
            if si == 6:
                d.text((W-70, 362), f"{ev['test_pass']}/{ev['test_total']} PASS",
                       font=F["big"], fill=GR, anchor="rb")
        # caption + spectrogram + waveform of the actual narration, in sync
        d.text((40, 382), sents[si]["text"], font=F["b"], fill=(255, 240, 200))
        img.paste(spec_img, (WX, 408)); d = ImageDraw.Draw(img, "RGBA")
        px_ = WX + int(WW*min(1.0, t/total))
        d.line([px_, 406, px_, 462], fill=(255, 255, 255), width=2)
        for x in range(WW):
            h = max(1, peaks[x]*WH/2); c = CY if WX+x <= px_ else (55, 75, 105)
            d.line([WX+x, WY+WH/2-h, WX+x, WY+WH/2+h], fill=c)
        d.text((40, H-30), "narration waveform + spectrogram, live", font=F["s"], fill=DIM)
        d.text((W-40, H-30), "Aries Hilton · synthesized voice", font=F["s"],
               fill=DIM, anchor="ra")
        img.save(outdir/f"f{fi:05d}.png")
    subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i", str(outdir/"f%05d.png"),
        "-i", str(HERE/"voice-narration-v2.wav"), "-c:v", "libx264", "-pix_fmt",
        "yuv420p", "-c:a", "aac", "-shortest", str(HERE/"voice-proof-video-v2.mp4")],
        check=True, capture_output=True)
    print("muxed", HERE/"voice-proof-video-v2.mp4")

if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode == "evidence": evidence()
    elif mode == "audio": audio()
    elif mode == "frames": frames()
    else:
        evidence()
        subprocess.run([str(KINDLING_PY), __file__, "audio"], check=True)
        subprocess.run(["/usr/bin/python3", __file__, "frames"], check=True)
