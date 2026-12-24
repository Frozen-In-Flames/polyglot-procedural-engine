// contract/index.ts - the canonical world contract, polyglot-world/1.
//
// Polyglot Procedural Runtime is a deterministic, zero-asset world
// engine: the math builds the world, so a world does not travel as
// asset files. It travels as this contract: a seed, a parameter
// sheet, and an op log. That triple is the only portable unit and
// the asset replacement. Director takes already proved the pattern
// (seed plus track sheet replays exactly); this module generalizes
// it so every template loads, saves, and replays the same unit.
//
// Session type (desktop, webxr, mobile, headless) is recorded in
// the contract but never changes world semantics: a world authored
// on desktop replays in WebXR unchanged, and the state hash below
// deliberately excludes the session so parity is measurable.
//
// Exports to other engines are projections of the contract, never
// the source of truth.

export const WORLD_CONTRACT_FORMAT = 'polyglot-world/1';

export type SessionType = 'desktop' | 'webxr' | 'mobile' | 'headless';

const SESSION_TYPES: readonly string[] = ['desktop', 'webxr', 'mobile', 'headless'];

/** JSON values only: a contract must serialize exactly as written. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface ParameterSheet {
  /** World generation parameters (template, scale, climate, ...). */
  world: { [key: string]: JsonValue };
  /** Per-system parameters, keyed by system name. */
  systems: { [key: string]: JsonValue };
  /** Accessibility profile parameters. */
  accessibility: { [key: string]: JsonValue };
  /** Procedural audio parameters. */
  audio: { [key: string]: JsonValue };
}

/** One recorded operation. t is a tick, counted at the sheet tick rate. */
export interface WorldOp {
  t: number;
  op: string;
  args: { [key: string]: JsonValue };
}

export interface WorldContract {
  contract: typeof WORLD_CONTRACT_FORMAT;
  seed: number;
  sheet: ParameterSheet;
  ops: WorldOp[];
  session: { type: SessionType };
}

export function emptySheet(): ParameterSheet {
  return { world: {}, systems: {}, accessibility: {}, audio: {} };
}

/** A fresh contract for a seed. Ops are appended in tick order. */
export function createContract(
  seed: number,
  sheet: Partial<ParameterSheet> = {},
  session: SessionType = 'desktop',
): WorldContract {
  return {
    contract: WORLD_CONTRACT_FORMAT,
    seed,
    sheet: { ...emptySheet(), ...sheet },
    ops: [],
    session: { type: session },
  };
}

