// Integrated 3D world: v3.6-v3.21 systems share one engine scene.
// The renderer draws IntegratedWorld state; input, danger, palette, and
// interaction mutate that same state. No side panels carry the proof.
import {
  SceneNode, Mesh, Light, Camera, Renderer, InlineProvider,
  box, sphere, torus, skyDome, buildMaterial, ParticleSystem, particleGeometry, writeParticles,
  CameraRig, fromAxisAngle, quatMultiply, type Material, type Geometry,
} from '../src/index.js';
import { createIntegratedWorld, type IntegratedState, type Vec3 } from '../src/integrated/index.js';
import { simulateColorVision, type ColorVision, type Rgb } from '../src/ui/accessibility.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const stats = document.getElementById('stats')!;
const subtitle = document.getElementById('subtitle')!;
const visionSel = document.getElementById('vision') as HTMLSelectElement;
const reduced = document.getElementById('reduced') as HTMLInputElement;
const world = createIntegratedWorld(2026);
let state: IntegratedState = world.state();
let vision: ColorVision = 'typical';

interface MatEntry { mat: Material; rgb: Rgb; effects: Array<'noise' | 'fresnel' | 'pulse'>; unlit: boolean; key: string }
const registry: MatEntry[] = [];
let matSeq = 0;
const matCache = new Map<string, Material>();
function colorMat(rgb: Rgb, effects: MatEntry['effects'] = [], unlit = false): Material {
  const cacheKey = `${rgb.r},${rgb.g},${rgb.b}|${effects.join(',')}|${unlit}`;
  const cached = matCache.get(cacheKey);
  if (cached) return cached;
  const s = simulateColorVision(rgb, vision);
  const mat = buildMaterial({ baseColor: [s.r / 255, s.g / 255, s.b / 255], effects, unlit, generatedBy: 'TypeScript' });
  const key = `integrated-${matSeq++}`;
  mat.name = `${key}-${vision}`;
  registry.push({ mat, rgb, effects, unlit, key });
  matCache.set(cacheKey, mat);
  return mat;
}
function recolor(): void {
  for (const e of registry) {
    const s = simulateColorVision(e.rgb, vision);
    const fresh = buildMaterial({ baseColor: [s.r / 255, s.g / 255, s.b / 255], effects: e.effects, unlit: e.unlit, generatedBy: 'TypeScript' });
    e.mat.body = fresh.body; e.mat.helpers = fresh.helpers; e.mat.name = `${e.key}-${vision}`;
  }
}

const root = new SceneNode('root');
const unitBox = box(1, 1, 1);
const unitSphere = sphere(1, 14, 10);
const ringGeo = torus(1, 0.08, 36, 8);
function addMesh(parent: SceneNode, name: string, geo: Geometry, mat: Material, pos: Vec3, scale: Vec3): SceneNode {
  const n = new SceneNode(name).setPosition(pos[0], pos[1], pos[2]);
  n.scale = scale;
  n.addComponent(new Mesh(geo, mat));
  parent.addChild(n);
  return n;
}

const sky = new SceneNode('sky');
sky.addComponent(new Mesh(skyDome(1000), buildMaterial({ baseColor: [0, 0, 0], effects: ['sky'], unlit: true, generatedBy: 'TypeScript' })));
root.addChild(sky);
addMesh(root, 'ground', unitBox, colorMat({ r: 18, g: 52, b: 38 }), [0, -1.2, 0], [300, 2.4, 240]);

