// GLB import/export ported from browser-mobile-3d-scene-editor, extended in
// PPE with glTF animation channels (translation/rotation/scale keyframes)
// so inverse-rendered and authored animation survives the export.
import { Scene, SceneObject, makeObject, computeNormals, meshBounds,
  eulerToQuat, quatToEuler, Vec3 } from './scene.js';

export function exportGLB(scene: Scene): Uint8Array {
  const chunks: Uint8Array[] = []; let byteOffset = 0;
  const bufferViews: any[] = [], accessors: any[] = [], meshes: any[] = [],
    nodes: any[] = [], materials: any[] = [], animations: any[] = [];
  const push = (arr: ArrayBufferView, target?: number): number => {
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const padded = new Uint8Array(Math.ceil(bytes.length / 4) * 4); padded.set(bytes);
    bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.length,
      ...(target ? { target } : {}) });
    chunks.push(padded); byteOffset += padded.length;
    return bufferViews.length - 1;
  };
  const acc = (view: number, compType: number, count: number, type: string,
    min?: number[], max?: number[]): number => {
    accessors.push({ bufferView: view, componentType: compType, count, type,
      ...(min ? { min, max } : {}) });
    return accessors.length - 1;
  };
  const animChannels: any[] = [], animSamplers: any[] = [];
  for (const obj of scene.objects) {
    if (obj.type !== 'mesh' || !obj.mesh) {
      // Camera/light nodes carry animation channels too.
      const nodeIndex = nodes.length;
      nodes.push({ name: obj.name, translation: obj.position,
        rotation: eulerToQuat(obj.rotation), scale: obj.scale,
        extras: { ppeType: obj.type, lightIntensity: obj.lightIntensity, fov: obj.fov } });
      if (obj.keyframes.length > 1) {
        const times = new Float32Array(obj.keyframes.map(k => k.time));
        const timeAcc = acc(push(times), 5126, times.length, 'SCALAR',
          [Math.min(...obj.keyframes.map(k => k.time))],
          [Math.max(...obj.keyframes.map(k => k.time))]);
        const tracks: [string, Float32Array, string][] = [
          ['translation', new Float32Array(obj.keyframes.flatMap(k => k.position)), 'VEC3'],
          ['rotation', new Float32Array(obj.keyframes.flatMap(k => eulerToQuat(k.rotation))), 'VEC4'],
          ['scale', new Float32Array(obj.keyframes.flatMap(k => k.scale)), 'VEC3']];
        for (const [path, values, type] of tracks) {
          const outAcc = acc(push(values), 5126, obj.keyframes.length, type);
          animSamplers.push({ input: timeAcc, output: outAcc, interpolation: 'LINEAR' });
          animChannels.push({ sampler: animSamplers.length - 1,
            target: { node: nodeIndex, path } });
        }
      }
      continue;
    }
    const mesh = obj.mesh, normals = computeNormals(mesh), b = meshBounds(mesh);
    const posAcc = acc(push(mesh.positions, 34962), 5126, mesh.positions.length / 3, 'VEC3', b.min, b.max);
    const norAcc = acc(push(normals, 34962), 5126, normals.length / 3, 'VEC3');
    const colAcc = acc(push(mesh.colors, 34962), 5126, mesh.colors.length / 3, 'VEC3');
    const uvArr = mesh.uvs.length === mesh.positions.length / 3 * 2
      ? mesh.uvs : new Float32Array(mesh.positions.length / 3 * 2);
    const uvAcc = acc(push(uvArr, 34962), 5126, uvArr.length / 2, 'VEC2');
    const idxAcc = acc(push(mesh.indices, 34963), 5125, mesh.indices.length, 'SCALAR');
    materials.push({ name: obj.name + ' material', pbrMetallicRoughness: {
      baseColorFactor: [obj.color[0], obj.color[1], obj.color[2], 1],
      metallicFactor: 0, roughnessFactor: 0.85 }, doubleSided: true });
    meshes.push({ name: obj.name, primitives: [{ attributes: {
      POSITION: posAcc, NORMAL: norAcc, COLOR_0: colAcc, TEXCOORD_0: uvAcc },
      indices: idxAcc, material: materials.length - 1 }] });
    const nodeIndex = nodes.length;
    nodes.push({ name: obj.name, mesh: meshes.length - 1, translation: obj.position,
      rotation: eulerToQuat(obj.rotation), scale: obj.scale });
    if (obj.keyframes.length > 1) {
      const times = new Float32Array(obj.keyframes.map(k => k.time));
      const timeAcc = acc(push(times), 5126, times.length, 'SCALAR',
        [Math.min(...obj.keyframes.map(k => k.time))],
        [Math.max(...obj.keyframes.map(k => k.time))]);
      const tracks: [string, Float32Array, string][] = [
        ['translation', new Float32Array(obj.keyframes.flatMap(k => k.position)), 'VEC3'],
        ['rotation', new Float32Array(obj.keyframes.flatMap(k => eulerToQuat(k.rotation))), 'VEC4'],
        ['scale', new Float32Array(obj.keyframes.flatMap(k => k.scale)), 'VEC3'],
      ];
      for (const [path, values, type] of tracks) {
        const outAcc = acc(push(values), 5126, obj.keyframes.length, type);
        animSamplers.push({ input: timeAcc, output: outAcc, interpolation: 'LINEAR' });
        animChannels.push({ sampler: animSamplers.length - 1,
          target: { node: nodeIndex, path } });
      }
    }
  }
  if (animChannels.length)
    animations.push({ name: 'PPE Animation', channels: animChannels, samplers: animSamplers });
  const binLen = byteOffset;
  const gltf: any = { asset: { version: '2.0', generator: 'polyglot-procedural-engine' },
    scene: 0, scenes: [{ name: 'Scene', nodes: nodes.map((_, i) => i) }],
    nodes, meshes, materials, accessors, bufferViews, buffers: [{ byteLength: binLen }],
    ...(animations.length ? { animations } : {}) };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(gltf));
  const jsonPadded = new Uint8Array(Math.ceil(jsonBytes.length / 4) * 4).fill(0x20);
  jsonPadded.set(jsonBytes);
  const total = 12 + 8 + jsonPadded.length + 8 + binLen;
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jsonPadded.length, true); dv.setUint32(16, 0x4E4F534A, true);
  out.set(jsonPadded, 20);
  const binStart = 20 + jsonPadded.length;
  dv.setUint32(binStart, binLen, true); dv.setUint32(binStart + 4, 0x004E4942, true);
  let off = binStart + 8; for (const c of chunks) { out.set(c, off); off += c.length; }
  return out;
}

