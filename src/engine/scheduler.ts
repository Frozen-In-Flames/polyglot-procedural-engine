// Frame-budget generation scheduler: incremental procedural work sliced
// to a per-frame millisecond budget so XR frame rate never drops for a
// generation pass. Clock injected for deterministic tests.
export interface GenJob<T=unknown>{id:string;priority:number;costMs:number;run:()=>T}
export class FrameBudgetScheduler{
 private q:GenJob[]=[];cache=new Map<string,unknown>();done:string[]=[];
 constructor(public budgetMs=4,private now:()=>number=()=>performance.now()){}
 enqueue<T>(j:GenJob<T>){if(this.cache.has(j.id))return false;this.q.push(j as GenJob);this.q.sort((a,b)=>b.priority-a.priority);return true}
 prewarm<T>(jobs:GenJob<T>[]){let n=0;for(const j of jobs)if(this.enqueue(j))n++;return n}
 /** Run queued jobs until budget exhausted; always runs >=1 job (progress). Returns ms spent (injected clock). */
 tick():number{const start=this.now();let ran=0;
  while(this.q.length){const j=this.q[0];const spent=this.now()-start;
   if(ran>0&&spent+j.costMs>this.budgetMs)break;
   this.q.shift();this.cache.set(j.id,j.run());this.done.push(j.id);ran++;}
  return this.now()-start}
 get pending(){return this.q.length}
}
export type Lod='full'|'reduced'|'culled';
/** LOD/culling by distance + frame pressure. Deterministic pure function. */
export function lodFor(distanceM:number,frameMs:number,targetMs=11.1):Lod{
 if(distanceM>120)return'culled';
 if(distanceM>40||frameMs>targetMs)return'reduced';
 return'full'}