const entityNodes = new Map<string, SceneNode>();
for (const e of state.entities) {
  const geo = e.kind === 'gate' || e.kind === 'landmark' || e.kind === 'quest-marker' || e.kind === 'portal' || e.kind === 'replay-ghost' || e.id.startsWith('mod-beacon') ? ringGeo : unitBox;
  const effects = e.kind === 'gate' || e.kind === 'landmark' || e.kind === 'quest-marker' || e.kind === 'portal' || e.kind === 'replay-ghost' || e.id.startsWith('mod-') ? ['pulse', 'fresnel'] as const : e.kind === 'building' ? ['noise'] as const : [] as const;
  const node = addMesh(root, e.id, geo, colorMat(e.color, [...effects], e.kind === 'gate'), e.position, e.scale);
  if (e.kind === 'gate') node.rotation = fromAxisAngle([0, 1, 0], 0.2);
  entityNodes.set(e.id, node);
}
// Trees and quest markers make zones readable inside the world.
for (let i = 0; i < 24; i++) {
  const x = -96 + (i * 37) % 192, z = -78 + (i * 53) % 156;
  addMesh(root, `tree-trunk-${i}`, unitBox, colorMat({ r: 120, g: 72, b: 40 }), [x, 1.8, z], [0.8, 3.6, 0.8]);
  addMesh(root, `tree-${i}`, unitSphere, colorMat({ r: 22, g: 163, b: 74 }, ['noise']), [x, 5.6, z], [3, 3, 3]);
}
const zoneRing = addMesh(root, 'zone-ring', ringGeo, colorMat({ r: 239, g: 68, b: 68 }, ['pulse'], true), [0, 0.5, -10], [120, 120, 120]);
zoneRing.rotation = fromAxisAngle([1, 0, 0], Math.PI / 2);

interface Character { node: SceneNode; body: SceneNode; head: SceneNode; armL: SceneNode; armR: SceneNode; legL: SceneNode; legR: SceneNode; ring: SceneNode; appearance: IntegratedState['playerCharacter'] }
function makeCharacter(name: string, appearance: IntegratedState['playerCharacter']): Character {
  const rgb = appearance.palette.primary;
  const node = new SceneNode(name);
  const body = addMesh(node, `${name}-body`, unitSphere, colorMat(appearance.outfit[1].color, ['fresnel']), [0, 2.0 * appearance.height, 0], [1.05 * appearance.shoulderWidth, 1.65 * appearance.torsoScale, 1.05]);
  addMesh(node, `${name}-outer`, unitBox, colorMat(appearance.outfit[2].color), [0, 2.25 * appearance.height, -0.72], [1.7 * appearance.shoulderWidth, 2.1 * appearance.torsoScale, 0.28]);
  addMesh(node, `${name}-sash`, unitBox, colorMat(appearance.outfit[4].color, ['pulse'], true), [0, 2.45 * appearance.height, 0.78], [1.55 * appearance.shoulderWidth, 0.28, 0.18]);
  const head = addMesh(node, `${name}-head`, unitSphere, colorMat(appearance.palette.skin), [0, 4.15 * appearance.height, 0], [0.62 * appearance.headScale, 0.62 * appearance.headScale, 0.62 * appearance.headScale]);
  const hairScale: Vec3 = appearance.hairStyle === 'crest' ? [0.22, 0.85, 0.9] : appearance.hairStyle === 'braid' ? [0.32, 1.25, 0.32] : [0.68, 0.34, 0.68];
  addMesh(node, `${name}-hair-${appearance.hairStyle}`, appearance.hairStyle === 'wave' ? unitSphere : unitBox, colorMat(appearance.palette.hair), [0, 4.62 * appearance.height, appearance.hairStyle === 'braid' ? -0.48 : 0], hairScale);
  const limbMat = colorMat(appearance.outfit[1].color);
  const armL = addMesh(node, `${name}-arm-l`, unitBox, limbMat, [-1.25 * appearance.shoulderWidth, 2.5 * appearance.height, 0], [0.42, 2.0 * appearance.limbLength, 0.42]);
  const armR = addMesh(node, `${name}-arm-r`, unitBox, limbMat, [1.25 * appearance.shoulderWidth, 2.5 * appearance.height, 0], [0.42, 2.0 * appearance.limbLength, 0.42]);
  const legL = addMesh(node, `${name}-leg-l`, unitBox, colorMat(appearance.outfit[3].color), [-0.5, 0.75 * appearance.limbLength, 0], [0.5, 1.5 * appearance.limbLength, 0.5]);
  const legR = addMesh(node, `${name}-leg-r`, unitBox, colorMat(appearance.outfit[3].color), [0.5, 0.75 * appearance.limbLength, 0], [0.5, 1.5 * appearance.limbLength, 0.5]);
  const ring = addMesh(node, `${name}-ring`, ringGeo, colorMat(rgb, ['pulse'], true), [0, 0.22, 0], [1.8, 1.8, 1.8]);
  ring.rotation = fromAxisAngle([1, 0, 0], Math.PI / 2);
  root.addChild(node);
  return { node, body, head, armL, armR, legL, legR, ring, appearance };
}
function poseCharacter(c: Character, pos: Vec3, heading: number, phase: number, mouth: number): void {
  const bob = reduced.checked ? 0 : Math.abs(Math.sin(phase * c.appearance.gait.cadence)) * 0.28 * c.appearance.gait.stride;
  c.node.setPosition(pos[0], bob, pos[2]);
  c.node.rotation = fromAxisAngle([0, 1, 0], heading);
  const swing = reduced.checked ? 0 : Math.sin(phase * c.appearance.gait.cadence) * 0.55 * c.appearance.gait.armSwing;
  c.armL.rotation = fromAxisAngle([1, 0, 0], swing);
  c.armR.rotation = fromAxisAngle([1, 0, 0], -swing);
  c.legL.rotation = fromAxisAngle([1, 0, 0], -swing);
  c.legR.rotation = fromAxisAngle([1, 0, 0], swing);
  const hs = 0.62 * c.appearance.headScale; c.head.scale = [hs, hs + mouth * 0.12, hs];
  c.node.markDirty();
}

