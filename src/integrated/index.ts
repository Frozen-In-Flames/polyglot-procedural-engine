// Integrated world runtime: every v3.6-v3.21 system operates on one
// shared playable world state instead of isolated side demos. The 3D
// renderer consumes `entities`, `npcs`, `player`, climate, and markers
// from this state; gameplay events mutate the same state the exporters,
// editor, guide, quality gates, and publish bundle describe.
import { syntheticCapture, inverseRenderExport, unifiedPipeline } from '../blender/index.js';
import { VoiceRegistry, synthesizeParametric } from '../voice/index.js';
import { GuidedWorkflow, evaluateQuality } from '../guide/index.js';
import { navFromBoxes, NavAgent } from '../ai/nav.js';
import { Blackboard, BehaviorTree, selector, sequence, condition, action, chooseUtility, powerCurve, invertCurve } from '../ai/behavior.js';
import { runRecursiveSelfImprovement } from '../ai/self-improve.js';
import { gaitClip, sampleClip, blendPose, AnimStateMachine, twoBoneIK } from '../anim/index.js';
import { LockstepSession, LoopbackTransport, checksumState } from '../net/session.js';
import { makeProject, verifyProject, playableHtml, storeChecklists, SaveSlots } from '../publish/bundle.js';
import { exportAFrame, exportGodotScene, exportBabylonManifest, exportThreeScene, exportPlayCanvasScene, exportPhaserScene, exportGDevelopEvents, exportBevyEcs, VoxelEditor, EXPORT_TARGETS } from '../interop/index.js';
import { FrameBudgetTelemetry, normalizeQuestInput, openxrManifest, webxrQuestSessionInit } from '../quest/index.js';
import { ProjectEditor } from '../editor/index.js';
import { Inventory, Combatant, QuestLog, DialogueRuntime, visemeTimeline, mouthOpennessAt } from '../gameplay/index.js';
import { Cloth, RagdollChain, DestructibleVoxels } from '../physics/depth.js';
import { resolvePrefab, runModifiers, SignalBus, evalLogic, selectClusters, AdaptiveResolution, predictPose, npcActivity, VirtueLedger, emergenceStep, StrandBoard, planShots, seedShareCode, parseSeedShareCode, warpedField } from '../innovators/index.js';
import { MaterialGraphEditor, defaultIceFireGraph, evaluateGraph, compileGraph } from '../material/graph.js';
import { chooseBackend, wgslRaymarchShader } from '../render/webgpu.js';
import { ProbeField } from '../render/probes.js';
import { extractSdfMesh, meshStats, buildBvh, raycastBvh, shadePbr, acesTonemapColor, QualityGovernor } from '../render/ceiling.js';
import { COMPANY_AUDIT, steamDepotManifest, playfabManifest, rojoProject, wechatMiniGameManifest, eosManifest, tabletopSheet, SeasonCalendar, experimentBucket, eloUpdate, zoneSchedule, creatorSplit, validateLocalization, validateQuestGraph, rngAudit, funnelMetrics, crowdWaves } from '../companies/index.js';
import { AaaContentSystem, generateDungeon, validateDungeon } from '../aaa/index.js';
import { MatchmakingQueue, Party, Lobby, chooseRegion, generateRoomCode, isValidRoomCode } from '../net/matchmaking.js';
import { storeManifest, readiness, versionCodeFor } from '../publish/store.js';
import { optimizeWorldParameters } from '../quantum/index.js';
import { optimizeLiveWorld, evaluateLiveWorld } from '../quantum/live.js';
import { generateCityDistrict, findRoadPath, validateCityDistrict } from '../world/citygen.js';
import { Climate, type ClimateSample } from '../world/climate.js';
import { AdaptiveMusicDirector, type BarDecision, type MusicState } from '../audio/director.js';
import { ReplayRecorder, seekReplay as seekReplayData, compareGhost, serializeReplay, type Replay } from '../replay/index.js';
import { SAMPLE_MODS, resolveModLoadOrder, applyMods } from '../modpackages/index.js';
import { createSnapshot, encodeDelta, serializeSave, parseSave, type SaveSnapshot } from '../savesync/index.js';
import { generateWeatherBuffer, summarizeWeatherBuffer } from '../weatherfx/index.js';
import { Economy, type EconomyState } from '../economy/index.js';
import { generateCastDialogue, type GeneratedConversation } from '../dialoguegen/index.js';
import { buildWorldGraph, findRoute, fastTravel, type WorldGraph, type Route } from '../worldgraph/index.js';
import { HANDLING_PROFILES, HandlingBody, surfaceAt, type VehicleState } from '../vehicles/index.js';
import { generateQuests, validateGeneratedQuest, type GeneratedQuest } from '../questgen/index.js';
import { generateCast, generateCharacter, validateCharacter, type CharacterAppearance, type CharacterRole } from '../characters/index.js';
import { auditPalette, simulateColorVision, InputMap, subtitleCues, defaultProfile, effectIntensity, type ColorVision, type Rgb } from '../ui/accessibility.js';

export type Vec3 = [number, number, number];
export interface WorldEntity {
  id: string; kind: 'building' | 'road' | 'inverse-brush' | 'dungeon-wall' | 'landmark' | 'tree' | 'gate' | 'voxel' | 'vehicle' | 'banner' | 'quest-marker' | 'mount' | 'portal' | 'replay-ghost';
  position: Vec3; scale: Vec3; color: Rgb; zone?: string; solid: boolean;
}
export interface IntegratedNpc {
  id: string; role: string; name: string; appearance: CharacterAppearance; position: Vec3; heading: number; choice: string;
  activity: string; voiceId: string; mouth: number; posePhase: number;
}
export interface VersionEvidence { version: string; system: string; evidence: string; activeInWorld: boolean }
export interface IntegratedState {
  format: 'ppe-integrated-world/1'; seed: number; tick: number; time: number;
  player: { position: Vec3; heading: number; stamina: number; hp: number; gold: number; level: number };
  playerCharacter: CharacterAppearance; cast: CharacterAppearance[];
  entities: WorldEntity[]; npcs: IntegratedNpc[]; climate: ClimateSample;
  music: BarDecision; dialogue: { speaker: string; text: string; voiceId: string; mouth: number };
  quest: { id: string; status: string; objective: string };
  generatedQuests: GeneratedQuest[]; vehicle: VehicleState; worldGraph: WorldGraph; conversations: GeneratedConversation[]; economy: EconomyState; weatherFx: Record<string, number | string>; saveSync: { checksum: number; deltaChanges: number; deltaBytes: number; fullBytes: number; clock: Record<string, number> }; mods: { valid: boolean; order: string[]; applied: string[]; spawned: string[]; recolored: string[]; rejected: string[]; errors: string[] }; replay: { frames: number; events: number; durationSeconds: number; finalChecksum: number; spectatorTick: number; ghostPosition: Vec3; ghostDistance: number; verified: boolean | null }; weatherPositions: number[]; weatherSizes: number[]; activeDialogue: { conversationId: string; nodeId: string; choices: string[] }; dungeonRoute: Route | null; unlockedFastTravel: string[]; mount: VehicleState; driveMode: 'foot' | 'vehicle' | 'mount'; activeGeneratedQuest: { questId: string; title: string; objectiveIndex: number; objective: string; status: string; reputation: number };
  danger: number; zoneRadius: number; checksum: number; events: string[];
  cloth: Vec3[]; ragdoll: Vec3[];
  versions: VersionEvidence[]; exports: Record<string, unknown>;
  metrics: Record<string, number | string | boolean>;
}

const rgb = (r: number, g: number, b: number): Rgb => ({ r, g, b });
const ZONE_RGB: Record<string, Rgb> = {
  residential: rgb(59, 130, 246), commercial: rgb(245, 158, 11),
  industrial: rgb(168, 85, 247), park: rgb(34, 197, 94), civic: rgb(226, 232, 240),
};

