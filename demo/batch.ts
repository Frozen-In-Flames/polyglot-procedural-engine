// Playable 3D batch scene (v3.21.0 systems, running together inside
// the engine): the seeded city district is built as engine scene-graph
// meshes (box buildings, road slabs, park trees, landmark rings) and
// rendered by the engine WebGL2 Renderer. The avatar walks in third
// person with building collision; six NPCs run behavior trees with a
// utility-AI leaf over blackboards and walk the validated road graph;
// the climate clock drives the sun light, weather particles, traction,
// visibility, and stamina; the adaptive music director advances bars
// from city danger; the palette selector recolors every material
// through color-vision simulation. Zero asset files.
import {
  SceneNode, Mesh, Light, Camera, Renderer, InlineProvider,
  box, sphere, torus, skyDome, buildMaterial,
  ParticleSystem, particleGeometry, writeParticles,
  CameraRig, fromAxisAngle, quatMultiply,
  type Material, type Geometry,
} from '../src/index.js';
import { generateCityDistrict, findRoadPath } from '../src/world/citygen.js';
import { Climate } from '../src/world/climate.js';
import {
  Blackboard, BehaviorTree, selector, sequence, condition, action,
  chooseUtility, powerCurve, invertCurve,
} from '../src/ai/behavior.js';
import { AdaptiveMusicDirector, STEMS, type BarDecision, type MusicState } from '../src/audio/director.js';
import { auditPalette, simulateColorVision, type ColorVision, type Rgb } from '../src/ui/accessibility.js';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const stats = document.getElementById('stats')!;
const musicEl = document.getElementById('music')!;
const subtitle = document.getElementById('subtitle')!;
const visionSel = document.getElementById('vision') as HTMLSelectElement;
const reducedBox = document.getElementById('reduced') as HTMLInputElement;

const city = generateCityDistrict({ seed: 2026, cols: 5, rows: 4, blockSize: 46 });
const climate = new Climate(2026);
// Start on the first clear summer morning the seeded climate produces,
// so the sun and shadows read on camera; weather then evolves live.
let clockHours = 24 * 100 + 9;
for (let h = 24 * 100 + 9; h < 24 * 140; h += 1) {
  const s0 = climate.sampleAt(h);
  if (s0.weather === 'clear' && s0.hourOfDay >= 9 && s0.hourOfDay <= 11 && s0.sunIntensity > 0.55) {
    clockHours = h; break;
  }
}
const director = new AdaptiveMusicDirector(2026);
let danger = 0.15;
let vision: ColorVision = 'typical';

// Materials: every color is registered so the accessibility palette
// preview can recolor the whole scene through simulateColorVision.
// Program cache keys on material name, so names are unique per color
// and per vision mode.
interface MatEntry { mat: Material; rgb: Rgb; effects: Array<'noise' | 'fresnel' | 'pulse'>; unlit: boolean; key: string }
const matRegistry: MatEntry[] = [];
let matSeq = 0;
function colorMat(rgb: Rgb, effects: MatEntry['effects'] = [], unlit = false): Material {
  const s = simulateColorVision(rgb, vision);
  const mat = buildMaterial({
    baseColor: [s.r / 255, s.g / 255, s.b / 255], effects, unlit, generatedBy: 'TypeScript',
  });
  const key = `batch-${matSeq++}`;
  mat.name = `${key}-${vision}`;
  matRegistry.push({ mat, rgb, effects, unlit, key });
  return mat;
}
function recolorScene(): void {
  for (const e of matRegistry) {
    const s = simulateColorVision(e.rgb, vision);
    const fresh = buildMaterial({
      baseColor: [s.r / 255, s.g / 255, s.b / 255], effects: e.effects,
      unlit: e.unlit, generatedBy: 'TypeScript',
    });
    e.mat.body = fresh.body;
    e.mat.helpers = fresh.helpers;
    e.mat.name = `${e.key}-${vision}`;
  }
}

