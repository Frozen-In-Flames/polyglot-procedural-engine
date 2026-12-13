// Matchmaking beyond paste codes: lobby/party, an Elo queue with a
// widening search window, region selection by measured ping, a
// signaling-broker protocol codec (offer/answer/ICE relay + room
// codes), reconnect tokens, and anti-cheat state-checksum validation.
//
// Transport-agnostic and deterministic: every clock reading, nonce,
// and seed is supplied by the caller, so the same inputs always
// produce the same matches, codes, and tokens. A broker process (or
// a WebSocket handler) only has to decode a frame, hand it to
// SignalingBroker, and deliver what it returns; the paste-code flow
// in signaling.ts remains the zero-server fallback. Original PPE code.

// ------------------------------------------------------------------
// Small deterministic primitives (SHA-256, base64url, seeded PRNG)
// ------------------------------------------------------------------

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function utf8Bytes(s: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.codePointAt(i)!;
    if (cp > 0xffff) i++; // consumed a surrogate pair
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000)
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return out;
}

/** SHA-256 of a UTF-8 string, lowercase hex. Pure TS, no deps. */
export function sha256Hex(input: string): string {
  const bytes = utf8Bytes(input);
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  // 64-bit big-endian length; inputs here are far below 2^32 bits.
  bytes.push(0, 0, 0, 0,
    (bitLen >>> 24) & 0xff, (bitLen >>> 16) & 0xff,
    (bitLen >>> 8) & 0xff, bitLen & 0xff);
  let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const rotr = (x: number, n: number) => ((x >>> n) | (x << (32 - n))) >>> 0;
  const w = new Array<number>(64);
  for (let block = 0; block < bytes.length; block += 64) {
    for (let t = 0; t < 16; t++) {
      const i = block + t * 4;
      w[t] = ((bytes[i] << 24) | (bytes[i + 1] << 16) |
        (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let t = 0; t < 64; t++) {
      const s1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + s1 + ch + SHA256_K[t] + w[t]) >>> 0;
      const s0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;
      hh = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h = h.map((v, i) => (v + [a, b, c, d, e, f, g, hh][i]) >>> 0);
  }
  return h.map(v => v.toString(16).padStart(8, '0')).join('');
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function base64UrlEncode(s: string): string {
  const bytes = utf8Bytes(s);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64[n & 63];
  }
  return out;
}
export function base64UrlDecode(s: string): string {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1)
    throw new Error('invalid base64url');
  const bytes: number[] = [];
  let acc = 0, bits = 0;
  for (const ch of s) {
    acc = (acc << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) { bits -= 8; bytes.push((acc >> bits) & 0xff); }
  }
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i];
    let cp: number, len: number;
    if (b < 0x80) { cp = b; len = 1; }
    else if ((b & 0xe0) === 0xc0) { cp = b & 0x1f; len = 2; }
    else if ((b & 0xf0) === 0xe0) { cp = b & 0x0f; len = 3; }
    else if ((b & 0xf8) === 0xf0) { cp = b & 0x07; len = 4; }
    else throw new Error('invalid utf8 in base64url payload');
    if (i + len > bytes.length) throw new Error('truncated utf8 in payload');
    for (let j = 1; j < len; j++) {
      const cb = bytes[i + j];
      if ((cb & 0xc0) !== 0x80) throw new Error('invalid utf8 in payload');
      cp = (cp << 6) | (cb & 0x3f);
    }
    out += String.fromCodePoint(cp);
    i += len;
  }
  return out;
}

/** mulberry32: tiny seeded PRNG so codes are reproducible in tests. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function assertId(id: unknown, what = 'id'): asserts id is string {
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(id))
    throw new Error(`invalid ${what}: ${JSON.stringify(id)}`);
}
function assertFinite(n: unknown, what: string): asserts n is number {
  if (typeof n !== 'number' || !Number.isFinite(n))
    throw new Error(`invalid ${what}: ${JSON.stringify(n)}`);
}
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ------------------------------------------------------------------
// Elo rating
// ------------------------------------------------------------------

export const ELO_MIN = 0;
export const ELO_MAX = 4000;

/** Expected score of a player rated `a` against `b`, in [0, 1]. */
export function expectedScore(a: number, b: number): number {
  assertFinite(a, 'rating'); assertFinite(b, 'rating');
  return 1 / (1 + Math.pow(10, (b - a) / 400));
}

/** K-factor schedule: provisional players move fast, veterans slow. */
export function kFactor(gamesPlayed: number): number {
  if (!Number.isInteger(gamesPlayed) || gamesPlayed < 0)
    throw new Error('gamesPlayed must be a non-negative integer');
  return gamesPlayed < 30 ? 40 : gamesPlayed < 100 ? 24 : 16;
}

/**
 * New rating after scoring `score` (1 win, 0.5 draw, 0 loss) against
 * `opponent`. Clamped to [ELO_MIN, ELO_MAX].
 */