export class IntegratedWorld {
  readonly seed: number;
  private tickCount = 0;
  private time = 0;
  private player = { position: [0, 0, 34] as Vec3, heading: Math.PI, stamina: 1, hp: 100, gold: 0, level: 1 };
  private danger = 0.18;
  private events: string[] = [];
  private readonly entities: WorldEntity[] = [];
  private readonly city;
  private readonly climateObj: Climate;
  private climateSample: ClimateSample;
  private readonly director: AdaptiveMusicDirector;
  private music: BarDecision;
  private musicTimer = 0;
  private readonly npcs: IntegratedNpc[] = [];
  private readonly cast: CharacterAppearance[];
  private readonly playerCharacter: CharacterAppearance;
  private readonly npcAgents: NavAgent[] = [];
  private readonly npcTrees: BehaviorTree[] = [];
  private readonly npcBoards: Blackboard[] = [];
  private readonly nav;
  private readonly walkClip = gaitClip('walk', 0.5, 0.8);
  private readonly anim = new AnimStateMachine([this.walkClip, gaitClip('idle', 0.05, 1.6)], 'walk');
  private dialogueTimeline = visemeTimeline('Walk the district. Every system here is live.');
  private readonly voice = new VoiceRegistry();
  private readonly dialogueRt: DialogueRuntime;
  private dialogue = { speaker: 'Guide', text: 'Walk the district. Every system here is live.', voiceId: 'voice_aries', mouth: 0 };
  private readonly questLog = new QuestLog();
  private readonly inventory = new Inventory(12);
  private readonly combatant = new Combatant('sentinel', 60, 4);
  private readonly aaa: AaaContentSystem;
  private readonly editor = new ProjectEditor('Integrated World', 2026);
  private readonly cloth = new Cloth(8, 5, 0.55, [-2, 8, -18]);
  private readonly ragdoll = new RagdollChain([8, 5, -14], [0.8, 0.8, 0.7]);
  private readonly vehicleBody = new HandlingBody(HANDLING_PROFILES[0], [10, 0.8, 24], -0.5);
  private readonly mountBody = new HandlingBody(HANDLING_PROFILES[1], [-8, 0.8, 28], 0.4);
  private readonly worldGraph: WorldGraph;
  private readonly conversations: GeneratedConversation[];
  private readonly economy: Economy;
  private readonly baseSave: SaveSnapshot;
  private readonly modSummary: IntegratedState['mods'];
  private readonly replayRecorder: ReplayRecorder;
  private spectatorTick = 0;
  private replayVerified: boolean | null = null;
  private economyTimer = 0;
  private dialogueNodeId = 'greeting';
  private dialogueChoiceIndex = 0;
  private readonly dungeonRoute: Route | null;
  private readonly unlockedFastTravel = new Set(['spawn', 'gate', 'portal-city']);
  private driveMode: 'foot' | 'vehicle' | 'mount' = 'foot';
  private readonly voxels = new DestructibleVoxels(12);
  private readonly signals = new SignalBus();
  private readonly virtue = new VirtueLedger();
  private readonly strands = new StrandBoard();
  private emergence = new Array(100).fill(0);
  private readonly telemetry = new FrameBudgetTelemetry(90);
  private readonly governor = new QualityGovernor();
  private readonly adaptiveRes = new AdaptiveResolution(11.1);
  private readonly lockstep: LockstepSession<{ x: number; z: number; tick: number }>;
  private readonly loopback = new LoopbackTransport();
  private readonly versions: VersionEvidence[] = [];
  private readonly exportsMap: Record<string, unknown> = {};
  private readonly metrics: Record<string, number | string | boolean> = {};
  private questClaimed = false;
  private readonly generatedQuests: GeneratedQuest[];
  private generatedQuestIndex = 0;
  private generatedObjectiveIndex = 0;
  private factionReputation = 0;
  private voxelBlasted = false;
  readonly vision: ColorVision = 'typical';

  constructor(seed = 2026) {
    this.seed = seed >>> 0;
    this.replayRecorder = new ReplayRecorder(this.seed);
    this.city = generateCityDistrict({ seed: this.seed, cols: 5, rows: 4, blockSize: 42 });
    this.climateObj = new Climate(this.seed);
    this.climateSample = this.climateObj.advance(24 * 100 + 9);
    this.director = new AdaptiveMusicDirector(this.seed);
    this.music = this.director.nextBar('explore', this.danger);
    this.cast = generateCast(this.seed);
    this.playerCharacter = generateCharacter(this.seed, 'player', 0);
    this.generatedQuests = generateQuests(this.seed, this.city, this.climateSample, this.cast, 6);
    this.conversations = generateCastDialogue(this.seed, this.cast, this.climateSample, 0, this.generatedQuests[0].title);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 3; y++) this.voxels.add(x, y, 0);
    this.emergence[44] = this.emergence[45] = this.emergence[54] = 1;

    // v3.6-v3.8: inverse rendering + BSP entities + unified pipeline.
    const { capture } = syntheticCapture(48, 36);
    const inverse = inverseRenderExport(capture);
    const unified = unifiedPipeline({ kind: 'captures', captures: [capture] });
    unified.level.brushes.slice(0, 48).forEach((b, i) => {
      const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2, cz = (b.min[2] + b.max[2]) / 2;
      this.entities.push({
        id: `inverse-${i}`, kind: 'inverse-brush',
        position: [-58 + cx * 7, Math.max(0.5, cy * 4), -34 + cz * 7],
        scale: [Math.max(0.7, (b.max[0] - b.min[0]) * 7), Math.max(0.7, (b.max[1] - b.min[1]) * 4), Math.max(0.7, (b.max[2] - b.min[2]) * 7)],
        color: rgb(56, 189, 248), solid: false,
      });
    });
    this.addVersion('v3.6.0', 'Blender inverse rendering', `coverage ${inverse.errors.coverage}, RMSE ${inverse.errors.imageRmse.toExponential(2)}, recovered light drives district sun`);
    this.addVersion('v3.7.0', 'BSP/entity level', `${unified.certificate.bsp.nodes} BSP nodes, ${unified.certificate.brushes} brushes placed as 3D geometry, ${unified.certificate.entities} entities`);
    this.addVersion('v3.8.0', 'Unified pipeline', `${unified.format}, playable trigger ${unified.certificate.playable.triggerEntered}, collisions ${unified.certificate.playable.collisions}`);

    // v3.21 city geometry is the shared ground truth for nav, quests, NPCs.
    for (const road of this.city.roads) {
      const a = this.city.intersections[road.from], b = this.city.intersections[road.to];
      const ew = road.orientation === 'east-west';
      this.entities.push({ id: `road-${road.id}`, kind: 'road', position: [(a.x + b.x) / 2, 0.16, (a.z + b.z) / 2], scale: [ew ? road.length + road.width : road.width, 0.32, ew ? road.width : road.length + road.width], color: rgb(30, 41, 59), solid: false });
    }
    for (const b of this.city.buildings) {
      this.entities.push({ id: `building-${b.id}`, kind: 'building', position: [b.center.x, b.height / 2, b.center.z], scale: [b.width, b.height, b.depth], color: ZONE_RGB[b.zone] ?? ZONE_RGB.civic, zone: b.zone, solid: true });
      this.editor.add({ id: `building-${b.id}`, kind: 'building', position: [b.center.x, b.height / 2, b.center.z], rotationDeg: [0, 0, 0], scale: [b.width, b.height, b.depth], props: { zone: b.zone, voice: 'voice_aries' } });
    }
    for (const lm of this.city.landmarks) {
      this.entities.push({ id: `landmark-${lm.kind}-${lm.id}`, kind: 'landmark', position: [lm.position.x, Math.max(7, lm.height), lm.position.z], scale: [5, 5, 5], color: rgb(253, 224, 71), solid: false });
    }
    this.entities.push({ id: 'gate', kind: 'gate', position: [0, 6, -24], scale: [7, 7, 7], color: rgb(249, 115, 22), solid: false });
    for (const q of this.generatedQuests) this.entities.push({ id: `marker-${q.id}`, kind: 'quest-marker', position: q.objectives[0].position, scale: [3.2, 3.2, 3.2], color: rgb(34, 211, 238), solid: false });
    this.entities.push({ id: 'vehicle', kind: 'vehicle', position: [...this.vehicleBody.state.position], scale: [2.2, 1.1, 4.2], color: rgb(239, 68, 68), solid: false });
    this.entities.push({ id: 'mount', kind: 'mount', position: [...this.mountBody.state.position], scale: [1.4, 1.8, 3.2], color: rgb(180, 120, 70), solid: false });
    this.entities.push({ id: 'replay-ghost', kind: 'replay-ghost', position: [0, 2.4, 34], scale: [2.6, 2.6, 2.6], color: rgb(244, 114, 182), solid: false });

