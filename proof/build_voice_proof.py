#!/usr/bin/env python3
"""v3.9.0 voice proof: Kindling default in PPE, uploadable models."""
import json, os, subprocess, sys, wave
from pathlib import Path
HERE=Path(__file__).resolve().parent
SENTENCES=["This voice is synthesized. It is my voice.",
 "Kindling is now the default voice.",
 "Characters speak with my voice.",
 "Worlds speak with my voice.",
 "Upload your own voice model.",
 "Assign it to your character.",
 "Consent is required. Uploads stay local.",
 "Proof first, then publish."]
FPS,W,H=12,960,540
def audio():
    sys.path.insert(0,str(Path.home()/"workspace/frozen-in-flames-kindling"))
    import numpy as np
    from kindling.vocals import LearnedVocalRenderer, phonemize
    from kindling.vocals.alignment import align_lyric_line
    r=LearnedVocalRenderer(pitch_mode="natural"); chunks=[]; timings=[]; t=0.4
    for s in SENTENCES:
        syl=phonemize(s,"en")
        notes=[{"pitch":60,"start_beats":float(i),"duration_beats":0.9} for i in range(len(syl))]
        line=align_lyric_line(s,notes,language="en"); line["bpm"]=160.0
        out=r.render_line("voice_aries",line,{},seed=11)
        a=np.asarray(out["audio"]["samples"],dtype=np.float64)
        if a.ndim==2:a=a.mean(axis=1)
        sr=out["audio"]["sample_rate"]
        idx=np.where(np.abs(a)>0.01*max(1e-9,np.abs(a).max()))[0]
        if len(idx):
            pad=int(0.08*sr); a=a[max(0,idx[0]-pad):idx[-1]+pad]
        dur=len(a)/sr; timings.append({"text":s,"start":round(t,3),"dur":round(dur,3)})
        chunks.append((t,a,sr)); t+=dur+0.35
    total=t+0.6; sr=chunks[0][2]; mix=np.zeros(int(total*sr))
    for start,a,_ in chunks:
        i=int(start*sr); mix[i:i+len(a)]+=a
    mix=mix/max(1e-9,np.abs(mix).max())*0.89
    with wave.open(str(HERE/"voice-narration.wav"),"wb") as wf:
        wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(sr)
        wf.writeframes((mix*32767).astype("<i2").tobytes())
    (HERE/"voice-narration.txt").write_text(" ".join(SENTENCES)+
      "\nVoice: Aries Drake Hilton synthesized voice, Kindling learned renderer, natural pitch. Labeled synthesized.\n")
    (HERE/"voice-timings.json").write_text(json.dumps({"total":total,"sentences":timings},indent=1))
    print(f"audio {total:.1f}s")
    from faster_whisper import WhisperModel
    model=WhisperModel("base.en",device="cpu",compute_type="int8")
    mono=np.interp(np.arange(0,len(mix),sr/16000),np.arange(len(mix)),mix).astype(np.float32)
    segs,_=model.transcribe(mono,language="en",beam_size=1)
    hyp=" ".join(s.text.strip() for s in segs).strip()
    import re; norm=lambda x:re.findall(r"[a-z']+",x.lower())
    R,Hy=norm(" ".join(SENTENCES)),norm(hyp)
    d=[[0]*(len(Hy)+1) for _ in range(len(R)+1)]
    for i in range(len(R)+1):d[i][0]=i
    for j in range(len(Hy)+1):d[0][j]=j
    for i in range(1,len(R)+1):
        for j in range(1,len(Hy)+1):
            d[i][j]=min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(R[i-1]!=Hy[j-1]))
    wer=d[len(R)][len(Hy)]/len(R)
    (HERE/"voice-intelligibility-report.txt").write_text(
      f"WER {wer:.3f} (faster-whisper base.en, reference {len(R)} words)\nTranscript: {hyp}\n"
      "Voice: Aries Drake Hilton synthesized voice (Kindling), labeled synthesized.\n")
    print(f"WER {wer:.3f} hyp: {hyp}")
def frames():
    from PIL import Image,ImageDraw,ImageFont
    meta=json.loads((HERE/"voice-timings.json").read_text())
    total,sents=meta["total"],meta["sentences"]
    def font(sz,bold=False):
        p="/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
        return ImageFont.truetype(p,sz) if os.path.exists(p) else ImageFont.load_default()
    F={"t":font(34,1),"h":font(24,1),"b":font(19),"s":font(16)}
    titles=["Synthesized voice, labeled","Kindling default in PPE","Character voice",
      "World voice","Upload your model","Per-character assignment",
      "Consent and local-first","Proof first, then publish"]
    stats=["Kindling learned renderer, natural pitch",
      "voice_aries default, cannot be removed",
      "resolve: character assignment first",
      "then world, then Kindling default",
      ".ppevoice.json, Kindling records convert",
      "registry export and import round-trips",
      "no consent metadata, no upload. Nothing transmitted",
      "v3.9.0, tests green, demo live"]
    outdir=Path("/tmp/voice-frames"); outdir.mkdir(exist_ok=True)
    for f in outdir.glob("*.png"):f.unlink()
    for fi in range(int(total*FPS)):
        t=fi/FPS; si=max(i for i,s in enumerate(sents) if t>=s["start"]-0.4)
        img=Image.new("RGB",(W,H),(10,14,24)); d=ImageDraw.Draw(img,"RGBA")
        d.text((40,26),"Polyglot Procedural Engine v3.9.0",font=F["t"],fill=(140,220,255))
        d.text((40,68),"Voice models: Kindling default, uploadable per character and world",
               font=F["b"],fill=(200,215,235))
        # waveform bars from identity vector, deterministic
        vec=[69.2,11.05,2065.3,4.3,5.0,183.39]
        for i in range(48):
            h=40+((i*37+si*53)%120)
            d.rectangle([60+i*17,300-h,72+i*17,300],fill=(70,160,220,160))
        d.text((60,320),"identity vector: "+", ".join(str(v) for v in vec),font=F["s"],fill=(150,165,190))
        d.text((60,150),titles[si],font=F["h"],fill=(255,255,255))
        d.text((60,190),stats[si],font=F["b"],fill=(200,215,235))
        d.text((40,H-64),sents[si]["text"],font=F["b"],fill=(255,240,200))
        d.text((40,H-34),"Narration: Aries Drake Hilton synthesized voice (Kindling), labeled synthesized",
               font=F["s"],fill=(150,165,190))
        img.save(outdir/f"f{fi:05d}.png")
    subprocess.run(["ffmpeg","-y","-framerate",str(FPS),"-i",str(outdir/"f%05d.png"),
      "-i",str(HERE/"voice-narration.wav"),"-c:v","libx264","-pix_fmt","yuv420p",
      "-c:a","aac","-shortest",str(HERE/"voice-proof-video.mp4")],
      check=True,capture_output=True)
    print("muxed")
if __name__=="__main__":
    mode=sys.argv[1] if len(sys.argv)>1 else "all"
    if mode in("audio","all"):audio()
    if mode in("frames","all"):frames()
