// creation/project.ts - project, scene, template, and play-in-editor
// foundation for the creation suite (polyglot-project/1).
//
// A project is the authoring document a creator edits. It sits ON
// the canonical world contract (seed + parameter sheet + op log),
// never beside it: every edit is an op appended to the contract log,
// so a saved project replays to the identical scene and the project
// file stays merge-friendly canonical JSON with a schema version.
// Zero assets: entities are math (kind + transform + parameters),
// generated at runtime, never loaded from asset files.

import {
  appendOp, canonicalStringify, contractHash, createContract,
  parseContract, stateHash, type JsonValue, type WorldContract,
} from '../contract/index.js';

export const PROJECT_FORMAT = 'polyglot-project/1';

export interface EntityTemplate {
  templateId: string;
  kind: string;
  /** Parameter defaults copied into each instance. */
  params: { [key: string]: JsonValue };
}

export interface SceneEntity {
  /** Stable id: survives rename/move of the scene or project. */
  id: string;
  templateId: string;
  position: [number, number, number];
  params: { [key: string]: JsonValue };
}

export interface Scene {
  sceneId: string;
  name: string;
  entities: SceneEntity[];
}

export interface Project {
  format: typeof PROJECT_FORMAT;
  name: string;
  seed: number;
  templates: EntityTemplate[];
  scenes: Scene[];
  activeSceneId: string;
  contract: WorldContract;
}

const clone = <T>(x: T): T => structuredClone(x);

export function createProject(name: string, seed: number): Project {
  const contract = createContract(seed, {
    world: { project: name },
    systems: { creation: PROJECT_FORMAT },
  });
  return {
    format: PROJECT_FORMAT, name, seed,
    templates: [], scenes: [{ sceneId: 'scene-1', name: 'Scene 1', entities: [] }],
    activeSceneId: 'scene-1', contract,
  };
}

/** Deterministic id from project state: no clock, no randomness. */
function nextId(project: Project, prefix: string): string {
  let n = project.contract.ops.length + 1;
  const taken = new Set<string>();
  for (const s of project.scenes) { taken.add(s.sceneId); for (const e of s.entities) taken.add(e.id); }
  for (const t of project.templates) taken.add(t.templateId);
  while (taken.has(`${prefix}-${n}`)) n++;
  return `${prefix}-${n}`;
}

function tick(project: Project): number { return project.contract.ops.length; }

export class CreationSession {
  project: Project;
  private undoStack: string[] = [];
  private redoStack: string[] = [];
  /** Play-in-editor state: playing runs the same scene the editor edits. */
  pie: { playing: boolean; tick: number } = { playing: false, tick: 0 };
  /** Profiler counters, measured by the host each frame. */
  profile = { frames: 0, frameMsTotal: 0, entitiesDrawn: 0 };

  constructor(project: Project) { this.project = parseProject(project); }