const ZONE_RGB: Record<string, Rgb> = {
  residential: { r: 59, g: 130, b: 246 }, commercial: { r: 245, g: 158, b: 11 },
  industrial: { r: 168, g: 85, b: 247 }, park: { r: 34, g: 197, b: 94 },
  civic: { r: 226, g: 232, b: 240 },
};
const zoneMats: Record<string, Material> = {};
for (const [zone, rgb] of Object.entries(ZONE_RGB)) zoneMats[zone] = colorMat(rgb);
const zoneGroundMats: Record<string, Material> = {};
for (const [zone, rgb] of Object.entries(ZONE_RGB)) {
  zoneGroundMats[zone] = colorMat({ r: rgb.r * 0.4, g: rgb.g * 0.4, b: rgb.b * 0.4 });
}
const roadMat = colorMat({ r: 30, g: 41, b: 59 });
const lineMat = colorMat({ r: 56, g: 189, b: 248 }, [], true);
const groundMat = colorMat({ r: 15, g: 46, b: 34 });
const trunkMat = colorMat({ r: 120, g: 72, b: 40 });
const leafMat = colorMat({ r: 22, g: 163, b: 74 });
const goldMat = colorMat({ r: 253, g: 224, b: 71 }, ['pulse'], true);

const root = new SceneNode('root');
const unitBox = box(1, 1, 1);
function addBox(parent: SceneNode, name: string, x: number, y: number, z: number,
  sx: number, sy: number, sz: number, mat: Material): SceneNode {
  const n = new SceneNode(name).setPosition(x, y, z);
  n.scale = [sx, sy, sz];
  n.addComponent(new Mesh(unitBox, mat));
  parent.addChild(n);
  return n;
}

// Sky, ground, blocks, roads, buildings, trees, landmarks.
const sky = new SceneNode('sky');
sky.addComponent(new Mesh(skyDome(900),
  buildMaterial({ baseColor: [0, 0, 0], effects: ['sky'], unlit: true, generatedBy: 'TypeScript' })));
root.addChild(sky);
const bw = city.bounds.maxX - city.bounds.minX;
const bh = city.bounds.maxZ - city.bounds.minZ;
const cx = (city.bounds.minX + city.bounds.maxX) / 2;
const cz = (city.bounds.minZ + city.bounds.maxZ) / 2;
addBox(root, 'ground', cx, -1.1, cz, bw + 260, 2, bh + 260, groundMat);
for (const block of city.blocks) {
  addBox(root, `block-${block.id}`, block.center.x, 0.15, block.center.z,
    block.width, 0.3, block.depth, zoneGroundMats[block.zone] ?? zoneGroundMats.civic);
}
for (const road of city.roads) {
  const a = city.intersections[road.from], b = city.intersections[road.to];
  const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2;
  const ew = road.orientation === 'east-west';
  addBox(root, `road-${road.id}`, mx, 0.32, mz,
    ew ? road.length + road.width : road.width, 0.24,
    ew ? road.width : road.length + road.width, roadMat);
  addBox(root, `line-${road.id}`, mx, 0.48, mz,
    ew ? road.length : 0.5, 0.06, ew ? 0.5 : road.length, lineMat);
}
for (const b of city.buildings) {
  const vh = Math.min(22, b.height * 0.45);
  addBox(root, `building-${b.id}`, b.center.x, vh / 2, b.center.z,
    b.width, vh, b.depth, zoneMats[b.zone] ?? zoneMats.civic);
}
const treeGeo = sphere(2.6, 10, 8);
let treeSeed = 7;
const nextRand = () => { treeSeed = (treeSeed * 16807) % 2147483647; return treeSeed / 2147483647; };
for (const block of city.blocks) {
  if (block.zone !== 'park') continue;
  for (let i = 0; i < 7; i++) {
    const x = block.bounds.minX + nextRand() * block.width;
    const z = block.bounds.minZ + nextRand() * block.depth;
    addBox(root, 'trunk', x, 1.6, z, 0.7, 3.2, 0.7, trunkMat);
    const crown = new SceneNode('tree').setPosition(x, 5.4, z);
    crown.addComponent(new Mesh(treeGeo, leafMat));
    root.addChild(crown);
  }
}
for (const lm of city.landmarks) {
  const ring = new SceneNode(`landmark-${lm.kind}`)
    .setPosition(lm.position.x, 11, lm.position.z);
  ring.addComponent(new Mesh(torus(3.2, 0.32, 24, 8), goldMat));
  root.addChild(ring);
}

// Sun light, driven by the climate sample each frame.
const sunNode = new SceneNode('sun').setPosition(cx, 300, cz);
const sunLight = new Light('directional');
sunNode.addComponent(sunLight);
root.addChild(sunNode);

