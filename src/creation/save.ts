// Player save/load state, deliberately separate from deterministic
// replay (seed+sheet+op log reproduces the world; this schema stores
// the player's progress in it). Versioned with migration.
export interface PlayerSave{format:'polyglot-save/2';checkpoint:string;inventory:Record<string,number>;mutations:Record<string,unknown>;settings:Record<string,unknown>;savedAtTick:number}
export function newSave(checkpoint='start'):PlayerSave{return{format:'polyglot-save/2',checkpoint,inventory:{},mutations:{},settings:{},savedAtTick:0}}
export function serializeSave(s:PlayerSave):string{return JSON.stringify(s)}
export function loadSave(json:string):PlayerSave{const o=JSON.parse(json);
 if(o.format==='polyglot-save/2')return o as PlayerSave;
 if(o.format==='polyglot-save/1')return{format:'polyglot-save/2',checkpoint:o.checkpoint??'start',inventory:o.items??{},mutations:{},settings:o.settings??{},savedAtTick:0};
 throw new Error('unknown save format: '+o.format)}
