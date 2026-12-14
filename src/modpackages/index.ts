// Mod package format. Packages are declarative data only: a manifest,
// dependency declarations, explicit permissions, and bounded actions.
// No package code is evaluated. The engine validates every manifest,
// resolves a deterministic load order, then applies only the actions
// covered by granted permissions.
export type ModPermission = 'spawn-entity' | 'recolor-entity' | 'emit-event';
export type ModEntityKind = 'banner' | 'landmark' | 'gate' | 'quest-marker' | 'portal' | 'tree' | 'voxel';
export interface ModDependency { id: string; version: string }
export type ModAction =
  | { type: 'spawn-entity'; entity: { id: string; kind: ModEntityKind; position: [number, number, number]; scale: [number, number, number]; color: { r: number; g: number; b: number } } }
  | { type: 'recolor-entity'; entityId: string; color: { r: number; g: number; b: number } }
  | { type: 'emit-event'; message: string };
export interface ModManifest {
  format: 'ppe-mod/1';
  id: string;
  name: string;
  version: string;
  engine: string;
  dependencies: ModDependency[];
  loadAfter: string[];
  permissions: ModPermission[];
  actions: ModAction[];
}
export interface ModValidation { valid: boolean; errors: string[] }
export interface ModResolution {
  valid: boolean;
  order: string[];
  manifests: ModManifest[];
  errors: string[];
}
export interface ModEntity {
  id: string; kind: string; position: [number, number, number];
  scale: [number, number, number]; color: { r: number; g: number; b: number };
  zone?: string; solid: boolean;
}
export interface ModApplyResult<T extends ModEntity> {
  entities: T[];
  events: string[];
  applied: string[];
  spawned: string[];
  recolored: string[];
  rejected: string[];
}

const PERMISSIONS = new Set<ModPermission>(['spawn-entity', 'recolor-entity', 'emit-event']);
const KINDS = new Set<ModEntityKind>(['banner', 'landmark', 'gate', 'quest-marker', 'portal', 'tree', 'voxel']);
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_RE = /^\d+\.\d+\.\d+$/;

export function parseVersion(version: string): [number, number, number] | null {
  if (!VERSION_RE.test(version)) return null;
  const [a, b, c] = version.split('.').map(Number);
  return [a, b, c];
}
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a), pb = parseVersion(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}
export function satisfiesVersion(actual: string, requirement: string): boolean {
  // Supported forms: exact, >=x.y.z, ^x.y.z (same major, not older).
  if (requirement.startsWith('>=')) return compareVersions(actual, requirement.slice(2)) >= 0;
  if (requirement.startsWith('^')) {
    const base = requirement.slice(1);
    const pa = parseVersion(actual), pb = parseVersion(base);
    return !!pa && !!pb && pa[0] === pb[0] && compareVersions(actual, base) >= 0;
  }
  return actual === requirement;
}
function validColor(color: { r: number; g: number; b: number }): boolean {
  return [color?.r, color?.g, color?.b].every(v => Number.isInteger(v) && v >= 0 && v <= 255);
}
function validVec3(v: [number, number, number], min: number, max: number): boolean {
  return Array.isArray(v) && v.length === 3 && v.every(x => Number.isFinite(x) && x >= min && x <= max);
}