export function updateElo(rating: number, opponent: number, score: number,
    k = 32): number {
  assertFinite(rating, 'rating'); assertFinite(opponent, 'rating');
  if (score !== 0 && score !== 0.5 && score !== 1)
    throw new Error('score must be 0, 0.5, or 1');
  assertFinite(k, 'k');
  if (k <= 0) throw new Error('k must be positive');
  const next = rating + k * (score - expectedScore(rating, opponent));
  return Math.min(ELO_MAX, Math.max(ELO_MIN, next));
}

// ------------------------------------------------------------------
// Region selection by ping
// ------------------------------------------------------------------

export interface RegionChoice { region: string; maxPingMs: number; avgPingMs: number; }

/**
 * Pick the region that minimises the worst player's ping (minimax),
 * breaking ties by average ping, then region name, so every peer
 * derives the same answer from the same measurements. Only regions
 * measured by every player are eligible. Returns null when no region
 * is shared or the best worst-ping exceeds `maxPingMs`.
 */
export function chooseRegion(pings: readonly Record<string, number>[],
    opts: { maxPingMs?: number } = {}): RegionChoice | null {
  if (pings.length === 0) return null;
  for (const p of pings)
    for (const [region, ms] of Object.entries(p)) {
      assertId(region, 'region');
      assertFinite(ms, 'ping');
      if (ms < 0) throw new Error(`negative ping for region ${region}`);
    }
  const shared = Object.keys(pings[0])
    .filter(r => pings.every(p => r in p)).sort();
  let best: RegionChoice | null = null;
  for (const region of shared) {
    const values = pings.map(p => p[region]);
    const choice: RegionChoice = {
      region,
      maxPingMs: Math.max(...values),
      avgPingMs: values.reduce((s, v) => s + v, 0) / values.length,
    };
    if (!best || choice.maxPingMs < best.maxPingMs ||
        (choice.maxPingMs === best.maxPingMs && choice.avgPingMs < best.avgPingMs))
      best = choice;
  }
  if (best && opts.maxPingMs !== undefined && best.maxPingMs > opts.maxPingMs)
    return null;
  return best;
}

// ------------------------------------------------------------------
// Party and lobby
// ------------------------------------------------------------------

export interface Member { playerId: string; elo: number; ready: boolean; joinedAt: number; }

function assertElo(elo: number) {
  assertFinite(elo, 'elo');
  if (elo < ELO_MIN || elo > ELO_MAX)
    throw new Error(`elo out of range [${ELO_MIN}, ${ELO_MAX}]: ${elo}`);
}

/**
 * A party queues as one atomic unit: it is never split across
 * matches, and it only queues when every member is ready.
 */
export class Party {
  private members = new Map<string, Member>();
  dissolved = false;
  constructor(readonly id: string, leaderId: string, leaderElo: number,
      readonly maxSize = 4, now = 0) {
    assertId(id, 'party id'); assertId(leaderId, 'player id'); assertElo(leaderElo);
    if (!Number.isInteger(maxSize) || maxSize < 1)
      throw new Error('maxSize must be a positive integer');
    this.leaderId = leaderId;
    this.members.set(leaderId, { playerId: leaderId, elo: leaderElo, ready: false, joinedAt: now });
  }
  leaderId: string;
  get size() { return this.members.size; }
  has(playerId: string) { return this.members.has(playerId); }
  roster(): Member[] {
    return [...this.members.values()]
      .sort((x, y) => x.joinedAt - y.joinedAt || x.playerId.localeCompare(y.playerId))
      .map(m => ({ ...m }));
  }
  join(playerId: string, elo: number, now = 0) {
    if (this.dissolved) throw new Error('party is dissolved');
    assertId(playerId, 'player id'); assertElo(elo);
    if (this.members.has(playerId)) throw new Error(`${playerId} already in party`);
    if (this.members.size >= this.maxSize) throw new Error('party is full');
    this.members.set(playerId, { playerId, elo, ready: false, joinedAt: now });
  }
  /** Leaving transfers leadership to the earliest-joined remaining member. */
  leave(playerId: string) {
    if (!this.members.delete(playerId)) throw new Error(`${playerId} not in party`);
    if (this.members.size === 0) { this.dissolved = true; return; }
    if (playerId === this.leaderId) this.leaderId = this.roster()[0].playerId;
  }
  kick(byPlayerId: string, playerId: string) {
    if (byPlayerId !== this.leaderId) throw new Error('only the party leader can kick');
    if (playerId === this.leaderId) throw new Error('leader cannot kick themselves');
    if (!this.members.delete(playerId)) throw new Error(`${playerId} not in party`);
  }
  disband(byPlayerId: string) {
    if (byPlayerId !== this.leaderId) throw new Error('only the party leader can disband');
    this.members.clear();
    this.dissolved = true;
  }
  setReady(playerId: string, ready: boolean) {
    const m = this.members.get(playerId);
    if (!m) throw new Error(`${playerId} not in party`);
    m.ready = ready;
  }
  get allReady() {
    return this.members.size > 0 && [...this.members.values()].every(m => m.ready);
  }
  /** Queue descriptor; throws unless the whole party is ready. */
  queueUnit(): { partyId: string; playerIds: string[]; avgElo: number } {
    if (this.dissolved) throw new Error('party is dissolved');
    if (!this.allReady) throw new Error('party is not all ready');
    const roster = this.roster();
    return {
      partyId: this.id,
      playerIds: roster.map(m => m.playerId),
      avgElo: roster.reduce((s, m) => s + m.elo, 0) / roster.length,
    };
  }
}

