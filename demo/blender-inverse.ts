import { syntheticCapture, inverseRenderExport, animateRecoveredLight,
  exportInverseBundle, blendToScene, sampleTransform,
  unifiedPipeline, exportUnifiedBundle } from '../src/blender/index.js';

const { capture, truth } = syntheticCapture(96, 72);
const result = inverseRenderExport(capture);
animateRecoveredLight(result, 4, 1.5);
const bundle = exportInverseBundle(result, 'inverse-recovered.blend');
const posErr = Math.hypot(...result.light.position.map((v, i) => v - truth.lightPosition[i]));
document.getElementById('stats')!.textContent =
  `light position error ${posErr.toFixed(3)}  intensity ${result.light.intensity.toFixed(3)} (truth ${truth.intensity})\n` +
  `ambient ${result.light.ambient.toFixed(3)} (truth ${truth.ambient})  image RMSE ${result.errors.imageRmse.toExponential(2)}\n` +
  `coverage ${result.errors.coverage}  reprojection RMSE ${result.errors.reprojectionRmse.toExponential(2)} px`;
const download = (name: string, data: BlobPart, type: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click();
};
document.getElementById('glb')!.onclick = () =>
  download('inverse-recovered.glb', bundle.glb as BlobPart, 'model/gltf-binary');
document.getElementById('bpy')!.onclick = () =>
  download('reconstruct_inverse.py', bundle.blenderScript, 'text/x-python');
document.getElementById('json')!.onclick = () =>
  download('inverse-scene.json', bundle.sceneJson, 'application/json');
document.getElementById('blend')!.onchange = async (e: any) => {
  const file = e.target.files[0]; if (!file) return;
  const scene = blendToScene(new Uint8Array(await file.arrayBuffer()));
  document.getElementById('stats')!.textContent =
    `imported .blend: ${scene.objects.length} objects ` +
    scene.objects.map(o => o.name).join(', ');
};
const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const mesh = result.scene.objects.find(o => o.type === 'mesh')!.mesh!;
const lightObj = result.scene.objects.find(o => o.type === 'light')!;
function frame(now: number) {
  canvas.width = innerWidth; canvas.height = innerHeight;
  ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const lp = sampleTransform(lightObj, (now / 1000) % 4).position;
  const scale = Math.min(canvas.width, canvas.height) / 7;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const [x, y, z] = [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]];
    const l = [lp[0] - x, lp[1] - y, lp[2] - z];
    const ll = Math.hypot(...l) || 1;
    const shade = result.light.ambient + result.light.intensity * Math.max(0, l[2] / ll);
    const r = Math.min(255, mesh.colors[i] * shade * 255);
    const g = Math.min(255, mesh.colors[i + 1] * shade * 255);
    const b = Math.min(255, mesh.colors[i + 2] * shade * 255);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(canvas.width / 2 + x * scale, canvas.height / 2 - y * scale, 5, 5);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Unified pipeline (v3.8.0): captures in, inverse scene + playable BSP level out.
const caps = [[-2,1,1],[0,2,1],[2,1.5,1]].map(lp => syntheticCapture(64,48,lp as any).capture);
const unified = unifiedPipeline({ kind: 'captures', captures: caps, times: [0,1,2] });
const ub = exportUnifiedBundle(unified, 'unified.blend');
const cert = unified.certificate;
document.getElementById('unified')!.textContent =
  `UNIFIED v3.8.0: brushes ${cert.brushes}  BSP leaves ${cert.bsp.leaves} depth ${cert.bsp.depth}\n` +
  `entities ${cert.entities}  animation channels ${cert.animationChannels}\n` +
  `image RMSE ${cert.imageRmse.toExponential(2)}  playable collisions ${cert.playable.collisions} trigger ${cert.playable.triggerEntered}`;
document.getElementById('uglb')!.onclick = () =>
  download('unified.glb', ub.glb as BlobPart, 'model/gltf-binary');
document.getElementById('ulevel')!.onclick = () =>
  download('unified-level.json', ub.levelJson, 'application/json');
document.getElementById('ucert')!.onclick = () =>
  download('unified-certificate.json', ub.unifiedJson, 'application/json');