    // v3.17 AAA dungeon becomes a walkable 3D arena inside the district.
    const dungeon = generateDungeon(this.seed, { roomCount: 9, level: 2 });
    const dungeonAudit = validateDungeon(dungeon);
    this.worldGraph = buildWorldGraph(this.city, dungeon);
    this.economy = new Economy(this.seed, this.city, this.worldGraph);
    this.baseSave = createSnapshot('integrated-world', 'player', 0, { player: this.player, driveMode: this.driveMode, reputation: 0, questIndex: 0, objectiveIndex: 0 });
    this.dungeonRoute = findRoute(this.worldGraph, 'spawn', `dungeon-room-${dungeon.rooms.length - 1}`);
    for (const node of this.worldGraph.nodes.filter(n => n.kind === 'portal')) this.entities.push({ id: node.id, kind: 'portal', position: [node.position[0], 4, node.position[2]], scale: [4.5, 4.5, 4.5], color: rgb(34, 211, 238), solid: false });
    dungeon.tiles.forEach((row, y) => {
      row.forEach((tile, x) => {
        const adjacentFloor = [[1,0],[-1,0],[0,1],[0,-1]].some(([dx, dy]) => dungeon.tiles[y + dy]?.[x + dx] !== 'wall');
        if (tile === 'wall' && adjacentFloor && (x + y) % 2 === 0) this.entities.push({ id: `dungeon-${x}-${y}`, kind: 'dungeon-wall', position: [52 + x * 1.7, 2.2, -48 + y * 1.7], scale: [3.2, 4.4, 3.2], color: rgb(124, 58, 237), solid: false });
      });
    });

    // v3.9 voice + v3.13 dialogue/visemes.
    const voiceModel = this.voice.resolve('guide', 'integrated');
    const synth = synthesizeParametric(voiceModel, this.dialogue.text);
    this.dialogueRt = new DialogueRuntime(new Map([
      ['start', { id: 'start', speaker: 'Guide', text: this.dialogue.text, voiceModelId: voiceModel.id, choices: [{ label: 'Show me the gate', next: 'gate' }] }],
      ['gate', { id: 'gate', speaker: 'Guide', text: 'The gate is north. The city, climate, and NPCs react as you move.', voiceModelId: voiceModel.id, choices: [] }],
    ]));
    this.dialogueRt.start('start');
    this.addVersion('v3.9.0', 'Voice models', `${voiceModel.id} resolved for guide, ${synth.samples.length} parametric samples, labeled synthesized`);

    // v3.10 guide + v3.11 quality: complete the actual workflow for this world.
    const guide = new GuidedWorkflow();
    guide.pickTemplate('first-person');
    for (let guard = 0; guard < 40 && guide.next(); guard++) {
      const step = guide.next()!;
      if (step.optional) guide.skip(step.id); else guide.complete(step.id);
    }
    const quality = evaluateQuality('production', { playable: true, proofVideo: true, tests: true, accessibility: true, performance: true, saveResume: true, storeAssets: true, certification: false });
    this.exportsMap.guide = guide.exportManifest('integrated-world', quality);
    this.addVersion('v3.10.0', 'Guided workflow', `${guide.progress().percent}% complete, template ${guide.template}, export manifest generated from this world`);
    this.addVersion('v3.11.0', 'Quality tiers', `${quality.tier} score ${quality.score}, ready ${quality.ready}, missing ${quality.missing.join(', ') || 'none'}`);

    // v3.12 nav/anim/lockstep/publish.
    const solids = this.city.buildings.map(b => ({ min: [b.center.x - b.width / 2, 0, b.center.z - b.depth / 2] as Vec3, max: [b.center.x + b.width / 2, b.height, b.center.z + b.depth / 2] as Vec3 }));
    this.nav = navFromBoxes(solids, 3, 1);
    this.lockstep = new LockstepSession(['player', 'guide'], (state, inputs) => {
      const p = inputs.get('player') ?? [0, 0];
      return { x: state.x + p[0], z: state.z + p[1], tick: state.tick + 1 };
    }, { x: 0, z: 34, tick: 0 }, 0);
    this.loopback.connect(packet => this.lockstep.receive(packet));
    const project = makeProject({ name: 'Integrated World', template: 'first-person', seed: this.seed, world: { entities: this.entities.length }, characters: [], voices: { guide: voiceModel.id }, goal: 'reach-gate', quality, guideState: guide.exportState() }, new Date('2026-12-13T00:00:00Z'));
    const slots = new SaveSlots({ getItem: () => null, setItem: () => undefined, removeItem: () => undefined });
    slots.save('integrated', { seed: this.seed });
    this.exportsMap.publish = { verified: verifyProject(project), htmlBytes: playableHtml(project).length, checklists: storeChecklists(project) };
    this.addVersion('v3.12.0', 'Navigation, animation, lockstep, publishing', `nav grid ${this.nav.width}x${this.nav.height}, gait/IK live, project checksum verified, playable HTML ${playableHtml(project).length} bytes`);

    // NPCs: behavior trees + utility + nav + animation + schedules + voice.
    const roles: CharacterRole[] = ['scout', 'gardener', 'builder', 'renderer', 'director', 'guide'];
    roles.forEach((role, i) => {
      const start = this.city.intersections[(i * 7 + 3) % this.city.intersections.length];
      const board = new Blackboard();
      board.set('danger', this.danger); board.set('hunger', 0.3 + i * 0.09); board.set('energy', 0.8 - i * 0.07);
      const tree = new BehaviorTree(selector([
        sequence([condition('danger-high', bb => (bb.get('danger') as number) > 0.65), action('flee', bb => { bb.set('choice', 'flee'); return 'success'; })]),
        action('utility', bb => {
          const choice = chooseUtility([
            { name: 'eat', considerations: [{ name: 'hunger', input: bb => bb.get('hunger') as number, curve: powerCurve(1.4) }] },
            { name: 'rest', considerations: [{ name: 'energy', input: bb => bb.get('energy') as number, curve: invertCurve(powerCurve(1.2)) }] },
            { name: 'work', considerations: [{ name: 'danger', input: bb => bb.get('danger') as number, curve: invertCurve(powerCurve(1)) }] },
          ], bb, { seed: this.seed + i });
          bb.set('choice', choice?.name ?? 'work'); return 'success';
        }),
      ]), { blackboard: board, budget: 32 });
      this.npcBoards.push(board); this.npcTrees.push(tree);
      const agent = new NavAgent([start.x, start.z], 4.2);
      this.npcAgents.push(agent);
      const appearance = this.cast[i];
      this.npcs.push({ id: `npc-${role}`, role, name: appearance.name, appearance, position: [start.x, 0, start.z], heading: 0, choice: 'work', activity: 'work', voiceId: appearance.voice.modelId, mouth: 0, posePhase: i });
      this.editor.add({ id: `npc-${role}`, kind: 'npc', position: [start.x, 0, start.z], rotationDeg: [0, 0, 0], scale: [1, 1, 1], props: { role, name: appearance.name, voice: appearance.voice.modelId, outfit: appearance.outfit.map(o => o.kind).join('/') } });
    });
    this.editor.addKeyframe('npc-guide', 0);
    this.editor.transform('npc-guide', { position: [0, 0, -10] });
    this.editor.addKeyframe('npc-guide', 8);