export type LobbyState = 'open' | 'in-match' | 'closed';

/** A room players gather in before a match; host starts when ready. */
export class Lobby {
  private members = new Map<string, Member>();
  state: LobbyState = 'open';
  constructor(readonly id: string, hostId: string, hostElo: number,
      readonly capacity = 8, readonly minPlayers = 2, now = 0) {
    assertId(id, 'lobby id'); assertId(hostId, 'player id'); assertElo(hostElo);
    if (!Number.isInteger(capacity) || capacity < 1)
      throw new Error('capacity must be a positive integer');
    if (!Number.isInteger(minPlayers) || minPlayers < 1 || minPlayers > capacity)
      throw new Error('minPlayers must be within capacity');
    this.hostId = hostId;
    this.members.set(hostId, { playerId: hostId, elo: hostElo, ready: false, joinedAt: now });
  }
  hostId: string;
  get size() { return this.members.size; }
  has(playerId: string) { return this.members.has(playerId); }
  roster(): Member[] {
    return [...this.members.values()]
      .sort((x, y) => x.joinedAt - y.joinedAt || x.playerId.localeCompare(y.playerId))
      .map(m => ({ ...m }));
  }
  join(playerId: string, elo: number, now = 0) {
    if (this.state !== 'open') throw new Error(`lobby is ${this.state}`);
    assertId(playerId, 'player id'); assertElo(elo);
    if (this.members.has(playerId)) throw new Error(`${playerId} already in lobby`);
    if (this.members.size >= this.capacity) throw new Error('lobby is full');
    this.members.set(playerId, { playerId, elo, ready: false, joinedAt: now });
  }
  leave(playerId: string) {
    if (!this.members.delete(playerId)) throw new Error(`${playerId} not in lobby`);
    if (this.members.size === 0) { this.state = 'closed'; return; }
    if (playerId === this.hostId) this.hostId = this.roster()[0].playerId;
  }
  setReady(playerId: string, ready: boolean) {
    const m = this.members.get(playerId);
    if (!m) throw new Error(`${playerId} not in lobby`);
    m.ready = ready;
  }
  get allReady() {
    return this.members.size >= this.minPlayers &&
      [...this.members.values()].every(m => m.ready);
  }
  /** Host starts the match; everyone must be ready. Returns roster. */
  start(byPlayerId: string): Member[] {
    if (this.state !== 'open') throw new Error(`lobby is ${this.state}`);
    if (byPlayerId !== this.hostId) throw new Error('only the host can start');
    if (this.members.size < this.minPlayers)
      throw new Error(`need at least ${this.minPlayers} players to start`);
    if (![...this.members.values()].every(m => m.ready))
      throw new Error('not all players are ready');
    this.state = 'in-match';
    return this.roster();
  }
  close(byPlayerId: string) {
    if (byPlayerId !== this.hostId) throw new Error('only the host can close the lobby');
    this.state = 'closed';
  }
}

// ------------------------------------------------------------------
// Elo queue with widening window
// ------------------------------------------------------------------

export interface QueueTicket {
  playerId: string;
  elo: number;
  enqueuedAt: number; // caller-supplied clock, ms
  partyId?: string;
  /** Declared party size; the party only matches once complete. */
  partySize?: number;
  /** Measured ping per region, ms. */
  pings?: Record<string, number>;
}

export interface Match {
  matchId: string;
  playerIds: string[];
  avgElo: number;
  eloSpread: number;
  region: RegionChoice | null;
  createdAt: number;
  /** Longest any matched player waited, ms. */
  maxWaitMs: number;
}

export interface QueueOptions {
  playersPerMatch?: number;   // default 2
  baseWindow?: number;        // Elo window at enqueue, default 100
  widenPerSecond?: number;    // window growth, default 10/s
  maxWindow?: number;         // window cap, default 800
  maxPingMs?: number;         // reject matches whose best region is worse
}

/**
 * FIFO-anchored Elo queue. The oldest waiting unit anchors each
 * match attempt; its acceptable Elo window widens with wait time up
 * to a cap, so close matches form instantly and distant ones only
 * after someone has waited. Parties are atomic and must be complete
 * (partySize members present) before they can match. Among valid
 * completions the queue picks the smallest Elo spread, then the
 * lowest worst-ping, then lexicographic player ids: fully
 * deterministic for a given queue history.
 */
