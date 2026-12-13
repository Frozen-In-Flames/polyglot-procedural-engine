// Voice models inside PPE. Default: Kindling (Aries Drake Hilton
// synthesized voice, labeled synthesized). Users upload their own
// .ppevoice.json models for characters/worlds. Local-first: uploads
// are parsed and kept in memory / caller storage only, never sent
// anywhere by this module. Consent metadata is required for uploads.
export const VOICE_FORMAT = 'ppe-voice/1';
export const MAX_VOICE_BYTES = 2_000_000;

export interface VoiceControls { dynamics:number; breathiness:number;
  vibratoRateHz:number; vibratoDepthCents:number; belt:number;
  whisper:number; legato:number; pitchShiftSemitones:number; }
export interface VoiceModel {
  format: typeof VOICE_FORMAT; id:string; name:string; owner:string;
  renderer:'kindling-learned'|'parametric'|'host';
  synthesized:true; label:string;
  consent:{subject:string; rightsBasis:string; recordedAt:string};
  identity:{vector:number[]; method:string};
  range:{lowMidi:number; highMidi:number};
  controls:VoiceControls; languages:string[];
  host?:{modelRef?:string}; // local reference only, never a remote URL
}
export const DEFAULT_CONTROLS:VoiceControls={dynamics:.7,breathiness:.15,
  vibratoRateHz:5.5,vibratoDepthCents:35,belt:0,whisper:0,legato:.7,
  pitchShiftSemitones:0};

/** Kindling default, identity from reference analysis of the owner's
 * recording (voice_aries). Full learned rendering runs through the
 * Kindling host renderer; the browser demo renders a parametric
 * approximation from this same descriptor, labeled as such. */
export const KINDLING_DEFAULT:VoiceModel={
  format:VOICE_FORMAT,id:'voice_aries',name:'Frozen In Flames (Kindling)',
  owner:'Aries Drake Hilton',renderer:'kindling-learned',synthesized:true,
  label:'Aries Drake Hilton synthesized voice (Kindling), labeled synthesized',
  consent:{subject:'Aries Hilton',rightsBasis:'consent',
    recordedAt:'2026-10-18T03:49:56Z'},
  identity:{vector:[69.2,11.05,2065.3,4.3,5.0,183.39],
    method:'reference-deterministic'},
  range:{lowMidi:38,highMidi:79},controls:{...DEFAULT_CONTROLS},
  languages:['en'],host:{modelRef:'kindling:voice_aries'}};

const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
function num(v:unknown,d:number){return typeof v==='number'&&isFinite(v)?v:d;}

