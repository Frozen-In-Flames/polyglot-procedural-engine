// Synesthesia horror: sound reveals color, a blind monster hunts by
// the same sound. Zero assets: acoustic propagation, occlusion,
// echolocation, and the color field are computed at runtime.
export interface Vec{x:number;y:number}
export interface SoundEvent{position:Vec;levelDb:number;frequencyHz:number;kind:string}
export function pitchToHue(frequencyHz:number):number{const octaves=Math.log2(Math.max(20,frequencyHz)/55);return ((octaves*70)%360+360)%360}
export function receivedLevelDb(event:SoundEvent,listener:Vec,wallsCrossed=0):number{const d=Math.max(0.5,Math.hypot(event.position.x-listener.x,event.position.y-listener.y));return event.levelDb-20*Math.log10(d)-12*wallsCrossed}
export function wallsCrossed(grid:string[],a:Vec,b:Vec):number{let count=0,last='';const steps=64;for(let i=1;i<steps;i++){const x=Math.floor(a.x+(b.x-a.x)*i/steps),y=Math.floor(a.y+(b.y-a.y)*i/steps);const cell=grid[y]?.[x]||'#';if(cell==='#'&&last!=='#')count++;last=cell}return count}
export class MonsterHearing{target:Vec|null=null;alertness=0;
 hear(event:SoundEvent,monster:Vec,grid:string[]):number{const level=receivedLevelDb(event,monster,wallsCrossed(grid,event.position,monster));if(level>35){this.target={...event.position};this.alertness=Math.min(1,this.alertness+(level-35)/40)}return level}
 decay(dt:number){this.alertness=Math.max(0,this.alertness-dt*0.05);if(this.alertness===0)this.target=null}}
export class ColorField{private cells=new Map<string,{hue:number;energy:number}>();
 paint(position:Vec,hue:number,energy:number,radius=3){for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){const d=Math.hypot(x,y);if(d>radius)continue;const key=`${Math.floor(position.x)+x},${Math.floor(position.y)+y}`;const falloff=energy/(1+d*d);const old=this.cells.get(key);this.cells.set(key,{hue,energy:Math.min(1,(old?.energy||0)+falloff)})}}
 decay(dt:number){for(const[k,v]of this.cells){v.energy*=Math.exp(-dt*0.7);if(v.energy<0.01)this.cells.delete(k)}}
 sample(x:number,y:number){return this.cells.get(`${Math.floor(x)},${Math.floor(y)}`)}}
export function proceduralMaze(seed=7,width=21,height=15):string[]{let s=seed;const rnd=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff};
 const grid=Array.from({length:height},()=>Array(width).fill('#'));const carve=(x:number,y:number)=>{grid[y][x]='.';for(const[dx,dy]of[[2,0],[-2,0],[0,2],[0,-2]].sort(()=>rnd()-0.5)){const nx=x+dx,ny=y+dy;if(nx>0&&ny>0&&nx<width-1&&ny<height-1&&grid[ny][nx]==='#'){grid[y+dy/2][x+dx/2]='.';carve(nx,ny)}}};carve(1,1);grid[height-2][width-2]='E';return grid.map(r=>r.join(''))}