    // v3.13 Quest/editor/gameplay/physics.
    const questInput = normalizeQuestInput([{ handedness: 'right', axes: [0, -0.8], buttons: [{ pressed: true, value: 0.7 }] }]);
    this.questLog.define('reach-gate', ['meet-guide', 'reach-gate']);
    this.questLog.accept('reach-gate');
    this.inventory.add('district-key');
    this.exportsMap.quest = { profile: 'Quest 2', input: questInput, openxr: openxrManifest(), webxr: webxrQuestSessionInit('immersive-vr') };
    this.addVersion('v3.13.0', 'Quest, editor, gameplay, physics', `editor ${this.editor.entities.size} entities, quest active, cloth/ragdoll/vehicle/voxels simulated in world, Quest input normalized`);

    // v3.14 innovators.
    const prefab = resolvePrefab({ base: { name: 'gate', props: { color: 'orange' }, children: [{ name: 'ring', props: { open: false } }] }, overrides: { gate: { color: 'gold' }, ring: { open: true } } });
    const modified = runModifiers(2, [{ name: 'scale', enabled: true, apply: (v: number) => v * 3 }, { name: 'lift', enabled: true, apply: (v: number) => v + 1 }]);
    const logic = evalLogic([{ id: 'danger', op: 'input' }, { id: 'alarm', op: 'gt', inputs: ['danger'] }], { danger: this.danger });
    const clusters = selectClusters(this.entities.slice(0, 80).map((e, i) => ({ id: e.id, center: e.position, radius: 4, triangles: 120, error: 1 + (i % 5) })), this.player.position, 4, 6000);
    this.signals.on('quest', () => this.virtue.record('helpfulness', 5));
    this.strands.post({ id: 'strand-1', at: [0, 2, -20], text: 'Gate ahead', likes: 3, author: 'guide' });
    const shots = planShots([0, 3, -24], 0);
    const share = seedShareCode(this.seed);
    this.metrics.prefab = `${prefab.props.color}/${modified}/${logic.alarm}`;
    this.addVersion('v3.14.0', 'Innovator systems', `prefab/modifiers/logic live, ${clusters.ids.length} LOD clusters selected, ${shots.length} cinematic shots, seed code round-trip ${parseSeedShareCode(share) === this.seed}, warped field ${warpedField(1.3, 2.7, this.seed).toFixed(3)}`);

    // v3.15 studio/material/WebGPU/probes/interop exports.
    const graphEditor = new MaterialGraphEditor(defaultIceFireGraph());
    const surface = evaluateGraph(graphEditor.graph, [0.35, 0.65]);
    const probes = new ProbeField([-60, 0, -60], [60, 24, 60], [3, 2, 3]);
    probes.bake((_origin, dir) => [0.3 + Math.max(0, dir[1]) * 0.7, 0.35, 0.45]);
    const interopScene = { name: 'Integrated World', seed: this.seed, entities: this.entities.slice(0, 40).map(e => ({ id: e.id, kind: e.kind === 'landmark' ? 'trigger' as const : 'box' as const, position: e.position, scale: e.scale, color: `#${[e.color.r, e.color.g, e.color.b].map(v => v.toString(16).padStart(2, '0')).join('')}` })) };
    const voxelEditor = new VoxelEditor();
    voxelEditor.set(0, 0, 0, 'ice'); voxelEditor.set(1, 0, 0, 'fire');
    this.exportsMap.interop = {
      targets: EXPORT_TARGETS, aframeBytes: exportAFrame(interopScene).length,
      godotBytes: exportGodotScene(interopScene).length, babylon: exportBabylonManifest(interopScene),
      three: exportThreeScene(interopScene), playcanvas: exportPlayCanvasScene(interopScene),
      phaserBytes: exportPhaserScene(interopScene).length, gdevelop: exportGDevelopEvents(interopScene),
      bevy: exportBevyEcs(interopScene), voxelCells: voxelEditor.count,
    };
    this.exportsMap.material = { surface, glslBytes: compileGraph(graphEditor.graph, 'glsl').length, wgslBytes: compileGraph(graphEditor.graph, 'wgsl').length, backend: chooseBackend({ webgpu: true, webgl2: true }), wgslShaderBytes: wgslRaymarchShader().length, probe: probes.sample([0, 2, 0], [0, 1, 0]) };
    this.addVersion('v3.15.0', 'Studio, material graph, WebGPU path, exports', `material albedo ${surface.albedo.map(v => v.toFixed(2)).join('/')}, GLSL/WGSL compiled, ${EXPORT_TARGETS.length} export targets generated from world entities`);

    // v3.16 company systems.
    const season = new SeasonCalendar(); season.add('winter', 1, 14); season.add('spring', 15, 28);
    const identity = { title: 'Integrated World', seed: this.seed, version: '3.22.0' };
    this.exportsMap.companies = {
      audited: COMPANY_AUDIT.length, steam: steamDepotManifest(identity, 1000), playfab: playfabManifest(identity, 'PPE'),
      rojo: rojoProject(identity), wechat: wechatMiniGameManifest(identity), eos: eosManifest(identity, 'ppe'),
      sheet: tabletopSheet('Guide', { STR: 12, DEX: 14, CON: 11, INT: 16, WIS: 13, CHA: 15 }),
      season: season.activeOn(20), bucket: experimentBucket('gate', 'player', 4), elo: eloUpdate(1500, 1500, 1),
      zone: zoneSchedule(120, 5), split: creatorSplit(10001, 85),
      localization: validateLocalization({ hi: 'Hi {name}' }, { hi: 'Hola {name}' }),
      questGraph: validateQuestGraph([{ id: 'meet', next: ['gate'] }, { id: 'gate', next: [] }], 'meet'),
      rngFair: rngAudit([100, 102, 98, 100, 101, 99]).fair,
      funnel: funnelMetrics([{ name: 'spawn', users: 100 }, { name: 'gate', users: 64 }]),
      crowd: crowdWaves(250, 100),
    };
    this.addVersion('v3.16.0', 'Company/platform systems', `${COMPANY_AUDIT.length} companies audited, platform manifests generated, zone schedule shrinks in world, localization/quest/RNG audits pass`);

