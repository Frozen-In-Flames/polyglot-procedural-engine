// render/quality-baselines.ts - hardware quality baselines.
//
// The engine renders at the RK3588 ARM64 floor by default (the common
// dev-kit hardware from the China manufacturer round: FriendlyElec
// NanoPC-T6 LTS, Radxa ROCK 5B+, Orange Pi 5 Plus, Firefly ITX-3588J
// are all RK3588 / Mali-G610) and scales up to the Ryzen mini-PC class
// (Beelink SER9 Pro Ryzen AI 7 H350 / Radeon 860M tier) only when the
// device proves it can. Budgets are engineering targets, not
// measurements: no RK3588 or Ryzen mini-PC hardware was available when
// these were set, so on-device performance is UNVERIFIED until a bench
// run on the real boards (see QUALITY-BASELINES.md, ?bench=1).
//
// Same numbers as the DMT Dream Procedural and Dragon Garden demos:
// one baseline contract across the estate.

export type QualityTierId = 'rk3588' | 'ryzen-mini';

export interface QualityTier {
  id: QualityTierId;
  label: string;
  targetFps: number;
  frameBudgetMs: number;
  maxInternalWidth: number;
  maxInternalHeight: number;
  maxDpr: number;
  scale: { min: number; start: number; max: number };
  maxDrawCalls: number;
  maxTriangles: number;
  maxParticles: number;
  shadowMapSize: number;
  anisotropy: number;
  aoSamples: number;
}

export const QUALITY_TIERS: Record<QualityTierId, QualityTier> = {
  'rk3588': {
    id: 'rk3588', label: 'RK3588 ARM64 (Mali-G610) baseline',
    targetFps: 60, frameBudgetMs: 1000 / 60,
    maxInternalWidth: 1280, maxInternalHeight: 720, maxDpr: 1,
    scale: { min: 0.5, start: 0.85, max: 1.0 },
    maxDrawCalls: 300, maxTriangles: 350_000, maxParticles: 2_000,
    shadowMapSize: 512, anisotropy: 2, aoSamples: 2,
  },
  'ryzen-mini': {
    id: 'ryzen-mini', label: 'Ryzen mini-PC class (Radeon 860M)',
    targetFps: 60, frameBudgetMs: 1000 / 60,
    maxInternalWidth: 1920, maxInternalHeight: 1080, maxDpr: 1.5,
    scale: { min: 0.6, start: 1.0, max: 1.25 },
    maxDrawCalls: 1_000, maxTriangles: 2_000_000, maxParticles: 12_000,
    shadowMapSize: 2048, anisotropy: 8, aoSamples: 16,
  },
};

export interface TierSignals {
  override?: string;
  gpuRenderer?: string;
  platform?: string;
  cores?: number;
}

/**
 * Pick a tier from device signals. Unknown hardware gets the RK3588
 * floor: the baseline is the guarantee, headroom must be proven.
 */
export function detectQualityTier(signals: TierSignals = {}): { tier: QualityTier; reason: string } {
  const gpu = String(signals.gpuRenderer || '').toLowerCase();
  const platform = String(signals.platform || '').toLowerCase();
  const override = signals.override as QualityTierId | undefined;
  if (override && QUALITY_TIERS[override]) {
    return { tier: QUALITY_TIERS[override], reason: 'manual override' };
  }
  if (/mali|rk3588|adreno|powervr|immortalis/.test(gpu)) {
    return { tier: QUALITY_TIERS['rk3588'], reason: 'mobile/ARM GPU: ' + signals.gpuRenderer };
  }
  if (/radeon|ryzen|geforce|apple m|intel.*arc|rtx|gtx/.test(gpu)) {
    return { tier: QUALITY_TIERS['ryzen-mini'], reason: 'desktop-class GPU: ' + signals.gpuRenderer };
  }
  if (/arm|aarch64|android|iphone|ipad/.test(platform)) {
    return { tier: QUALITY_TIERS['rk3588'], reason: 'ARM platform: ' + signals.platform };
  }
  if ((signals.cores || 0) >= 8 && /win|mac|linux|x86/.test(platform)) {
    return { tier: QUALITY_TIERS['ryzen-mini'], reason: 'x86 desktop, ' + signals.cores + ' cores' };
  }
  return { tier: QUALITY_TIERS['rk3588'], reason: 'unknown hardware: RK3588 floor by default' };
}