// Characters: capsule body + head + choice ring, all engine meshes.
const bodyGeo = sphere(1, 14, 10);
const headGeo = sphere(0.55, 12, 9);
const ringGeo = torus(2.2, 0.18, 24, 8);
function makeCharacter(name: string, rgb: Rgb): { node: SceneNode; bodyMat: Material; ringMat: Material } {
  const node = new SceneNode(name);
  const bodyMat = colorMat(rgb, ['fresnel']);
  const body = new SceneNode(`${name}-body`).setPosition(0, 2.4, 0);
  body.scale = [1.35, 2.2, 1.35];
  body.addComponent(new Mesh(bodyGeo, bodyMat));
  const head = new SceneNode(`${name}-head`).setPosition(0, 4.9, 0); head.scale = [1.5, 1.5, 1.5];
  head.addComponent(new Mesh(headGeo, colorMat({ r: 241, g: 196, b: 160 })));
  const ringMat = colorMat(rgb, ['pulse'], true);
  const ring = new SceneNode(`${name}-ring`).setPosition(0, 0.25, 0);
  ring.addComponent(new Mesh(ringGeo, ringMat));
  node.addChild(body); node.addChild(head); node.addChild(ring);
  root.addChild(node);
  return { node, bodyMat, ringMat };
}

// Avatar: third-person, WASD relative to camera yaw, building collision.
const start = city.intersections[Math.floor(city.intersections.length / 2)];
const avatar = { x: start.x, z: start.z, stamina: 1, heading: 0 };
const avatarChar = makeCharacter('you', { r: 248, g: 250, b: 252 });
const keys = new Set<string>();
addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); });
addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); });
let padMove: [number, number] | null = null;
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach((b) => {
  const [dx, dz] = b.dataset.move!.split(',').map(Number);
  b.addEventListener('pointerdown', () => { padMove = [dx, dz]; });
  b.addEventListener('pointerup', () => { padMove = null; });
  b.addEventListener('pointerleave', () => { padMove = null; });
});

// NPCs: behavior tree (flee branch over utility leaf) on a blackboard,
// then walk the validated road graph to the zone the choice needs.
const NEED_ZONE: Record<string, string> = {
  eat: 'commercial', rest: 'residential', flee: 'park', work: 'industrial',
};
const CHOICE_RGB: Record<string, Rgb> = {
  eat: { r: 245, g: 158, b: 11 }, rest: { r: 59, g: 130, b: 246 },
  flee: { r: 34, g: 197, b: 94 }, work: { r: 168, g: 85, b: 247 },
};
interface Npc {
  name: string; bb: Blackboard; tree: BehaviorTree; at: number; path: number[];
  leg: number; x: number; z: number; choice: string; heading: number;
  node: SceneNode; ringMat: Material; ringEntry: MatEntry;
}
const NPC_NAMES = ['scout', 'gardener', 'builder', 'vendor', 'medic', 'driver'];
const npcs: Npc[] = NPC_NAMES.map((name, i) => {
  const near = [...city.intersections].sort((a, b) =>
    ((a.x - start.x) ** 2 + (a.z - start.z) ** 2) - ((b.x - start.x) ** 2 + (b.z - start.z) ** 2));
  const at = near[2 + i * 2] ?? near[0];
  const bb = new Blackboard({ hunger: 0.35 + i * 0.09, energy: 0.85 - i * 0.08, danger });
  const ch = makeCharacter(name, { r: 148, g: 163, b: 184 });
  const npc: Npc = {
    name, bb, tree: null as unknown as BehaviorTree, at: at.id, path: [at.id], leg: 0,
    x: at.x, z: at.z, choice: 'work', heading: 0,
    node: ch.node, ringMat: ch.ringMat,
    ringEntry: matRegistry[matRegistry.length - 1],
  };
  npc.tree = new BehaviorTree(selector([
    sequence([
      condition('danger-high', (b) => b.getNumber('danger') > 0.7),
      action('flee', () => { setChoice(npc, 'flee'); }),
    ]),
    action('utility-decide', () => {
      const choice = chooseUtility([
        { name: 'eat', considerations: [{ name: 'hunger', input: (b) => b.getNumber('hunger'), curve: powerCurve(2) }] },
        { name: 'rest', considerations: [{ name: 'energy', input: (b) => b.getNumber('energy'), curve: invertCurve(powerCurve(1)) }] },
        { name: 'work', considerations: [{ name: 'energy', input: (b) => b.getNumber('energy'), curve: powerCurve(1, 0.55) }] },
      ], bb, { seed: 2026 });
      setChoice(npc, choice?.name ?? 'work');
    }),
  ]), { blackboard: bb, budget: 16 });
  return npc;
});

