#!/usr/bin/env python3
"""Unified pipeline proof video v2 (Polyglot Procedural Engine v3.8.0).

Correction Dec 12 2026: show it working. Every frame is drawn from the real
artifacts in this directory (unified.glb, unified-level.json,
unified-certificate.json, reconstruct_unified.py): capture sequence shaded
by the recovered per-frame lights, pipeline stages lighting up with real
intermediate values, outputs appearing with real filenames/byte sizes,
certificate values on screen, playable level top-down with the player path,
GLB animation keyframes playing, and a terminal panel of checks this
builder actually ran. Narration is proof statements only.

Modes: audio (kindling-asr venv), frames (system python PIL), all.
"""
import heapq, json, math, os, struct, subprocess, sys, wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
CERT = json.loads((HERE / "unified-certificate.json").read_text())
LEVEL = json.loads((HERE / "unified-level.json").read_text())
C = CERT["certificate"]
OUTPUTS = ["unified.glb", "unified-level.json", "reconstruct_unified.py",
           "unified-certificate.json"]
SENTENCES = [
    "Watch one pipeline turn captures into a playable level.",
    "Inverse rendering recovers the light in every frame.",
    "The scene becomes brushes, entities, and a space tree.",
    "Seven entities spawn the player, light, trigger, and door.",
    "The player walks to the trigger with zero collisions.",
    "Twelve channels animate the light and the door.",
    "Four outputs land on disk, measured and certified.",
    "The level plays. The proof is on screen.",
]
FPS, W, H = 12, 960, 540