export function importGLB(bytes: Uint8Array): SceneObject[] {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Not a GLB file (bad magic)');
  let off = 12, json: any = null, bin: Uint8Array | null = null;
  while (off < bytes.length) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    const data = bytes.subarray(off + 8, off + 8 + len);
    if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(data));
    else if (type === 0x004E4942) bin = data;
    off += 8 + len;
  }
  if (!json || !bin) throw new Error('GLB missing JSON or BIN chunk');
  const readAccessor = (idx: number): any => {
    const a = json.accessors[idx], bv = json.bufferViews[a.bufferView];
    const comp: any = ({ 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array } as any)[a.componentType];
    const ncomp = ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 } as any)[a.type];
    const start = (bv.byteOffset || 0) + (a.byteOffset || 0);
    return new comp(bin!.buffer, bin!.byteOffset + start, a.count * ncomp);
  };
  const objects: SceneObject[] = [];
  const nodeToObject = new Map<number, SceneObject>();
  (json.nodes || []).forEach((node: any, nodeIdx: number) => {
    if (node.mesh === undefined) return;
    const gltfMesh = json.meshes[node.mesh];
    for (const prim of gltfMesh.primitives) {
      const positions = new Float32Array(readAccessor(prim.attributes.POSITION));
      const indices = prim.indices !== undefined
        ? new Uint32Array(readAccessor(prim.indices))
        : Uint32Array.from({ length: positions.length / 3 }, (_, i) => i);
      let colors: Float32Array;
      if (prim.attributes.COLOR_0 !== undefined) {
        const raw = readAccessor(prim.attributes.COLOR_0);
        const n = positions.length / 3; colors = new Float32Array(n * 3);
        const comp = json.accessors[prim.attributes.COLOR_0].type === 'VEC4' ? 4 : 3;
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) colors[i * 3 + k] = raw[i * comp + k];
      } else colors = new Float32Array(positions.length).fill(0.85);
      const uvs = prim.attributes.TEXCOORD_0 !== undefined
        ? new Float32Array(readAccessor(prim.attributes.TEXCOORD_0))
        : new Float32Array(positions.length / 3 * 2);
      const obj = makeObject(node.name || gltfMesh.name || 'Imported', 'mesh',
        { positions, colors, indices, uvs });
      obj.position = (node.translation || [0, 0, 0]) as Vec3;
      obj.scale = (node.scale || [1, 1, 1]) as Vec3;
      obj.rotation = quatToEuler(node.rotation || [0, 0, 0, 1]);
      const bc = json.materials?.[prim.material]?.pbrMetallicRoughness?.baseColorFactor;
      if (bc) obj.color = [bc[0], bc[1], bc[2]];
      objects.push(obj); nodeToObject.set(nodeIdx, obj);
    }
  });
  // Animation channels back into keyframes.
  for (const anim of json.animations || []) {
    const perNode = new Map<number, Map<number, any>>();
    for (const ch of anim.channels) {
      const sampler = anim.samplers[ch.sampler];
      const times = readAccessor(sampler.input), values = readAccessor(sampler.output);
      const ncomp = ch.target.path === 'rotation' ? 4 : 3;
      if (!perNode.has(ch.target.node)) perNode.set(ch.target.node, new Map());
      const byTime = perNode.get(ch.target.node)!;
      for (let i = 0; i < times.length; i++) {
        if (!byTime.has(times[i])) byTime.set(times[i], { time: times[i] });
        byTime.get(times[i])[ch.target.path] =
          Array.from(values.subarray(i * ncomp, i * ncomp + ncomp));
      }
    }
    for (const [nodeIdx, byTime] of perNode) {
      const obj = nodeToObject.get(nodeIdx); if (!obj) continue;
      obj.keyframes = [...byTime.values()].sort((a, b) => a.time - b.time).map(k => ({
        time: k.time,
        position: (k.translation || obj.position) as Vec3,
        rotation: k.rotation ? quatToEuler(k.rotation) : obj.rotation,
        scale: (k.scale || obj.scale) as Vec3,
      }));
    }
  }
  if (!objects.length) throw new Error('GLB contains no mesh nodes');
  return objects;
}