/** Append an op. Ops must be appended in non-decreasing tick order. */
export function appendOp(contract: WorldContract, op: WorldOp): WorldContract {
  const last = contract.ops[contract.ops.length - 1];
  if (last && op.t < last.t) {
    throw new Error(`contract: op tick ${op.t} precedes previous op tick ${last.t}`);
  }
  contract.ops.push({ t: op.t, op: op.op, args: { ...op.args } });
  return contract;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isJsonValue(v: unknown): v is JsonValue {
  if (v === null || typeof v === 'string' || typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(isJsonValue);
  if (isRecord(v)) return Object.values(v).every(isJsonValue);
  return false;
}

function parseSheetSection(name: string, v: unknown): { [key: string]: JsonValue } {
  if (v === undefined) return {};
  if (!isRecord(v) || !Object.values(v).every(isJsonValue)) {
    throw new Error(`contract: sheet.${name} must be an object of JSON values`);
  }
  return v as { [key: string]: JsonValue };
}

/**
 * Validate an unknown value as a WorldContract. Nothing is coerced:
 * a contract that parses is a contract a template can replay exactly
 * as written. Throws an Error naming the first problem found.
 */
export function parseContract(data: unknown): WorldContract {
  if (!isRecord(data)) throw new Error('contract: not an object');
  if (data.contract !== WORLD_CONTRACT_FORMAT) {
    throw new Error(`contract: format must be "${WORLD_CONTRACT_FORMAT}"`);
  }
  if (typeof data.seed !== 'number' || !Number.isFinite(data.seed)) {
    throw new Error('contract: seed must be a finite number');
  }
  if (!isRecord(data.sheet)) throw new Error('contract: sheet must be an object');
  const sheet: ParameterSheet = {
    world: parseSheetSection('world', data.sheet.world),
    systems: parseSheetSection('systems', data.sheet.systems),
    accessibility: parseSheetSection('accessibility', data.sheet.accessibility),
    audio: parseSheetSection('audio', data.sheet.audio),
  };
  if (!Array.isArray(data.ops)) throw new Error('contract: ops must be an array');
  let prevT = -1;
  const ops: WorldOp[] = data.ops.map((raw, i) => {
    if (!isRecord(raw)) throw new Error(`contract: op ${i} is not an object`);
    if (!Number.isInteger(raw.t) || (raw.t as number) < 0) {
      throw new Error(`contract: op ${i} t must be a non-negative integer tick`);
    }
    if ((raw.t as number) < prevT) {
      throw new Error(`contract: op ${i} tick ${raw.t} is out of order`);
    }
    prevT = raw.t as number;
    if (typeof raw.op !== 'string' || raw.op.length === 0) {
      throw new Error(`contract: op ${i} op must be a non-empty string`);
    }
    if (!isRecord(raw.args) || !Object.values(raw.args).every(isJsonValue)) {
      throw new Error(`contract: op ${i} args must be an object of JSON values`);
    }
    return { t: raw.t as number, op: raw.op, args: raw.args as { [key: string]: JsonValue } };
  });
  if (!isRecord(data.session) || typeof data.session.type !== 'string'
      || !SESSION_TYPES.includes(data.session.type)) {
    throw new Error(`contract: session.type must be one of ${SESSION_TYPES.join(', ')}`);
  }
  return {
    contract: WORLD_CONTRACT_FORMAT,
    seed: data.seed,
    sheet,
    ops,
    session: { type: data.session.type as SessionType },
  };
}

/**
 * Canonical JSON: object keys sorted at every depth, so two equal
 * values stringify identically regardless of construction order.
 * This is the byte form hashing and equality are defined over.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const s = JSON.stringify(value);
    if (s === undefined) throw new Error('contract: value is not JSON-serializable');
    return s;
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalStringify).join(',')}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  const parts = keys.map(
    (k) => `${JSON.stringify(k)}:${canonicalStringify((value as Record<string, unknown>)[k])}`,
  );
  return `{${parts.join(',')}}`;
}

/** Serialize a contract to canonical JSON text (the save form). */
export function serializeContract(contract: WorldContract): string {
  return canonicalStringify(parseContract(contract));
}

/** Parse a contract from its JSON text (the load form). */
export function parseContractJson(text: string): WorldContract {
  return parseContract(JSON.parse(text));
}

/**
 * Deterministic state hash: FNV-1a 64-bit over the canonical JSON of
 * a state snapshot, as 16 hex digits. Integer math only (BigInt), so
 * the hash is identical across languages and sessions. This is an
 * equality check for replay parity, not a cryptographic digest.
 */
export function stateHash(snapshot: unknown): string {
  const text = canonicalStringify(snapshot);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (let i = 0; i < text.length; i++) {
    hash ^= BigInt(text.charCodeAt(i) & 0xff);
    hash = (hash * prime) & mask;
    const hi = text.charCodeAt(i) >> 8;
    if (hi) {
      hash ^= BigInt(hi);
      hash = (hash * prime) & mask;
    }
  }
  return hash.toString(16).padStart(16, '0');
}

/**
 * Hash of a contract's world semantics: seed, sheet, and ops.
 * Session type is excluded on purpose, so the same world authored
 * on desktop and replayed in WebXR hashes identically.
 */
export function contractHash(contract: WorldContract): string {
  const { seed, sheet, ops } = parseContract(contract);
  return stateHash({ contract: WORLD_CONTRACT_FORMAT, seed, sheet, ops });
}
