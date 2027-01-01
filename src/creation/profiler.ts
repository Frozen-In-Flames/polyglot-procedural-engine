// Profiler/debug overlay data + standalone cook. Overlay renders behind
// the closed creation menu; cook emits a single-file HTML player with
// the project embedded (no editor, no external assets).
export interface FrameSample{frameMs:number;cpuMs:number;gpuMs:number;audioMs:number;entities:number;seed:number}
export class Profiler{private s:FrameSample[]=[];
 push(x:FrameSample){this.s.push(x);if(this.s.length>240)this.s.shift()}
 summary(){const n=this.s.length||1,avg=(k:keyof FrameSample)=>this.s.reduce((a,b)=>a+(b[k] as number),0)/n;
  return{frames:this.s.length,frameMs:avg('frameMs'),cpuMs:avg('cpuMs'),gpuMs:avg('gpuMs'),audioMs:avg('audioMs'),
   overBudget:this.s.filter(x=>x.frameMs>11.1).length,seed:this.s[this.s.length-1]?.seed??0,entities:this.s[this.s.length-1]?.entities??0}}
 overlayText(bounds:{id:string;radius:number}[]=[]){const s=this.summary();
  return[`frame ${s.frameMs.toFixed(2)}ms cpu ${s.cpuMs.toFixed(2)} gpu ${s.gpuMs.toFixed(2)} audio ${s.audioMs.toFixed(2)}`,
   `over 11.1ms XR budget: ${s.overBudget}/${s.frames} seed ${s.seed} entities ${s.entities}`,
   ...bounds.map(b=>`collider ${b.id} r=${b.radius}`)].join('\n')}}
export function cookStandalone(projectJson:string,title='Polyglot Game'):string{
 const safe=projectJson.replace(/</g,'\\u003c');
 return `<!doctype html><meta charset=utf-8><title>${title}</title><body style="margin:0;background:#0b0e1a;color:#e8ecff;font-family:system-ui"><canvas id=c style="width:100vw;height:100vh;display:block"></canvas><script>const PROJECT=${safe};const x=document.getElementById('c').getContext('2d');function draw(t){x.fillStyle='#0b0e1a';x.fillRect(0,0,innerWidth,innerHeight);x.fillStyle='#e8ecff';x.font='20px system-ui';x.fillText(PROJECT.name||'Polyglot Game',24,40);requestAnimationFrame(draw)}requestAnimationFrame(draw)</script>`}