export class MatchmakingQueue {
  private tickets = new Map<string, QueueTicket>();
  private matchCounter = 0;
  readonly playersPerMatch: number;
  private baseWindow: number;
  private widenPerSecond: number;
  private maxWindow: number;
  private maxPingMs?: number;
  constructor(opts: QueueOptions = {}) {
    this.playersPerMatch = opts.playersPerMatch ?? 2;
    this.baseWindow = opts.baseWindow ?? 100;
    this.widenPerSecond = opts.widenPerSecond ?? 10;
    this.maxWindow = opts.maxWindow ?? 800;
    this.maxPingMs = opts.maxPingMs;
    if (!Number.isInteger(this.playersPerMatch) || this.playersPerMatch < 2)
      throw new Error('playersPerMatch must be an integer >= 2');
    for (const [name, v] of [['baseWindow', this.baseWindow],
        ['widenPerSecond', this.widenPerSecond], ['maxWindow', this.maxWindow]] as const) {
      assertFinite(v, name);
      if (v < 0) throw new Error(`${name} must be non-negative`);
    }
    if (this.maxWindow < this.baseWindow)
      throw new Error('maxWindow must be >= baseWindow');
  }
  get size() { return this.tickets.size; }
  has(playerId: string) { return this.tickets.has(playerId); }

  enqueue(ticket: QueueTicket) {
    assertId(ticket.playerId, 'player id');
    assertElo(ticket.elo);
    assertFinite(ticket.enqueuedAt, 'enqueuedAt');
    if (ticket.partyId !== undefined) assertId(ticket.partyId, 'party id');
    if (ticket.partySize !== undefined &&
        (!Number.isInteger(ticket.partySize) || ticket.partySize < 1 ||
         ticket.partySize > this.playersPerMatch))
      throw new Error('partySize must fit within a match');
    if (this.tickets.has(ticket.playerId))
      throw new Error(`${ticket.playerId} is already queued`);
    if (ticket.partyId !== undefined) {
      for (const t of this.tickets.values())
        if (t.partyId === ticket.partyId &&
            t.partySize !== undefined && ticket.partySize !== undefined &&
            t.partySize !== ticket.partySize)
          throw new Error(`party ${ticket.partyId} declared inconsistent partySize`);
    }
    if (ticket.pings) chooseRegion([ticket.pings]); // validates ping values
    this.tickets.set(ticket.playerId, { ...ticket, pings: ticket.pings && { ...ticket.pings } });
  }

  cancel(playerId: string): boolean {
    return this.tickets.delete(playerId);
  }

  /** Acceptable Elo distance for a ticket that has waited until `now`. */
  windowFor(ticket: QueueTicket, now: number): number {
    const waitedSeconds = Math.max(0, now - ticket.enqueuedAt) / 1000;
    return Math.min(this.maxWindow, this.baseWindow + this.widenPerSecond * waitedSeconds);
  }

  /** Remove and return tickets waiting longer than maxWaitMs. */
  pruneExpired(now: number, maxWaitMs: number): QueueTicket[] {
    const expired = [...this.tickets.values()]
      .filter(t => now - t.enqueuedAt > maxWaitMs)
      .sort((a, b) => a.enqueuedAt - b.enqueuedAt || a.playerId.localeCompare(b.playerId));
    for (const t of expired) this.tickets.delete(t.playerId);
    return expired;
  }

