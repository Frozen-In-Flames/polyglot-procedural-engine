// Unified editor core: one project model with selection, gizmo
// transforms, inspector fields, timeline keyframes, undo/redo.
// Rendering hosts (browser demo, WebXR) draw this state; the state
// itself is deterministic and testable headlessly.
export interface EditorEntity { id: string; kind: string; position: [number, number, number];
  rotationDeg: [number, number, number]; scale: [number, number, number]; props: Record<string, unknown>; }
export interface Keyframe { entityId: string; t: number; position: [number, number, number]; }
const clone = <T>(x: T): T => structuredClone(x);
export class ProjectEditor {
  entities = new Map<string, EditorEntity>();
  selectedId: string | null = null;
  keyframes: Keyframe[] = [];
  private undoStack: string[] = []; private redoStack: string[] = [];
  constructor(readonly name = 'Untitled PPE Project', readonly seed = 1) {}
  private snapshot() { return JSON.stringify({ e: [...this.entities.values()], s: this.selectedId, k: this.keyframes }); }
  private restore(s: string) { const d = JSON.parse(s); this.entities = new Map(d.e.map((e: EditorEntity) => [e.id, e])); this.selectedId = d.s; this.keyframes = d.k; }
  private commit() { this.undoStack.push(this.snapshot()); if (this.undoStack.length > 200) this.undoStack.shift(); this.redoStack = []; }
  add(e: EditorEntity) { if (this.entities.has(e.id)) throw new Error(`duplicate entity ${e.id}`); this.commit(); this.entities.set(e.id, clone(e)); this.selectedId = e.id; return e; }
  remove(id: string) { if (!this.entities.has(id)) return false; this.commit(); this.entities.delete(id); this.keyframes = this.keyframes.filter(k => k.entityId !== id); if (this.selectedId === id) this.selectedId = null; return true; }
  select(id: string | null) { if (id !== null && !this.entities.has(id)) throw new Error(`unknown entity ${id}`); this.selectedId = id; }
  /** Gizmo transform with optional grid/angle snapping. */
  transform(id: string, patch: Partial<Pick<EditorEntity, 'position' | 'rotationDeg' | 'scale'>>, snap = 0) {
    const e = this.entities.get(id); if (!e) throw new Error(`unknown entity ${id}`);
    this.commit();
    const sn = (v: number) => snap > 0 ? Math.round(v / snap) * snap : v;
    if (patch.position) e.position = patch.position.map(sn) as [number, number, number];
    if (patch.rotationDeg) e.rotationDeg = patch.rotationDeg.map(sn) as [number, number, number];
    if (patch.scale) e.scale = patch.scale.map(v => Math.max(0.001, v)) as [number, number, number];
    return clone(e);
  }
  inspector(id: string) { const e = this.entities.get(id); if (!e) throw new Error(`unknown entity ${id}`);
    return [ { field: 'position', value: [...e.position] }, { field: 'rotationDeg', value: [...e.rotationDeg] },
      { field: 'scale', value: [...e.scale] }, ...Object.entries(e.props).map(([field, value]) => ({ field, value })) ]; }
  setProp(id: string, field: string, value: unknown) { const e = this.entities.get(id); if (!e) throw new Error(`unknown entity ${id}`); this.commit(); e.props[field] = value; }
  addKeyframe(entityId: string, t: number) { const e = this.entities.get(entityId); if (!e) throw new Error(`unknown entity ${entityId}`);
    this.commit(); this.keyframes = this.keyframes.filter(k => !(k.entityId === entityId && k.t === t));
    this.keyframes.push({ entityId, t, position: [...e.position] }); this.keyframes.sort((a, b) => a.t - b.t); }
  sampleTimeline(entityId: string, t: number): [number, number, number] | null {
    const ks = this.keyframes.filter(k => k.entityId === entityId); if (!ks.length) return null;
    if (t <= ks[0].t) return [...ks[0].position];
    if (t >= ks[ks.length - 1].t) return [...ks[ks.length - 1].position];
    for (let i = 1; i < ks.length; i++) if (t <= ks[i].t) { const a = ks[i - 1], b = ks[i], u = (t - a.t) / (b.t - a.t);
      return a.position.map((v, j) => v + (b.position[j] - v) * u) as [number, number, number]; }
    return null;
  }
  undo() { const s = this.undoStack.pop(); if (!s) return false; this.redoStack.push(this.snapshot()); this.restore(s); return true; }
  redo() { const s = this.redoStack.pop(); if (!s) return false; this.undoStack.push(this.snapshot()); this.restore(s); return true; }
  exportProject() { return { format: 'ppe-editor-project/1', name: this.name, seed: this.seed,
    entities: [...this.entities.values()].map(clone), keyframes: clone(this.keyframes) }; }
}
