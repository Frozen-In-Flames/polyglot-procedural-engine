// Probe-based global illumination (clean-room, original code):
// irradiance probes on a grid, spherical-harmonics-lite (ambient +
// dominant direction), trilinear interpolation with occlusion weight.
export type Vec3 = [number, number, number];
export interface Probe { position: Vec3; ambient: Vec3; direction: Vec3; dominant: Vec3; intensity: number; }
export class ProbeField {
  probes: Probe[] = [];
  constructor(readonly boundsMin: Vec3, readonly boundsMax: Vec3,
      readonly resolution: [number, number, number]) {}
  /** Bake from a radiance function: sample 6 axis directions per probe. */
  bake(radiance: (origin: Vec3, dir: Vec3) => Vec3) {
    this.probes = [];
    const dirs: Vec3[] = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
    for (let iz = 0; iz < this.resolution[2]; iz++)
    for (let iy = 0; iy < this.resolution[1]; iy++)
    for (let ix = 0; ix < this.resolution[0]; ix++) {
      const p = this.probePosition(ix, iy, iz);
      const samples = dirs.map(d => radiance(p, d));
      const ambient = [0, 1, 2].map(c =>
        samples.reduce((s, v) => s + v[c], 0) / 6) as unknown as Vec3;
      let dir: Vec3 = [0, 1, 0], best = -1;
      samples.forEach((v, i) => { const l = v[0] + v[1] + v[2];
        if (l > best) { best = l; dir = dirs[i]; } });
      const domIdx = dirs.indexOf(dir);
      this.probes.push({ position: p, ambient, direction: dir,
        dominant: samples[domIdx], intensity: Math.max(0, best / 3) });
    }
    return this.probes.length;
  }
  probePosition(ix: number, iy: number, iz: number): Vec3 {
    const f = (i: number, n: number, a: number, b: number) =>
      n <= 1 ? (a + b) / 2 : a + (b - a) * (i / (n - 1));
    return [f(ix, this.resolution[0], this.boundsMin[0], this.boundsMax[0]),
            f(iy, this.resolution[1], this.boundsMin[1], this.boundsMax[1]),
            f(iz, this.resolution[2], this.boundsMin[2], this.boundsMax[2])];
  }
  private at(ix: number, iy: number, iz: number): Probe {
    const c = (i: number, n: number) => Math.max(0, Math.min(n - 1, i));
    const [rx, ry] = this.resolution;
    return this.probes[c(iz, this.resolution[2]) * rx * ry + c(iy, ry) * rx + c(ix, rx)];
  }
  /** Trilinear irradiance at a point for a surface normal. */
  sample(point: Vec3, normal: Vec3): Vec3 {
    if (!this.probes.length) throw new Error('probe field not baked');
    const g = [0, 1, 2].map(a => {
      const span = this.boundsMax[a] - this.boundsMin[a] || 1;
      return Math.max(0, Math.min(1, (point[a] - this.boundsMin[a]) / span))
        * (this.resolution[a] - 1);
    });
    const base = g.map(v => Math.floor(v)), frac = g.map((v, i) => v - base[i]);
    const out: Vec3 = [0, 0, 0]; let wsum = 0;
    for (let dz = 0; dz <= 1; dz++) for (let dy = 0; dy <= 1; dy++) for (let dx = 0; dx <= 1; dx++) {
      const w = (dx ? frac[0] : 1 - frac[0]) * (dy ? frac[1] : 1 - frac[1])
              * (dz ? frac[2] : 1 - frac[2]);
      if (w === 0) continue;
      const probe = this.at(base[0] + dx, base[1] + dy, base[2] + dz);
      const ndotl = Math.max(0, normal[0] * probe.direction[0]
        + normal[1] * probe.direction[1] + normal[2] * probe.direction[2]);
      const k = 0.55 + 0.45 * ndotl;
      for (let c = 0; c < 3; c++) out[c] += (probe.ambient[c] * k + probe.dominant[c] * ndotl * 0.6) * w;
      wsum += w;
    }
    return out.map(v => v / (wsum || 1)) as Vec3;
  }
  exportJson() { return { format: 'ppe-probe-field/1', boundsMin: this.boundsMin,
    boundsMax: this.boundsMax, resolution: this.resolution, probes: this.probes }; }
}