function setChoice(npc: Npc, choice: string): void {
  npc.choice = choice;
  npc.ringEntry.rgb = CHOICE_RGB[choice];
  recolorScene();
  const zone = NEED_ZONE[choice];
  const blocks = city.blocks.filter((b) => b.zone === zone);
  const target = blocks[(npc.name.length * 7 + Math.floor(clockHours)) % blocks.length] ?? city.blocks[0];
  let best = city.intersections[0], bd = Infinity;
  for (const it of city.intersections) {
    const d = (it.x - target.center.x) ** 2 + (it.z - target.center.z) ** 2;
    if (d < bd) { bd = d; best = it; }
  }
  npc.path = findRoadPath(city, npc.at, best.id) ?? [npc.at];
  npc.leg = 0;
}
function decideAll(): void {
  for (const npc of npcs) { npc.bb.set('danger', danger); npc.tree.tick(0); }
}
decideAll();

function say(text: string): void { subtitle.textContent = text; }
document.getElementById('danger')!.addEventListener('click', () => {
  danger = 0.95; decideAll();
  say('Danger raised. Behavior trees switch every NPC to flee, toward the parks.');
});
document.getElementById('calm')!.addEventListener('click', () => {
  danger = 0.1; decideAll();
  say('City calmed. Utility AI resumes eat, rest, and work choices.');
});
visionSel.addEventListener('change', () => {
  vision = visionSel.value as ColorVision;
  recolorScene();
  say(`Palette preview: ${vision}. Every material recolored through simulation.`);
});

// Weather particles around the avatar (engine ParticleSystem).
const weatherSys = new ParticleSystem(4242, { max: 500, gravity: -22, drag: 0.02 });
const weatherGeo: Geometry = particleGeometry(500);
weatherGeo.noCull = true;
const weatherNode = new SceneNode('weather');
weatherNode.addComponent(new Mesh(weatherGeo,
  colorMat({ r: 186, g: 230, b: 253 }, [], true)));
root.addChild(weatherNode);
let particleSeed = 99;
const prand = () => { particleSeed = (particleSeed * 48271) % 2147483647; return particleSeed / 2147483647; };

// Camera: engine CameraRig in orbit mode, target follows the avatar.
const camNode = new SceneNode('camera');
const camera = new Camera(16 / 9);
camera.far = 1600;
camNode.addComponent(camera);
root.addChild(camNode);
const rig = new CameraRig();
rig.mode = 'orbit';
rig.orbitDist = 64;
rig.yaw = 0.6;
rig.pitch = -0.74;
let dragging = false, lx = 0, ly = 0;
canvas.addEventListener('pointerdown', (e) => { dragging = true; lx = e.clientX; ly = e.clientY; });
addEventListener('pointerup', () => { dragging = false; });
addEventListener('pointermove', (e) => {
  if (!dragging) return;
  rig.addLook((e.clientX - lx) * 0.005, (e.clientY - ly) * 0.005);
  lx = e.clientX; ly = e.clientY;
});
canvas.addEventListener('wheel', (e) => { rig.addZoom(e.deltaY * 0.05); }, { passive: true });

// Music: director bars, optional WebAudio chord playback per bar.
let bar: BarDecision = director.nextBar('explore', 0.3);
let audioCtx: AudioContext | null = null;
document.getElementById('sound')!.addEventListener('click', (e) => {
  if (!audioCtx) {
    audioCtx = new AudioContext();
    (e.target as HTMLButtonElement).textContent = 'Sound off';
    say('Adaptive music audible. Stem gains follow the director bar.');
  } else {
    void audioCtx.close(); audioCtx = null;
    (e.target as HTMLButtonElement).textContent = 'Sound on';
  }
});
function playBar(): void {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  bar.chordNotesMidi.forEach((midi, i) => {
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.type = i === 0 ? 'triangle' : 'sine';
    osc.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    const level = 0.05 + 0.1 * (bar.gains.pad + bar.gains.lead) / 2;
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
    osc.connect(gain); gain.connect(audioCtx!.destination);
    osc.start(t); osc.stop(t + 2.4);
  });
}

const palette = auditPalette(Object.values(ZONE_RGB), 'deuteranopia');
let sample = climate.sampleAt(clockHours);
let barTimer = 0, decideTimer = 0, statTimer = 0;

