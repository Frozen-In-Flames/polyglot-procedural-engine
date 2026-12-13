// Guided order of operations: features sorted by relevancy per
// template, one clear next step at a time, zero game-dev experience
// assumed. Kills the unfinished-project order problem: you always
// know what to do next and why, from template to finalized game.
export type TemplateId='first-person'|'platformer'|'story-world'|'sandbox';
export interface GuideStep{id:string;title:string;plain:string;
  why:string;action:string;requires:string[];relevance:number;
  templates:TemplateId[]|'all';optional?:boolean;}
export const TEMPLATES:{id:TemplateId;name:string;plain:string}[]=[
 {id:'first-person',name:'Walk-around world',plain:'Explore a place in first person, like walking through a level.'},
 {id:'platformer',name:'Jumping game',plain:'Run and jump through a level to reach the goal.'},
 {id:'story-world',name:'Story world',plain:'Characters talk, scenes play out, choices matter.'},
 {id:'sandbox',name:'Free-build sandbox',plain:'Build and play with a world, no win condition needed.'}];

export const GUIDE_STEPS:GuideStep[]=[
 {id:'template',title:'Pick a template',plain:'Choose the kind of game. This decides everything else for you.',
  why:'Template first means every later step is sorted for your kind of game.',
  action:'Pick one of the four templates.',requires:[],relevance:100,templates:'all'},
 {id:'world',title:'Make your world',plain:'Generate a world from a seed, or bring your own scene.',
  why:'A place to stand in comes before characters and rules.',
  action:'Generate a world or import a scene.',requires:['template'],relevance:95,templates:'all'},
 {id:'inverse',title:'Recover a scene from a render',plain:'Turn a picture or Blender scene into an editable, playable level.',
  why:'Inverse rendering skips manual level building entirely.',
  action:'Run the unified inverse pipeline on a capture or .blend.',
  requires:['world'],relevance:80,templates:['first-person','sandbox'],optional:true},
 {id:'character',title:'Add your character',plain:'Who the player is, or who they meet.',
  why:'Characters give the world someone to act in it.',
  action:'Add or generate a character.',requires:['world'],relevance:90,templates:'all'},
 {id:'voice',title:'Give voices',plain:'Default voice is Kindling. Upload your own voice model if you want.',
  why:'Voices make characters real. Default works with zero setup.',
  action:'Keep the default or upload a .ppevoice.json and assign it.',
  requires:['character'],relevance:85,templates:'all'},
 {id:'animate',title:'Animate your character',plain:'Walk cycles, blending, and aiming limbs with IK.',
  why:'A character that moves is alive; a statue is a prop.',
  action:'Pick a gait, blend states, aim with two-bone IK.',requires:['character'],relevance:84,templates:'all',optional:true},
 {id:'companions',title:'Add companions or enemies',plain:'Characters that find their way through your world.',
  why:'Navigation turns a level into a living place.',
  action:'Place agents; they path around obstacles to their goals.',requires:['character'],relevance:82,templates:'all',optional:true},
 {id:'multiplayer',title:'Play together',plain:'Deterministic lockstep sessions with rollback.',
  why:'Seed plus inputs means every peer replays the same game.',
  action:'Start a session and invite a second player.',requires:['goal'],relevance:60,templates:['first-person','platformer','sandbox'],optional:true},
 {id:'dialogue',title:'Write what they say',plain:'Lines, choices, and story beats.',
  why:'Story templates live or die on dialogue.',
  action:'Write dialogue lines for each character.',
  requires:['voice'],relevance:92,templates:['story-world']},
 {id:'goal',title:'Set the goal',plain:'Reach the trigger, finish the level, win.',
  why:'A goal turns a place into a game.',
  action:'Place a goal trigger and a start point.',
  requires:['character'],relevance:88,templates:['first-person','platformer','sandbox']},
 {id:'playthrough',title:'Record a playthrough',plain:'Play it once, start to finish, recorded.',
  why:'A recorded playthrough proves the game can be finished.',
  action:'Play through and record the run.',requires:['goal'],relevance:75,
  templates:['first-person','platformer','sandbox']},
 {id:'story-playthrough',title:'Record a playthrough',plain:'Play the story start to finish, recorded.',
  why:'Proves every line and choice works in order.',
  action:'Play through and record the run.',requires:['dialogue'],relevance:75,
  templates:['story-world']},
 {id:'polish',title:'Polish pass',plain:'Lighting, sound, and feel. Only after it works.',
  why:'Polish last is the rule that finishes projects.',
  action:'Adjust lighting and sound, then stop.',
  requires:['playthrough'],relevance:50,templates:['first-person','platformer','sandbox'],optional:true},
 {id:'story-polish',title:'Polish pass',plain:'Pacing and presentation, after the story works.',
  why:'Polish last is the rule that finishes projects.',
  action:'Adjust pacing, then stop.',requires:['story-playthrough'],relevance:50,
  templates:['story-world'],optional:true},
 {id:'finalize',title:'Finalize and export',plain:'Export the finished game bundle with its proof.',
  why:'A finalized export is a shipped game, not a folder of parts.',
  action:'Export the single-file playable HTML bundle with save/resume and store checklists.',requires:['playthrough'],relevance:70,
  templates:['first-person','platformer','sandbox']},
 {id:'story-finalize',title:'Finalize and export',plain:'Export the finished story bundle with its proof.',
  why:'A finalized export is a shipped game, not a folder of parts.',
  action:'Export the single-file playable HTML bundle with save/resume and store checklists.',requires:['story-playthrough'],relevance:70,
  templates:['story-world']}];