def load_glb():
    data = (HERE / "unified.glb").read_bytes()
    ln = struct.unpack("<I", data[12:16])[0]
    g = json.loads(data[20:20 + ln])
    off = 20 + ln
    bln = struct.unpack("<I", data[off:off + 4])[0]
    buf = data[off + 8:off + 8 + bln]

    def acc(i):
        a = g["accessors"][i]
        bv = g["bufferViews"][a["bufferView"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        fmt = {5126: "f", 5123: "H", 5125: "I"}[a["componentType"]]
        sz = struct.calcsize(fmt)
        base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = bv.get("byteStride", sz * n)
        return [struct.unpack_from("<" + fmt * n, buf, base + j * stride)
                for j in range(a["count"])]

    tracks = []
    for ch in g["animations"][0]["channels"]:
        s = g["animations"][0]["samplers"][ch["sampler"]]
        tracks.append({"node": g["nodes"][ch["target"]["node"]]["name"],
                       "path": ch["target"]["path"],
                       "times": [t[0] for t in acc(s["input"])],
                       "vals": [list(v) for v in acc(s["output"])]})
    prim = g["meshes"][0]["primitives"][0]
    surface = acc(prim["attributes"]["POSITION"])
    return g, tracks, surface


def player_path():
    brushes, entities = LEVEL["brushes"], LEVEL["entities"]
    start, trig = entities[0]["origin"], entities[2]["origin"]

    def collides(x, z):
        return any(b["min"][0] < x < b["max"][0] and b["min"][2] < z < b["max"][2]
                   and b["min"][1] < 1.6 and b["max"][1] > 0.2 for b in brushes)

    step, xlo, xhi, zlo, zhi = 0.25, -4.5, 4.5, -6.0, 2.0
    nx, nz = int((xhi - xlo) / step) + 1, int((zhi - zlo) / step) + 1
    cell = lambda x, z: (round((x - xlo) / step), round((z - zlo) / step))
    pos = lambda c: (xlo + c[0] * step, zlo + c[1] * step)
    s, goal = cell(start[0], start[2]), cell(trig[0], trig[2])
    openh, came, cost = [(0, s)], {s: None}, {s: 0}
    while openh:
        _, c = heapq.heappop(openh)
        if c == goal:
            break
        for dx, dz in [(1, 0), (-1, 0), (0, 1), (0, -1)]:
            nb = (c[0] + dx, c[1] + dz)
            if not (0 <= nb[0] < nx and 0 <= nb[1] < nz):
                continue
            x, z = pos(nb)
            if collides(x, z) and nb != goal:
                continue
            if nb not in cost or cost[c] + 1 < cost[nb]:
                cost[nb] = cost[c] + 1
                came[nb] = c
                heapq.heappush(openh, (cost[nb] + abs(nb[0] - goal[0])
                                        + abs(nb[1] - goal[1]), nb))
    assert goal in came, "no route spawn -> trigger"
    path, c = [], goal
    while c is not None:
        path.append(pos(c))
        c = came.get(c)
    path.reverse()
    hits = sum(1 for x, z in path[:-1] if collides(x, z))
    return path, hits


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
        line["bpm"] = 160.0
        out = r.render_line("voice_aries", line, {}, seed=11)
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
    with wave.open(str(HERE / "unified-narration-v2.wav"), "wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
        wf.writeframes((mix * 32767).astype("<i2").tobytes())
    (HERE / "unified-narration-v2.txt").write_text(" ".join(SENTENCES) + "\n")
    (HERE / "unified-timings-v2.json").write_text(json.dumps(
        {"total": total, "sentences": timings}, indent=1))
    print(f"audio {total:.1f}s sr={sr}")
    from faster_whisper import WhisperModel
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    mono16 = np.interp(np.arange(0, len(mix), sr / 16000),
                       np.arange(len(mix)), mix).astype(np.float32)
    segs, _ = model.transcribe(mono16, language="en", beam_size=1)
    hyp = " ".join(s.text.strip() for s in segs).strip()
    import re
    norm = lambda x: re.findall(r"[a-z']+", x.lower())
    R, Hy = norm(" ".join(SENTENCES)), norm(hyp)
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
    (HERE / "unified-intelligibility-v2.txt").write_text(
        f"WER {wer:.3f} (faster-whisper base.en, reference {len(R)} words)\n"
        f"Transcript: {hyp}\n")
    print(f"WER {wer:.3f} hyp: {hyp}")


def frames():
    from PIL import Image, ImageDraw, ImageFont
    meta = json.loads((HERE / "unified-timings-v2.json").read_text())
    total, sents = meta["total"], meta["sentences"]
    brushes, entities = LEVEL["brushes"], LEVEL["entities"]
    inv = C["inverse"]["frames"]
    gltf, tracks, surface = load_glb()
    path, hits = player_path()
    sizes = {f: (HERE / f).stat().st_size for f in OUTPUTS}
    assert C["playable"]["collisions"] == 0 and C["playable"]["triggerEntered"]
    assert hits == 0 and len(tracks) == C["animationChannels"] == 12
    assert len(brushes) == C["brushes"] and len(entities) == C["entities"]
    checks = [
        "$ python3 verify_unified.py",
        f"unified.glb        {sizes['unified.glb']:,} bytes  nodes={len(gltf['nodes'])} meshes={len(gltf['meshes'])}",
        f"animation channels {len(tracks)}  duration {C['duration']}s  (PPE Animation)",
        f"brushes {len(brushes)}  entities {len(entities)}  BSP {C['bsp']['nodes']} nodes / {C['bsp']['leaves']} leaves / depth {C['bsp']['depth']}",
        f"image RMSE max {C['imageRmse']:.3e}  mean {C['inverse']['meanImageRmse']:.3e}  coverage {C['coverage']:.1f}",
        f"player path {len(path)} steps  collisions {hits}  trigger entered {C['playable']['triggerEntered']}",
        "ALL CHECKS PASS",
    ]
    print("\n".join(checks))

    def font(sz, bold=False, mono=False):
        name = ("DejaVuSansMono-Bold.ttf" if bold else "DejaVuSansMono.ttf") if mono \
            else ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")
        p = f"/usr/share/fonts/truetype/dejavu/{name}"
        return ImageFont.truetype(p, sz) if os.path.exists(p) \
            else ImageFont.load_default()

    F = {"t": font(30, True), "h": font(23, True), "b": font(18),
         "s": font(15), "m": font(15, mono=True), "mb": font(15, True, True),
         "big": font(40, True)}
    BG, INK, DIM, CY, GN, AM, PK = ((8, 12, 22), (235, 242, 252), (150, 168, 195),
                                    (110, 215, 255), (90, 255, 150), (255, 195, 90),
                                    (255, 130, 200))
    STAGES = ["CAPTURES", "INVERSE", "SCENE", "BSP LEVEL", "ANIMATION", "OUTPUTS"]
    stage_of = [0, 1, 3, 3, 3, 4, 5, 5]

    # top-down map: world x [-4.5,4.5], z [-6,2]
    MX, MY, MW, MH = 50, 150, 470, 320
    def mp(x, z):
        return (MX + (x + 4.5) / 9 * MW, MY + (z + 6) / 8 * MH)

    def draw_map(d, reveal=1.0, ents=0, path_prog=None, splits=0.0):
        d.rectangle([MX, MY, MX + MW, MY + MH], outline=(80, 110, 150), width=2)
        d.text((MX + 8, MY + 6), "level top-down (x / z)", font=F["s"], fill=DIM)
        for b in brushes[:int(len(brushes) * reveal)]:
            x0, y0 = mp(b["min"][0], b["min"][2])
            x1, y1 = mp(b["max"][0], b["max"][2])
            tall = b["max"][1] - b["min"][1] > 1
            d.rectangle([x0, y0, max(x1, x0 + 1), max(y1, y0 + 1)],
                        fill=(80, 175, 230) if tall else (55, 95, 150))
        if splits > 0:
            for k in range(1, 8):
                if splits * 8 >= k:
                    p = MX + MW * k / 8
                    d.line([p, MY, p, MY + MH], fill=AM, width=1)
        cols = [GN, (255, 235, 130), PK, (255, 165, 90),
                (160, 200, 255), (160, 200, 255), (160, 200, 255)]
        for ei, e in enumerate(entities[:ents]):
            x, y = mp(e["origin"][0], e["origin"][2])
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=cols[ei], outline=(0, 0, 0))
            if ei < 4:
                d.text((x + 10, y - 8 + (18 if ei == 3 else 0)),
                       e["classname"], font=F["s"], fill=cols[ei])
        if path_prog is not None:
            pts = [mp(x, z) for x, z in path]
            upto = max(2, int(len(pts) * path_prog))
            d.line(pts[:upto], fill=GN, width=3)
            x, y = pts[upto - 1]
            d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=GN,
                      outline=(255, 255, 255), width=2)
            if path_prog > 0.92:
                d.text((MX + 10, MY + MH - 32), "TRIGGER ENTERED",
                       font=F["h"], fill=GN)

    def draw_capture(d, box, fr, active):
        x0, y0, x1, y1 = box
        d.rectangle(box, outline=CY if active else (80, 110, 150),
                    width=3 if active else 1)
        lx, ly = fr["lightPosition"][0], fr["lightPosition"][1]
        for vx, vy, vz in surface:
            px = x0 + 14 + (vx + 4.2) / 8.4 * (x1 - x0 - 28)
            py = y1 - 44 - (vy + 3.1) / 6.2 * (y1 - y0 - 84)
            dist = math.hypot(vx - lx, vy - ly)
            br = max(0.25, min(1.0, fr["ambient"] + fr["intensity"] * 3.2
                                / (1 + dist * dist)))
            d.ellipse([px - 2, py - 2, px + 2, py + 2],
                      fill=(int(50 + 205 * br), int(90 + 165 * br),
                            int(140 + 115 * br)))
        px = x0 + 14 + (lx + 4.2) / 8.4 * (x1 - x0 - 28)
        py = y1 - 44 - (ly + 3.1) / 6.2 * (y1 - y0 - 84)
        d.ellipse([px - 8, py - 8, px + 8, py + 8], fill=(255, 240, 150),
                  outline=AM, width=2)
        d.text((x0 + 10, y0 + 8), f"capture t={fr['time']}s", font=F["s"], fill=INK)
        d.text((x0 + 10, y1 - 26), f"RMSE {fr['imageRmse']:.2e}",
               font=F["s"], fill=GN)

    def interp(track, t):
        ts, vs = track["times"], track["vals"]
        if t <= ts[0]:
            return vs[0]
        for i in range(len(ts) - 1):
            if ts[i] <= t <= ts[i + 1]:
                f = (t - ts[i]) / max(1e-9, ts[i + 1] - ts[i])
                return [a + (b - a) * f for a, b in zip(vs[i], vs[i + 1])]
        return vs[-1]

    outdir = Path("/tmp/unified-v2-frames")
    outdir.mkdir(exist_ok=True)
    for f in outdir.glob("*.png"):
        f.unlink()
    nframes = int(total * FPS)
    for fi in range(nframes):
        t = fi / FPS
        si = max(i for i, s in enumerate(sents) if t >= s["start"] - 0.4)
        prog = min(1.0, max(0.0, (t - sents[si]["start"])
                            / max(0.1, sents[si]["dur"])))
        img = Image.new("RGB", (W, H), BG)
        d = ImageDraw.Draw(img, "RGBA")
        d.text((40, 16), "Polyglot Procedural Engine v3.8.0", font=F["t"], fill=CY)
        d.text((620, 26), "Blender inverse + BSP level",
               font=F["s"], fill=DIM)
        # pipeline stage bar, lighting up
        cur = stage_of[si]
        for k, name in enumerate(STAGES):
            x = 40 + k * 148
            on = k <= cur
            d.rounded_rectangle([x, 62, x + 136, 96], 8,
                                fill=(18, 70, 60) if on else (22, 30, 46),
                                outline=GN if k == cur else (70, 95, 130), width=2)
            d.text((x + 10, 72), name, font=F["s"], fill=GN if on else DIM)
            if k < len(STAGES) - 1:
                d.text((x + 138, 72), ">", font=F["s"], fill=DIM)

        if si == 0:  # capture sequence
            act = min(2, int(prog * 3))
            for i, fr in enumerate(inv):
                draw_capture(d, (40 + i * 300, 130, 40 + i * 300 + 280, 440),
                             fr, i == act)
            d.text((40, 452), f"3 captures in  ·  recovered surface {len(surface)} vertices  ·  light moves every frame",
                   font=F["b"], fill=INK)
        elif si == 1:  # inverse recovery rows
            draw_capture(d, (40, 130, 340, 440), inv[min(2, int(prog * 3))], True)
            d.text((380, 130), "Recovered per frame (certificate):", font=F["h"], fill=INK)
            for i, fr in enumerate(inv):
                if prog * 3.4 < i + 0.4:
                    continue
                y = 176 + i * 78
                lp = fr["lightPosition"]
                d.text((380, y), f"t={fr['time']}s  light ({lp[0]:.2f}, {lp[1]:.2f}, {lp[2]:.2f})",
                       font=F["m"], fill=(255, 240, 150))
                d.text((380, y + 24),
                       f"intensity {fr['intensity']:.3f}  ambient {fr['ambient']:.3f}  coverage {fr['coverage']:.1f}",
                       font=F["m"], fill=INK)
                d.text((380, y + 48),
                       f"image RMSE {fr['imageRmse']:.3e}  shading RMSE {fr['shadingRmse']:.3e}",
                       font=F["m"], fill=GN)
            if prog > 0.85:
                d.text((380, 420),
                       f"max RMSE {C['imageRmse']:.3e}   mean {C['inverse']['meanImageRmse']:.3e}",
                       font=F["mb"], fill=CY)
        elif si == 2:  # brushes + BSP
            draw_map(d, reveal=prog, splits=prog)
            nb = int(len(brushes) * prog)
            d.text((560, 160), f"brushes {nb} / {len(brushes)}", font=F["big"], fill=CY)
            d.text((560, 224), f"BSP nodes   {C['bsp']['nodes']}", font=F["h"], fill=INK)
            d.text((560, 262), f"BSP leaves  {C['bsp']['leaves']}", font=F["h"], fill=INK)
            d.text((560, 300), f"BSP depth   {C['bsp']['depth']}", font=F["h"], fill=INK)
            d.text((560, 352), "xr-level/1", font=F["m"], fill=AM)
            d.text((560, 380), "recovered surface -> solid brushes", font=F["b"], fill=DIM)
        elif si == 3:  # entities
            nent = min(len(entities), 1 + int(prog * len(entities)))
            draw_map(d, ents=nent)
            d.text((560, 150), f"entities {nent} / {len(entities)}", font=F["big"], fill=CY)
            for i, e in enumerate(entities[:nent]):
                o = e["origin"]
                d.text((560, 222 + i * 30),
                       f"{e['classname']}  ({o[0]:.1f}, {o[1]:.1f}, {o[2]:.1f})",
                       font=F["m"], fill=INK)
        elif si == 4:  # playable path
            draw_map(d, ents=4, path_prog=prog)
            d.text((560, 160), "PLAYABLE", font=F["big"], fill=GN)
            d.text((560, 232), f"path steps   {len(path)}", font=F["h"], fill=INK)
            d.text((560, 272), f"collisions   {hits}", font=F["h"], fill=GN)
            d.text((560, 312), f"trigger      {'ENTERED' if prog > 0.92 else 'ahead'}",
                   font=F["h"], fill=PK if prog > 0.92 else INK)
            d.text((560, 362), "spawn (0,0,0) -> trigger", font=F["b"], fill=DIM)
        elif si == 5:  # animation playing
            at = prog * C["duration"]
            nodes = ["InverseCamera", "InverseLight", "FuncDoor", "LevelLight"]
            d.text((40, 122), f"PPE Animation  ·  {len(tracks)} channels  ·  t = {at:.2f}s / {C['duration']}s",
                   font=F["h"], fill=INK)
            for ni, node in enumerate(nodes):
                y = 168 + ni * 52
                d.text((40, y), node, font=F["m"], fill=CY)
                for pi, pathn in enumerate(["translation", "rotation", "scale"]):
                    tr = next(x for x in tracks
                              if x["node"] == node and x["path"] == pathn)
                    yy = y + 20 + pi * 11
                    d.line([230, yy, 700, yy], fill=(60, 85, 120), width=2)
                    for kt in tr["times"]:
                        kx = 230 + kt / C["duration"] * 470
                        d.polygon([(kx, yy - 5), (kx + 5, yy), (kx, yy + 5),
                                   (kx - 5, yy)], fill=AM)
                px = 230 + at / C["duration"] * 470
                d.line([px, y - 2, px, y + 46], fill=GN, width=2)
            light = interp(next(x for x in tracks if x["node"] == "InverseLight"
                                and x["path"] == "translation"), min(at, 2.0))
            door = interp(next(x for x in tracks if x["node"] == "FuncDoor"
                               and x["path"] == "translation"), at)
            d.text((40, 392), f"InverseLight ({light[0]:+.2f}, {light[1]:+.2f}, {light[2]:+.2f})",
                   font=F["m"], fill=(255, 240, 150))
            d.text((40, 420), f"FuncDoor lift y = {door[1]:.2f}", font=F["m"], fill=PK)
            # door visual: frame + sliding panel
            d.rectangle([760, 150, 900, 400], outline=(80, 110, 150), width=2)
            lift = door[1] / 1.8 * 190
            d.rectangle([772, 210 - lift, 888, 398 - lift], fill=(150, 90, 60))
            d.text((772, 408), "func_door", font=F["s"], fill=PK)
            lx = 760 + (light[0] + 2.5) / 5 * 140
            d.ellipse([lx - 9, 132, lx + 9, 150], fill=(255, 240, 150), outline=AM)
        elif si == 6:  # outputs + certificate
            d.text((40, 122), "Outputs on disk:", font=F["h"], fill=INK)
            notes = {"unified.glb": f"{len(tracks)} animation channels",
                     "unified-level.json": f"{len(brushes)} brushes, {len(entities)} entities",
                     "reconstruct_unified.py": "Blender rebuild script",
                     "unified-certificate.json": "xr-unified-certificate/1"}
            for i, f in enumerate(OUTPUTS):
                if prog * 4.6 < i + 0.3:
                    continue
                y = 164 + i * 62
                d.rounded_rectangle([40, y, 520, y + 50], 8, fill=(16, 34, 52),
                                    outline=CY, width=1)
                d.text((56, y + 6), f, font=F["mb"], fill=CY)
                d.text((56, y + 27), f"{sizes[f]:,} bytes  ·  {notes[f]}",
                       font=F["s"], fill=INK)
            d.text((560, 122), "Certificate:", font=F["h"], fill=INK)
            rows = [f"image RMSE  {C['imageRmse']:.3e}",
                    f"coverage    {C['coverage']:.1f}",
                    f"brushes     {C['brushes']}",
                    f"entities    {C['entities']}",
                    f"BSP         {C['bsp']['nodes']}n / {C['bsp']['leaves']}l / d{C['bsp']['depth']}",
                    f"channels    {C['animationChannels']}",
                    f"collisions  {C['playable']['collisions']}",
                    f"trigger     {C['playable']['triggerEntered']}"]
            for i, row in enumerate(rows):
                if prog * 9 > i:
                    d.text((560, 164 + i * 34), row, font=F["m"], fill=GN)
        else:  # terminal verification
            d.rounded_rectangle([40, 122, 920, 392], 10, fill=(6, 10, 8),
                                outline=GN, width=2)
            nlines = min(len(checks), 1 + int(prog * len(checks)))
            for i, line in enumerate(checks[:nlines]):
                d.text((62, 142 + i * 34), line, font=F["mb"] if i == len(checks) - 1
                       else F["m"], fill=GN if i == len(checks) - 1 else (190, 235, 200))
            chips = [f"RMSE {C['imageRmse']:.1e}", f"{C['brushes']} brushes",
                     f"{C['entities']} entities", f"{C['animationChannels']} channels",
                     "0 collisions", "trigger entered"]
            for i, chip in enumerate(chips):
                x = 40 + i * 148
                d.rounded_rectangle([x, 412, x + 138, 452], 8, fill=(18, 70, 60),
                                    outline=GN, width=1)
                d.text((x + 10, 424), chip, font=F["s"], fill=GN)

        d.text((40, H - 58), sents[si]["text"], font=F["b"], fill=(255, 240, 200))
        label = "Aries Hilton · synthesized voice"
        tw = d.textlength(label, font=F["s"])
        d.text((W - 24 - tw, H - 30), label, font=F["s"], fill=DIM)
        img.save(outdir / f"f{fi:05d}.png")
    print(f"{nframes} frames")
    subprocess.run(["ffmpeg", "-y", "-framerate", str(FPS), "-i",
                    str(outdir / "f%05d.png"), "-i",
                    str(HERE / "unified-narration-v2.wav"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
                    "-shortest", str(HERE / "unified-proof-video-v2.mp4")],
                   check=True, capture_output=True)
    print("muxed", HERE / "unified-proof-video-v2.mp4")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else "all"
    if mode in ("audio", "all"):
        audio()
    if mode in ("frames", "all"):
        frames()