function writeStats(): void {
  const hh = Math.floor(sample.hourOfDay), mm = Math.floor((sample.hourOfDay - hh) * 60);
  stats.textContent = [
    `City seed 2026: ${city.stats.blockCount} blocks, ${city.stats.buildingCount} buildings, ` +
      `population ${city.stats.population}, jobs ${city.stats.jobs}, roads connected ` +
      `${city.validation.connected} (${city.validation.reachableIntersections}/${city.validation.totalIntersections})`,
    `Day ${sample.dayIndex} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} ` +
      `${sample.season} ${sample.weather} ${sample.temperatureC.toFixed(1)}C ` +
      `sun ${(sample.sunIntensity * 100).toFixed(0)}% traction ${sample.modifiers.traction.toFixed(2)} ` +
      `visibility ${sample.modifiers.visibility.toFixed(2)} danger ${danger.toFixed(2)} stamina ${avatar.stamina.toFixed(2)}`,
    `NPCs: ${npcs.map((n) => `${n.name}=${n.choice}`).join(', ')}`,
    `Music bar ${bar.bar} ${bar.state} ${bar.bpm}bpm. Palette ${vision}, ` +
      `deuteranopia audit ${palette.confusablePairs.length} confusable pairs.`,
  ].join('\n');
  musicEl.innerHTML = `<b>Music bar ${bar.bar} ${bar.state}</b>` + STEMS.map((stem) =>
    `<div class="stem"><span>${stem}</span><div class="bar">` +
    `<div class="fill" style="width:${Math.round(bar.gains[stem] * 100)}%"></div></div>` +
    `${bar.gains[stem].toFixed(2)}</div>`).join('');
}

