// Blender port for PPE: code from browser-mobile-3d-scene-editor (same
// author) updated into the engine so PPE saves Blender scenes, inverse
// renderings, and animations. See BLENDER-PORT.md.
export * from './scene.js';
export * from './glb.js';
export * from './bpy.js';
export * from './inverse.js';
export * from './bsp-inverse.js';
export * from './unified.js';
export { parseBlend } from './blend.js';
import { parseBlend } from './blend.js';
import { Scene, Vec3, makeObject, makeScene } from './scene.js';

/** Import a .blend file into an editable PPE Scene (geometry, transforms,
 *  cameras, lights, armatures). Modifiers/nodes/shape keys not reconstructed. */
export function blendToScene(bytes: Uint8Array): Scene {
  const parsed = parseBlend(bytes);
  const scene = makeScene();
  const meshByName = new Map<string, any>();
  for (const m of parsed.meshes) if (m.geometry) meshByName.set(m.name, m.geometry);
  const armature = parsed.armatures[0]
    ? { bones: parsed.armatures[0].bones.map((b: any) => ({
        name: b.name, head: b.head as Vec3, tail: b.tail as Vec3,
        parent: b.parent ?? null })) } : null;
  let armatureAttached = false;
  for (const o of parsed.objects) {
    const type = o.type === 'camera' ? 'camera' : o.type === 'light' ? 'light' : 'mesh';
    const geo = o.dataName ? meshByName.get(o.dataName) : null;
    if (type === 'mesh' && !geo) continue;
    const obj = makeObject(o.name, type as any, geo ? {
      positions: geo.positions, indices: geo.indices,
      colors: geo.colors ?? new Float32Array(geo.positions.length).fill(0.85),
      uvs: geo.uvs ?? new Float32Array(geo.positions.length / 3 * 2) } : null);
    if (o.editorLocation) obj.position = o.editorLocation;
    if (o.editorRotation) obj.rotation = o.editorRotation;
    if (o.editorScale) obj.scale = o.editorScale;
    if (type === 'mesh' && armature && !armatureAttached) {
      obj.armature = armature; armatureAttached = true;
    }
    scene.objects.push(obj);
  }
  return scene;
}