export type GuideMode='guided'|'advanced';
export class GuidedWorkflow{
  mode:GuideMode='guided';
  template:TemplateId|null=null;
  /** Toggle guided/advanced. State is preserved both ways:
   * advanced users keep full control and free feature use,
   * guided resumes exactly where the path left off. */
  setMode(mode:GuideMode){this.mode=mode;return this.mode;}
  toggleMode(){return this.setMode(this.mode==='guided'?'advanced':'guided');}
  done=new Set<string>(); skipped=new Set<string>();
  pickTemplate(id:TemplateId){this.template=id;this.done.add('template');}
  steps():GuideStep[]{if(!this.template)return GUIDE_STEPS.filter(s=>s.id==='template');
    return GUIDE_STEPS.filter(s=>s.templates==='all'||s.templates.includes(this.template!))
      .sort((a,b)=>b.relevance-a.relevance);}
  available():GuideStep[]{const open=this.steps().filter(s=>
    !this.done.has(s.id)&&!this.skipped.has(s.id));
    if(this.mode==='advanced')return open; // full control, any order
    return open.filter(s=>s.requires.every(r=>this.done.has(r)||this.skipped.has(r)));}
  /** The one next step: highest relevance available. */
  next():GuideStep|null{return this.available()[0]??null;}
  complete(id:string){const s=this.steps().find(x=>x.id===id);
    if(!s)throw new Error(`step ${id} not in template path`);
    if(this.mode==='guided'){const missing=s.requires.filter(r=>!this.done.has(r)&&!this.skipped.has(r));
    if(missing.length)throw new Error(`finish first: ${missing.join(', ')}`);}
    this.done.add(id);}
  skip(id:string){const s=this.steps().find(x=>x.id===id);
    if(!s?.optional)throw new Error(`step ${id} is not optional`);
    this.skipped.add(id);}
  progress(){const all=this.steps().filter(s=>!s.optional);
    const finished=all.filter(s=>this.done.has(s.id)).length;
    return {finished,total:all.length,
      percent:all.length?Math.round(finished/all.length*100):0};}
  isFinalized(){return this.done.has('finalize')||this.done.has('story-finalize');}
  exportManifest(projectName='my-game',quality?:unknown){
    if(!this.isFinalized())throw new Error('not finalized: finish the path first');
    return {format:'ppe-guided-game/1',project:projectName,template:this.template,
      completed:[...this.done],skipped:[...this.skipped],
      progress:this.progress(),
      voiceDefault:'voice_aries (Kindling, synthesized, labeled)',
      ...(quality?{quality}:{}),
      exportedAt:new Date().toISOString()};}
  exportState(){return {mode:this.mode,template:this.template,done:[...this.done],skipped:[...this.skipped]};}
  static importState(raw:any){const w=new GuidedWorkflow();
    if(raw?.template)w.template=raw.template; if(raw?.mode)w.mode=raw.mode;
    w.done=new Set(raw?.done??[]);w.skipped=new Set(raw?.skipped??[]);return w;}
}
