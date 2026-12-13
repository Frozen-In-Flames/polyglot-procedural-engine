// Native/store packaging: deterministic manifests and readiness checks for
// Steam, itch.io, Meta Quest, Google Play, and web. Submission itself is an
// owner-account step under each store's terms; this module proves the
// package shape and names every missing requirement instead of guessing.
export interface StoreTarget { id: string; name: string; artifact: string; requirements: string[]; }
export const STORE_TARGETS: StoreTarget[] = [
  { id: 'steam', name: 'Steam', artifact: 'depot manifest + build', requirements: ['steamworks account', 'app id', 'depot build', 'store page assets'] },
  { id: 'itch', name: 'itch.io', artifact: 'single-file HTML bundle', requirements: ['itch account', 'html bundle under size cap'] },
  { id: 'quest', name: 'Meta Quest', artifact: 'signed APK', requirements: ['developer account', 'signed APK', 'VR category intent', 'privacy policy URL'] },
  { id: 'play', name: 'Google Play', artifact: 'signed AAB/APK', requirements: ['play console account', 'release signing key', 'target API current', 'data safety form'] },
  { id: 'web', name: 'Web / GitHub Pages', artifact: 'static demo bundle', requirements: ['static hosting', 'relative asset paths'] },
];
export interface PackageSpec { name: string; version: string; versionCode: number; bundleId: string; }
export function validateSpec(s: PackageSpec): string[] {
  const errs: string[] = [];
  if (!/^\d+\.\d+\.\d+$/.test(s.version)) errs.push('version must be semver x.y.z');
  if (!Number.isInteger(s.versionCode) || s.versionCode <= 0) errs.push('versionCode must be positive integer');
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(s.bundleId)) errs.push('bundleId must be reverse-domain');
  if (!s.name.trim()) errs.push('name required');
  return errs;
}
export function versionCodeFor(version: string): number {
  const p = version.split('.').map(Number);
  if (p.length !== 3 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 999)) throw new Error('bad version');
  return p[0] * 1000000 + p[1] * 1000 + p[2];
}
export function storeManifest(targetId: string, s: PackageSpec): Record<string, unknown> {
  const t = STORE_TARGETS.find((x) => x.id === targetId);
  if (!t) throw new Error('unknown store target ' + targetId);
  const errs = validateSpec(s);
  if (errs.length) throw new Error(errs.join('; '));
  return { format: 'ppe-store-manifest/1', store: t.id, artifact: t.artifact,
    name: s.name, version: s.version, versionCode: s.versionCode, bundleId: s.bundleId,
    requirements: t.requirements, submission: 'owner account step under store terms' };
}
export function readiness(targetId: string, have: string[]): { ready: boolean; missing: string[] } {
  const t = STORE_TARGETS.find((x) => x.id === targetId);
  if (!t) throw new Error('unknown store target ' + targetId);
  const missing = t.requirements.filter((r) => !have.includes(r));
  return { ready: missing.length === 0, missing };
}
export function androidManifestXml(s: PackageSpec): string {
  const errs = validateSpec(s);
  if (errs.length) throw new Error(errs.join('; '));
  return `<?xml version="1.0" encoding="utf-8"?>\n<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${s.bundleId}" android:versionCode="${s.versionCode}" android:versionName="${s.version}">\n    <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34"/>\n</manifest>\n`;
}