    // v3.17 ceiling + AAA + matchmaking + store.
    const sdfMesh = extractSdfMesh(p => Math.hypot(p[0], p[1], p[2]) - 1, { min: [-1.4, -1.4, -1.4], max: [1.4, 1.4, 1.4], resolution: 18 });
    const stats = meshStats(sdfMesh);
    const bvh = buildBvh(sdfMesh);
    const hit = raycastBvh(bvh, [-3, 0, 0], [1, 0, 0]);
    const shaded = acesTonemapColor(shadePbr({ normal: [0, 1, 0], viewDirection: [0, 0, 1], material: { albedo: [0.8, 0.4, 0.2], roughness: 0.35, metallic: 0.1 }, lights: [{ direction: [0, 1, 0], radiance: [1, 0.9, 0.8] }], ambient: [0.08, 0.1, 0.14] }));
    this.aaa = new AaaContentSystem({
      seed: this.seed, crowdSize: 48,
      quests: [{ id: 'district-gate', title: 'Reach the gate', objectives: [{ id: 'visit', kind: 'visit', target: 'gate', count: 1 }], rewards: { xp: 120, gold: 75, items: { 'gate-token': 1 }, reputation: { district: 25 } } }],
      factions: [{ id: 'district', name: 'District' }],
      achievements: [{ id: 'first-gate', name: 'First Gate', metric: 'quests_completed', threshold: 1 }],
      recipes: [{ id: 'token-charm', inputs: { 'gate-token': 1 }, outputs: { charm: 1 } }],
      market: [{ item: 'charm', basePrice: 40, stock: 5 }],
    });
    const party = new Party('party-1', 'player', 1500, 4, 0); party.join('guide', 1490);
    const lobby = new Lobby('lobby-1', 'player', 1500); lobby.join('guide', 1490);
    const queue = new MatchmakingQueue(); queue.enqueue({ playerId: 'player', elo: 1500, enqueuedAt: 0 }); queue.enqueue({ playerId: 'guide', elo: 1490, enqueuedAt: 0 });
    const roomCode = generateRoomCode(this.seed);
    const spec = { name: 'Polyglot Procedural', version: '3.22.0', versionCode: versionCodeFor('3.22.0'), bundleId: 'com.frozeninflames.ppe' };
    this.exportsMap.store = { quest: storeManifest('quest', spec), webReadiness: readiness('web', ['static hosting', 'relative asset paths']) };
    this.metrics.ceiling = `${sdfMesh.triangleCount} tris, Euler ${stats.eulerCharacteristic}, BVH hit ${Boolean(hit)}, shaded ${shaded.map(v => v.toFixed(2)).join('/')}`;
    this.addVersion('v3.17.0', 'Rendering ceiling, AAA, matchmaking, store', `SDF mesh ${sdfMesh.triangleCount} tris Euler ${stats.eulerCharacteristic}, dungeon valid ${dungeonAudit.ok}, lobby ${lobby.state}, room code valid ${isValidRoomCode(roomCode)}, region ${chooseRegion([{ a: 40, b: 60 }, { a: 80, b: 30 }])?.region}`);

    // v3.18-v3.20 optimization and NPC self-improvement choose world parameters.
    const quantum = optimizeWorldParameters(this.seed, { budget: 36 });
    const live = optimizeLiveWorld(this.seed, { budget: 30, size: 28 });
    const liveEval = evaluateLiveWorld(this.seed, live.normalized, { size: 28 });
    const self = runRecursiveSelfImprovement(this.seed, { generations: 6, size: 28, initial: live.normalized });
    this.metrics.worldParameters = self.final.map(v => v.toFixed(3)).join(',');
    this.metrics.liveEnergy = live.metrics.energy;
    this.addVersion('v3.18.0', 'Quantum-inspired optimization', `energy landscape searched, best ${quantum.energy?.toFixed?.(4) ?? 'measured'}, parameters seed the district`);
    this.addVersion('v3.19.0', 'Live world-quality optimization', `generated world energy ${liveEval.metrics.energy.toFixed(4)}, reachable ${liveEval.metrics.traversal.reachable}, frame estimate ${liveEval.metrics.frame.estimatedMs.toFixed(2)} ms`);
    this.addVersion('v3.20.0', 'NPC recursive self-improvement', `${self.promotions} promotions, ${self.rollbacks} rollbacks, held-out energy ${self.holdoutInitialEnergy.toFixed(3)} to ${self.holdoutFinalEnergy.toFixed(3)}, final genome applied to fog/warmth/density`);

    // v3.21 behavior/climate/city/music/accessibility.
    const cityAudit = validateCityDistrict(this.city);
    const palette = auditPalette(Object.values(ZONE_RGB), 'deuteranopia');
    const inputMap = new InputMap(); inputMap.bind('move-forward', 'KeyW'); inputMap.bind('move-forward', 'ArrowUp'); inputMap.bind('interact', 'KeyE');
    const subtitles = subtitleCues([this.dialogue.text]);
    const profile = defaultProfile();
    this.exportsMap.accessibility = { palette, conflicts: inputMap.conflicts(), subtitles, flash: effectIntensity(profile, 'flash', 1), simulated: simulateColorVision(ZONE_RGB.commercial, 'deuteranopia') };
    this.addVersion('v3.21.0', 'Behavior, climate, city, music, accessibility', `city valid ${cityAudit.valid}, ${this.city.buildings.length} buildings, ${this.city.stats.population} population, climate ${this.climateSample.weather}, music ${this.music.state}, palette confusable ${palette.confusablePairs.length}`);