const avatar = makeCharacter('you', state.playerCharacter);
const npcChars = state.npcs.map(npc => makeCharacter(npc.id, npc.appearance));
const clothNodes = state.cloth.map((p, i) => addMesh(root, `cloth-${i}`, unitSphere, colorMat({ r: 249, g: 115, b: 22 }, [], true), p, [0.32, 0.32, 0.32]));
const ragdollNodes = state.ragdoll.map((p, i) => addMesh(root, `ragdoll-${i}`, unitSphere, colorMat({ r: 125, g: 211, b: 252 }, [], true), p, [0.45, 0.45, 0.45]));

const sunNode = new SceneNode('sun').setPosition(0, 300, 0);
const sunLight = new Light('directional');
sunNode.addComponent(sunLight);
root.addChild(sunNode);

const weatherSys = new ParticleSystem(777, { max: 600, gravity: -20, drag: 0.02 });
const weatherGeo: Geometry = particleGeometry(600);
weatherGeo.noCull = true;
const weatherNode = new SceneNode('weather');
weatherNode.addComponent(new Mesh(weatherGeo, colorMat({ r: 186, g: 230, b: 253 }, [], true)));
root.addChild(weatherNode);
let pSeed = 12345;
const prand = () => { pSeed = (pSeed * 48271) % 2147483647; return pSeed / 2147483647; };

const camNode = new SceneNode('camera');
const camera = new Camera(16 / 9);
camera.far = 1800;
camNode.addComponent(camera);
root.addChild(camNode);
const rig = new CameraRig();
rig.mode = 'orbit';
rig.orbitDist = 42;
rig.yaw = 0.15;
rig.pitch = -0.52;
let dragging = false, lx = 0, ly = 0;
canvas.addEventListener('pointerdown', e => { dragging = true; lx = e.clientX; ly = e.clientY; });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', e => {
  if (!dragging) return;
  rig.addLook((e.clientX - lx) * 0.005, (e.clientY - ly) * 0.005);
  lx = e.clientX; ly = e.clientY;
});
canvas.addEventListener('wheel', e => rig.addZoom(e.deltaY * 0.05), { passive: true });

