// Deterministic particle and weather rendering data. Precipitation,
// fog density fields, and wind-blown particles are generated as typed
// buffers from seed, climate, and tick. Same inputs regenerate the
// same buffer, so weather proof is measurable without screenshots.
import { Pcg32 } from '../math/determinism.js';
import type { ClimateSample } from '../world/climate.js';

export type PrecipitationKind = 'none' | 'rain' | 'snow' | 'storm-rain' | 'fog-mist';
export interface WeatherBuffer {
  format: 'ppe-weather-buffer/1';
  kind: PrecipitationKind;
  count: number;
  positions: Float32Array;
  velocities: Float32Array;
  sizes: Float32Array;
  fog: { width: number; height: number; density: Float32Array; mean: number; max: number };
  wind: [number, number, number];
  checksum: number;
}

function checksum(values: Float32Array): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < values.length; i += 7) {
    h ^= Math.round(values[i] * 1000) & 0xffff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function precipitationKind(climate: ClimateSample): PrecipitationKind {
  if (climate.weather === 'snow') return 'snow';
  if (climate.weather === 'storm') return 'storm-rain';
  if (climate.weather === 'rain') return 'rain';
  if (climate.weather === 'fog') return 'fog-mist';
  return climate.precipitation > 0.05 ? 'rain' : 'none';
}

export function generateWeatherBuffer(
  seed: number,
  climate: ClimateSample,
  tick: number,
  center: [number, number, number] = [0, 0, 0],
  maxParticles = 900,
): WeatherBuffer {
  const kind = precipitationKind(climate);
  const intensity = kind === 'none' ? 0.04 : Math.max(0.12, climate.precipitation || climate.weatherIntensity);
  const count = Math.max(0, Math.min(maxParticles, Math.round(maxParticles * intensity)));
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const rng = new Pcg32((seed ^ Math.imul(tick + 1, 0x85ebca6b)) >>> 0);
  const wind: [number, number, number] = [climate.windSpeed * 0.7, 0, climate.windSpeed * 0.25];
  const fall = kind === 'snow' ? -3.2 : kind === 'fog-mist' ? -0.35 : kind === 'storm-rain' ? -24 : -16;
  for (let i = 0; i < count; i++) {
    const phase = rng.unit();
    const fallOffset = ((tick * 0.016 * Math.abs(fall) + phase * 42) % 42);
    positions[i * 3] = center[0] + (rng.unit() - 0.5) * 150 + wind[0] * phase * 2;
    positions[i * 3 + 1] = center[1] + 42 - fallOffset;
    positions[i * 3 + 2] = center[2] + (rng.unit() - 0.5) * 150 + wind[2] * phase * 2;
    velocities[i * 3] = wind[0] + (rng.unit() - 0.5) * (kind === 'snow' ? 1.6 : 0.5);
    velocities[i * 3 + 1] = fall * (0.8 + rng.unit() * 0.4);
    velocities[i * 3 + 2] = wind[2] + (rng.unit() - 0.5) * 0.5;
    sizes[i] = kind === 'snow' ? 0.28 + rng.unit() * 0.3 : kind === 'fog-mist' ? 0.8 + rng.unit() * 1.4 : 0.16 + rng.unit() * 0.2;
  }
  const fogWidth = 16, fogHeight = 12;
  const density = new Float32Array(fogWidth * fogHeight);
  const fogBase = climate.weather === 'fog' ? 0.72 : climate.cloudCover * 0.28 + climate.precipitation * 0.22;
  let fogSum = 0, fogMax = 0;
  for (let y = 0; y < fogHeight; y++) {
    for (let x = 0; x < fogWidth; x++) {
      const wave = 0.5 + 0.5 * Math.sin((x * 0.7 + tick * 0.01) + Math.cos(y * 0.9 + seed * 0.001) * 2);
      const value = Math.max(0, Math.min(1, fogBase * (0.55 + wave * 0.7)));
      density[y * fogWidth + x] = value;
      fogSum += value;
      fogMax = Math.max(fogMax, value);
    }
  }
  return {
    format: 'ppe-weather-buffer/1', kind, count, positions, velocities, sizes,
    fog: { width: fogWidth, height: fogHeight, density, mean: fogSum / density.length, max: fogMax },
    wind,
    checksum: checksum(positions) ^ checksum(density),
  };
}

export function summarizeWeatherBuffer(buffer: WeatherBuffer): Record<string, number | string> {
  return {
    kind: buffer.kind, count: buffer.count, checksum: buffer.checksum,
    fogMean: Math.round(buffer.fog.mean * 1000) / 1000,
    fogMax: Math.round(buffer.fog.max * 1000) / 1000,
    windX: Math.round(buffer.wind[0] * 100) / 100,
  };
}
