import subprocess, os
V='/tmp/livecap/video/'
segs=[
 ('page@24529a220eddbe2db32af97786057448.webm',6,4.17,'Polyglot Procedural Engine - running live'),
 ('page@24529a220eddbe2db32af97786057448.webm',16,6.50,'First Light - zero asset files, generated in code'),
 ('page@9e59f4195be373bd39f5acc6af695e40.webm',20,5.15,'Living world - heartbeat 60 Hz'),
 ('page@d3db1190dee31efeb6f114d6a6374e2b.webm',5,5.23,'Inverse rendering - RMSE 7.4e-4, coverage 1.0'),
 ('page@802292bfb586e935b362a8d108deb4d6.webm',30,5.16,'Director Mode - record, replay from seed'),
 ('page@fe951725bf964d5c931b30d9a095fb63.webm',4,4.48,'voice_aries - default character and world voice'),
 ('page@496408a3e49fd61e389982a55b4d0b19.webm',6,5.38,'Guided order - relevance-ranked steps'),
 ('page@24529a220eddbe2db32af97786057448.webm',34,4.33,'Worlds, characters, voice, gameplay'),
]
font='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
inputs=[]; filt=[]
for i,(f,ss,dur,chip) in enumerate(segs):
    inputs += ['-ss',str(ss),'-t',str(dur*2),'-i',V+f]
    chip_e=chip.replace(':','\\:').replace(',','\\,')
    filt.append(f"[{i}:v]setpts=PTS/2,fps=24,scale=960:540,drawtext=fontfile={font}:text='{chip_e}':fontsize=19:fontcolor=white:borderw=2:bordercolor=black@0.7:x=18:y=h-36,drawtext=fontfile={font}:text='Aries Hilton synthesized voice':fontsize=13:fontcolor=white@0.85:borderw=1:bordercolor=black@0.7:x=w-tw-14:y=12[v{i}]")
filt.append(''.join(f'[v{i}]' for i in range(len(segs)))+f'concat=n={len(segs)}:v=1:a=0[v]')
cmd=['ffmpeg','-y','-v','error']+inputs+['-i','/tmp/livecap/narration.wav','-filter_complex',';'.join(filt),'-map','[v]','-map',f'{len(segs)}:a','-c:v','libx264','-pix_fmt','yuv420p','-crf','20','-c:a','aac','-b:a','128k','-movflags','+faststart','-shortest','/tmp/livecap/engine-running-proof.mp4']
subprocess.run(cmd,check=True)
print('done')
