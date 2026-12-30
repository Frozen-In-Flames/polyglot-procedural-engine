// Unified playthrough: every Polyglot version and surface, one journey.
// Relevance audit 2026-12-30: each version is assigned to exactly one
// primary stop where its capability is playable today; superseded or
// study-only versions point at the stop that carries their result.
// Private by rule, excluded from the public journey: rominverse genome
// checklist/pages (trademark titles stay local). Parser/catalog code
// remains in src, surfaces stay private.
export type Relevance = 'core' | 'template' | 'experimental' | 'study' | 'superseded';
export interface Stop {
  id: string; chapter: string; title: string; href: string;
  doThis: string; relevance: Relevance; versions: string[]; modules: string[];
}
export const JOURNEY: Stop[] = [
  { id:'first-light', chapter:'1 · Play', title:'First Light', href:'./index.html', doThis:'Move through the zero-asset world. Sound on.', relevance:'core', modules:['math','render','audio','xr','input','game','bridge','script','state','build'], versions:['0.1.0','0.2.0','0.3.0','0.4.0','0.5.0','0.6.0','0.7.0','0.8.0','0.9.0','3.3.0'] },
  { id:'living', chapter:'1 · Play', title:'Living World', href:'./living.html', doThis:'Watch the procedural environment live and react.', relevance:'core', modules:['scene/living','geo','physics','scene/grid'], versions:['2.0.0','2.0.1','2.0.2','2.0.3','2.0.4','2.0.5','2.0.6','2.0.7','2.0.8','3.0.0'] },
  { id:'integrated', chapter:'1 · Play', title:'Integrated District', href:'./integrated.html', doThis:'Walk the district. E interacts, V rides. Quest, economy, NPCs, weather, music: one state.', relevance:'template', modules:['integrated','contract','characters','questgen','vehicles','worldgraph','dialoguegen','economy','weatherfx','savesync','modpackages','replay'], versions:['3.22.0','3.23.0','3.24.0','3.25.0','3.26.0','3.27.0','3.28.0','3.29.0','3.30.0','3.31.0','3.32.0','3.32.1','3.40.0','3.41.0'] },
  { id:'gambit', chapter:'1 · Play', title:'Gambit Vanguard', href:'./gambit.html', doThis:'Play tactics chess. Captures drop into first-person duels.', relevance:'template', modules:['gambit','tactics','contract/gambit'], versions:['3.37.0','3.38.0','3.38.1','3.38.2'] },
  { id:'blocks', chapter:'2 · Build', title:'Genre Blocks', href:'./blocks.html', doThis:'Drag game-function blocks together. Load a whole-game preset.', relevance:'template', modules:['blocks'], versions:['3.36.0'] },
  { id:'guide', chapter:'2 · Build', title:'Guided Game Builder', href:'./guide.html', doThis:'Answer, generate, play your game.', relevance:'template', modules:['guide','ai'], versions:['3.12.0'] },
  { id:'studio', chapter:'2 · Build', title:'Studio', href:'./studio.html', doThis:'Edit the world in the unified editor viewport.', relevance:'template', modules:['editor','material','render/webgpu','net','dev','companies'], versions:['3.15.0','3.16.0'] },
  { id:'anim', chapter:'2 · Build', title:'Direct Mesh Control', href:'./anim.html', doThis:'Grab a joint, drag the body. G/R/S, K keyframes, Space walks.', relevance:'experimental', modules:['anim'], versions:['3.39.0'] },
  { id:'director', chapter:'2 · Build', title:'Director Mode', href:'./director.html', doThis:'Shoot a take of the seeded world. Replay it exactly.', relevance:'template', modules:['director','contract/director'], versions:['3.4.0'] },
  { id:'desktop', chapter:'3 · Inverse', title:'Spatial Web Desktop', href:'./desktop.html', doThis:'Use panels that are raymarched geometry, not textures.', relevance:'experimental', modules:['scene/desktop'], versions:['3.5.0','3.5.1'] },
  { id:'import', chapter:'3 · Inverse', title:'Inverse City Import', href:'./import.html', doThis:'Turn GeoJSON / OBJ / glTF into a seed and parameter sheet.', relevance:'core', modules:['scene/city','inverse'], versions:['3.1.0','3.2.0'] },
  { id:'blender-inverse', chapter:'3 · Inverse', title:'Blender + Inverse Export', href:'./blender-inverse.html', doThis:'Export the inverse-rendered level toward Blender and back.', relevance:'experimental', modules:['blender','inverse'], versions:['3.6.0','3.7.0','3.8.0','3.9.0','3.10.0','3.11.0'] },
  { id:'deadramp', chapter:'3 · Inverse', title:'DeadRamp Building', href:'./deadramp.html', doThis:'Walk a real building layout rebuilt from its record.', relevance:'experimental', modules:['scene/deadramp'], versions:[] },
  { id:'sensors', chapter:'4 · Senses', title:'Sensor Ingestion', href:'./sensors.html', doThis:'Feed LiDAR, PLY, OBJ, or WebXR depth into the world.', relevance:'experimental', modules:['sensors'], versions:['3.33.0'] },
  { id:'biosignals', chapter:'4 · Senses', title:'EEG and EMG', href:'./biosignals.html', doThis:'Control the game with biosignals.', relevance:'experimental', modules:['biosignals'], versions:['3.34.0'] },
  { id:'synesthesia', chapter:'4 · Senses', title:'Synesthesia Horror', href:'./synesthesia.html', doThis:'Sound reveals color. Listen to see.', relevance:'experimental', modules:['synesthesia','audio'], versions:['3.35.0'] },
  { id:'voice', chapter:'4 · Senses', title:'Voice Models', href:'./voice.html', doThis:'Hear procedural voices generated in code.', relevance:'experimental', modules:['voice','audio'], versions:['3.14.0'] },
  { id:'batch', chapter:'5 · Systems', title:'Batch Systems', href:'./batch.html', doThis:'City, climate, behavior, accessibility running together.', relevance:'experimental', modules:['world/climate','ai/behavior','ui/accessibility'], versions:['3.21.0'] },
  { id:'complete', chapter:'5 · Systems', title:'Playable Completeness', href:'./complete.html', doThis:'Check every system answers in play, not on paper.', relevance:'study', modules:['gameplay','publish','net','interop','aaa','own','innovators'], versions:[] },
  { id:'quest', chapter:'5 · Systems', title:'Quest Targeting', href:'./quest.html', doThis:'See the Quest 2 profile and session budget.', relevance:'experimental', modules:['quest','xr'], versions:['3.13.0','3.17.1'] },
  { id:'ceiling', chapter:'5 · Systems', title:'Rendering Ceiling', href:'./ceiling.html', doThis:'Push SDF-to-mesh until the frame budget answers.', relevance:'experimental', modules:['render/ceiling','render/quality-baselines'], versions:['3.17.0'] },
  { id:'quantum', chapter:'5 · Systems', title:'Quantum-Inspired Optimization', href:'./quantum.html', doThis:'Optimize world parameters with the quantum-inspired solver.', relevance:'experimental', modules:['quantum'], versions:['3.18.0'] },
  { id:'live-quality', chapter:'5 · Systems', title:'Live Quality Optimization', href:'./live-quality.html', doThis:'Watch quality tune itself while the world runs.', relevance:'experimental', modules:['quantum/live'], versions:['3.19.0'] },
  { id:'self-improve', chapter:'5 · Systems', title:'NPC Self-Improvement', href:'./self-improve.html', doThis:'NPCs mutate, sandbox-test, and promote what survives.', relevance:'experimental', modules:['ai/self-improve','ai/behavior'], versions:['3.20.0'] },
  { id:'v10', chapter:'6 · Archive', title:'V10 Math-First MVP', href:'./v10.html', doThis:'The original math-first proof. Everything above grew from this.', relevance:'superseded', modules:['math','inverse','world/semantic'], versions:['1.0.0','1.0.1','1.1.0','1.2.0','1.3.0','1.4.0','1.4.1','1.5.0','1.6.0','1.7.0','1.8.0','1.8.1','1.9.0','1.9.1','1.9.2'] },
  { id:'versions', chapter:'6 · Archive', title:'Version History', href:'./versions.html', doThis:'Load any historical release in place, newest first.', relevance:'study', modules:['contract'], versions:[] },
];
export const ALL_VERSIONS = JOURNEY.flatMap(s => s.versions);
export interface Progress { done: string[]; current: string }
export function startProgress(): Progress { return { done: [], current: JOURNEY[0].id }; }
export function stopIndex(id: string): number { return JOURNEY.findIndex(s => s.id === id); }
export function completeStop(p: Progress, id: string): Progress {
  const done = p.done.includes(id) ? [...p.done] : [...p.done, id];
  const next = JOURNEY.find(s => !done.includes(s.id));
  return { done, current: next ? next.id : id };
}
export function percent(p: Progress): number {
  return Math.round((p.done.filter(id => stopIndex(id) >= 0).length / JOURNEY.length) * 100);
}
export function validateJourney(): string[] {
  const errors: string[] = [];
  const seen = new Map<string, string>();
  for (const s of JOURNEY) {
    if (!s.href.endsWith('.html')) errors.push(`${s.id}: bad href`);
    if (!s.doThis) errors.push(`${s.id}: no instruction`);
    for (const v of s.versions) {
      if (seen.has(v)) errors.push(`${v}: assigned twice (${seen.get(v)}, ${s.id})`);
      seen.set(v, s.id);
    }
  }
  return errors;
}
