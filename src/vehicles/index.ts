// Vehicle and mount handling profiles. Arcade bicycle-model steering
// with surface and climate grip, drift, suspension bounce, and mount
// stamina. Deterministic fixed-step math, zero asset files.
import type { ClimateSample } from '../world/climate.js';

export type SurfaceKind = 'road' | 'park' | 'industrial' | 'dungeon' | 'offroad';
export interface HandlingProfile {
  id: 'city-car' | 'trail-mount' | 'cargo-trike';
  kind: 'vehicle' | 'mount';
  wheelBase: number;
  maxSteer: number;
  engineAccel: number;
  brakeDecel: number;
  drag: number;
  maxSpeed: number;
  grip: number;
  driftFactor: number;
  suspension: number;
  staminaDrain: number;
}
export const HANDLING_PROFILES: HandlingProfile[] = [
  { id: 'city-car', kind: 'vehicle', wheelBase: 2.7, maxSteer: 0.58, engineAccel: 11, brakeDecel: 16, drag: 0.42, maxSpeed: 24, grip: 0.92, driftFactor: 0.35, suspension: 0.18, staminaDrain: 0 },
  { id: 'trail-mount', kind: 'mount', wheelBase: 1.9, maxSteer: 0.72, engineAccel: 8.5, brakeDecel: 10, drag: 0.55, maxSpeed: 15, grip: 0.98, driftFactor: 0.12, suspension: 0.42, staminaDrain: 0.035 },
  { id: 'cargo-trike', kind: 'vehicle', wheelBase: 2.2, maxSteer: 0.48, engineAccel: 7.5, brakeDecel: 12, drag: 0.5, maxSpeed: 16, grip: 0.86, driftFactor: 0.2, suspension: 0.24, staminaDrain: 0 },
];
const SURFACE_GRIP: Record<SurfaceKind, number> = { road: 1, park: 0.72, industrial: 0.88, dungeon: 0.8, offroad: 0.62 };

export interface VehicleState {
  profileId: HandlingProfile['id'];
  position: [number, number, number];
  heading: number;
  speed: number;
  steerAngle: number;
  drift: number;
  grip: number;
  surface: SurfaceKind;
  suspensionY: number;
  stamina: number;
  odometer: number;
}

export class HandlingBody {
  state: VehicleState;
  constructor(readonly profile: HandlingProfile, position: [number, number, number] = [0, 0.8, 0], heading = 0) {
    this.state = { profileId: profile.id, position: [...position], heading, speed: 0, steerAngle: 0, drift: 0, grip: profile.grip, surface: 'road', suspensionY: 0, stamina: 1, odometer: 0 };
  }
  step(dtSeconds: number, throttle: number, steer: number, climate: ClimateSample, surface: SurfaceKind = 'road'): VehicleState {
    const dt = Math.max(0, Math.min(0.05, dtSeconds));
    const p = this.profile, s = this.state;
    const climateGrip = 0.45 + 0.55 * climate.modifiers.traction;
    const surfaceGrip = SURFACE_GRIP[surface] * (p.kind === 'mount' && surface === 'park' ? 1.25 : 1);
    s.grip = Math.max(0.18, Math.min(1.15, p.grip * climateGrip * surfaceGrip));
    s.surface = surface;
    const staminaFactor = p.kind === 'mount' ? 0.45 + 0.55 * s.stamina : 1;
    const accel = throttle >= 0
      ? throttle * p.engineAccel * staminaFactor * (0.55 + 0.45 * s.grip)
      : throttle * p.brakeDecel;
    s.speed += (accel - s.speed * p.drag) * dt;
    s.speed = Math.max(-6, Math.min(p.maxSpeed * staminaFactor, s.speed));
    if (Math.abs(s.speed) < 0.02 && throttle === 0) s.speed = 0;
    const targetSteer = Math.max(-1, Math.min(1, steer)) * p.maxSteer;
    s.steerAngle += (targetSteer - s.steerAngle) * Math.min(1, dt * (4 + s.grip * 5));
    const yawRate = (s.speed / p.wheelBase) * Math.tan(s.steerAngle) * (0.55 + 0.45 * s.grip);
    s.heading += yawRate * dt;
    s.drift = Math.max(-1, Math.min(1, yawRate * p.driftFactor * (1.15 - s.grip)));
    const travelHeading = s.heading + s.drift * 0.35;
    const dx = Math.sin(travelHeading) * s.speed * dt;
    const dz = Math.cos(travelHeading) * s.speed * dt;
    s.position[0] += dx;
    s.position[2] += dz;
    s.odometer += Math.hypot(dx, dz);
    s.suspensionY = Math.sin(s.odometer * 2.4) * p.suspension * Math.min(1, Math.abs(s.speed) / 10) * (surface === 'road' ? 0.35 : 1);
    s.position[1] = 0.8 + s.suspensionY;
    if (p.kind === 'mount') {
      s.stamina = Math.max(0.12, Math.min(1, s.stamina + (throttle > 0.2 ? -p.staminaDrain * throttle * dt * 8 : dt * 0.05)));
    }
    return { ...s, position: [...s.position] as [number, number, number] };
  }
}

export function surfaceAt(x: number, z: number): SurfaceKind {
  if (x > 45 && z < -35) return 'dungeon';
  if (Math.abs(x % 42) < 5 || Math.abs(z % 42) < 5) return 'road';
  if (x < -35 && z > 20) return 'park';
  if (x > 35 && z > 20) return 'industrial';
  return 'offroad';
}