export function validateModManifest(manifest: ModManifest, engineVersion = '3.31.0'): ModValidation {
  const errors: string[] = [];
  if (!manifest || typeof manifest !== 'object') return { valid: false, errors: ['manifest is not an object'] };
  if ((manifest as unknown as Record<string, unknown>).script !== undefined) errors.push('script fields are not permitted');
  if (manifest.format !== 'ppe-mod/1') errors.push('format must be ppe-mod/1');
  if (!ID_RE.test(manifest.id ?? '')) errors.push('id must be lowercase kebab-case');
  if (!manifest.name?.trim()) errors.push('name is required');
  if (!parseVersion(manifest.version ?? '')) errors.push('version must be x.y.z');
  if (!manifest.engine || !satisfiesVersion(engineVersion, manifest.engine)) errors.push(`engine ${engineVersion} does not satisfy ${manifest.engine}`);
  const permissions = new Set(manifest.permissions ?? []);
  for (const permission of permissions) if (!PERMISSIONS.has(permission)) errors.push(`unknown permission ${permission}`);
  for (const dep of manifest.dependencies ?? []) {
    if (!ID_RE.test(dep.id ?? '')) errors.push(`invalid dependency id ${dep.id}`);
    if (dep.id === manifest.id) errors.push('mod cannot depend on itself');
  }
  const spawned = new Set<string>();
  for (const action of manifest.actions ?? []) {
    if (!PERMISSIONS.has(action.type as ModPermission)) { errors.push(`unknown action ${String(action.type)}`); continue; }
    if (!permissions.has(action.type as ModPermission)) errors.push(`action ${action.type} lacks permission`);
    if (action.type === 'spawn-entity') {
      const e = action.entity;
      if (!ID_RE.test(e?.id ?? '')) errors.push(`invalid spawned entity id ${e?.id}`);
      if (spawned.has(e?.id)) errors.push(`duplicate spawned entity ${e?.id}`);
      spawned.add(e?.id);
      if (!KINDS.has(e?.kind)) errors.push(`entity kind ${e?.kind} is not mod-spawnable`);
      if (!validVec3(e?.position, -140, 140)) errors.push(`entity ${e?.id} position out of bounds`);
      if (!validVec3(e?.scale, 0.1, 24)) errors.push(`entity ${e?.id} scale out of bounds`);
      if (!validColor(e?.color)) errors.push(`entity ${e?.id} color out of bounds`);
    } else if (action.type === 'recolor-entity') {
      if (!action.entityId) errors.push('recolor action requires entityId');
      if (!validColor(action.color)) errors.push(`recolor ${action.entityId} color out of bounds`);
    } else if (action.type === 'emit-event') {
      if (!action.message?.trim() || action.message.length > 180) errors.push('event message must be 1 to 180 characters');
    }
  }
  return { valid: errors.length === 0, errors };
}

export function resolveModLoadOrder(manifests: ModManifest[], engineVersion = '3.31.0'): ModResolution {
  const errors: string[] = [];
  const byId = new Map<string, ModManifest>();
  for (const manifest of manifests) {
    const validation = validateModManifest(manifest, engineVersion);
    if (!validation.valid) errors.push(...validation.errors.map(e => `${manifest?.id ?? 'unknown'}: ${e}`));
    if (byId.has(manifest.id)) errors.push(`duplicate mod id ${manifest.id}`);
    else byId.set(manifest.id, manifest);
  }
  for (const manifest of manifests) {
    for (const dep of manifest.dependencies ?? []) {
      const found = byId.get(dep.id);
      if (!found) errors.push(`${manifest.id}: missing dependency ${dep.id}`);
      else if (!satisfiesVersion(found.version, dep.version)) errors.push(`${manifest.id}: dependency ${dep.id} ${found.version} does not satisfy ${dep.version}`);
    }
    for (const after of manifest.loadAfter ?? []) {
      if (after !== manifest.id && !byId.has(after)) errors.push(`${manifest.id}: loadAfter target ${after} is not installed`);
    }
  }
  if (errors.length) return { valid: false, order: [], manifests: [], errors };

  const indegree = new Map<string, number>();
  const outgoing = new Map<string, string[]>();
  for (const id of byId.keys()) { indegree.set(id, 0); outgoing.set(id, []); }
  const link = (before: string, after: string) => {
    if (before === after || outgoing.get(before)!.includes(after)) return;
    outgoing.get(before)!.push(after);
    indegree.set(after, (indegree.get(after) ?? 0) + 1);
  };
  for (const manifest of manifests) {
    for (const dep of manifest.dependencies) link(dep.id, manifest.id);
    for (const after of manifest.loadAfter) link(after, manifest.id);
  }
  const ready = [...byId.keys()].filter(id => indegree.get(id) === 0).sort();
  const order: string[] = [];
  while (ready.length) {
    const id = ready.shift()!;
    order.push(id);
    for (const next of outgoing.get(id)!.sort()) {
      indegree.set(next, (indegree.get(next) ?? 0) - 1);
      if (indegree.get(next) === 0) { ready.push(next); ready.sort(); }
    }
  }
  if (order.length !== byId.size) {
    const cyclic = [...byId.keys()].filter(id => !order.includes(id)).sort();
    return { valid: false, order: [], manifests: [], errors: [`dependency cycle involving ${cyclic.join(', ')}`] };
  }
  return { valid: true, order, manifests: order.map(id => byId.get(id)!), errors: [] };
}

