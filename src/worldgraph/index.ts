// Multi-level world graph linking city, landmarks, dungeon rooms, and
// portals. Dijkstra travel times, connectivity validation, and fast
// travel unlock rules over one deterministic graph.
import type { CityDistrict } from '../world/citygen.js';
import type { Dungeon } from '../aaa/index.js';

export type WorldNodeKind = 'spawn' | 'landmark' | 'zone' | 'gate' | 'dungeon-room' | 'portal';
export interface WorldNode {
  id: string; kind: WorldNodeKind; name: string;
  position: [number, number, number]; level: number; fastTravel: boolean;
}
export interface WorldEdge {
  from: string; to: string; kind: 'road' | 'portal' | 'stairs' | 'corridor';
  distance: number; travelSeconds: number; bidirectional: boolean;
}
export interface WorldGraph {
  format: 'ppe-world-graph/1';
  nodes: WorldNode[]; edges: WorldEdge[];
  validation: { connected: boolean; unreachable: string[]; fastTravelNodes: number; portalPairs: number };
}
export interface Route { nodes: string[]; distance: number; travelSeconds: number; portals: number }

const dist = (a: [number, number, number], b: [number, number, number]) => Math.hypot(b[0] - a[0], b[2] - a[2]);

export function buildWorldGraph(city: CityDistrict, dungeon: Dungeon): WorldGraph {
  const nodes: WorldNode[] = [
    { id: 'spawn', kind: 'spawn', name: 'District Spawn', position: [0, 0, 34], level: 0, fastTravel: true },
    { id: 'gate', kind: 'gate', name: 'North Gate', position: [0, 0, -24], level: 0, fastTravel: true },
    { id: 'portal-city', kind: 'portal', name: 'City Portal', position: [18, 0, -18], level: 0, fastTravel: true },
    { id: 'portal-dungeon', kind: 'portal', name: 'Dungeon Portal', position: [58, 0, -42], level: -1, fastTravel: true },
  ];
  for (const lm of city.landmarks) {
    nodes.push({ id: `landmark-${lm.id}`, kind: 'landmark', name: lm.name, position: [lm.position.x, 0, lm.position.z], level: 0, fastTravel: true });
  }
  const zones = ['residential', 'commercial', 'industrial', 'park', 'civic'] as const;
  for (const zone of zones) {
    const block = city.blocks.find(b => b.zone === zone);
    if (block) nodes.push({ id: `zone-${zone}`, kind: 'zone', name: `${zone} district`, position: [block.center.x, 0, block.center.z], level: 0, fastTravel: false });
  }
  dungeon.rooms.forEach((room, i) => {
    nodes.push({
      id: `dungeon-room-${i}`, kind: 'dungeon-room', name: `Dungeon room ${i + 1}`,
      position: [52 + room.cx * 1.7, -4, -48 + room.cy * 1.7], level: -1,
      fastTravel: i === 0 || i === dungeon.rooms.length - 1,
    });
  });
  const byId = new Map(nodes.map(n => [n.id, n]));
  const edges: WorldEdge[] = [];
  const add = (from: string, to: string, kind: WorldEdge['kind'], speed = 7, fixedSeconds = 0) => {
    const a = byId.get(from), b = byId.get(to);
    if (!a || !b) return;
    const distance = kind === 'portal' ? 0 : dist(a.position, b.position);
    edges.push({ from, to, kind, distance, travelSeconds: fixedSeconds + distance / speed, bidirectional: true });
  };
  add('spawn', 'gate', 'road');
  add('spawn', 'portal-city', 'road');
  add('gate', 'portal-city', 'road');
  for (const lm of city.landmarks) {
    add('spawn', `landmark-${lm.id}`, 'road');
    add('gate', `landmark-${lm.id}`, 'road');
  }
  for (const zone of zones) {
    add('spawn', `zone-${zone}`, 'road');
    const lm = city.landmarks[0];
    if (lm) add(`zone-${zone}`, `landmark-${lm.id}`, 'road');
  }
  add('portal-city', 'portal-dungeon', 'portal', 7, 2);
  add('portal-dungeon', 'dungeon-room-0', 'stairs', 4, 3);
  for (let i = 1; i < dungeon.rooms.length; i++) add(`dungeon-room-${i - 1}`, `dungeon-room-${i}`, 'corridor', 5);
  if (dungeon.rooms.length > 2) add('dungeon-room-0', `dungeon-room-${dungeon.rooms.length - 1}`, 'corridor', 5);
  const graph: WorldGraph = {
    format: 'ppe-world-graph/1', nodes, edges,
    validation: { connected: false, unreachable: [], fastTravelNodes: 0, portalPairs: 1 },
  };
  graph.validation = validateWorldGraph(graph);
  return graph;
}

export function validateWorldGraph(graph: WorldGraph): WorldGraph['validation'] {
  const seen = new Set<string>(['spawn']);
  const queue = ['spawn'];
  while (queue.length) {
    const current = queue.shift()!;
    for (const e of graph.edges) {
      const next = e.from === current ? e.to : e.bidirectional && e.to === current ? e.from : null;
      if (next && !seen.has(next)) { seen.add(next); queue.push(next); }
    }
  }
  const unreachable = graph.nodes.map(n => n.id).filter(id => !seen.has(id));
  return {
    connected: unreachable.length === 0,
    unreachable,
    fastTravelNodes: graph.nodes.filter(n => n.fastTravel).length,
    portalPairs: graph.edges.filter(e => e.kind === 'portal').length,
  };
}

export function findRoute(graph: WorldGraph, from: string, to: string): Route | null {
  const ids = new Set(graph.nodes.map(n => n.id));
  if (!ids.has(from) || !ids.has(to)) return null;
  const best = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, { node: string; edge: WorldEdge }>();
  const open = new Set([from]);
  while (open.size) {
    let current = '', currentCost = Infinity;
    for (const id of open) {
      const cost = best.get(id) ?? Infinity;
      if (cost < currentCost) { current = id; currentCost = cost; }
    }
    open.delete(current);
    if (current === to) break;
    for (const e of graph.edges) {
      const next = e.from === current ? e.to : e.bidirectional && e.to === current ? e.from : null;
      if (!next) continue;
      const cost = currentCost + e.travelSeconds;
      if (cost < (best.get(next) ?? Infinity)) {
        best.set(next, cost);
        prev.set(next, { node: current, edge: e });
        open.add(next);
      }
    }
  }
  if (!best.has(to)) return null;
  const nodes = [to];
  let distance = 0, portals = 0, cursor = to;
  while (cursor !== from) {
    const step = prev.get(cursor);
    if (!step) return null;
    distance += step.edge.distance;
    if (step.edge.kind === 'portal') portals++;
    cursor = step.node;
    nodes.push(cursor);
  }
  return { nodes: nodes.reverse(), distance, travelSeconds: best.get(to)!, portals };
}

export function fastTravel(graph: WorldGraph, from: string, to: string, unlocked: Set<string>): { ok: boolean; reason: string; route: Route | null } {
  const target = graph.nodes.find(n => n.id === to);
  if (!target) return { ok: false, reason: 'unknown node', route: null };
  if (!target.fastTravel) return { ok: false, reason: 'not a fast travel node', route: null };
  if (!unlocked.has(to)) return { ok: false, reason: 'node not unlocked', route: null };
  const route = findRoute(graph, from, to);
  return route ? { ok: true, reason: 'route validated', route } : { ok: false, reason: 'no route', route: null };
}