export function validateVoiceModel(raw:unknown):VoiceModel{
  if(!raw||typeof raw!=='object')throw new Error('voice model must be an object');
  const r=raw as Record<string,any>;
  // Accept Kindling voice-character records and convert.
  if(r.kind==='kindling/voice-character'){
    return validateVoiceModel({format:VOICE_FORMAT,id:r.id,name:r.name,
      owner:r.owner??r.name,renderer:'parametric',synthesized:true,
      label:`${r.name} synthesized voice, labeled synthesized`,
      consent:r.consent,identity:r.identity,
      range:{lowMidi:r.range_map?.low_midi,highMidi:r.range_map?.high_midi},
      controls:{dynamics:r.controls?.dynamics?.default,
        breathiness:r.controls?.breathiness?.default,
        vibratoRateHz:r.controls?.vibrato_rate_hz?.default,
        vibratoDepthCents:r.controls?.vibrato_depth_cents?.default,
        belt:r.controls?.belt?.default,whisper:r.controls?.whisper?.default,
        legato:r.controls?.phrasing_legato?.default},
      languages:r.pronunciation?.languages??['en']});
  }
  if(r.format!==VOICE_FORMAT)throw new Error(`format must be ${VOICE_FORMAT}`);
  for(const k of ['id','name','owner'])if(typeof r[k]!=='string'||!r[k].trim())
    throw new Error(`voice model missing ${k}`);
  if(!/^[a-z0-9][a-z0-9_-]*$/i.test(r.id))throw new Error('voice id must be slug-like');
  const c=r.consent;
  if(!c||typeof c.subject!=='string'||!c.subject.trim()||
     typeof c.rightsBasis!=='string'||!c.rightsBasis.trim())
    throw new Error('consent metadata required: subject and rightsBasis');
  const vec=r.identity?.vector;
  if(!Array.isArray(vec)||vec.length<2||vec.length>512||
     !vec.every((v:any)=>typeof v==='number'&&isFinite(v)))
    throw new Error('identity.vector must be 2..512 finite numbers');
  const ref=r.host?.modelRef;
  if(ref!==undefined&&(typeof ref!=='string'||/^(https?:)?\/\//i.test(ref)))
    throw new Error('host.modelRef must be a local reference, not a remote URL');
  const ctl=r.controls??{};
  return {format:VOICE_FORMAT,id:r.id,name:r.name,owner:r.owner,
    renderer:['kindling-learned','parametric','host'].includes(r.renderer)?r.renderer:'parametric',
    synthesized:true,
    label:typeof r.label==='string'&&r.label?r.label:`${r.name} synthesized voice, labeled synthesized`,
    consent:{subject:c.subject,rightsBasis:c.rightsBasis,
      recordedAt:typeof c.recordedAt==='string'?c.recordedAt:''},
    identity:{vector:vec.slice(),method:String(r.identity?.method??'uploaded')},
    range:{lowMidi:clamp(num(r.range?.lowMidi,38),0,127),
           highMidi:clamp(num(r.range?.highMidi,79),0,127)},
    controls:{dynamics:clamp(num(ctl.dynamics,.7),0,1),
      breathiness:clamp(num(ctl.breathiness,.15),0,1),
      vibratoRateHz:clamp(num(ctl.vibratoRateHz,5.5),0,9),
      vibratoDepthCents:clamp(num(ctl.vibratoDepthCents,35),0,120),
      belt:clamp(num(ctl.belt,0),0,1),whisper:clamp(num(ctl.whisper,0),0,1),
      legato:clamp(num(ctl.legato,.7),0,1),
      pitchShiftSemitones:clamp(num(ctl.pitchShiftSemitones,0),-24,24)},
    languages:Array.isArray(r.languages)&&r.languages.length?r.languages.map(String):['en'],
    ...(ref?{host:{modelRef:ref}}:{})};
}

export function parseVoiceUpload(bytes:Uint8Array|string):VoiceModel{
  const text=typeof bytes==='string'?bytes:new TextDecoder().decode(bytes);
  if(text.length>MAX_VOICE_BYTES)throw new Error('voice upload too large (2 MB cap)');
  let raw:unknown; try{raw=JSON.parse(text);}catch{throw new Error('voice upload is not valid JSON');}
  return validateVoiceModel(raw);
}
export function serializeVoiceModel(m:VoiceModel):string{
  return JSON.stringify(validateVoiceModel(m),null,1);}

export class VoiceRegistry{
  private models=new Map<string,VoiceModel>();
  private chars=new Map<string,string>();
  private worlds=new Map<string,string>();
  constructor(){this.models.set(KINDLING_DEFAULT.id,structuredClone(KINDLING_DEFAULT));}
  register(m:VoiceModel){const v=validateVoiceModel(m);
    if(v.id===KINDLING_DEFAULT.id&&v.owner!==KINDLING_DEFAULT.owner)
      throw new Error('default Kindling voice id is reserved');
    this.models.set(v.id,v);return v;}
  upload(bytes:Uint8Array|string){return this.register(parseVoiceUpload(bytes));}
  get(id:string){return this.models.get(id);}
  list(){return [...this.models.values()];}
  remove(id:string){if(id===KINDLING_DEFAULT.id)throw new Error('default voice cannot be removed');
    return this.models.delete(id);}
  assignCharacter(characterId:string,voiceId:string){
    if(!this.models.has(voiceId))throw new Error(`unknown voice ${voiceId}`);
    this.chars.set(characterId,voiceId);}
  assignWorld(worldId:string,voiceId:string){
    if(!this.models.has(voiceId))throw new Error(`unknown voice ${voiceId}`);
    this.worlds.set(worldId,voiceId);}
  /** Resolution: character, then world, then Kindling default. */
  resolve(characterId?:string,worldId?:string):VoiceModel{
    const id=(characterId&&this.chars.get(characterId))||
             (worldId&&this.worlds.get(worldId))||KINDLING_DEFAULT.id;
    return this.models.get(id)??structuredClone(KINDLING_DEFAULT);}
  exportState(){return {format:'ppe-voice-registry/1',
    models:this.list(),characters:Object.fromEntries(this.chars),
    worlds:Object.fromEntries(this.worlds)};}
  static importState(raw:any){const reg=new VoiceRegistry();
    for(const m of raw?.models??[])reg.register(m);
    for(const [k,v] of Object.entries(raw?.characters??{}))reg.assignCharacter(k,v as string);
    for(const [k,v] of Object.entries(raw?.worlds??{}))reg.assignWorld(k,v as string);
    return reg;}
}

/** Parametric browser synthesis from a descriptor: voiced formant-ish
 * tone per syllable. Honest scope: approximation for demo/playback;
 * full Kindling learned rendering is the host renderer path. */
export function synthesizeParametric(model:VoiceModel,text:string,
  sampleRate=22050):{samples:Float32Array;sampleRate:number;label:string}{
  const words=text.trim().split(/\s+/).filter(Boolean);
  if(!words.length)throw new Error('nothing to synthesize');
  const baseMidi=clamp(69.2+(model.identity.vector[0]-69.2)*0+
    (model.range.lowMidi+model.range.highMidi)/2-58.5+
    model.controls.pitchShiftSemitones,model.range.lowMidi,model.range.highMidi);
  const sylPerWord=words.map(w=>Math.max(1,Math.round(w.replace(/[^aeiouy]/gi,'').length||1)));
  const sylDur=0.16*(1.15-model.controls.legato*0.3);
  const total=Math.ceil(sampleRate*(sylPerWord.reduce((a,b)=>a+b,0)*sylDur+words.length*0.07+0.1));
  const out=new Float32Array(total);let t=0.03;let seed=7;
  const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff*2-1;};
  words.forEach((w,wi)=>{
    for(let s=0;s<sylPerWord[wi];s++){
      const midi=baseMidi+Math.sin(wi*1.7+s)*2;
      const f0=440*Math.pow(2,(midi-69)/12);
      const start=Math.floor(t*sampleRate),n=Math.floor(sylDur*sampleRate);
      for(let i=0;i<n&&start+i<total;i++){
        const tt=i/sampleRate,env=Math.sin(Math.PI*i/n)**1.5;
        const vib=1+Math.sin(2*Math.PI*model.controls.vibratoRateHz*tt)*
          model.controls.vibratoDepthCents/1200;
        let v=0;const harm=6+Math.round(model.controls.belt*6);
        for(let h=1;h<=harm;h++)v+=Math.sin(2*Math.PI*f0*vib*h*tt)/h;
        v=v/2.2*(1-model.controls.whisper)+rnd()*model.controls.breathiness*0.25
          +rnd()*model.controls.whisper*0.4;
        out[start+i]+=v*env*model.controls.dynamics*0.8;
      } t+=sylDur;
    } t+=0.07;
  });
  return {samples:out,sampleRate,
    label:`${model.label} (parametric browser render)`};
}
