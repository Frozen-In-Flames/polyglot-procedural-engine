// Quality infrastructure: the same relevance-ordered path scales from
// a first game to a production release. Quality is not claimed, it is
// gated: each tier is a measured checklist the export must satisfy.
export type QualityTier='indie'|'production'|'aaa';
export interface QualityGate{id:string;title:string;measure:string;
  tiers:QualityTier[];}
export const QUALITY_GATES:QualityGate[]=[
 {id:'playthrough',title:'Recorded playthrough completes',measure:'playthrough artifact present, goal reached',tiers:['indie','production','aaa']},
 {id:'tests',title:'Automated tests green',measure:'test suite pass rate = 100% of non-skipped',tiers:['indie','production','aaa']},
 {id:'perf',title:'Frame budget held',measure:'p95 frame time within target budget on reference device',tiers:['production','aaa']},
 {id:'accessibility',title:'Accessibility pass',measure:'remappable input, subtitles, reduced motion verified',tiers:['production','aaa']},
 {id:'save',title:'Save and resume',measure:'save/load round-trip restores state exactly',tiers:['production','aaa']},
 {id:'localization',title:'Localization ready',measure:'all player-facing strings externalized',tiers:['aaa']},
 {id:'telemetry',title:'Crash and telemetry reporting',measure:'opt-in reporting wired, privacy notice shipped',tiers:['aaa']},
 {id:'certification',title:'Platform certification checklist',measure:'target platform requirements reviewed and signed off',tiers:['aaa']},
 {id:'content-volume',title:'Content volume target',measure:'levels, characters, and audio meet the production plan',tiers:['aaa']}];
export interface QualityReport{tier:QualityTier;passed:string[];
  missing:string[];score:number;ready:boolean;claim:string;}
export function evaluateQuality(tier:QualityTier,evidence:Record<string,boolean>):QualityReport{
  const gates=QUALITY_GATES.filter(g=>g.tiers.includes(tier));
  const passed=gates.filter(g=>evidence[g.id]).map(g=>g.id);
  const missing=gates.filter(g=>!evidence[g.id]).map(g=>g.id);
  const ready=missing.length===0;
  return {tier,passed,missing,score:Math.round(passed.length/gates.length*100),ready,
    claim:ready?`${tier} quality gates satisfied (${passed.length}/${gates.length} measured)`
      :`${tier} quality not yet proven: missing ${missing.join(', ')}`};}
/** Infrastructure summary by experience level, honest scope. */
export const EXPERIENCE_PATHS={
  beginner:'Guided mode, template relevance order, defaults everywhere, finalize when the playthrough proves completion.',
  experienced:'Advanced mode, full control, production and AAA quality gates measured at export, no ordering constraints.'};
