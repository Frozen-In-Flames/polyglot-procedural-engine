// Quest generation from live world state. Objectives bind to generated
// city blocks and landmarks, climate conditions, faction reputation,
// and cast members. Solvability is proven with road-graph paths before
// a quest can enter the integrated world.
import { Pcg32 } from '../math/determinism.js';
import { findRoadPath, type CityDistrict, type ZoneType } from '../world/citygen.js';
import type { ClimateSample } from '../world/climate.js';
import type { CharacterAppearance } from '../characters/index.js';

export type QuestKind = 'delivery' | 'survey' | 'escort' | 'repair' | 'gather';
export interface GeneratedObjective {
  id: string;
  kind: 'visit' | 'interact' | 'return';
  label: string;
  zone: ZoneType;
  position: [number, number, number];
  intersectionId: number;
  roadPath: number[];
  distance: number;
}
export interface GeneratedQuest {
  format: 'ppe-generated-quest/1';
  id: string;
  title: string;
  kind: QuestKind;
  giverId: string;
  giverName: string;
  faction: string;
  reputationGate: number;
  climateGate: { season: string; weather: string; maxPrecipitation: number; minTraction: number };
  objectives: GeneratedObjective[];
  rewards: { gold: number; xp: number; reputation: number; item: string };
  difficulty: number;
  solvable: boolean;
  proof: string;
}

const KINDS: QuestKind[] = ['delivery', 'survey', 'escort', 'repair', 'gather'];
const FACTIONS: Record<ZoneType, string> = {
  residential: 'District Residents', commercial: 'Market Compact', industrial: 'Works Guild',
  park: 'Green Wardens', civic: 'Civic Office',
};
const ITEMS: Record<QuestKind, string> = {
  delivery: 'sealed parcel', survey: 'survey marker', escort: 'route token', repair: 'repair kit', gather: 'district sample',
};

function nearestIntersection(city: CityDistrict, x: number, z: number): number {
  let best = city.intersections[0], bestD = Infinity;
  for (const n of city.intersections) {
    const d = (n.x - x) ** 2 + (n.z - z) ** 2;
    if (d < bestD) { bestD = d; best = n; }
  }
  return best.id;
}
function pathDistance(city: CityDistrict, path: number[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i++) {
    const a = city.intersections[path[i - 1]], b = city.intersections[path[i]];
    total += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return total;
}

export function generateQuests(
  seed: number,
  city: CityDistrict,
  climate: ClimateSample,
  cast: CharacterAppearance[],
  count = 6,
): GeneratedQuest[] {
  const rng = new Pcg32((seed ^ 0x51ab3) >>> 0);
  const spawnIntersection = nearestIntersection(city, 0, 34);
  const quests: GeneratedQuest[] = [];
  for (let i = 0; i < count; i++) {
    const kind = KINDS[Math.floor(rng.unit() * KINDS.length) % KINDS.length];
    const giver = cast[i % cast.length];
    const zoneOrder: ZoneType[] = ['commercial', 'park', 'industrial', 'civic', 'residential'];
    const targetZone = zoneOrder[(i + Math.floor(rng.unit() * 3)) % zoneOrder.length];
    const candidates = city.blocks.filter(b => b.zone === targetZone);
    const block = candidates[Math.floor(rng.unit() * candidates.length) % candidates.length] ?? city.blocks[i % city.blocks.length];
    const landmark = city.landmarks[i % Math.max(1, city.landmarks.length)];
    const target = i % 2 === 0 && landmark ? landmark.position : block.center;
    const targetIntersection = nearestIntersection(city, target.x, target.z);
    const outbound = findRoadPath(city, spawnIntersection, targetIntersection) ?? [];
    const returning = findRoadPath(city, targetIntersection, spawnIntersection) ?? [];
    const distance = pathDistance(city, outbound) + pathDistance(city, returning);
    const weatherRisk = climate.precipitation * 0.5 + (1 - climate.modifiers.traction) * 0.5;
    const difficulty = Math.max(1, Math.min(10, Math.round(1 + distance / 55 + weatherRisk * 3)));
    const zone = block.zone;
    quests.push({
      format: 'ppe-generated-quest/1',
      id: `generated-quest-${i + 1}`,
      title: `${kind[0].toUpperCase()}${kind.slice(1)} for ${giver.name}`,
      kind,
      giverId: giver.id,
      giverName: giver.name,
      faction: FACTIONS[zone],
      reputationGate: i === 0 ? 0 : i * 10,
      climateGate: {
        season: climate.season, weather: climate.weather,
        maxPrecipitation: Math.max(0.35, climate.precipitation + 0.25),
        minTraction: Math.max(0.35, climate.modifiers.traction - 0.25),
      },
      objectives: [
        {
          id: 'reach-target', kind: 'visit', zone,
          label: `Reach the ${zone} objective for ${giver.name}`,
          position: [target.x, 3, target.z], intersectionId: targetIntersection,
          roadPath: outbound, distance: pathDistance(city, outbound),
        },
        {
          id: 'complete-task', kind: 'interact', zone,
          label: `Complete the ${kind} task`,
          position: [target.x, 3, target.z], intersectionId: targetIntersection,
          roadPath: [targetIntersection], distance: 0,
        },
        {
          id: 'return-giver', kind: 'return', zone: 'civic',
          label: `Return to ${giver.name}`,
          position: [0, 3, 30], intersectionId: spawnIntersection,
          roadPath: returning, distance: pathDistance(city, returning),
        },
      ],
      rewards: {
        gold: 35 + difficulty * 15,
        xp: 60 + difficulty * 25,
        reputation: 8 + difficulty * 2,
        item: ITEMS[kind],
      },
      difficulty,
      solvable: outbound.length > 0 && returning.length > 0,
      proof: `road path ${outbound.length} nodes out, ${returning.length} nodes back, ${distance.toFixed(1)} m round trip`,
    });
  }
  return quests;
}

export function validateGeneratedQuest(q: GeneratedQuest, climate: ClimateSample, reputation: number): { valid: boolean; problems: string[] } {
  const problems: string[] = [];
  if (!q.solvable) problems.push('unsolvable road path');
  if (q.objectives.length !== 3) problems.push('objective chain');
  if (q.objectives.some(o => o.roadPath.length === 0)) problems.push('missing path');
  if (reputation < q.reputationGate) problems.push('reputation gate');
  if (climate.precipitation > q.climateGate.maxPrecipitation) problems.push('precipitation gate');
  if (climate.modifiers.traction < q.climateGate.minTraction) problems.push('traction gate');
  if (q.rewards.gold <= 0 || q.rewards.xp <= 0) problems.push('rewards');
  return { valid: problems.length === 0, problems };
}