/** Internal render size for a CSS box under a tier + dynamic scale. */
export function fitResolution(
  cssW: number, cssH: number, tier: QualityTier, scale: number, dpr = 1,
): { width: number; height: number; scale: number; pixelRatio: number } {
  const s = Math.max(tier.scale.min, Math.min(tier.scale.max, scale));
  const effDpr = Math.min(dpr || 1, tier.maxDpr);
  const wantW = Math.max(1, cssW) * effDpr;
  const wantH = Math.max(1, cssH) * effDpr;
  const cap = Math.min(1, tier.maxInternalWidth / wantW, tier.maxInternalHeight / wantH);
  const width = Math.max(160, Math.round(wantW * cap * s));
  const height = Math.max(90, Math.round(wantH * cap * s));
  return { width, height, scale: s, pixelRatio: width / Math.max(1, cssW) };
}

/**
 * Dynamic resolution governor: EMA frame time, hysteresis band,
 * cooldown. Deterministic in the frame-time sequence (unit-testable
 * without a clock), same contract as the ceiling QualityGovernor but
 * walking a continuous render scale inside one hardware tier.
 */
export class ScaleGovernor {
  readonly tier: QualityTier;
  scale: number;
  emaMs: number;
  private frames = 0;
  private cooldown = 0;

  constructor(tier: QualityTier) {
    this.tier = tier;
    this.scale = tier.scale.start;
    this.emaMs = tier.frameBudgetMs;
  }

  update(frameMs: number): { scale: number; changed: boolean; emaMs: number; fps: number } {
    if (!Number.isFinite(frameMs) || frameMs < 0) {
      throw new RangeError('frameMs must be finite >= 0');
    }
    const budget = this.tier.frameBudgetMs;
    const sample = Math.min(frameMs, 2 * budget); // one spike cannot move it
    this.emaMs += 0.05 * (sample - this.emaMs);
    this.frames++;
    if (this.cooldown > 0) this.cooldown--;
    let changed = false;
    if (this.frames > 30 && this.cooldown === 0) {
      if (this.emaMs > budget * 1.08 && this.scale > this.tier.scale.min) {
        this.scale = Math.max(this.tier.scale.min, +(this.scale - 0.1).toFixed(2));
        changed = true;
      } else if (this.emaMs < budget * 0.72 && this.scale < this.tier.scale.max) {
        this.scale = Math.min(this.tier.scale.max, +(this.scale + 0.05).toFixed(2));
        changed = true;
      }
      if (changed) this.cooldown = 45;
    }
    return { scale: this.scale, changed, emaMs: this.emaMs, fps: 1000 / Math.max(this.emaMs, 0.01) };
  }
}

export interface BudgetSample {
  drawCalls?: number;
  triangles?: number;
  particles?: number;
  fps?: number;
}

export function evaluateBudget(
  tier: QualityTier, sample: BudgetSample = {},
): { ok: boolean; violations: string[] } {
  const violations: string[] = [];
  const check = (name: string, value: number | undefined, max: number): void => {
    if (value != null && value > max) violations.push(name + ' ' + value + ' > budget ' + max);
  };
  check('drawCalls', sample.drawCalls, tier.maxDrawCalls);
  check('triangles', sample.triangles, tier.maxTriangles);
  check('particles', sample.particles, tier.maxParticles);
  if (sample.fps != null && sample.fps < tier.targetFps * 0.9) {
    violations.push('fps ' + Math.round(sample.fps) + ' < 90% of target ' + tier.targetFps);
  }
  return { ok: violations.length === 0, violations };
}

/** Browser signal probe (no-op safe outside a browser). */
export function probeTierSignals(override?: string): TierSignals {
  const signals: TierSignals = { override, cores: 0, platform: '', gpuRenderer: '' };
  const nav = (globalThis as { navigator?: Navigator }).navigator;
  if (nav) {
    signals.cores = nav.hardwareConcurrency || 0;
    const uaData = (nav as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
    signals.platform = (uaData && uaData.platform) || nav.platform || nav.userAgent || '';
  }
  try {
    const doc = (globalThis as { document?: Document }).document;
    if (doc) {
      const c = doc.createElement('canvas');
      const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      if (gl && ext) {
        signals.gpuRenderer = String(
          gl.getParameter((ext as { UNMASKED_RENDERER_WEBGL: number }).UNMASKED_RENDERER_WEBGL) || '',
        );
      }
    }
  } catch { /* renderer string is best-effort */ }
  return signals;
}
