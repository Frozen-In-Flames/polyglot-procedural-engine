// companies/index.ts - top-50 game company audit integration.
// Method same as engines/OS/innovators: use public open-licensed assets
// with notices, target public SDKs/APIs under their terms, study
// proprietary capabilities and rebuild as original PPE methods.
// No third-party code, assets, trademarks, or dependencies. Full audit
// table with legal route per company: COMPANIES.md.

export type LegalRoute = 'open' | 'sdk-terms' | 'dev-program' | 'clean-room';
export interface CompanyAudit {
  revenueRank: number; company: string; route: LegalRoute;
  publicSurface: string; expectedFeature: string;
  feasibility: number; usefulness: number; // 1..5 each
}
// [company, route, public surface, expected PPE feature, feasibility, usefulness]
const ROWS: [string, LegalRoute, string, string, number, number][] = [
  ['Tencent Interactive Entertainment','sdk-terms','WeChat Mini Game docs, demo repos, cloud APIs under platform terms','Mini-game package manifest exporter',5,5],
  ['Sony Interactive Entertainment','dev-program','PlayStation Partners gated SDK; OSS notices for shipped components','Haptics and accessibility checklist profile',2,4],
  ['Xbox','open','Public GDK docs; PlayFab SDKs MIT; Xbox samples MIT wrapper layer','PlayFab/Xbox service manifest exporter',5,5],
  ['Nintendo','dev-program','Nintendo Developer Portal gated; no public SDK','Motion input and family accessibility profile',1,3],
  ['NetEase Games','clean-room','Proprietary engines; public research posts','MMO live-ops season calendar',2,4],
  ['Electronic Arts','open','EASTL and SEED research public under their licenses; Frostbite proprietary','Performance container and telemetry discipline',4,4],
  ['Take-Two Interactive','clean-room','Proprietary engines and tools','Open-world streaming budget planner',2,4],
  ['Valve Corporation','sdk-terms','Steamworks SDK under Valve terms; Proton components BSD/LGPL per component','Steam depot and UGC manifest exporter',5,5],
  ['Epic Games','sdk-terms','Unreal source under EULA; Epic Online Services SDK under terms; Fab marketplace terms','Cross-play services manifest exporter',4,5],
  ['Roblox Corporation','open','Luau MIT; creator docs and Open Cloud APIs under terms; Rojo community MPL','Rojo project and Luau script exporter',5,5],
  ['miHoYo','clean-room','Proprietary engine and live service','Anime-style season event calendar',2,4],
  ['Bandai Namco Entertainment','clean-room','Proprietary tools; licensed IP pipelines','Licensed-IP asset provenance checklist',2,3],
  ['Scopely','clean-room','Proprietary mobile live-ops','Live event calendar with overlap guard',3,4],
  ['Nexon','clean-room','Proprietary MMO services','Virtual economy telemetry schema',2,4],
  ['Sega','clean-room','Proprietary arcade and console tools','Arcade session loop template',2,3],
  ['Garena','clean-room','Proprietary publishing platform','Regional publishing checklist',2,3],
  ['Playtika','clean-room','Proprietary casual live-ops','Deterministic A/B experiment assignment',3,4],
  ['Century Games','clean-room','Proprietary casual live-ops','Funnel metrics with honest denominators',3,3],
  ['Aristocrat Gaming','clean-room','Regulated gaming; certification regimes public','RNG fairness audit with chi-square test',3,4],
  ['37Games','clean-room','Proprietary web/mobile publishing','Web game package checklist',2,3],
  ['Krafton','clean-room','Proprietary battle-royale service','Matchmaking rating and zone shrink planner',4,5],
  ['Konami Digital Entertainment','clean-room','Proprietary tools','Rhythm timing judgment windows',2,3],
  ['Dream Games','clean-room','Proprietary match-3 live-ops','Level difficulty tuning metrics',3,4],
  ['Playrix','clean-room','Proprietary casual tools','Level editor playtest metrics',3,4],
  ['Funfly','clean-room','Proprietary casual publishing','Casual session template',2,3],
  ['Tripledot Studios','clean-room','Proprietary casual live-ops','Experiment assignment for casual loops',3,3],
  ['Netmarble','clean-room','Proprietary mobile RPG service','Collection completion transparency report',2,3],
  ['NC','clean-room','Proprietary MMO service','Guild and party systems schema',2,4],
  ['Square Enix','clean-room','Proprietary engines','Branching quest graph validation',3,5],
  ['Moon Active','clean-room','Proprietary casual live-ops','Social casual event rotation calendar',2,3],
  ['Ubisoft','clean-room','Proprietary engines; selected public research','Open-world objective and accessibility profile',3,5],
  ['Embracer Group','clean-room','Portfolio of studios; proprietary tools','Multi-studio publishing readiness checklist',3,3],
  ['Cygames','clean-room','Proprietary anime live service','Character event rotation calendar',2,3],
  ['Capcom','clean-room','RE Engine proprietary','Boss encounter phase director',3,4],
  ['NetDragon Websoft','clean-room','Education and MMO platforms proprietary','Learning quest with mastery checks',3,4],
  ['Wizards of the Coast','open','D&D System Reference Document under CC-BY; fan content policy terms','Tabletop character sheet and rules exporter',5,4],
  ['Smilegate','clean-room','Proprietary FPS/MMO service','Ranked season reset planner',2,3],
  ['Papergames','clean-room','Proprietary dress-up live service','Creator outfit composition system',3,3],
  ['Perfect World','clean-room','Proprietary MMO engine','Character customization parameter schema',2,3],
  ['Keywords Studios','clean-room','Localization and QA services; public standards','Localization bundle validator',4,5],
  ['Voodoo','clean-room','Proprietary hyper-casual publishing','Rapid prototype funnel metrics',4,4],
  ['Kakao Games','clean-room','Proprietary publishing platform','Social invite flow schema',2,3],
  ['FunPlus','clean-room','Proprietary strategy live-ops','Alliance event calendar',2,3],
  ['Kingsoft','clean-room','Proprietary office and game tools','Document-driven design import',2,2],
  ['Koei Tecmo','clean-room','Proprietary musou engine','Crowd wave planner under frame budget',3,4],
  ['LilithGames','clean-room','Proprietary strategy live-ops','Season map objective planner',2,3],
  ['Com2uS','clean-room','Proprietary collection RPG service','Collection set completion report',2,3],
  ['Wemade','clean-room','Blockchain game platform under terms','Asset provenance record (already in own-mint)',2,2],
  ['Larian Studios','sdk-terms','Mod tools under game terms; proprietary engine','Choice and consequence graph validation',4,5],
  ['Gameloft','clean-room','Proprietary mobile tools','Mobile racing session template',2,3],
];
export const COMPANY_AUDIT: CompanyAudit[] = ROWS.map((r, i) => ({
  revenueRank: i + 1, company: r[0], route: r[1], publicSurface: r[2],
  expectedFeature: r[3], feasibility: r[4], usefulness: r[5],
}));
/** Rank by feasibility x usefulness, revenue rank breaks ties. */
export function rankCompanies(): CompanyAudit[] {
  return [...COMPANY_AUDIT].sort((a, b) =>
    b.feasibility * b.usefulness - a.feasibility * a.usefulness ||
    a.revenueRank - b.revenueRank);
}