function step(dt: number): void {
  clockHours += dt / 4; // one game hour per 4 real seconds
  sample = climate.sampleAt(clockHours);
  const mods = sample.modifiers;

  // Sun from climate: azimuth clockwise from north, elevation above horizon.
  const az = (sample.sunAzimuthDeg * Math.PI) / 180;
  const el = (sample.sunElevationDeg * Math.PI) / 180;
  const sunDir: [number, number, number] = [
    Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el),
  ];
  const travel: [number, number, number] = [-sunDir[0], -Math.max(0.08, sunDir[1]), -sunDir[2]];
  const pitch = Math.asin(Math.max(-1, Math.min(1, -travel[1])));
  const yaw = Math.atan2(travel[0], travel[2]);
  sunNode.rotation = quatMultiply(fromAxisAngle([0, 1, 0], yaw), fromAxisAngle([1, 0, 0], pitch));
  sunNode.markDirty();
  const warm = 0.25 + 0.75 * sample.sunIntensity;
  sunLight.intensity = 0.25 + 1.15 * sample.sunIntensity * mods.visibility + 0.35;
  sunLight.color = [warm, 0.82 * warm + 0.18, 0.72 * warm + 0.28];

  // Avatar movement relative to camera yaw, climate traction applied.
  let fwd = 0, strafe = 0;
  if (keys.has('w') || keys.has('arrowup')) fwd += 1;
  if (keys.has('s') || keys.has('arrowdown')) fwd -= 1;
  if (keys.has('d') || keys.has('arrowright')) strafe += 1;
  if (keys.has('a') || keys.has('arrowleft')) strafe -= 1;
  if (padMove) { strafe += padMove[0]; fwd += padMove[1]; }
  const len = Math.hypot(fwd, strafe);
  if (len > 0 && avatar.stamina > 0.02) {
    const fx = -Math.sin(rig.yaw), fz = -Math.cos(rig.yaw);
    const rx = Math.cos(rig.yaw), rz = -Math.sin(rig.yaw);
    const dx = (fx * fwd + rx * strafe) / len;
    const dz = (fz * fwd + rz * strafe) / len;
    const speed = 21 * mods.traction;
    const nx = avatar.x + dx * speed * dt;
    const nz = avatar.z + dz * speed * dt;
    const blockedAt = (x: number, z: number) => city.buildings.some((b) =>
      Math.abs(x - b.center.x) < b.width / 2 + 1.4 &&
      Math.abs(z - b.center.z) < b.depth / 2 + 1.4);
    if (!blockedAt(nx, nz)) { avatar.x = nx; avatar.z = nz; }
    else if (!blockedAt(nx, avatar.z)) avatar.x = nx;
    else if (!blockedAt(avatar.x, nz)) avatar.z = nz;
    avatar.heading = Math.atan2(dx, dz);
    avatar.stamina = Math.max(0, avatar.stamina - 0.03 * mods.staminaDrain * dt);
  } else {
    avatar.stamina = Math.min(1, avatar.stamina + 0.06 * dt);
  }
  avatar.x = Math.max(city.bounds.minX, Math.min(city.bounds.maxX, avatar.x));
  avatar.z = Math.max(city.bounds.minZ, Math.min(city.bounds.maxZ, avatar.z));
  const bob = reducedBox.checked || len === 0 ? 0 : Math.abs(Math.sin(performance.now() / 140)) * 0.35;
  avatarChar.node.setPosition(avatar.x, bob, avatar.z);
  avatarChar.node.rotation = fromAxisAngle([0, 1, 0], avatar.heading);
  avatarChar.node.markDirty();

  // NPC needs, behavior-tree re-decision, road walking.
  decideTimer += dt;
  for (const npc of npcs) {
    npc.bb.set('hunger', Math.min(1, npc.bb.getNumber('hunger') + 0.01 * dt));
    npc.bb.set('energy', Math.max(0, npc.bb.getNumber('energy') - 0.008 * dt));
    if (npc.leg >= npc.path.length - 1) {
      if (npc.choice === 'eat') npc.bb.set('hunger', 0.1);
      if (npc.choice === 'rest') npc.bb.set('energy', 0.95);
    }
    if (npc.leg < npc.path.length - 1) {
      const next = city.intersections[npc.path[npc.leg + 1]];
      const ddx = next.x - npc.x, ddz = next.z - npc.z;
      const d = Math.hypot(ddx, ddz);
      const stepLen = (npc.choice === 'flee' ? 22 : 15) * mods.traction * dt;
      if (d <= stepLen) { npc.x = next.x; npc.z = next.z; npc.at = next.id; npc.leg++; }
      else { npc.x += (ddx / d) * stepLen; npc.z += (ddz / d) * stepLen; }
      npc.heading = Math.atan2(ddx, ddz);
    }
    const nbob = reducedBox.checked ? 0 : Math.abs(Math.sin(performance.now() / 160 + npc.name.length)) * 0.25;
    npc.node.setPosition(npc.x, nbob, npc.z);
    npc.node.rotation = fromAxisAngle([0, 1, 0], npc.heading);
    npc.node.markDirty();
  }
  if (decideTimer > 7) { decideTimer = 0; decideAll(); }

  // Weather particles fall around the avatar when precipitating.
  if (sample.precipitation > 0.02 && !reducedBox.checked) {
    const count = Math.round(14 * sample.precipitation);
    for (let i = 0; i < count; i++) {
      weatherSys.spawn(
        avatar.x + (prand() - 0.5) * 90, 34 + prand() * 10, avatar.z + (prand() - 0.5) * 90,
        sample.windSpeed * 0.7, sample.weather === 'snow' ? -4 : -16, 0, 2.6);
    }
  }
  weatherSys.step(Math.min(dt, 1 / 30));
  writeParticles(weatherGeo, weatherSys, 0.32);
  weatherGeo.version = (weatherGeo.version ?? 0) + 1;

  // Music director bar every 2.5 seconds, state from danger and daylight.
  barTimer += dt;
  if (barTimer > 2.5) {
    barTimer = 0;
    const state: MusicState = danger > 0.7 ? 'combat' : danger > 0.4 ? 'tension'
      : sample.isDay ? 'explore' : 'calm';
    bar = director.nextBar(state, danger);
    playBar();
  }

  rig.orbitTarget = [avatar.x, 5, avatar.z];
  rig.applyTo(camNode);
}

// Proof hook: the recording driver reads live state from here.
(window as unknown as { __ppeBatch: unknown }).__ppeBatch = {
  get state() {
    return {
      avatar: { x: avatar.x, z: avatar.z, stamina: avatar.stamina },
      npcs: npcs.map((n) => ({ name: n.name, choice: n.choice, x: n.x, z: n.z })),
      climate: {
        day: sample.dayIndex, hour: sample.hourOfDay, season: sample.season,
        weather: sample.weather, sun: sample.sunIntensity,
        traction: sample.modifiers.traction,
      },
      music: { bar: bar.bar, state: bar.state },
      danger, vision,
      city: {
        blocks: city.stats.blockCount, buildings: city.stats.buildingCount,
        connected: city.validation.connected,
      },
    };
  },
};

const renderer = new Renderer(canvas);
function resize(): void {
  renderer.resize(innerWidth, innerHeight);
  camera.aspect = innerWidth / Math.max(1, innerHeight);
}
addEventListener('resize', resize);
resize();
writeStats();
say('Walk the generated city. NPC rings show their choice: orange eat, blue rest, purple work, green flee.');

let last = performance.now();
const inline = new InlineProvider(camNode, camera);
void inline.requestSession('inline', canvas).then((session) => {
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