const keys = new Set<string>();
addEventListener('keydown', e => {
  keys.add(e.key.toLowerCase());
  if (e.key.toLowerCase() === 'e') interact();
  if (e.key.toLowerCase() === 'v') { world.toggleDrive(); state = world.state(); subtitle.textContent = `Drive mode: ${state.driveMode}. WASD drives.`; }
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
let padMove: [number, number] | null = null;
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(b => {
  const [dx, dz] = b.dataset.move!.split(',').map(Number);
  b.addEventListener('pointerdown', () => { padMove = [dx, dz]; });
  b.addEventListener('pointerup', () => { padMove = null; });
  b.addEventListener('pointerleave', () => { padMove = null; });
});

let audioCtx: AudioContext | null = null;
let lastBar = -1;
document.getElementById('sound')!.addEventListener('click', e => {
  if (!audioCtx) { audioCtx = new AudioContext(); (e.target as HTMLButtonElement).textContent = 'Sound off'; }
  else { void audioCtx.close(); audioCtx = null; (e.target as HTMLButtonElement).textContent = 'Sound on'; }
});
function playBar(): void {
  if (!audioCtx || state.music.bar === lastBar) return;
  lastBar = state.music.bar;
  const t = audioCtx.currentTime;
  state.music.chordNotesMidi.forEach(midi => {
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.type = 'sine';
    osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    gain.gain.setValueAtTime(0.045 + state.music.gains.pad * 0.05, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    osc.connect(gain); gain.connect(audioCtx!.destination);
    osc.start(t); osc.stop(t + 2.3);
  });
}
function interact(): void {
  const result = world.interact();
  state = world.state();
  subtitle.textContent = `${state.dialogue.speaker}: ${state.dialogue.text} [${result}]`;
}
document.getElementById('interact')!.addEventListener('click', interact);
document.getElementById('danger')!.addEventListener('click', () => { world.setDanger(0.95); subtitle.textContent = 'Danger raised inside the world. NPC behavior, music, vehicle, and zone respond.'; });
document.getElementById('calm')!.addEventListener('click', () => { world.setDanger(0.12); subtitle.textContent = 'City calmed. Utility choices resume.'; });
visionSel.addEventListener('change', () => { vision = visionSel.value as ColorVision; recolor(); });

function writeStats(): void {
  const c = state.climate;
  stats.textContent = [
    `Integrated world v3.32 seed ${state.seed}: ${state.entities.length} 3D entities, ${state.versions.length} version systems active`,
    `Player ${state.player.position.map(v => v.toFixed(0)).join(',')} HP ${state.player.hp} gold ${state.player.gold} level ${state.player.level} quest ${state.quest.status}`,
    `${c.season} ${c.weather} ${c.temperatureC.toFixed(1)}C sun ${(c.sunIntensity * 100).toFixed(0)}% traction ${c.modifiers.traction.toFixed(2)} danger ${state.danger.toFixed(2)} zone ${state.zoneRadius.toFixed(0)}`,
    `Cast ${state.cast.map(c => `${c.name} (${c.role}, ${c.hairStyle}, ${c.outfit[2].kind})`).join(' | ')}`,
    `NPCs ${state.npcs.map(n => `${n.name}=${n.choice}/${n.activity}`).join(' ')}`,
    `Replay frames ${state.replay.frames} events ${state.replay.events} checksum ${state.replay.finalChecksum} ghost tick ${state.replay.spectatorTick} distance ${state.replay.ghostDistance}m verified ${state.replay.verified ?? 'pending'}`,
    `Mods ${state.mods.order.join(' then ')} spawned ${state.mods.spawned.join(',')} recolored ${state.mods.recolored.join(',')}`,
    `SaveSync checksum ${state.saveSync.checksum} delta ${state.saveSync.deltaChanges} changes ${state.saveSync.deltaBytes}/${state.saveSync.fullBytes} bytes`,
    `WeatherFX ${state.weatherFx.kind} particles ${state.weatherFx.count} fog ${state.weatherFx.fogMean} checksum ${state.weatherFx.checksum}`,
    `Economy index ${state.economy.priceIndex} stock ${state.economy.totalStock} routes ${state.economy.routes.length} shortages ${state.economy.shortages.map(x => `${x.good}@${x.zone}`).join(',') || 'none'}`,
    `Dialogue ${state.activeDialogue.conversationId}/${state.activeDialogue.nodeId} choices ${state.activeDialogue.choices.join(' | ') || 'none'}`,
    `World graph ${state.worldGraph.nodes.length} nodes connected ${state.worldGraph.validation.connected} dungeon route ${state.dungeonRoute?.travelSeconds.toFixed(1)}s portals ${state.dungeonRoute?.portals}`,
    `Drive ${state.driveMode} car ${state.vehicle.speed.toFixed(1)}m/s grip ${state.vehicle.grip.toFixed(2)} ${state.vehicle.surface} mount ${state.mount.speed.toFixed(1)}m/s stamina ${state.mount.stamina.toFixed(2)}`,
    `Generated quest ${state.activeGeneratedQuest.title}: ${state.activeGeneratedQuest.objective} reputation ${state.activeGeneratedQuest.reputation}`,
    `Music ${state.music.state} bar ${state.music.bar} ${state.music.bpm}bpm checksum ${state.checksum}`,
  ].join('\n');
  if (!subtitle.textContent) subtitle.textContent = `${state.dialogue.speaker}: ${state.dialogue.text}`;
}

let phase = 0;
function step(dt: number): void {
  phase += dt * 7;
  let fwd = 0, strafe = 0;
  if (keys.has('w') || keys.has('arrowup')) fwd += 1;
  if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
  if (keys.has('d') || keys.has('arrowright')) strafe += 1;
  if (keys.has('a') || keys.has('arrowleft')) strafe -= 1;
  if (padMove) { strafe += padMove[0]; fwd += padMove[1]; }
  const heading = Math.atan2(-Math.sin(rig.yaw) * fwd + Math.cos(rig.yaw) * strafe, -Math.cos(rig.yaw) * fwd - Math.sin(rig.yaw) * strafe);
  state = world.step(dt, [strafe, fwd], Math.hypot(fwd, strafe) > 0 ? heading : state.player.heading);
  poseCharacter(avatar, state.player.position, state.player.heading, phase, state.dialogue.mouth);
  state.npcs.forEach((npc, i) => poseCharacter(npcChars[i], npc.position, npc.heading, npc.posePhase * 3, npc.mouth));
  state.cloth.forEach((p, i) => clothNodes[i].setPosition(p[0], p[1], p[2]));
  state.ragdoll.forEach((p, i) => ragdollNodes[i].setPosition(p[0], p[1], p[2]));
  const vehicle = state.entities.find(e => e.id === 'vehicle')!;
  const vehicleNode = entityNodes.get('vehicle')!;
  vehicleNode.setPosition(vehicle.position[0], vehicle.position[1], vehicle.position[2]);
  vehicleNode.rotation = fromAxisAngle([0, 1, 0], state.vehicle.heading);
  vehicleNode.markDirty();
  const mount = state.entities.find(e => e.id === 'mount')!;
  const mountNode = entityNodes.get('mount')!;
  mountNode.setPosition(mount.position[0], mount.position[1], mount.position[2]);
  mountNode.rotation = fromAxisAngle([0, 1, 0], state.mount.heading);
  mountNode.markDirty();
  const ghostNode = entityNodes.get('replay-ghost');
  if (ghostNode) { ghostNode.setPosition(state.replay.ghostPosition[0], state.replay.ghostPosition[1], state.replay.ghostPosition[2]); ghostNode.rotation = quatMultiply(fromAxisAngle([0, 1, 0], state.time * 1.1), fromAxisAngle([1, 0, 0], Math.PI / 2)); ghostNode.markDirty(); }
  const gate = entityNodes.get('gate')!;
  gate.rotation = quatMultiply(fromAxisAngle([0, 1, 0], state.time * 0.35), fromAxisAngle([0, 0, 1], Math.sin(state.time) * 0.08));
  gate.markDirty();
  for (const q of state.generatedQuests) { const marker = entityNodes.get(`marker-${q.id}`); if (marker) { marker.rotation = quatMultiply(fromAxisAngle([0, 1, 0], state.time * 0.8), fromAxisAngle([1, 0, 0], Math.PI / 2)); marker.markDirty(); } }
  for (const id of ['portal-city', 'portal-dungeon']) { const node = entityNodes.get(id); if (node) { node.rotation = quatMultiply(fromAxisAngle([0, 1, 0], state.time * 0.6), fromAxisAngle([0, 0, 1], Math.sin(state.time * 1.4) * 0.12)); node.markDirty(); } }
  zoneRing.scale = [state.zoneRadius, state.zoneRadius, state.zoneRadius];
  zoneRing.markDirty();

  const az = state.climate.sunAzimuthDeg * Math.PI / 180;
  const el = state.climate.sunElevationDeg * Math.PI / 180;
  const travel: Vec3 = [-Math.sin(az) * Math.cos(el), -Math.max(0.08, Math.sin(el)), Math.cos(az) * Math.cos(el)];
  const pitch = Math.asin(Math.max(-1, Math.min(1, -travel[1])));
  const yaw = Math.atan2(travel[0], travel[2]);
  sunNode.rotation = quatMultiply(fromAxisAngle([0, 1, 0], yaw), fromAxisAngle([1, 0, 0], pitch));
  sunNode.markDirty();
  sunLight.intensity = 0.45 + 1.25 * state.climate.sunIntensity;
  sunLight.color = [1, 0.82 + state.climate.sunIntensity * 0.12, 0.68 + state.climate.sunIntensity * 0.2];

  if (!reduced.checked) {
    const count = Math.min(600, state.weatherSizes.length);
    weatherSys.count = count;
    for (let i = 0; i < count; i++) {
      weatherSys.pos[i * 3] = state.weatherPositions[i * 3];
      weatherSys.pos[i * 3 + 1] = state.weatherPositions[i * 3 + 1];
      weatherSys.pos[i * 3 + 2] = state.weatherPositions[i * 3 + 2];
      weatherSys.life[i] = 1;
      weatherSys.maxLife[i] = 1;
    }
  } else weatherSys.count = 0;
  writeParticles(weatherGeo, weatherSys, 0.34);
  weatherGeo.version = (weatherGeo.version ?? 0) + 1;
  playBar();
  rig.orbitTarget = [state.player.position[0], 5, state.player.position[2]];
  rig.applyTo(camNode);
}

(window as unknown as { __ppeIntegrated: unknown }).__ppeIntegrated = {
  get state() {
    return {
      player: state.player, playerCharacter: state.playerCharacter, cast: state.cast, npcs: state.npcs, climate: state.climate, music: state.music,
      quest: state.quest, generatedQuests: state.generatedQuests, worldGraph: state.worldGraph, conversations: state.conversations, economy: state.economy, weatherFx: state.weatherFx, saveSync: state.saveSync, mods: state.mods, replay: state.replay, activeDialogue: state.activeDialogue, dungeonRoute: state.dungeonRoute, vehicle: state.vehicle, mount: state.mount, driveMode: state.driveMode, activeGeneratedQuest: state.activeGeneratedQuest, danger: state.danger, checksum: state.checksum,
      entities: state.entities.length, versions: state.versions, metrics: state.metrics, events: state.events,
    };
  },
  interact, toggleDrive: () => world.toggleDrive(), exportSave: () => world.exportSave(), importSave: (text: string) => world.importSave(text), setDanger: (v: number) => world.setDanger(v), exportReplay: () => world.exportReplay(), seekReplay: (tick: number) => world.seekReplay(tick), verifyReplay: () => world.verifyReplay(),
};

const renderer = new Renderer(canvas);
function resize(): void { renderer.resize(innerWidth, innerHeight); camera.aspect = innerWidth / Math.max(1, innerHeight); }
addEventListener('resize', resize);
resize();
writeStats();
let last = performance.now(), statTimer = 0;
const inline = new InlineProvider(camNode, camera);
void inline.requestSession('inline', canvas).then(session => {
  session.onFrame((views, t) => {
    const now = performance.now();
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    const sub = Math.max(1, Math.ceil(dt / 0.033));
    for (let i = 0; i < sub; i++) step(dt / sub);
    root.updateWorldMatrix(null);
    renderer.render(root, camera, camNode, views, t);
    statTimer += dt;
    if (statTimer > 0.5) { statTimer = 0; writeStats(); }
  });
});