  private snapshot(): string { return serializeProject(this.project); }
  private commit(op: string, args: { [key: string]: JsonValue }): void {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > 200) this.undoStack.shift();
    this.redoStack = [];
    appendOp(this.project.contract, { t: tick(this.project), op, args });
  }
  undo(): boolean {
    const s = this.undoStack.pop(); if (!s) return false;
    this.redoStack.push(this.snapshot());
    this.project = parseProjectJson(s); return true;
  }
  redo(): boolean {
    const s = this.redoStack.pop(); if (!s) return false;
    this.undoStack.push(this.snapshot());
    this.project = parseProjectJson(s); return true;
  }
  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }

  scene(sceneId = this.project.activeSceneId): Scene {
    const s = this.project.scenes.find((x) => x.sceneId === sceneId);
    if (!s) throw new Error(`creation: unknown scene ${sceneId}`);
    return s;
  }
  addScene(name: string): Scene {
    const sceneId = nextId(this.project, 'scene');
    this.commit('creation.add-scene', { sceneId, name });
    const scene: Scene = { sceneId, name, entities: [] };
    this.project.scenes.push(scene);
    return clone(scene);
  }
  setActiveScene(sceneId: string): void {
    this.scene(sceneId);
    this.commit('creation.active-scene', { sceneId });
    this.project.activeSceneId = sceneId;
  }
  addTemplate(kind: string, params: { [key: string]: JsonValue } = {}): EntityTemplate {
    const templateId = nextId(this.project, 'template');
    this.commit('creation.add-template', { templateId, kind });
    const template: EntityTemplate = { templateId, kind, params: clone(params) };
    this.project.templates.push(template);
    return clone(template);
  }
  /** Instantiate a template into the active scene (live edit, PIE-safe). */
  place(templateId: string, position: [number, number, number]): SceneEntity {
    const template = this.project.templates.find((t) => t.templateId === templateId);
    if (!template) throw new Error(`creation: unknown template ${templateId}`);
    const id = nextId(this.project, 'entity');
    this.commit('creation.place', { id, templateId, x: position[0], y: position[1], z: position[2] });
    const entity: SceneEntity = { id, templateId, position: [...position], params: clone(template.params) };
    this.scene().entities.push(entity);
    return clone(entity);
  }
  move(entityId: string, position: [number, number, number]): SceneEntity {
    const entity = this.scene().entities.find((e) => e.id === entityId);
    if (!entity) throw new Error(`creation: unknown entity ${entityId}`);
    this.commit('creation.move', { id: entityId, x: position[0], y: position[1], z: position[2] });
    entity.position = [...position];
    return clone(entity);
  }
  remove(entityId: string): boolean {
    const scene = this.scene();
    if (!scene.entities.some((e) => e.id === entityId)) return false;
    this.commit('creation.remove', { id: entityId });
    scene.entities = scene.entities.filter((e) => e.id !== entityId);
    return true;
  }
  setParam(entityId: string, field: string, value: JsonValue): void {
    const entity = this.scene().entities.find((e) => e.id === entityId);
    if (!entity) throw new Error(`creation: unknown entity ${entityId}`);
    this.commit('creation.set-param', { id: entityId, field, value });
    entity.params[field] = clone(value);
  }

  // Play-in-editor: play/pause/step over the live edited scene.
  play(): void { this.pie.playing = true; }
  pause(): void { this.pie.playing = false; }
  step(frames = 1): number { this.pie.tick += frames; return this.pie.tick; }
  recordFrame(frameMs: number, entitiesDrawn: number): void {
    this.profile.frames++;
    this.profile.frameMsTotal += frameMs;
    this.profile.entitiesDrawn = entitiesDrawn;
  }
  profileSummary(): { frames: number; avgFrameMs: number; fps: number; entitiesDrawn: number } {
    const avg = this.profile.frames ? this.profile.frameMsTotal / this.profile.frames : 0;
    return { frames: this.profile.frames, avgFrameMs: avg,
      fps: avg > 0 ? 1000 / avg : 0, entitiesDrawn: this.profile.entitiesDrawn };
  }
  /** Scene identity for replay parity checks. */
  sceneHash(): string {
    return stateHash({ scenes: this.project.scenes, templates: this.project.templates,
      contract: contractHash(this.project.contract) });
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Validate a project document. Nothing is coerced. */
export function parseProject(data: unknown): Project {
  if (!isRecord(data)) throw new Error('creation: project is not an object');
  if (data.format !== PROJECT_FORMAT) {
    throw new Error(`creation: format must be "${PROJECT_FORMAT}"`);
  }
  if (typeof data.name !== 'string' || !data.name) throw new Error('creation: name required');
  if (typeof data.seed !== 'number' || !Number.isFinite(data.seed)) {
    throw new Error('creation: seed must be a finite number');
  }
  if (!Array.isArray(data.templates) || !Array.isArray(data.scenes) || data.scenes.length === 0) {
    throw new Error('creation: templates and at least one scene required');
  }
  const contract = parseContract(data.contract);
  if (contract.seed !== data.seed) throw new Error('creation: contract seed differs from project seed');
  const project = clone(data) as unknown as Project;
  project.contract = contract;
  const ids = new Set<string>();
  for (const t of project.templates) {
    if (!t.templateId || ids.has(t.templateId)) throw new Error(`creation: duplicate template ${t.templateId}`);
    ids.add(t.templateId);
  }
  for (const s of project.scenes) {
    if (!s.sceneId || ids.has(s.sceneId)) throw new Error(`creation: duplicate scene ${s.sceneId}`);
    ids.add(s.sceneId);
    for (const e of s.entities) {
      if (!e.id || ids.has(e.id)) throw new Error(`creation: duplicate entity ${e.id}`);
      ids.add(e.id);
      if (!project.templates.some((t) => t.templateId === e.templateId)) {
        throw new Error(`creation: entity ${e.id} references unknown template ${e.templateId}`);
      }
    }
  }
  if (!project.scenes.some((s) => s.sceneId === project.activeSceneId)) {
    throw new Error('creation: activeSceneId does not name a scene');
  }
  return project;
}

export function serializeProject(project: Project): string {
  return canonicalStringify(parseProject(project));
}
export function parseProjectJson(text: string): Project {
  return parseProject(JSON.parse(text));
}

/**
 * Cook a project for release: gather only referenced templates,
 * strip editor history (the op log stays as the replay unit),
 * and emit the standalone package document a player loads.
 */
export function cookProject(project: Project): {
  format: 'polyglot-package/1'; name: string; seed: number;
  templates: EntityTemplate[]; scenes: Scene[]; activeSceneId: string;
  contract: WorldContract; hash: string;
} {
  const p = parseProject(project);
  const used = new Set<string>();
  for (const s of p.scenes) for (const e of s.entities) used.add(e.templateId);
  const cooked = {
    format: 'polyglot-package/1' as const, name: p.name, seed: p.seed,
    templates: p.templates.filter((t) => used.has(t.templateId)),
    scenes: p.scenes, activeSceneId: p.activeSceneId, contract: p.contract,
    hash: '',
  };
  const { hash: _hash, ...unsigned } = cooked;
  cooked.hash = stateHash(unsigned);
  return cooked;
}