// --- Exporters: original manifests targeting public SDK/platform terms -----
export interface GameIdentity { title: string; seed: number; version: string }
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Valve-class: Steam depot manifest (Steamworks terms govern upload). */
export function steamDepotManifest(g: GameIdentity, appId: number) {
  if (!Number.isInteger(appId) || appId <= 0) throw new Error('Steam appId must be a positive integer');
  return { format: 'ppe-steam-depot/1', appId, title: g.title, seed: g.seed,
    depots: [{ id: appId + 1, name: `${slug(g.title)}-content`, files: ['index.html', 'game.json'] }],
    ugc: { seedShare: true, workshopReady: false, note: 'Upload under Steamworks SDK terms; no Valve code bundled.' } };
}
/** Xbox/Microsoft-class: PlayFab service manifest (MIT SDKs, account terms). */
export function playfabManifest(g: GameIdentity, titleId: string) {
  if (!titleId) throw new Error('PlayFab titleId required');
  return { format: 'ppe-playfab/1', titleId, title: g.title,
    services: ['accounts', 'player-data', 'statistics', 'leaderboards', 'cloud-save'],
    note: 'Bind via MIT PlayFab SDKs with developer account; no Microsoft code bundled.' };
}
/** Roblox-class: Rojo project file plus Luau entry script (Luau MIT). */
export function rojoProject(g: GameIdentity) {
  return {
    project: { name: slug(g.title), tree: { $className: 'DataModel',
      ServerScriptService: { $path: 'src/server' }, ReplicatedStorage: { $path: 'src/shared' } } },
    entryLuau: `-- ${g.title} (seed ${g.seed}) generated by Polyglot Procedural Engine\nlocal seed = ${g.seed}\nprint("${g.title} seed", seed)\n`,
    note: 'Publish under Roblox creator terms; Rojo is community tooling, Luau is MIT.',
  };
}
/** Tencent-class: WeChat mini-game package manifest (platform terms). */
export function wechatMiniGameManifest(g: GameIdentity) {
  return { format: 'ppe-wechat-minigame/1', title: g.title, seed: g.seed,
    entry: 'game.js', orientation: 'portrait', packageBudgetMB: 4,
    note: 'Submit through WeChat DevTools under platform terms; AppID supplied by developer.' };
}
/** Epic-class: Epic Online Services manifest (EOS SDK terms). */
export function eosManifest(g: GameIdentity, productId: string) {
  if (!productId) throw new Error('EOS productId required');
  return { format: 'ppe-eos/1', productId, title: g.title,
    services: ['auth', 'achievements', 'leaderboards', 'lobbies', 'p2p'],
    note: 'Bind via EOS SDK under Epic terms; no Epic code bundled.' };
}
/** Wizards-class: tabletop character sheet (SRD CC-BY attribution kept). */
export function tabletopSheet(name: string, abilities: Record<string, number>) {
  const mods: Record<string, number> = {};
  for (const [k, v] of Object.entries(abilities)) {
    if (v < 1 || v > 30) throw new Error(`ability ${k} out of range`);
    mods[k] = Math.floor((v - 10) / 2);
  }
  return { format: 'ppe-tabletop-sheet/1', name, abilities, modifiers: mods,
    attribution: 'Rules concepts from the System Reference Document, CC-BY 4.0.' };
}

