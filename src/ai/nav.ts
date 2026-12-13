// Navigation: A* over an occupancy grid derived from a world/level,
// line-of-sight path smoothing, and a steering agent. This is the
// missing "characters can get there" layer between a playable level
// (BSP/entities) and a living game (NPCs, companions, enemies).
export interface NavGrid { width:number; height:number; cell:number;
  blocked:Uint8Array; origin:[number,number]; }
export function navFromBlocked(width:number,height:number,cell:number,
  blockedCells:[number,number][],origin:[number,number]=[0,0]):NavGrid{
  const blocked=new Uint8Array(width*height);
  for(const [x,y] of blockedCells) if(x>=0&&y>=0&&x<width&&y<height)
    blocked[y*width+x]=1;
  return {width,height,cell,blocked,origin};}
/** Build a nav grid from world-space obstacle boxes (brushes). */
export function navFromBoxes(boxes:{min:[number,number,number];
  max:[number,number,number]}[],cell=0.5,pad=0.35):NavGrid{
  if(!boxes.length) return navFromBlocked(1,1,cell,[]);
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  for(const b of boxes){minX=Math.min(minX,b.min[0]);minZ=Math.min(minZ,b.min[2]);
    maxX=Math.max(maxX,b.max[0]);maxZ=Math.max(maxZ,b.max[2]);}
  const width=Math.max(1,Math.ceil((maxX-minX)/cell));
  const height=Math.max(1,Math.ceil((maxZ-minZ)/cell));
  const blocked=new Uint8Array(width*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const wx=minX+(x+0.5)*cell, wz=minZ+(y+0.5)*cell;
    for(const b of boxes){
      // Only boxes that block a standing agent (not floor slabs).
      if(b.max[1]<=0.45) continue;
      if(wx>b.min[0]-pad&&wx<b.max[0]+pad&&wz>b.min[2]-pad&&wz<b.max[2]+pad){
        blocked[y*width+x]=1;break;}}}
  return {width,height,cell,blocked,origin:[minX,minZ]};}
const idx=(g:NavGrid,x:number,y:number)=>y*g.width+x;
export const navCell=(g:NavGrid,wx:number,wz:number):[number,number]=>
  [Math.floor((wx-g.origin[0])/g.cell),Math.floor((wz-g.origin[1])/g.cell)];
export const navWorld=(g:NavGrid,x:number,y:number):[number,number]=>
  [g.origin[0]+(x+0.5)*g.cell,g.origin[1]+(y+0.5)*g.cell];
export function navWalkable(g:NavGrid,x:number,y:number){
  return x>=0&&y>=0&&x<g.width&&y<g.height&&!g.blocked[idx(g,x,y)];}
function nearestWalkable(g:NavGrid,x:number,y:number):[number,number]|null{
  if(navWalkable(g,x,y))return[x,y];
  for(let r=1;r<Math.max(g.width,g.height);r++)
    for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)
      if(navWalkable(g,x+dx,y+dy))return[x+dx,y+dy];
  return null;}
/** A* (8-connected, no corner cutting). Returns world waypoints or null. */
export function findPath(g:NavGrid,from:[number,number],
  to:[number,number]):[number,number][]|null{
  const s0=navCell(g,from[0],from[1]), t0=navCell(g,to[0],to[1]);
  const s=nearestWalkable(g,s0[0],s0[1]), t=nearestWalkable(g,t0[0],t0[1]);
  if(!s||!t)return null;
  const W=g.width, open=new Map<number,number>(), came=new Map<number,number>();
  const gs=new Map<number,number>([[idx(g,s[0],s[1]),0]]);
  const h=(x:number,y:number)=>Math.hypot(x-t[0],y-t[1]);
  open.set(idx(g,s[0],s[1]),h(s[0],s[1]));
  const dirs=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],
    [1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
  while(open.size){
    let cur=-1,best=Infinity;
    for(const [k,v] of open) if(v<best){best=v;cur=k;}
    open.delete(cur);
    const cx=cur%W, cy=Math.floor(cur/W);
    if(cx===t[0]&&cy===t[1]){
      const cells:[number,number][]=[];let k=cur;
      while(k!==undefined){cells.push([k%W,Math.floor(k/W)]);
        k=came.get(k) as number; if(k===undefined)break;}
      cells.reverse();
      return smoothPath(g,cells.map(([x,y])=>navWorld(g,x,y)));}
    for(const [dx,dy,cost] of dirs){
      const nx=cx+dx,ny=cy+dy;
      if(!navWalkable(g,nx,ny))continue;
      if(dx&&dy&&(!navWalkable(g,cx+dx,cy)||!navWalkable(g,cx,cy+dy)))continue;
      const nk=idx(g,nx,ny), ng=(gs.get(cur)??Infinity)+cost;
      if(ng<(gs.get(nk)??Infinity)){gs.set(nk,ng);came.set(nk,cur);
        open.set(nk,ng+h(nx,ny));}}}
  return null;}
function los(g:NavGrid,a:[number,number],b:[number,number]){
  const steps=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(g.cell*0.4)));
  for(let i=0;i<=steps;i++){const t=i/steps;
    const [x,y]=navCell(g,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t);
    if(!navWalkable(g,x,y))return false;}
  return true;}
export function smoothPath(g:NavGrid,pts:[number,number][]){
  if(pts.length<3)return pts;
  const out=[pts[0]];let i=0;
  while(i<pts.length-1){let j=pts.length-1;
    while(j>i+1&&!los(g,pts[i],pts[j]))j--;
    out.push(pts[j]);i=j;}
  return out;}
/** Steering agent that follows a path; deterministic fixed-step. */
export class NavAgent{
  pos:[number,number]; speed:number; path:[number,number][]=[]; wp=0;
  constructor(pos:[number,number],speed=2.2){this.pos=[...pos];this.speed=speed;}
  goTo(g:NavGrid,to:[number,number]){const p=findPath(g,this.pos,to);
    if(!p)return false;this.path=p;this.wp=p.length>1?1:0;return true;}
  get arrived(){return this.wp>=this.path.length;}
  step(dt:number){if(this.arrived)return this.pos;
    const t=this.path[this.wp];
    const dx=t[0]-this.pos[0],dz=t[1]-this.pos[1],d=Math.hypot(dx,dz);
    const move=this.speed*dt;
    if(d<=move){this.pos=[...t];this.wp++;}
    else this.pos=[this.pos[0]+dx/d*move,this.pos[1]+dz/d*move];
    return this.pos;}}