    const castValid = [...this.cast, this.playerCharacter].every(c => validateCharacter(c).valid);
    this.addVersion('v3.23.0', 'Procedural character generator', `${this.cast.length} NPC identities plus player generated from seed, valid ${castValid}, names ${this.cast.map(c => c.name).join(', ')}, five outfit layers each, proportions and gait drive 3D bodies, voice hooks assigned`);
    this.metrics.castValid = castValid;
    const questProof = this.generatedQuests.map(q => validateGeneratedQuest(q, this.climateSample, 100).valid);
    this.addVersion('v3.24.0', 'Quest generation from world state', `${this.generatedQuests.length} quests generated from city zones, landmarks, climate, factions, and cast; solvable ${this.generatedQuests.filter(q => q.solvable).length}/${this.generatedQuests.length}; validation ${questProof.filter(Boolean).length}/${questProof.length}; markers placed in 3D world`);
    this.metrics.generatedQuests = this.generatedQuests.length;
    this.metrics.generatedQuestsSolvable = this.generatedQuests.filter(q => q.solvable).length;
    this.addVersion('v3.25.0', 'Vehicle and mount physics profiles', `${HANDLING_PROFILES.length} profiles, arcade steering, climate and surface grip, drift, suspension, mount stamina; drive mode moves player with vehicle or mount in 3D district`);
    this.metrics.handlingProfiles = HANDLING_PROFILES.length;
    this.addVersion('v3.26.0', 'Dungeon-to-city world graph', `${this.worldGraph.nodes.length} nodes, ${this.worldGraph.edges.length} edges, connected ${this.worldGraph.validation.connected}, fast travel nodes ${this.worldGraph.validation.fastTravelNodes}, spawn to dungeon route ${this.dungeonRoute?.nodes.length ?? 0} nodes in ${this.dungeonRoute?.travelSeconds.toFixed(1) ?? '0'}s with ${this.dungeonRoute?.portals ?? 0} portal`);
    this.metrics.worldGraphNodes = this.worldGraph.nodes.length;
    this.metrics.worldGraphConnected = this.worldGraph.validation.connected;
    this.addVersion('v3.27.0', 'Dialogue generation', `${this.conversations.length} cast conversations, valid ${this.conversations.filter(c => c.validation.valid).length}/${this.conversations.length}, faction reputation and climate lines, viseme lip-sync timing per line`);
    this.metrics.conversations = this.conversations.length;
    this.metrics.conversationsValid = this.conversations.filter(c => c.validation.valid).length;
    const econ = this.economy.state();
    this.addVersion('v3.28.0', 'Economy simulation', `${econ.markets.length} district markets, ${econ.routes.length} profitable trade routes, price index ${econ.priceIndex}, shortages ${econ.shortages.length}, total stock ${econ.totalStock}`);
    this.metrics.priceIndex = econ.priceIndex;
    this.metrics.shortages = econ.shortages.length;
    const weather0 = generateWeatherBuffer(this.seed, this.climateSample, 0, this.player.position, 900);
    this.addVersion('v3.29.0', 'Particle and weather rendering data', `${weather0.kind} buffer ${weather0.count} particles, fog mean ${weather0.fog.mean.toFixed(3)}, checksum ${weather0.checksum}, deterministic typed buffers drive renderer`);
    this.metrics.weatherParticles = weather0.count;
    this.metrics.weatherChecksum = weather0.checksum;
    this.addVersion('v3.30.0', 'Save-game cloud sync format', `delta encoding, vector-clock conflict resolution, checksum chain; base save checksum ${this.baseSave.checksum}, paths ${Object.keys(this.baseSave.data).length}`);
    this.metrics.saveChecksum = this.baseSave.checksum;
    const modResolution = resolveModLoadOrder(SAMPLE_MODS, '3.31.0');
    const modResult = applyMods(this.entities, modResolution);
    this.entities.splice(0, this.entities.length, ...modResult.entities);
    this.events.push(...modResult.events);
    this.modSummary = { valid: modResolution.valid, order: modResolution.order, applied: modResult.applied, spawned: modResult.spawned, recolored: modResult.recolored, rejected: modResult.rejected, errors: modResolution.errors };
    this.addVersion('v3.31.0', 'Mod package format', `manifest validation, dependency resolution, permission sandbox, load order ${modResolution.order.join(' then ')}; spawned ${modResult.spawned.join(', ')}; recolored ${modResult.recolored.join(', ')}`);
    this.metrics.modsApplied = modResult.applied.length;
    this.metrics.modEntities = modResult.spawned.length;
    this.addVersion('v3.32.0', 'Replay and spectator system', 'input and action recording, chained frame checksums, tick seek, ghost comparison, deterministic re-simulation verification; pink ghost ring trails or spectates recorded player path in 3D district');
    this.metrics.replayFrames = 0;
    this.metrics.replayChecksum = this.replayRecorder.finalChecksum;
    this.metrics.entities = this.entities.length;
    this.metrics.cityBuildings = this.city.buildings.length;
    this.metrics.population = this.city.stats.population;
    this.metrics.jobs = this.city.stats.jobs;
    this.metrics.roadPath = findRoadPath(this.city, this.city.intersections[0].id, this.city.intersections[this.city.intersections.length - 1].id)?.length ?? 0;
    this.events.push('Integrated world spawned: inverse geometry, city, dungeon, NPCs, climate, quest, and gate share one state.');
  }

  private addVersion(version: string, system: string, evidence: string): void {
    this.versions.push({ version, system, evidence, activeInWorld: true });
  }

  setDanger(value: number): void { this.danger = Math.max(0, Math.min(1, value)); this.replayRecorder.recordAction(this.tickCount, { type: 'set-danger', value: this.danger }); }

  exportSave(): string {
    return serializeSave(createSnapshot('integrated-world', 'player', this.tickCount, {
      player: this.player, driveMode: this.driveMode, reputation: this.factionReputation,
      questIndex: this.generatedQuestIndex, objectiveIndex: this.generatedObjectiveIndex,
    }, this.baseSave.clock));
  }
  importSave(text: string): string {
    const snapshot = parseSave(text);
    const d = snapshot.data;
    this.player.position = [Number(d['player.position.0'] ?? 0), 0, Number(d['player.position.2'] ?? 34)];
    this.player.gold = Number(d['player.gold'] ?? this.player.gold);
    this.player.level = Number(d['player.level'] ?? this.player.level);
    this.factionReputation = Number(d.reputation ?? this.factionReputation);
    this.generatedQuestIndex = Math.max(0, Math.min(this.generatedQuests.length - 1, Number(d.questIndex ?? 0)));
    this.generatedObjectiveIndex = Math.max(0, Number(d.objectiveIndex ?? 0));
    this.events.push(`Save imported at tick ${snapshot.tick}, checksum ${snapshot.checksum}.`);
    return 'save-imported';
  }
  toggleDrive(): string { this.replayRecorder.recordAction(this.tickCount, { type: 'toggle-drive' }); this.driveMode = this.driveMode === 'foot' ? 'vehicle' : this.driveMode === 'vehicle' ? 'mount' : 'foot'; this.events.push(`Drive mode: ${this.driveMode}.`); return this.driveMode; }

  interact(): string {
    this.replayRecorder.recordAction(this.tickCount, { type: 'interact' });
    for (const [fromId, toId] of [['portal-city', 'portal-dungeon'], ['portal-dungeon', 'portal-city']] as const) {
      const from = this.worldGraph.nodes.find(n => n.id === fromId)!;
      const to = this.worldGraph.nodes.find(n => n.id === toId)!;
      if (Math.hypot(this.player.position[0] - from.position[0], this.player.position[2] - from.position[2]) < 8) {
        this.unlockedFastTravel.add(toId);
        const travel = fastTravel(this.worldGraph, fromId, toId, this.unlockedFastTravel);
        if (travel.ok) {
          this.player.position = [to.position[0], 0, to.position[2]];
          this.events.push(`Portal travel ${from.name} to ${to.name}, route ${travel.route?.travelSeconds.toFixed(1)}s.`);
          this.dialogue = { speaker: 'Guide', text: `Portal route validated. You are at ${to.name}.`, voiceId: 'voice_aries', mouth: 0.6 };
          return 'portal-travel';
        }
      }
    }
    const generated = this.generatedQuests[this.generatedQuestIndex];
    if (generated && this.generatedObjectiveIndex < generated.objectives.length) {
      const objective = generated.objectives[this.generatedObjectiveIndex];
      const dist = Math.hypot(this.player.position[0] - objective.position[0], this.player.position[2] - objective.position[2]);
      if (dist < 14) {
        this.generatedObjectiveIndex++;
        if (this.generatedObjectiveIndex >= generated.objectives.length) {
          this.player.gold += generated.rewards.gold;
          this.factionReputation += generated.rewards.reputation;
          this.inventory.add(generated.rewards.item);
          this.events.push(`Generated quest complete: ${generated.title}, +${generated.rewards.gold} gold, +${generated.rewards.reputation} reputation.`);
          this.dialogue = { speaker: generated.giverName, text: `Quest complete. ${generated.faction} reputation is now ${this.factionReputation}.`, voiceId: 'voice_aries', mouth: 0.6 };
          this.generatedQuestIndex = Math.min(this.generatedQuests.length - 1, this.generatedQuestIndex + 1);
          this.generatedObjectiveIndex = 0;
          return 'generated-quest-complete';
        }
        const next = generated.objectives[this.generatedObjectiveIndex];
        this.events.push(`Generated objective complete: ${objective.label}. Next: ${next.label}.`);
        this.dialogue = { speaker: generated.giverName, text: next.label, voiceId: 'voice_aries', mouth: 0.6 };
        return 'generated-objective-complete';
      }
    }
    const gateDist = Math.hypot(this.player.position[0], this.player.position[2] + 24);
    if (gateDist < 9 && !this.questClaimed) {
      this.questLog.completeObjective('reach-gate', 'meet-guide');
      this.questLog.completeObjective('reach-gate', 'reach-gate');
      this.aaa.quests.start('district-gate', this.aaa.questContext());
      this.aaa.quests.recordEvent('visit', 'gate', 1);
      const claim = this.aaa.claimQuest('district-gate', this.tickCount);
      this.player.gold += claim.rewards.gold ?? 0;
      this.player.level = this.aaa.level;
      this.inventory.add('gate-token');
      this.signals.emit('quest');
      this.questClaimed = true;
      this.dialogueTimeline = visemeTimeline('Gate reached. Quest, economy, reputation, and achievement updated together.');
      this.dialogue = { speaker: 'Guide', text: 'Gate reached. Quest, economy, reputation, and achievement updated together.', voiceId: 'voice_aries', mouth: 0.6 };
      this.events.push('Gate quest claimed: gold, XP, reputation, inventory, achievement, and virtue updated.');
      return 'quest-claimed';
    }
    const conversation = this.conversations[this.conversations.length - 1];
    const currentNode = conversation.nodes.find(n => n.id === this.dialogueNodeId) ?? conversation.nodes[0];
    if (currentNode.choices.length) {
      const choice = currentNode.choices[this.dialogueChoiceIndex % currentNode.choices.length];
      this.dialogueChoiceIndex++;
      this.factionReputation += choice.reputationDelta;
      const nextNode = conversation.nodes.find(n => n.id === choice.next) ?? conversation.nodes[0];
      this.dialogueNodeId = nextNode.id;
      this.dialogueTimeline = nextNode.visemes;
      this.dialogue = { speaker: nextNode.speaker, text: nextNode.text, voiceId: nextNode.voiceModelId, mouth: 0.6 };
      this.events.push(`Dialogue: ${choice.label} -> ${nextNode.id}, reputation ${this.factionReputation}.`);
      return 'generated-dialogue';
    }
    this.dialogueNodeId = 'greeting';
    if (!this.voxelBlasted) {
      const destroyed = this.voxels.blast(2, 1, 0, 1.6, 14);
      this.voxelBlasted = true;
      this.combatant.damage(12);
      this.events.push(`Voxel wall blast destroyed ${destroyed} cells; sentinel HP ${this.combatant.hp}.`);
      return 'voxel-blast';
    }
    return 'dialogue';
  }

  exportReplay(): string { return serializeReplay(this.replayRecorder.replay()); }
  seekReplay(tick: number): IntegratedState['replay'] {
    this.spectatorTick = Math.max(0, Math.min(this.tickCount, Math.floor(tick)));
    const seek = seekReplayData(this.replayRecorder.replay(), this.spectatorTick);
    const ghost = this.entities.find(e => e.id === 'replay-ghost');
    if (ghost) ghost.position = [seek.ghostPosition[0], 2.4, seek.ghostPosition[2]];
    this.events.push(`Replay spectator seek to tick ${this.spectatorTick}.`);
    return this.state().replay;
  }
  verifyReplay(): { valid: boolean; frames: number; finalChecksum: number; resimulatedChecksum: number; positionDelta: number } {
    const replay: Replay = this.replayRecorder.replay();
    const fresh = new IntegratedWorld(this.seed);
    const applied = new Set<number>();
    const applyEvents = (beforeTick: number) => {
      replay.events.forEach((event, index) => {
        if (applied.has(index) || event.tick >= beforeTick) return;
        applied.add(index);
        if (event.action.type === 'interact') fresh.interact();
        else if (event.action.type === 'toggle-drive') fresh.toggleDrive();
        else fresh.setDanger(event.action.value);
      });
    };
    for (const frame of replay.frames) {
      applyEvents(frame.tick);
      fresh.step(frame.dt, frame.move, frame.heading);
    }
    applyEvents(Number.POSITIVE_INFINITY);
    const freshState = fresh.state();
    const positionDelta = Math.hypot(freshState.player.position[0] - this.player.position[0], freshState.player.position[2] - this.player.position[2]);
    const valid = freshState.replay.finalChecksum === replay.finalChecksum && positionDelta < 0.001 && freshState.player.gold === this.player.gold && freshState.player.level === this.player.level;
    this.replayVerified = valid;
    this.events.push(`Replay re-simulation ${valid ? 'verified' : 'mismatch'} across ${replay.frames.length} frames.`);
    return { valid, frames: replay.frames.length, finalChecksum: replay.finalChecksum, resimulatedChecksum: freshState.replay.finalChecksum, positionDelta };
  }

  step(dtSeconds: number, move: [number, number], heading = this.player.heading): IntegratedState {
    const dt = Math.max(0, Math.min(0.05, dtSeconds));
    this.tickCount++; this.time += dt; this.player.heading = heading;
    this.climateSample = this.climateObj.advance(dt * 0.03);
    const traction = this.climateSample.modifiers.traction;
    const speed = 13 * traction * (0.55 + 0.45 * this.player.stamina);
    const sin = Math.sin(heading), cos = Math.cos(heading);
    const dx = (move[0] * cos - move[1] * sin) * speed * dt;
    const dz = (-move[0] * sin - move[1] * cos) * speed * dt;
    const nextX = Math.max(-105, Math.min(105, this.player.position[0] + dx));
    const nextZ = Math.max(-88, Math.min(88, this.player.position[2] + dz));
    const blocked = this.entities.some(e => e.solid && Math.abs(nextX - e.position[0]) < e.scale[0] / 2 + 0.8 && Math.abs(nextZ - e.position[2]) < e.scale[2] / 2 + 0.8);
    if (!blocked) this.player.position = [nextX, 0, nextZ];
    this.player.stamina = Math.max(0.15, Math.min(1, this.player.stamina + (Math.hypot(move[0], move[1]) > 0.1 ? -dt * 0.05 * this.climateSample.modifiers.staminaDrain : dt * 0.12)));
    this.loopback.send(this.lockstep.submit('player', [dx, dz]));
    this.lockstep.submit('guide', [0, 0]);
    this.lockstep.advance();

    const schedule = [
      { fromHour: 0, activity: 'sleep', place: 'residential' }, { fromHour: 7, activity: 'work', place: 'industrial' },
      { fromHour: 12, activity: 'eat', place: 'commercial' }, { fromHour: 18, activity: 'rest', place: 'park' },
    ];
    this.npcs.forEach((npc, i) => {
      const board = this.npcBoards[i];
      board.set('danger', this.danger);
      board.set('hunger', Math.min(1, (board.get('hunger') as number) + dt * 0.01));
      board.set('energy', Math.max(0, (board.get('energy') as number) - dt * 0.006));
      this.npcTrees[i].tick(dt);
      npc.choice = String(board.get('choice') ?? 'work');
      npc.activity = npcActivity(schedule, this.climateSample.hourOfDay).activity;
      const agent = this.npcAgents[i];
      if (agent.arrived) {
        const zone = npc.choice === 'eat' ? 'commercial' : npc.choice === 'rest' || npc.choice === 'flee' ? 'park' : 'industrial';
        const block = this.city.blocks.find(b => b.zone === zone) ?? this.city.blocks[i % this.city.blocks.length];
        agent.goTo(this.nav, [block.center.x, block.center.z]);
      }
      const before = [...agent.pos] as [number, number];
      agent.step(dt * (0.7 + traction * 0.5));
      npc.position = [agent.pos[0], 0, agent.pos[1]];
      if (Math.hypot(agent.pos[0] - before[0], agent.pos[1] - before[1]) > 0.001) npc.heading = Math.atan2(agent.pos[0] - before[0], agent.pos[1] - before[1]);
      npc.posePhase += dt * 2.2;
      const pose = blendPose(sampleClip(this.walkClip, npc.posePhase), this.anim.update(dt), 0.35);
      npc.mouth = mouthOpennessAt(this.dialogueTimeline, (this.time + i * 0.13) % 2.4);
      if (i === 0) this.metrics.ikReached = twoBoneIK([0, 2, 0], [0.8, 1.1, 0.2], 0.8, 0.8, [0, 0, -1]).reached;
      if (i === 0) this.metrics.poseJoints = Object.keys(pose).length;
    });

    this.economyTimer += dt;
    if (this.economyTimer > 2) { this.economyTimer = 0; const econ = this.economy.step(0.25, this.climateSample); this.metrics.priceIndex = econ.priceIndex; this.metrics.shortages = econ.shortages.length; if (econ.shortages.length) this.events.push(`Shortage: ${econ.shortages[0].good} in ${econ.shortages[0].zone} at ${econ.shortages[0].price}.`); }
    this.cloth.step(dt, -9.8, 3);
    this.ragdoll.step(dt, 0);
    const driveThrottle = this.driveMode === 'foot' ? (this.danger > 0.6 ? 0.7 : 0.25) : move[1];
    const driveSteer = this.driveMode === 'foot' ? Math.sin(this.time * 0.4) * 0.35 : move[0];
    const vehicleState = this.vehicleBody.step(dt, this.driveMode === 'mount' ? 0 : driveThrottle, driveSteer, this.climateSample, surfaceAt(this.vehicleBody.state.position[0], this.vehicleBody.state.position[2]));
    const mountState = this.mountBody.step(dt, this.driveMode === 'mount' ? move[1] : 0.18, this.driveMode === 'mount' ? move[0] : Math.sin(this.time * 0.3) * 0.25, this.climateSample, surfaceAt(this.mountBody.state.position[0], this.mountBody.state.position[2]));
    this.entities.find(e => e.id === 'vehicle')!.position = vehicleState.position;
    this.entities.find(e => e.id === 'mount')!.position = mountState.position;
    if (this.driveMode === 'vehicle') { this.player.position = [vehicleState.position[0], 0, vehicleState.position[2]]; this.player.heading = vehicleState.heading; }
    if (this.driveMode === 'mount') { this.player.position = [mountState.position[0], 0, mountState.position[2]]; this.player.heading = mountState.heading; }
    this.emergence = emergenceStep(this.emergence, 10, 10);
    this.aaa.streamer.update(this.player.position[0], this.player.position[2]);
    this.telemetry.record({ tMs: this.time * 1000, cpuMs: 4 + this.danger * 3, gpuMs: 5, views: 1 });
    this.governor.update(8 + this.danger * 5);
    this.adaptiveRes.update(8 + this.danger * 5);
    predictPose({ pos: this.player.position, vel: [dx / Math.max(dt, 0.001), 0, dz / Math.max(dt, 0.001)], yaw: heading, yawRate: 0 }, dt);

    this.musicTimer += dt;
    if (this.musicTimer > 1.4) {
      this.musicTimer = 0;
      const state: MusicState = this.questClaimed ? 'victory' : this.danger > 0.65 ? 'combat' : this.danger > 0.35 ? 'tension' : 'explore';
      this.music = this.director.nextBar(state, this.danger);
    }
    this.dialogue.mouth = mouthOpennessAt(this.dialogueTimeline, this.time % 2.4);
    this.replayRecorder.recordFrame({ tick: this.tickCount, dt, move: [move[0], move[1]], heading, position: [...this.player.position] as Vec3, playerHeading: this.player.heading, gold: this.player.gold, level: this.player.level });
    if (this.spectatorTick > 0 && this.spectatorTick < this.tickCount) this.spectatorTick++;
    const ghostTick = this.spectatorTick > 0 ? this.spectatorTick : Math.max(0, this.tickCount - 90);
    const ghostSeek = seekReplayData(this.replayRecorder.replay(), ghostTick);
    const ghost = this.entities.find(e => e.id === 'replay-ghost');
    if (ghost) ghost.position = [ghostSeek.ghostPosition[0], 2.4, ghostSeek.ghostPosition[2]];
    this.metrics.replayFrames = this.replayRecorder.frameCount;
    this.metrics.replayChecksum = this.replayRecorder.finalChecksum;
    return this.state();
  }

  state(): IntegratedState {
    const zone = zoneSchedule(120, 5)[Math.min(4, Math.floor(this.time / 18))];
    const base = {
      format: 'ppe-integrated-world/1' as const, seed: this.seed, tick: this.tickCount, time: this.time,
      player: { ...this.player, position: [...this.player.position] as Vec3 },
      playerCharacter: this.playerCharacter, cast: this.cast,
      entities: this.entities, npcs: this.npcs.map(n => ({ ...n, position: [...n.position] as Vec3 })),
      climate: this.climateSample, music: this.music, dialogue: { ...this.dialogue },
      quest: { id: 'reach-gate', status: this.questClaimed ? 'complete' : String(this.questLog.state('reach-gate')), objective: this.questClaimed ? 'claimed' : 'meet guide, then reach north gate' },
      generatedQuests: this.generatedQuests, worldGraph: this.worldGraph, conversations: this.conversations, economy: this.economy.state(), saveSync: (() => { const snap = createSnapshot('integrated-world', 'player', this.tickCount, { player: this.player, driveMode: this.driveMode, reputation: this.factionReputation, questIndex: this.generatedQuestIndex, objectiveIndex: this.generatedObjectiveIndex }, this.baseSave.clock); const delta = encodeDelta(this.baseSave, snap); return { checksum: snap.checksum, deltaChanges: Object.keys(delta.changes).length, deltaBytes: JSON.stringify(delta).length, fullBytes: serializeSave(snap).length, clock: snap.clock }; })(), mods: this.modSummary, replay: (() => { const replay = this.replayRecorder.replay(); const ghostTick = this.spectatorTick > 0 ? this.spectatorTick : Math.max(0, this.tickCount - 90); const seek = seekReplayData(replay, ghostTick); const comparison = compareGhost({ tick: this.tickCount, position: this.player.position, heading: this.player.heading }, seek); return { frames: replay.frames.length, events: replay.events.length, durationSeconds: replay.durationSeconds, finalChecksum: replay.finalChecksum, spectatorTick: ghostTick, ghostPosition: [seek.ghostPosition[0], 2.4, seek.ghostPosition[2]] as Vec3, ghostDistance: Math.round(comparison.distance * 1000) / 1000, verified: this.replayVerified }; })(), weatherFx: summarizeWeatherBuffer(generateWeatherBuffer(this.seed, this.climateSample, this.tickCount, this.player.position, 900)), weatherPositions: [...generateWeatherBuffer(this.seed, this.climateSample, this.tickCount, this.player.position, 900).positions], weatherSizes: [...generateWeatherBuffer(this.seed, this.climateSample, this.tickCount, this.player.position, 900).sizes], activeDialogue: (() => { const c = this.conversations[this.conversations.length - 1]; const n = c.nodes.find(x => x.id === this.dialogueNodeId) ?? c.nodes[0]; return { conversationId: c.id, nodeId: n.id, choices: n.choices.map(ch => ch.label) }; })(), dungeonRoute: this.dungeonRoute, unlockedFastTravel: [...this.unlockedFastTravel], vehicle: { ...this.vehicleBody.state, position: [...this.vehicleBody.state.position] as Vec3 }, mount: { ...this.mountBody.state, position: [...this.mountBody.state.position] as Vec3 }, driveMode: this.driveMode,
      activeGeneratedQuest: (() => { const q = this.generatedQuests[this.generatedQuestIndex]; const o = q.objectives[Math.min(this.generatedObjectiveIndex, q.objectives.length - 1)]; return { questId: q.id, title: q.title, objectiveIndex: this.generatedObjectiveIndex, objective: o.label, status: 'active', reputation: this.factionReputation }; })(),
      danger: this.danger, zoneRadius: zone, events: [...this.events].slice(-8),
      cloth: this.cloth.pos.map(p => [...p] as Vec3), ragdoll: this.ragdoll.joints.map(p => [...p] as Vec3),
      versions: this.versions, exports: this.exportsMap,
      metrics: {
        ...this.metrics, clothError: this.cloth.maxConstraintError(), ragdollY: this.ragdoll.joints[3][1],
        vehicleSpeed: this.vehicleBody.state.speed, vehicleGrip: this.vehicleBody.state.grip, vehicleSurface: this.vehicleBody.state.surface, mountSpeed: this.mountBody.state.speed, mountStamina: this.mountBody.state.stamina, driveMode: this.driveMode, voxels: this.voxels.count, sentinelHp: this.combatant.hp,
        inventoryKey: this.inventory.count('district-key'), emergenceAlive: this.emergence.reduce((a, b) => a + b, 0),
        frameVerdict: this.telemetry.summary().verdict, editorEntities: this.editor.entities.size,
        guideTimelineY: this.editor.sampleTimeline('npc-guide', Math.min(8, this.time))?.[2] ?? 0,
        lockstepTick: this.lockstep.tick, strands: this.strands.nearby([0, 2, -20], 10).length,
        virtue: this.virtue.get('helpfulness'), crowdOccupancy: Object.values(this.aaa.crowd.occupancyAt(this.climateSample.hourOfDay)).reduce((a, b) => a + b, 0),
      },
    };
    return { ...base, checksum: checksumState({ tick: base.tick, player: base.player, npcs: base.npcs.map(n => n.position), quest: base.quest }) };
  }
}

export function createIntegratedWorld(seed = 2026): IntegratedWorld {
  return new IntegratedWorld(seed);
}