// --- Clean-room live-ops and gameplay systems -------------------------------
/** Scopely/miHoYo-class: season event calendar, overlaps rejected. */
export class SeasonCalendar {
  private events: { id: string; startDay: number; endDay: number }[] = [];
  add(id: string, startDay: number, endDay: number): void {
    if (endDay < startDay) throw new Error('event ends before it starts');
    if (this.events.some(e => startDay <= e.endDay && endDay >= e.startDay))
      throw new Error(`event ${id} overlaps an existing event`);
    this.events.push({ id, startDay, endDay });
  }
  activeOn(day: number): string[] {
    return this.events.filter(e => day >= e.startDay && day <= e.endDay).map(e => e.id);
  }
}
/** Playtika/Tripledot-class: deterministic experiment assignment. */
export function experimentBucket(experiment: string, userId: string, variants: number): number {
  let h = 2166136261;
  for (const c of `${experiment}:${userId}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % variants;
}
/** Krafton-class: Elo rating update, zero-sum. */
export function eloUpdate(a: number, b: number, scoreA: 0 | 0.5 | 1, k = 32): [number, number] {
  const expected = 1 / (1 + 10 ** ((b - a) / 400));
  const delta = k * (scoreA - expected);
  return [a + delta, b - delta];
}
/** Krafton-class: shrinking zone schedule, radius monotonic decreasing. */
export function zoneSchedule(startRadius: number, phases: number, shrink = 0.55): number[] {
  return Array.from({ length: phases }, (_, i) => startRadius * shrink ** i);
}
/** Creator economy: transparent split, sums exactly, no debt or recoupment. */
export function creatorSplit(grossCents: number, creatorPercent: number) {
  if (creatorPercent < 0 || creatorPercent > 100) throw new Error('percent out of range');
  const creator = Math.round(grossCents * creatorPercent / 100);
  return { creatorCents: creator, platformCents: grossCents - creator, debtCents: 0 };
}
/** Keywords-class: localization bundle validator. */
export function validateLocalization(base: Record<string, string>, locale: Record<string, string>) {
  const missing = Object.keys(base).filter(k => !(k in locale));
  const extra = Object.keys(locale).filter(k => !(k in base));
  const placeholderMismatch = Object.keys(base).filter(k => k in locale &&
    (base[k].match(/\{[^}]+\}/g) ?? []).join() !== (locale[k].match(/\{[^}]+\}/g) ?? []).join());
  return { ok: !missing.length && !extra.length && !placeholderMismatch.length,
    missing, extra, placeholderMismatch };
}
/** Square Enix / Larian-class: quest graph validation, unreachable flagged. */
export function validateQuestGraph(nodes: { id: string; next: string[] }[], start: string) {
  const ids = new Set(nodes.map(n => n.id));
  const dangling = nodes.flatMap(n => n.next.filter(x => !ids.has(x)));
  const seen = new Set<string>(); const queue = [start];
  while (queue.length) { const id = queue.pop()!;
    if (seen.has(id) || !ids.has(id)) continue; seen.add(id);
    queue.push(...nodes.find(n => n.id === id)!.next); }
  const unreachable = nodes.map(n => n.id).filter(id => !seen.has(id));
  return { ok: !dangling.length && !unreachable.length, dangling, unreachable };
}
/** Aristocrat-class: RNG fairness audit, chi-square against uniform. */
export function rngAudit(counts: number[]): { chiSquare: number; degreesOfFreedom: number; fair: boolean } {
  const total = counts.reduce((a, b) => a + b, 0);
  const expected = total / counts.length;
  const chiSquare = counts.reduce((a, c) => a + (c - expected) ** 2 / expected, 0);
  const df = counts.length - 1;
  // Wilson-Hilferty 99th percentile approximation.
  const crit = df * (1 - 2 / (9 * df) + 2.326 * Math.sqrt(2 / (9 * df))) ** 3;
  return { chiSquare, degreesOfFreedom: df, fair: chiSquare < crit };
}
/** Voodoo/Century-class: funnel metrics, honest denominators. */
export function funnelMetrics(stages: { name: string; users: number }[]) {
  return stages.map((s, i) => ({ name: s.name, users: s.users,
    fromStart: stages[0].users ? s.users / stages[0].users : 0,
    fromPrevious: i === 0 ? 1 : stages[i - 1].users ? s.users / stages[i - 1].users : 0 }));
}
/** Koei Tecmo-class: crowd waves under an agent frame budget. */
export function crowdWaves(totalAgents: number, maxActive: number): number[] {
  const waves: number[] = []; let left = totalAgents;
  while (left > 0) { const n = Math.min(maxActive, left); waves.push(n); left -= n; }
  return waves;
}