  private units(): { key: string; tickets: QueueTicket[]; avgElo: number; since: number }[] {
    const byKey = new Map<string, QueueTicket[]>();
    for (const t of this.tickets.values()) {
      const key = t.partyId !== undefined ? `party:${t.partyId}` : `solo:${t.playerId}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key)!.push(t);
    }
    const units = [];
    for (const [key, tickets] of byKey) {
      const declared = tickets.find(t => t.partySize !== undefined)?.partySize;
      if (declared !== undefined && tickets.length < declared) continue; // party incomplete
      units.push({
        key,
        tickets: [...tickets].sort((a, b) => a.playerId.localeCompare(b.playerId)),
        avgElo: tickets.reduce((s, t) => s + t.elo, 0) / tickets.length,
        since: Math.min(...tickets.map(t => t.enqueuedAt)),
      });
    }
    return units.sort((a, b) => a.since - b.since || a.key.localeCompare(b.key));
  }

  /**
   * Try to form one match anchored on the oldest waiting unit.
   * Returns null (leaving the queue untouched) when no valid
   * completion exists yet.
   */
  tryMatch(now: number): Match | null {
    assertFinite(now, 'now');
    const units = this.units();
    if (units.length === 0) return null;
    const anchor = units[0];
    if (anchor.tickets.length > this.playersPerMatch) return null;
    const anchorWindow = Math.max(...anchor.tickets.map(t => this.windowFor(t, now)));
    // Candidate pool: nearest by Elo distance, capped so the exact
    // combination search stays bounded on huge queues.
    const candidates = units.slice(1)
      .filter(u => Math.abs(u.avgElo - anchor.avgElo) <=
        Math.max(anchorWindow, ...u.tickets.map(t => this.windowFor(t, now))))
      .sort((a, b) =>
        Math.abs(a.avgElo - anchor.avgElo) - Math.abs(b.avgElo - anchor.avgElo) ||
        a.since - b.since || a.key.localeCompare(b.key))
      .slice(0, 64);

    type Unit = typeof anchor;
    type Best = { units: Unit[]; spread: number; region: RegionChoice | null; ids: string[] };
    let best: Best | null = null;
    const consider = (chosen: Unit[]) => {
      const tickets = chosen.flatMap(u => u.tickets);
      const elos = tickets.map(t => t.elo);
      const spread = Math.max(...elos) - Math.min(...elos);
      let region: RegionChoice | null = null;
      if (tickets.every(t => t.pings && Object.keys(t.pings).length > 0)) {
        region = chooseRegion(tickets.map(t => t.pings!),
          this.maxPingMs !== undefined ? { maxPingMs: this.maxPingMs } : {});
        if (!region) return; // no shared region, or ping too high
      } else if (this.maxPingMs !== undefined) {
        return; // ping budget set but a player reported no pings
      }
      const ids = tickets.map(t => t.playerId).sort();
      const better = !best || spread < best.spread ||
        (spread === best.spread &&
          (region?.maxPingMs ?? 0) < (best.region?.maxPingMs ?? 0)) ||
        (spread === best.spread &&
          (region?.maxPingMs ?? 0) === (best.region?.maxPingMs ?? 0) &&
          ids.join(',') < best.ids.join(','));
      if (better) best = { units: [...chosen], spread, region, ids };
    };
    const search = (start: number, chosen: Unit[], size: number) => {
      if (size === this.playersPerMatch) { consider(chosen); return; }
      if (size > this.playersPerMatch) return;
      for (let i = start; i < candidates.length; i++) {
        // Prune: even taking every remaining unit cannot fill the match.
        chosen.push(candidates[i]);
        search(i + 1, chosen, size + candidates[i].tickets.length);
        chosen.pop();
      }
    };
    if (anchor.tickets.length === this.playersPerMatch) consider([anchor]);
    else search(0, [anchor], anchor.tickets.length);
    const found = best as Best | null; // assigned inside consider()
    if (!found) return null;
    const tickets = found.units.flatMap(u => u.tickets);
    for (const t of tickets) this.tickets.delete(t.playerId);
    this.matchCounter++;
    return {
      matchId: `match-${this.matchCounter}-${sha256Hex(found.ids.join(',') + '@' + now).slice(0, 8)}`,
      playerIds: found.ids,
      avgElo: tickets.reduce((s, t) => s + t.elo, 0) / tickets.length,
      eloSpread: found.spread,
      region: found.region,
      createdAt: now,
      maxWaitMs: Math.max(...tickets.map(t => now - t.enqueuedAt)),
    };
  }

  /** Form matches until none remain; returns them in formation order. */
  drain(now: number): Match[] {
    const matches: Match[] = [];
    for (;;) {
      const m = this.tryMatch(now);
      if (!m) return matches;
      matches.push(m);
    }
  }
}

// ------------------------------------------------------------------
// Room codes
// ------------------------------------------------------------------

// 32 unambiguous symbols (no I, L, O, U): codes survive being read aloud.
const ROOM_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ROOM_CODE_LENGTH = 7; // 6 payload + 1 check character

function roomCheckChar(payload: string): string {
  let sum = 0;
  for (let i = 0; i < payload.length; i++)
    sum += (i + 1) * ROOM_ALPHABET.indexOf(payload[i]);
  return ROOM_ALPHABET[sum % 32];
}

/** Deterministic room code from a numeric seed (or an rng function). */
export function generateRoomCode(seedOrRng: number | (() => number)): string {
  const rng = typeof seedOrRng === 'function' ? seedOrRng : seededRng(seedOrRng);
  let payload = '';
  for (let i = 0; i < ROOM_CODE_LENGTH - 1; i++)
    payload += ROOM_ALPHABET[Math.min(31, Math.floor(rng() * 32))];
  return payload + roomCheckChar(payload);
}

/** Uppercase, strip separators, map lookalikes (O->0, I/L->1). */
export function normalizeRoomCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, '')
    .replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function isValidRoomCode(code: string): boolean {
  const c = normalizeRoomCode(code);
  if (c.length !== ROOM_CODE_LENGTH) return false;
  if (![...c].every(ch => ROOM_ALPHABET.includes(ch))) return false;
  return roomCheckChar(c.slice(0, -1)) === c[c.length - 1];
}

// ------------------------------------------------------------------
// Signaling broker protocol codec + relay
// ------------------------------------------------------------------

export type BrokerMessage =
  | { kind: 'join'; room: string; from: string }
  | { kind: 'leave'; room: string; from: string }
  | { kind: 'offer'; room: string; from: string; to: string; sdp: string }
  | { kind: 'answer'; room: string; from: string; to: string; sdp: string }
  | { kind: 'ice'; room: string; from: string; to: string; candidate: string }
  | { kind: 'ping'; room: string; from: string; nonce: string }
  | { kind: 'pong'; room: string; from: string; to: string; nonce: string };

const MAX_SDP = 65536;
const MAX_CANDIDATE = 4096;
const MAX_FRAME = 131072;

function validateBrokerMessage(m: unknown): BrokerMessage {
  if (typeof m !== 'object' || m === null) throw new Error('broker frame is not an object');
  const o = m as Record<string, unknown>;
  const kinds = ['join', 'leave', 'offer', 'answer', 'ice', 'ping', 'pong'];
  if (typeof o.kind !== 'string' || !kinds.includes(o.kind))
    throw new Error(`unknown broker message kind: ${JSON.stringify(o.kind)}`);
  if (typeof o.room !== 'string' || !isValidRoomCode(o.room))
    throw new Error('broker frame has invalid room code');
  assertId(o.from, 'sender id');
  const room = normalizeRoomCode(o.room);
  const from = o.from as string;
  const needTo = () => { assertId(o.to, 'recipient id'); return o.to as string; };
  switch (o.kind) {
    case 'join': case 'leave':
      return { kind: o.kind, room, from };
    case 'offer': case 'answer': {
      if (typeof o.sdp !== 'string' || o.sdp.length === 0 || o.sdp.length > MAX_SDP)
        throw new Error('broker frame sdp missing or oversized');
      return { kind: o.kind, room, from, to: needTo(), sdp: o.sdp };
    }
    case 'ice': {
      if (typeof o.candidate !== 'string' || o.candidate.length > MAX_CANDIDATE)
        throw new Error('broker frame candidate missing or oversized');
      return { kind: 'ice', room, from, to: needTo(), candidate: o.candidate };
    }
    case 'ping': {
      assertId(o.nonce, 'nonce');
      return { kind: 'ping', room, from, nonce: o.nonce as string };
    }
    case 'pong': {
      assertId(o.nonce, 'nonce');
      return { kind: 'pong', room, from, to: needTo(), nonce: o.nonce as string };
    }
  }
  throw new Error('unreachable');
}

/**
 * Wire format: `PPEB1.<base64url JSON>.<first 16 hex of sha256>`.
 * The trailing checksum makes tampered or truncated frames fail
 * closed at decode instead of reaching the relay.
 */
export function encodeBrokerMessage(msg: BrokerMessage): string {
  const valid = validateBrokerMessage(msg);
  const payload = base64UrlEncode(JSON.stringify(valid));
  return `PPEB1.${payload}.${sha256Hex(payload).slice(0, 16)}`;
}

export function decodeBrokerMessage(frame: string): BrokerMessage {
  if (typeof frame !== 'string' || frame.length > MAX_FRAME)
    throw new Error('broker frame missing or oversized');
  const parts = frame.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'PPEB1')
    throw new Error('not a PPE broker frame');
  const [, payload, check] = parts;
  if (!constantTimeEqual(sha256Hex(payload).slice(0, 16), check))
    throw new Error('broker frame checksum mismatch');
  let parsed: unknown;
  try { parsed = JSON.parse(base64UrlDecode(payload)); }
  catch { throw new Error('broker frame payload is not valid JSON'); }
  return validateBrokerMessage(parsed);
}

/**
 * In-memory signaling broker: tracks room membership and relays
 * offer/answer/ICE frames only between members of the same room.
 * A frame from a non-member, to a non-member, or to oneself is
 * rejected, never relayed.
 */
export class SignalingBroker {
  private rooms = new Map<string, Set<string>>();
  constructor(readonly maxRoomSize = 8) {
    if (!Number.isInteger(maxRoomSize) || maxRoomSize < 2)
      throw new Error('maxRoomSize must be an integer >= 2');
  }
  members(room: string): string[] {
    return [...(this.rooms.get(normalizeRoomCode(room)) ?? [])].sort();
  }
  /** Join a room; returns the peers already present (sorted). */
  join(room: string, playerId: string): string[] {
    if (!isValidRoomCode(room)) throw new Error('invalid room code');
    assertId(playerId, 'player id');
    const key = normalizeRoomCode(room);
    if (!this.rooms.has(key)) this.rooms.set(key, new Set());
    const members = this.rooms.get(key)!;
    if (!members.has(playerId) && members.size >= this.maxRoomSize)
      throw new Error('room is full');
    const peers = [...members].filter(p => p !== playerId).sort();
    members.add(playerId);
    return peers;
  }
  leave(room: string, playerId: string): boolean {
    const key = normalizeRoomCode(room);
    const members = this.rooms.get(key);
    if (!members) return false;
    const removed = members.delete(playerId);
    if (members.size === 0) this.rooms.delete(key);
    return removed;
  }
  /**
   * Route one decoded frame. Returns deliveries to make (empty for
   * join/leave/ping bookkeeping frames, which update membership or
   * fan out as noted). Throws on any membership violation.
   */
  route(msg: BrokerMessage): { to: string; message: BrokerMessage }[] {
    const valid = validateBrokerMessage(msg);
    if (valid.kind === 'join') { this.join(valid.room, valid.from); return []; }
    if (valid.kind === 'leave') { this.leave(valid.room, valid.from); return []; }
    const members = this.rooms.get(valid.room);
    if (!members || !members.has(valid.from))
      throw new Error(`${valid.from} is not a member of room ${valid.room}`);
    if (valid.kind === 'ping') {
      // Fan out to every other member so peers can measure RTT.
      return [...members].filter(p => p !== valid.from).sort()
        .map(to => ({ to, message: valid }));
    }
    if (valid.to === valid.from) throw new Error('cannot relay a frame to oneself');
    if (!members.has(valid.to))
      throw new Error(`${valid.to} is not a member of room ${valid.room}`);
    return [{ to: valid.to, message: valid }];
  }
}

// ------------------------------------------------------------------
// Reconnect tokens
// ------------------------------------------------------------------

export interface ReconnectClaim {
  playerId: string;
  matchId: string;
  issuedAt: number;
  expiresAt: number;
  nonce: string;
}

/**
 * Issue a signed reconnect token binding a player to a match until
 * an expiry. The signature is sha256 over the server secret and the
 * payload; the secret never leaves the server. `nonce` is caller
 * supplied (use a CSPRNG in production) so issuance is testable.
 */
export function issueReconnectToken(args: {
  playerId: string; matchId: string; issuedAt: number; ttlMs: number;
  nonce: string; secret: string;
}): string {
  assertId(args.playerId, 'player id');
  assertId(args.matchId, 'match id');
  assertId(args.nonce, 'nonce');
  assertFinite(args.issuedAt, 'issuedAt');
  assertFinite(args.ttlMs, 'ttlMs');
  if (args.ttlMs <= 0) throw new Error('ttlMs must be positive');
  if (typeof args.secret !== 'string' || args.secret.length < 16)
    throw new Error('secret must be at least 16 characters');
  const claim: ReconnectClaim = {
    playerId: args.playerId, matchId: args.matchId,
    issuedAt: args.issuedAt, expiresAt: args.issuedAt + args.ttlMs,
    nonce: args.nonce,
  };
  const payload = base64UrlEncode(JSON.stringify(claim));
  return `PPER1.${payload}.${sha256Hex(args.secret + '.' + payload)}`;
}

export type ReconnectResult =
  | { ok: true; claim: ReconnectClaim }
  | { ok: false; reason: string };

/** Verify a token's signature, expiry, and player/match binding. */
export function verifyReconnectToken(token: string, args: {
  secret: string; now: number; playerId?: string; matchId?: string;
}): ReconnectResult {
  const fail = (reason: string): ReconnectResult => ({ ok: false, reason });
  if (typeof token !== 'string') return fail('token is not a string');
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'PPER1') return fail('malformed token');
  const [, payload, sig] = parts;
  if (!constantTimeEqual(sha256Hex(args.secret + '.' + payload), sig))
    return fail('signature mismatch');
  let claim: ReconnectClaim;
  try { claim = JSON.parse(base64UrlDecode(payload)) as ReconnectClaim; }
  catch { return fail('payload is not valid JSON'); }
  if (typeof claim.playerId !== 'string' || typeof claim.matchId !== 'string' ||
      typeof claim.nonce !== 'string' ||
      !Number.isFinite(claim.issuedAt) || !Number.isFinite(claim.expiresAt))
    return fail('payload missing fields');
  if (args.now >= claim.expiresAt) return fail('token expired');
  if (args.now < claim.issuedAt) return fail('token not yet valid');
  if (args.playerId !== undefined && claim.playerId !== args.playerId)
    return fail('player mismatch');
  if (args.matchId !== undefined && claim.matchId !== args.matchId)
    return fail('match mismatch');
  return { ok: true, claim };
}

/**
 * Single-use redemption guard: a verified token's nonce can be
 * redeemed once, so a captured token cannot be replayed.
 */
export class ReconnectGuard {
  private redeemed = new Set<string>();
  redeem(token: string, args: {
    secret: string; now: number; playerId?: string; matchId?: string;
  }): ReconnectResult {
    const result = verifyReconnectToken(token, args);
    if (!result.ok) return result;
    const key = `${result.claim.matchId}:${result.claim.playerId}:${result.claim.nonce}`;
    if (this.redeemed.has(key)) return { ok: false, reason: 'token already redeemed' };
    this.redeemed.add(key);
    return result;
  }
}

// ------------------------------------------------------------------
// Anti-cheat state checksum validation
// ------------------------------------------------------------------

/**
 * Canonical JSON: object keys sorted recursively, so two peers with
 * the same logical state serialise identically regardless of key
 * insertion order. Non-finite numbers, functions, undefined, bigint,
 * class instances, and cycles are rejected rather than silently
 * hashed into a misleading checksum.
 */
export function canonicalStringify(value: unknown): string {
  const seen = new Set<object>();
  const walk = (v: unknown): string => {
    if (v === null) return 'null';
    switch (typeof v) {
      case 'boolean': return v ? 'true' : 'false';
      case 'number':
        if (!Number.isFinite(v)) throw new Error('non-finite number in state');
        return JSON.stringify(v === 0 ? 0 : v); // normalise -0
      case 'string': return JSON.stringify(v);
      case 'object': {
        if (seen.has(v)) throw new Error('circular state');
        seen.add(v);
        try {
          if (Array.isArray(v)) return '[' + v.map(walk).join(',') + ']';
          const proto = Object.getPrototypeOf(v);
          if (proto !== Object.prototype && proto !== null)
            throw new Error('state must contain plain objects only');
          const keys = Object.keys(v as Record<string, unknown>).sort();
          return '{' + keys.map(k =>
            JSON.stringify(k) + ':' + walk((v as Record<string, unknown>)[k])).join(',') + '}';
        } finally { seen.delete(v); }
      }
      default:
        throw new Error(`unsupported value in state: ${typeof v}`);
    }
  };
  return walk(value);
}

/**
 * Chained state checksum: sha256(prevChecksum | tick | canonical
 * state). Chaining means a forged tick must also forge every prior
 * checksum a peer has already seen.
 */
export function stateChecksum(state: unknown, tick: number,
    prevChecksum = 'genesis'): string {
  if (!Number.isInteger(tick) || tick < 0)
    throw new Error('tick must be a non-negative integer');
  return sha256Hex(`${prevChecksum}|${tick}|${canonicalStringify(state)}`);
}

export function verifyStateClaim(state: unknown, tick: number, claimed: string,
    prevChecksum = 'genesis'): boolean {
  if (typeof claimed !== 'string') return false;
  try {
    return constantTimeEqual(stateChecksum(state, tick, prevChecksum), claimed);
  } catch { return false; }
}

export type ChecksumVerdict =
  | { status: 'pending'; tick: number; received: number; needed: number }
  | { status: 'consensus'; tick: number; checksum: string }
  | { status: 'mismatch'; tick: number; checksum: string; consensus: string }
  | { status: 'conflict'; tick: number; playerId: string };

/**
 * Collects per-tick checksum claims from every player in a match
 * and judges them against majority consensus. A player whose claim
 * disagrees with consensus, or who submits two different checksums
 * for the same tick (equivocation), earns a strike; reaching the
 * strike limit flags them. Honest peers in lockstep always agree,
 * so disagreement is evidence, recorded per player.
 */
export class ChecksumValidator {
  private players: Set<string>;
  private claims = new Map<number, Map<string, string>>();
  private consensus = new Map<number, string>();
  private struckAt = new Set<string>(); // `${tick}:${playerId}` already struck
  private strikeCounts = new Map<string, number>();
  constructor(playerIds: readonly string[], readonly strikeLimit = 3) {
    if (playerIds.length < 2) throw new Error('need at least 2 players');
    for (const p of playerIds) assertId(p, 'player id');
    if (new Set(playerIds).size !== playerIds.length)
      throw new Error('duplicate player id');
    if (!Number.isInteger(strikeLimit) || strikeLimit < 1)
      throw new Error('strikeLimit must be a positive integer');
    this.players = new Set(playerIds);
  }
  strikes(playerId: string): number { return this.strikeCounts.get(playerId) ?? 0; }
  isFlagged(playerId: string): boolean { return this.strikes(playerId) >= this.strikeLimit; }
  consensusAt(tick: number): string | undefined { return this.consensus.get(tick); }

  private strike(tick: number, playerId: string) {
    const key = `${tick}:${playerId}`;
    if (this.struckAt.has(key)) return;
    this.struckAt.add(key);
    this.strikeCounts.set(playerId, this.strikes(playerId) + 1);
  }

  submit(playerId: string, tick: number, checksum: string): ChecksumVerdict {
    if (!this.players.has(playerId)) throw new Error(`unknown player ${playerId}`);
    if (!Number.isInteger(tick) || tick < 0)
      throw new Error('tick must be a non-negative integer');
    if (typeof checksum !== 'string' || !/^[0-9a-f]{64}$/.test(checksum))
      throw new Error('checksum must be 64 lowercase hex characters');
    if (!this.claims.has(tick)) this.claims.set(tick, new Map());
    const atTick = this.claims.get(tick)!;
    const prior = atTick.get(playerId);
    if (prior !== undefined && prior !== checksum) {
      this.strike(tick, playerId); // equivocation: two claims, one tick
      return { status: 'conflict', tick, playerId };
    }
    atTick.set(playerId, checksum);

    // Majority consensus: strictly more than half of all players.
    const tally = new Map<string, number>();
    for (const c of atTick.values()) tally.set(c, (tally.get(c) ?? 0) + 1);
    for (const [candidate, count] of tally) {
      if (count * 2 > this.players.size) {
        this.consensus.set(tick, candidate);
        for (const [p, c] of atTick)
          if (c !== candidate) this.strike(tick, p);
        return checksum === candidate
          ? { status: 'consensus', tick, checksum }
          : { status: 'mismatch', tick, checksum, consensus: candidate };
      }
    }
    // No majority yet. If everyone has reported and still no
    // majority, the tick is disputed: minority claims cannot be
    // identified, so record no strikes and report pending-complete
    // via needed=received; callers treat absence of consensus as a
    // desync to investigate, not proof against any one player.
    return { status: 'pending', tick, received: atTick.size, needed: this.players.size };
  }
}
