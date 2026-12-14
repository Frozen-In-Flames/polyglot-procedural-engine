// Save-game cloud sync format. Snapshots are flattened to paths,
// deltas carry only changed paths, conflicts resolve by vector clock
// then writer id, and every delta links into a checksum chain.
export type SaveValue = string | number | boolean | null;
export type FlatSave = Record<string, SaveValue>;
export interface SaveSnapshot {
  format: 'ppe-save/1';
  saveId: string;
  writerId: string;
  clock: Record<string, number>;
  tick: number;
  data: FlatSave;
  checksum: number;
}
export interface SaveDelta {
  format: 'ppe-save-delta/1';
  saveId: string;
  writerId: string;
  baseChecksum: number;
  clock: Record<string, number>;
  tick: number;
  changes: FlatSave;
  removed: string[];
  checksum: number;
  previousChecksum: number;
}

export function flattenSave(value: unknown, prefix = '', out: FlatSave = {}): FlatSave {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    out[prefix] = value as SaveValue;
  } else if (typeof value === 'number') {
    out[prefix] = Math.round(value * 10000) / 10000;
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => flattenSave(item, prefix ? `${prefix}.${i}` : String(i), out));
  } else if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      flattenSave(item, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  return out;
}
export function saveChecksum(data: FlatSave, previous = 0): number {
  let h = (2166136261 ^ previous) >>> 0;
  for (const key of Object.keys(data).sort()) {
    const text = `${key}=${String(data[key])};`;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
  }
  return h >>> 0;
}
export function createSnapshot(saveId: string, writerId: string, tick: number, value: unknown, clock: Record<string, number> = {}): SaveSnapshot {
  const data = flattenSave(value);
  const nextClock = { ...clock, [writerId]: (clock[writerId] ?? 0) + 1 };
  return { format: 'ppe-save/1', saveId, writerId, clock: nextClock, tick, data, checksum: saveChecksum(data) };
}
export function encodeDelta(base: SaveSnapshot, next: SaveSnapshot, previousChecksum = base.checksum): SaveDelta {
  const changes: FlatSave = {};
  const removed: string[] = [];
  for (const [key, value] of Object.entries(next.data)) {
    if (base.data[key] !== value) changes[key] = value;
  }
  for (const key of Object.keys(base.data)) {
    if (!(key in next.data)) removed.push(key);
  }
  const checksum = saveChecksum(changes, previousChecksum ^ next.checksum);
  return {
    format: 'ppe-save-delta/1', saveId: next.saveId, writerId: next.writerId,
    baseChecksum: base.checksum, clock: next.clock, tick: next.tick,
    changes, removed, checksum, previousChecksum,
  };
}
export function applyDelta(base: SaveSnapshot, delta: SaveDelta): SaveSnapshot {
  if (delta.saveId !== base.saveId) throw new Error('save id mismatch');
  if (delta.baseChecksum !== base.checksum) throw new Error('base checksum mismatch');
  const data = { ...base.data, ...delta.changes };
  for (const key of delta.removed) delete data[key];
  return {
    format: 'ppe-save/1', saveId: base.saveId, writerId: delta.writerId,
    clock: mergeClocks(base.clock, delta.clock), tick: delta.tick,
    data, checksum: saveChecksum(data),
  };
}
export function mergeClocks(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out = { ...a };
  for (const [key, value] of Object.entries(b)) out[key] = Math.max(out[key] ?? 0, value);
  return out;
}
function clockScore(clock: Record<string, number>): number {
  return Object.values(clock).reduce((a, b) => a + b, 0);
}
export function resolveConflict(local: SaveSnapshot, remote: SaveSnapshot): { winner: SaveSnapshot; merged: SaveSnapshot; conflicts: string[] } {
  const conflicts = Object.keys(local.data).filter(key => key in remote.data && local.data[key] !== remote.data[key]);
  const localScore = clockScore(local.clock), remoteScore = clockScore(remote.clock);
  const winner = localScore > remoteScore ? local : remoteScore > localScore ? remote : local.writerId >= remote.writerId ? local : remote;
  const loser = winner === local ? remote : local;
  const data = { ...loser.data, ...winner.data };
  const merged: SaveSnapshot = {
    format: 'ppe-save/1', saveId: local.saveId, writerId: winner.writerId,
    clock: mergeClocks(local.clock, remote.clock), tick: Math.max(local.tick, remote.tick),
    data, checksum: saveChecksum(data),
  };
  return { winner, merged, conflicts };
}
export function verifyChain(base: SaveSnapshot, deltas: SaveDelta[]): { valid: boolean; finalChecksum: number; problems: string[] } {
  const problems: string[] = [];
  let current = base;
  let previous = base.checksum;
  for (const delta of deltas) {
    if (delta.previousChecksum !== previous) problems.push(`chain break at tick ${delta.tick}`);
    try {
      current = applyDelta(current, delta);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : 'apply failed');
      break;
    }
    previous = delta.checksum;
  }
  return { valid: problems.length === 0, finalChecksum: current.checksum, problems };
}
export function serializeSave(snapshot: SaveSnapshot): string {
  return JSON.stringify(snapshot);
}
export function parseSave(text: string): SaveSnapshot {
  const parsed = JSON.parse(text) as SaveSnapshot;
  if (parsed.format !== 'ppe-save/1') throw new Error('unknown save format');
  if (saveChecksum(parsed.data) !== parsed.checksum) throw new Error('save checksum mismatch');
  return parsed;
}