export function applyMods<T extends ModEntity>(baseEntities: T[], resolution: ModResolution): ModApplyResult<T> {
  const entities = baseEntities.map(e => ({ ...e, position: [...e.position] as [number, number, number], scale: [...e.scale] as [number, number, number], color: { ...e.color } }));
  const events: string[] = [];
  const applied: string[] = [];
  const spawned: string[] = [];
  const recolored: string[] = [];
  const rejected: string[] = [];
  if (!resolution.valid) return { entities, events, applied, spawned, recolored, rejected: [...resolution.errors] };
  for (const manifest of resolution.manifests) {
    const permissions = new Set(manifest.permissions);
    for (const action of manifest.actions) {
      if (!permissions.has(action.type)) { rejected.push(`${manifest.id}: ${action.type} not permitted`); continue; }
      if (action.type === 'spawn-entity') {
        if (entities.some(e => e.id === action.entity.id)) { rejected.push(`${manifest.id}: entity ${action.entity.id} already exists`); continue; }
        entities.push({ ...action.entity, position: [...action.entity.position], scale: [...action.entity.scale], color: { ...action.entity.color }, solid: false } as T);
        spawned.push(action.entity.id);
      } else if (action.type === 'recolor-entity') {
        const entity = entities.find(e => e.id === action.entityId);
        if (!entity) { rejected.push(`${manifest.id}: recolor target ${action.entityId} missing`); continue; }
        entity.color = { ...action.color };
        recolored.push(action.entityId);
      } else {
        events.push(action.message);
      }
    }
    applied.push(manifest.id);
  }
  return { entities, events, applied, spawned, recolored, rejected };
}

export const SAMPLE_MODS: ModManifest[] = [
  {
    format: 'ppe-mod/1', id: 'district-banners', name: 'District Banners', version: '1.1.0', engine: '^3.31.0',
    dependencies: [{ id: 'frozen-beacons', version: '>=1.0.0' }], loadAfter: [],
    permissions: ['spawn-entity', 'emit-event'],
    actions: [
      { type: 'spawn-entity', entity: { id: 'mod-banner-west', kind: 'banner', position: [-7, 5, 25], scale: [1.4, 7, 0.35], color: { r: 56, g: 189, b: 248 } } },
      { type: 'spawn-entity', entity: { id: 'mod-banner-east', kind: 'banner', position: [7, 5, 25], scale: [1.4, 7, 0.35], color: { r: 249, g: 115, b: 22 } } },
      { type: 'emit-event', message: 'Mod district-banners placed two banners at spawn.' },
    ],
  },
  {
    format: 'ppe-mod/1', id: 'frozen-beacons', name: 'Frozen Beacons', version: '1.0.0', engine: '^3.31.0',
    dependencies: [], loadAfter: [],
    permissions: ['spawn-entity', 'recolor-entity', 'emit-event'],
    actions: [
      { type: 'spawn-entity', entity: { id: 'mod-beacon-spawn', kind: 'landmark', position: [0, 9, 18], scale: [4.2, 4.2, 4.2], color: { r: 125, g: 211, b: 252 } } },
      { type: 'recolor-entity', entityId: 'gate', color: { r: 56, g: 189, b: 248 } },
      { type: 'emit-event', message: 'Mod frozen-beacons lit the spawn beacon and recolored the gate.' },
    ],
  },
];
