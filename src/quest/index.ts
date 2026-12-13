// Quest/Horizon targeting for PPE. Original code; platform facts are
// documented in QUEST2.md. Horizon OS itself is proprietary Meta
// software built on AOSP: PPE targets its public WebXR, OpenXR, and
// Android surfaces, and reuses only permissively licensed components.
export const QUEST2_PROFILE = {
  device: 'Meta Quest 2',
  // Publicly documented display class; runtime must still query the
  // actual session because refresh/resolution are compositor-owned.
  refreshRatesHz: [72, 80, 90, 120],
  recommendedEyeResolution: [1832, 1920] as const,
  passthrough: 'grayscale',
  webxrModes: ['immersive-vr', 'immersive-ar'] as const,
  openxrInteractionProfiles: [
    '/interaction_profiles/oculus/touch_controller',
    '/interaction_profiles/ext/hand_interaction_ext',
    '/interaction_profiles/khr/simple_controller',
  ],
} as const;

export interface FrameSample { tMs: number; cpuMs: number; gpuMs?: number; views: number; }
export class FrameBudgetTelemetry {
  private samples: FrameSample[] = [];
  constructor(readonly targetHz = 90, readonly capacity = 900) {}
  get budgetMs() { return 1000 / this.targetHz; }
  record(s: FrameSample) {
    if (!Number.isFinite(s.tMs) || s.cpuMs < 0) throw new Error('invalid frame sample');
    this.samples.push({ ...s });
    if (this.samples.length > this.capacity) this.samples.shift();
  }
  summary() {
    const n = this.samples.length;
    if (!n) return { frames: 0, meanMs: 0, p95Ms: 0, missed: 0, missedRatio: 0, budgetMs: this.budgetMs, verdict: 'no-data' as const };
    const totals = this.samples.map(s => Math.max(s.cpuMs, s.gpuMs ?? 0)).sort((a, b) => a - b);
    const meanMs = totals.reduce((a, b) => a + b, 0) / n;
    const p95Ms = totals[Math.min(n - 1, Math.floor(n * 0.95))];
    const missed = totals.filter(x => x > this.budgetMs).length;
    return { frames: n, meanMs, p95Ms, missed, missedRatio: missed / n, budgetMs: this.budgetMs,
      verdict: p95Ms <= this.budgetMs ? 'within-budget' as const : 'over-budget' as const };
  }
  exportJson() { return { format: 'ppe-frame-telemetry/1', device: QUEST2_PROFILE.device, targetHz: this.targetHz, summary: this.summary(), samples: this.samples }; }
}

export interface ControllerSnapshot { handedness: string; axes: number[]; buttons: { pressed: boolean; value?: number }[]; }
export interface HandJoint { name: string; position: [number, number, number]; radius?: number; }
export function normalizeQuestInput(controllers: ControllerSnapshot[], hands: Record<string, HandJoint[]> = {}) {
  const dead = (x: number) => Math.abs(x) < 0.12 ? 0 : Math.max(-1, Math.min(1, x));
  const pinch = (joints?: HandJoint[]) => {
    const thumb = joints?.find(j => j.name === 'thumb-tip');
    const index = joints?.find(j => j.name === 'index-finger-tip');
    if (!thumb || !index) return { distanceM: null, pinching: false };
    const d = Math.hypot(...thumb.position.map((v, i) => v - index.position[i]) as [number, number, number]);
    return { distanceM: d, pinching: d < 0.025 };
  };
  return {
    controllers: controllers.map(c => ({ handedness: c.handedness, axes: c.axes.map(dead),
      trigger: c.buttons[0]?.value ?? (c.buttons[0]?.pressed ? 1 : 0),
      squeeze: c.buttons[1]?.value ?? (c.buttons[1]?.pressed ? 1 : 0),
      buttons: c.buttons.map(b => b.pressed) })),
    hands: { left: pinch(hands.left), right: pinch(hands.right) },
  };
}

