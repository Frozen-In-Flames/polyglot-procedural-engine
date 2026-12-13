// Gameplay systems + dialogue/lip-sync runtime. Deterministic,
// data-driven, no assets: rules a guided template can wire directly.
export class Inventory {
  private items = new Map<string, number>();
  constructor(readonly capacity = 99) {}
  add(id: string, n = 1) { const cur = this.items.get(id) ?? 0; const total = [...this.items.values()].reduce((a, b) => a + b, 0);
    if (n <= 0 || total + n > this.capacity) return false; this.items.set(id, cur + n); return true; }
  remove(id: string, n = 1) { const cur = this.items.get(id) ?? 0; if (cur < n) return false;
    if (cur === n) this.items.delete(id); else this.items.set(id, cur - n); return true; }
  count(id: string) { return this.items.get(id) ?? 0; }
  list() { return [...this.items.entries()].map(([id, count]) => ({ id, count })); }
}
export class Combatant {
  hp: number; alive = true;
  constructor(readonly id: string, readonly maxHp = 100, readonly armor = 0) { this.hp = maxHp; }
  damage(amount: number) { if (!this.alive) return 0; const dealt = Math.max(0, amount - this.armor);
    this.hp = Math.max(0, this.hp - dealt); if (this.hp === 0) this.alive = false; return dealt; }
  heal(amount: number) { if (!this.alive) return 0; const before = this.hp; this.hp = Math.min(this.maxHp, this.hp + amount); return this.hp - before; }
}
export type QuestState = 'locked' | 'available' | 'active' | 'complete' | 'failed';
export class QuestLog {
  private quests = new Map<string, { state: QuestState; objectives: Map<string, boolean>; requires: string[] }>();
  define(id: string, objectives: string[], requires: string[] = []) {
    this.quests.set(id, { state: requires.length ? 'locked' : 'available', objectives: new Map(objectives.map(o => [o, false])), requires }); }
  private refresh() { for (const q of this.quests.values()) if (q.state === 'locked' && q.requires.every(r => this.quests.get(r)?.state === 'complete')) q.state = 'available'; }
  accept(id: string) { this.refresh(); const q = this.quests.get(id); if (!q || q.state !== 'available') return false; q.state = 'active'; return true; }
  completeObjective(id: string, objective: string) { const q = this.quests.get(id);
    if (!q || q.state !== 'active' || !q.objectives.has(objective)) return false;
    q.objectives.set(objective, true);
    if ([...q.objectives.values()].every(Boolean)) { q.state = 'complete'; this.refresh(); } return true; }
  state(id: string) { this.refresh(); return this.quests.get(id)?.state ?? null; }
}
export interface DialogueNode { id: string; speaker: string; text: string; voiceModelId?: string;
  choices?: { label: string; next: string; requiresItem?: string }[]; next?: string; }
export class DialogueRuntime {
  current: DialogueNode | null = null;
  constructor(private nodes: Map<string, DialogueNode>, private inventory?: Inventory) {}
  start(id: string) { const n = this.nodes.get(id); if (!n) throw new Error(`unknown dialogue ${id}`); this.current = n; return n; }
  choices() { return (this.current?.choices ?? []).filter(c => !c.requiresItem || (this.inventory?.count(c.requiresItem) ?? 0) > 0); }
  choose(index: number) { const c = this.choices()[index]; if (!c) return null; return this.start(c.next); }
  advance() { if (!this.current?.next) { this.current = null; return null; } return this.start(this.current.next); }
}
/** Viseme timeline from text: coarse grapheme classes mapped to mouth
 * shapes with timing, for lip-sync of synthesized voice lines. It is a
 * timing/shape scaffold, not a phonetic recognizer. */
export function visemeTimeline(text: string, secondsPerChar = 0.065) {
  const shape = (ch: string): string => {
    if ('bmp'.includes(ch)) return 'closed';
    if ('fv'.includes(ch)) return 'teeth-lip';
    if ('aeiou'.includes(ch)) return ch === 'o' || ch === 'u' ? 'round' : 'open';
    if ('szcj'.includes(ch)) return 'narrow';
    if ('tdnl'.includes(ch)) return 'tongue';
    if (ch === ' ') return 'rest';
    return 'neutral';
  };
  const out: { t: number; duration: number; viseme: string; char: string }[] = [];
  [...text.toLowerCase()].forEach((char, i) => out.push({ t: i * secondsPerChar, duration: secondsPerChar, viseme: shape(char), char }));
  return out;
}
export function mouthOpennessAt(timeline: ReturnType<typeof visemeTimeline>, t: number) {
  const v = timeline.find(x => t >= x.t && t < x.t + x.duration);
  const map: Record<string, number> = { closed: 0, rest: 0.05, 'teeth-lip': 0.15, narrow: 0.25, neutral: 0.35, tongue: 0.45, round: 0.55, open: 0.9 };
  return v ? map[v.viseme] ?? 0.3 : 0;
}
