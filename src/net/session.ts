// Multiplayer session core: deterministic lockstep with input delay,
// per-tick checksums for desync detection, and a snapshot ring for
// rollback. Transport-agnostic (WebRTC data channel, WebSocket, or
// local loopback all carry the same packets), because PPE worlds are
// seed-plus-inputs and therefore replayable by construction.
export interface InputPacket{player:string;tick:number;input:number[];}
export interface Snapshot<S>{tick:number;state:S;checksum:number;}
export function checksumState(state:unknown):number{
  const s=JSON.stringify(state);let h=0x811c9dc5;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);
    h=Math.imul(h,0x01000193);}
  return h>>>0;}
export class LockstepSession<S>{
  tick=0; readonly inputDelay:number;
  private inputs=new Map<number,Map<string,number[]>>();
  private snapshots:Snapshot<S>[]=[];
  desyncs:{tick:number;local:number;remote:number}[]=[];
  constructor(readonly players:string[],
    private step:(state:S,inputs:Map<string,number[]>,tick:number)=>S,
    private initial:S,inputDelay=2,private ringSize=128){
    this.inputDelay=inputDelay;
    this.snapshots.push({tick:0,state:structuredClone(initial),
      checksum:checksumState(initial)});}
  get state():S{return this.snapshots[this.snapshots.length-1].state;}
  /** Queue a local/remote input; it takes effect after inputDelay. */
  submit(player:string,input:number[],atTick=this.tick){
    const tick=atTick+this.inputDelay;
    if(!this.inputs.has(tick))this.inputs.set(tick,new Map());
    this.inputs.get(tick)!.set(player,[...input]);
    return {player,tick,input:[...input]} as InputPacket;}
  receive(packet:InputPacket){
    if(!this.inputs.has(packet.tick))this.inputs.set(packet.tick,new Map());
    this.inputs.get(packet.tick)!.set(packet.player,[...packet.input]);}
  /** Advance one tick if every player input for it is present.
   * Missing inputs repeat the player's last input (prediction),
   * and are corrected by rollback when the real input arrives. */
  advance():boolean{
    const next=this.tick+1;
    const frame=this.inputs.get(next)??new Map<string,number[]>();
    const complete=this.players.every(p=>frame.has(p));
    const effective=new Map<string,number[]>();
    for(const p of this.players)
      effective.set(p,frame.get(p)??this.lastInput(p));
    const state=this.step(structuredClone(this.state),effective,next);
    this.tick=next;
    this.snapshots.push({tick:next,state,checksum:checksumState(state)});
    if(this.snapshots.length>this.ringSize)this.snapshots.shift();
    return complete;}
  private lastInput(player:string):number[]{
    for(let t=this.tick;t>=0;t--){const f=this.inputs.get(t);
      if(f?.has(player))return f.get(player)!;}
    return [];}
  checksumAt(tick:number){
    return this.snapshots.find(s=>s.tick===tick)?.checksum;}
  /** Compare a remote checksum; record and report desync honestly. */
  verifyRemote(tick:number,remoteChecksum:number){
    const local=this.checksumAt(tick);
    if(local===undefined)return {known:false,match:false};
    const match=local===remoteChecksum;
    if(!match)this.desyncs.push({tick,local,remote:remoteChecksum});
    return {known:true,match};}
  /** Roll back to a snapshot and resimulate to the current tick
   * with corrected inputs. Returns ticks resimulated, or -1 if the
   * snapshot has aged out of the ring. */
  rollback(toTick:number):number{
    const snap=this.snapshots.find(s=>s.tick===toTick);
    if(!snap)return -1;
    const target=this.tick;
    this.snapshots=this.snapshots.filter(s=>s.tick<=toTick);
    this.tick=toTick;
    let n=0;while(this.tick<target){this.advance();n++;}
    return n;}}
/** Loopback transport for tests and same-device co-op. */
export class LoopbackTransport{
  private peers=new Set<(p:InputPacket)=>void>();
  connect(fn:(p:InputPacket)=>void){this.peers.add(fn);
    return ()=>this.peers.delete(fn);}
  send(packet:InputPacket){for(const fn of this.peers)fn(structuredClone(packet));}}