export function webxrQuestSessionInit(mode: 'immersive-vr' | 'immersive-ar') {
  return {
    requiredFeatures: ['local-floor'],
    optionalFeatures: mode === 'immersive-ar'
      ? ['hand-tracking', 'hit-test', 'anchors', 'plane-detection', 'bounded-floor']
      : ['hand-tracking', 'bounded-floor', 'layers'],
  };
}

/** OpenXR-ready manifest: action sets/bindings a native shell or Meta
 * XR Simulator session consumes. This is an export contract, not a
 * claim that the browser build is a native OpenXR binary. */
export function openxrManifest(appName = 'Polyglot Procedural Engine') {
  return {
    format: 'ppe-openxr-manifest/1', application: appName,
    runtime: { api: 'OpenXR', versionRange: '1.0-1.1', formFactor: 'head-mounted-display', viewConfiguration: 'primary-stereo' },
    extensions: ['XR_KHR_android_create_instance', 'XR_FB_passthrough', 'XR_EXT_hand_tracking', 'XR_FB_display_refresh_rate'],
    actionSets: [{ name: 'gameplay', actions: [
      { name: 'move', type: 'vector2f' }, { name: 'turn', type: 'vector2f' },
      { name: 'trigger', type: 'float' }, { name: 'squeeze', type: 'float' },
      { name: 'aim_pose', type: 'pose' }, { name: 'haptic', type: 'vibration' }] }],
    interactionProfiles: QUEST2_PROFILE.openxrInteractionProfiles,
    deviceProfiles: ['Meta Quest 2', 'Meta Quest 3', 'Meta Quest 3S'],
    simulator: { tool: 'Meta XR Simulator', note: 'API-level OpenXR runtime; no Horizon OS image or Android layer' },
  };
}

export function horizonAndroidManifestSnippet(packageName = 'com.frozeninflames.polyglot') {
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(packageName)) throw new Error('invalid Android package name');
  return `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${packageName}">
  <uses-feature android:name="android.hardware.vr.headtracking" android:required="true"/>
  <uses-permission android:name="com.oculus.permission.HAND_TRACKING"/>
  <application android:label="Polyglot Procedural Engine">
    <activity android:name=".MainActivity" android:exported="true" android:screenOrientation="landscape">
      <intent-filter><action android:name="android.intent.action.MAIN"/>
      <category android:name="com.oculus.intent.category.VR"/></intent-filter>
    </activity>
  </application>
</manifest>\n`;
}

export interface AzureRouteInput { creditsRemainingUsd: number; hourlyUsd: number; hours: number; gpuQuotaApproved: boolean; regionHasSku: boolean; }
export function azureQuestRoutePlan(i: AzureRouteInput) {
  const estimatedUsd = i.hourlyUsd * i.hours;
  const blockers: string[] = [];
  if (!i.gpuQuotaApproved) blockers.push('GPU vCPU quota not approved for the subscription/region');
  if (!i.regionHasSku) blockers.push('chosen GPU SKU unavailable in region');
  if (estimatedUsd > i.creditsRemainingUsd) blockers.push('estimate exceeds remaining credits; pay-as-you-go is not authorized');
  return {
    estimatedUsd, blockers, allowedWithinCredits: blockers.length === 0,
    route: 'Windows GPU VM (NVadsA10 v5 or NCasT4_v3 class) running Meta XR Simulator or a PC-VR/OpenXR build; stream/inspect remotely',
    hardLimits: [
      'Azure cannot emulate a Quest 2 or boot Horizon OS; XR Simulator is an OpenXR API-level runtime with no OS image/Android layer.',
      'Air Link/Link expects a local Windows PC on the same network/USB; an Azure VM is not a supported local Link host for the physical headset.',
      'Physical comfort, tracking, passthrough, controller and frame pacing proof still requires the real Quest 2.',
    ],
    stopRule: 'Deallocate the VM at session end; never convert the trial to pay-as-you-go.',
  };
}
