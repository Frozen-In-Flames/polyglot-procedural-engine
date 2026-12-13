// world/climate.ts - deterministic day/night cycle, seasons, and weather.
//
// One seed drives everything. Time is measured in absolute hours since an
// epoch (t = 0 is 00:00 on day 0, the first day of spring). Every sample is
// a pure function of (seed, config, t): sampling order never changes the
// result, so a forecast, a save/reload, and a second client with the same
// seed all agree exactly.
//
//   day/night   solar position from hour angle + seasonal declination at a
//               configurable latitude; intensity is cloud-attenuated and
//               exactly 0 below the horizon.
//   seasons     the year is four equal quarters (spring, summer, autumn,
//               winter); a sinusoidal seasonal factor peaks mid-summer and
//               troughs mid-winter and drives declination + temperature.
//   weather     a seeded Markov state machine over
//               clear / cloud / rain / storm / snow / fog, stepped every
//               `weatherStepHours`. Only graph edges below may occur (no
//               clear -> storm jump); seasonal multipliers bias the odds
//               (summer storms, winter snow/fog) and the base temperature
//               gates precipitation phase (no snow in a heatwave, no rain
//               far below freezing). The chain is cached lazily, so random
//               access stays deterministic without re-rolling history.
//   temperature base + seasonal + diurnal (peak 15:00, trough 03:00) +
//               a per-weather offset scaled by intensity.
//   modifiers   gameplay factors derived from weather (+ darkness for
//               visibility): visibility and traction in (0, 1],
//               staminaDrain a multiplier >= 1 in bad weather.
//   forecast    N hourly samples ahead of a start time; it reads the same
//               chain the live clock will walk, so it cannot disagree with
//               what actually happens.

import { mulberry32 } from '../geo/rng.js';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherKind = 'clear' | 'cloud' | 'rain' | 'storm' | 'snow' | 'fog';

export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const WEATHER_KINDS: readonly WeatherKind[] =
  ['clear', 'cloud', 'rain', 'storm', 'snow', 'fog'];

export interface ClimateConfig {
  /** Days in one year; split into four equal season quarters. Default 360. */
  daysPerYear?: number;
  /** Observer latitude in degrees, [-90, 90]. Default 40. */
  latitudeDeg?: number;
  /** Annual-mean temperature in Celsius. Default 14. */
  baseTempC?: number;
  /** Seasonal temperature amplitude in Celsius (>= 0). Default 12. */
  seasonalAmplitudeC?: number;
  /** Diurnal temperature amplitude in Celsius (>= 0). Default 4. */
  diurnalAmplitudeC?: number;
  /** Hours each weather state persists before a transition roll. Default 3. */
  weatherStepHours?: number;
}

export interface GameplayModifiers {
  /** Visibility factor in (0, 1]; 1 = unrestricted clear daylight. */
  visibility: number;
  /** Ground traction factor in (0, 1]; 1 = dry, firm ground. */
  traction: number;
  /** Stamina drain multiplier; 1 = neutral, > 1 drains faster. */
  staminaDrain: number;
}

export interface ClimateSample {
  /** Absolute hours since epoch. */
  timeHours: number;
  dayIndex: number;
  /** Hour of day in [0, 24). */
  hourOfDay: number;
  /** Fraction of the day elapsed, [0, 1). */
  dayPhase: number;
  /** Fraction of the year elapsed, [0, 1). */
  yearPhase: number;
  season: Season;
  /** Fraction of the current season elapsed, [0, 1). */
  seasonPhase: number;
  isDay: boolean;
  /** Sun elevation above the horizon, degrees in [-90, 90]. */
  sunElevationDeg: number;
  /** Sun azimuth, degrees clockwise from north, [0, 360). */
  sunAzimuthDeg: number;
  /** Cloud-attenuated sunlight in [0, 1]; 0 at night. */
  sunIntensity: number;
  /** Daylight hours on this date at this latitude, [0, 24]. */
  dayLengthHours: number;
  weather: WeatherKind;
  /** Weather intensity in [0, 1] (0 = mildest form of the state). */
  weatherIntensity: number;
  /** Cloud cover fraction in [0, 1]. */
  cloudCover: number;
  /** Precipitation rate factor in [0, 1]; 0 when not precipitating. */
  precipitation: number;
  /** Relative humidity fraction in [0, 1]. */
  humidity: number;
  /** Wind speed in m/s, >= 0. */
  windSpeed: number;
  temperatureC: number;
  modifiers: GameplayModifiers;
}

// --- weather state machine -------------------------------------------------

/** Allowed transitions with base weights. Absent edge = impossible jump. */
const TRANSITIONS: Record<WeatherKind, Partial<Record<WeatherKind, number>>> = {
  clear: { clear: 5, cloud: 3, fog: 1 },
  cloud: { clear: 3, cloud: 4, rain: 3, snow: 1.5, fog: 1, storm: 0.7 },
  rain: { cloud: 3, rain: 3, storm: 1.2, clear: 0.8 },
  storm: { rain: 3, cloud: 2, storm: 1.5 },
  snow: { cloud: 3, snow: 3, clear: 1, fog: 0.8 },
  fog: { clear: 2.5, cloud: 2.5, fog: 2 },
};

/** Seasonal odds multipliers per destination state. */
const SEASON_BIAS: Record<Season, Partial<Record<WeatherKind, number>>> = {
  spring: { rain: 1.4, cloud: 1.1 },
  summer: { clear: 1.5, storm: 1.8, snow: 0.05 },
  autumn: { rain: 1.3, fog: 1.6, cloud: 1.2 },
  winter: { snow: 2.2, fog: 1.3, clear: 0.7, storm: 0.4 },
};

/** True iff the state machine may move directly from `from` to `to`. */
export function canTransition(from: WeatherKind, to: WeatherKind): boolean {
  return (TRANSITIONS[from][to] ?? 0) > 0;
}

interface WeatherProfile {
  cloudCover: [number, number];   // at intensity 0..1
  precipitation: [number, number];
  humidity: [number, number];
  windSpeed: [number, number];    // m/s
  tempOffsetC: number;            // scaled by 0.5 + 0.5 * intensity
  visibility: number;             // factor at intensity 1 (daylight)
  traction: number;
  staminaDrain: number;
}

const PROFILES: Record<WeatherKind, WeatherProfile> = {
  clear: { cloudCover: [0, 0.15], precipitation: [0, 0], humidity: [0.3, 0.45], windSpeed: [0.5, 3], tempOffsetC: 1.5, visibility: 1, traction: 1, staminaDrain: 1 },
  cloud: { cloudCover: [0.45, 0.85], precipitation: [0, 0], humidity: [0.5, 0.65], windSpeed: [2, 6], tempOffsetC: -1, visibility: 0.85, traction: 0.95, staminaDrain: 1.05 },
  rain: { cloudCover: [0.7, 0.95], precipitation: [0.3, 0.8], humidity: [0.75, 0.95], windSpeed: [3, 9], tempOffsetC: -2.5, visibility: 0.55, traction: 0.7, staminaDrain: 1.3 },
  storm: { cloudCover: [0.9, 1], precipitation: [0.7, 1], humidity: [0.85, 1], windSpeed: [10, 22], tempOffsetC: -3.5, visibility: 0.3, traction: 0.55, staminaDrain: 1.8 },
  snow: { cloudCover: [0.65, 0.95], precipitation: [0.25, 0.75], humidity: [0.7, 0.9], windSpeed: [2, 8], tempOffsetC: -4, visibility: 0.4, traction: 0.45, staminaDrain: 1.6 },
  fog: { cloudCover: [0.3, 0.6], precipitation: [0, 0.05], humidity: [0.9, 1], windSpeed: [0.2, 1.5], tempOffsetC: -1, visibility: 0.18, traction: 0.9, staminaDrain: 1.1 },
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const frac = (v: number) => v - Math.floor(v);
const DEG = Math.PI / 180;

/**
 * Gameplay modifiers for a weather state at a given intensity.
 * `daylight` in [0, 1] (1 = full day) further scales visibility only;
 * traction and stamina are weather-driven. Pure and total: intensity and
 * daylight are clamped, so out-of-range inputs cannot break the bounds.
 */
export function modifiersForWeather(
  weather: WeatherKind, intensity = 1, daylight = 1,
): GameplayModifiers {
  const p = PROFILES[weather];
  const i = clamp(intensity, 0, 1);
  const d = clamp(daylight, 0, 1);
  // Blend from neutral (intensity 0) toward the profile (intensity 1).
  const weatherVisibility = lerp(1, p.visibility, i);
  return {
    visibility: clamp(weatherVisibility * (0.2 + 0.8 * d), 0.01, 1),
    traction: clamp(lerp(1, p.traction, i), 0.05, 1),
    staminaDrain: clamp(lerp(1, p.staminaDrain, i), 1, 3),
  };
}

interface WeatherTick {
  weather: WeatherKind;
  intensity: number;
}

export class Climate {
  private readonly seed: number;
  private readonly daysPerYear: number;
  private readonly latitudeDeg: number;
  private readonly baseTempC: number;
  private readonly seasonalAmplitudeC: number;
  private readonly diurnalAmplitudeC: number;
  private readonly weatherStepHours: number;
  /** Lazily extended deterministic weather chain; index = tick number. */
  private ticks: WeatherTick[] = [{ weather: 'clear', intensity: 0.3 }];
  private rng: () => number;
  private now = 0;

  constructor(seed: number, config: ClimateConfig = {}) {
    if (!Number.isFinite(seed)) throw new RangeError(`seed must be finite, got ${seed}`);
    this.seed = seed >>> 0;
    this.daysPerYear = config.daysPerYear ?? 360;
    this.latitudeDeg = config.latitudeDeg ?? 40;
    this.baseTempC = config.baseTempC ?? 14;
    this.seasonalAmplitudeC = config.seasonalAmplitudeC ?? 12;
    this.diurnalAmplitudeC = config.diurnalAmplitudeC ?? 4;
    this.weatherStepHours = config.weatherStepHours ?? 3;
    if (!Number.isInteger(this.daysPerYear) || this.daysPerYear < 4 || this.daysPerYear % 4 !== 0) {
      throw new RangeError(`daysPerYear must be a positive multiple of 4, got ${this.daysPerYear}`);
    }
    if (!(this.latitudeDeg >= -90 && this.latitudeDeg <= 90)) {
      throw new RangeError(`latitudeDeg must be in [-90, 90], got ${this.latitudeDeg}`);
    }
    if (!Number.isFinite(this.baseTempC)) {
      throw new RangeError(`baseTempC must be finite, got ${this.baseTempC}`);
    }
    if (!(this.seasonalAmplitudeC >= 0) || !(this.diurnalAmplitudeC >= 0)) {
      throw new RangeError('temperature amplitudes must be >= 0');
    }
    if (!(this.weatherStepHours > 0) || !Number.isFinite(this.weatherStepHours)) {
      throw new RangeError(`weatherStepHours must be > 0, got ${this.weatherStepHours}`);
    }
    this.rng = mulberry32((this.seed ^ 0x63c1a7e5) >>> 0);
  }

  get globalSeed(): number { return this.seed; }
  /** Current clock position, absolute hours since epoch. */
  get nowHours(): number { return this.now; }

  /** Advance the live clock; returns the sample at the new time. */
  advance(dtHours: number): ClimateSample {
    if (!Number.isFinite(dtHours) || dtHours < 0) {
      throw new RangeError(`dtHours must be finite and >= 0, got ${dtHours}`);
    }
    this.now += dtHours;
    return this.sampleAt(this.now);
  }

  /** Sample at the live clock position. */
  sample(): ClimateSample { return this.sampleAt(this.now); }

  /** Season and phases for an absolute time, without weather. */
  seasonAt(timeHours: number): { season: Season; seasonPhase: number; yearPhase: number } {
    this.checkTime(timeHours);
    const yearPhase = frac(timeHours / 24 / this.daysPerYear);
    const quarter = Math.min(3, Math.floor(yearPhase * 4));
    return { season: SEASONS[quarter], seasonPhase: frac(yearPhase * 4), yearPhase };
  }

  /** Full deterministic sample at an absolute time (hours since epoch). */
  sampleAt(timeHours: number): ClimateSample {
    this.checkTime(timeHours);
    const dayIndex = Math.floor(timeHours / 24);
    const hourOfDay = timeHours - dayIndex * 24;
    const { season, seasonPhase, yearPhase } = this.seasonAt(timeHours);
    // +1 mid-summer, -1 mid-winter, 0 at the equinox quarters' middles.
    const seasonalFactor = Math.sin(2 * Math.PI * (yearPhase - 0.125));

    // --- sun ---
    const declinationDeg = 23.44 * seasonalFactor;
    const lat = this.latitudeDeg * DEG;
    const decl = declinationDeg * DEG;
    const hourAngle = 15 * (hourOfDay - 12) * DEG;
    const sinAlt = Math.sin(lat) * Math.sin(decl) +
      Math.cos(lat) * Math.cos(decl) * Math.cos(hourAngle);
    const sunElevationDeg = Math.asin(clamp(sinAlt, -1, 1)) / DEG;
    // Azimuth clockwise from north; atan2 form is stable away from poles.
    const az = Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat),
    ) / DEG + 180;
    const sunAzimuthDeg = ((az % 360) + 360) % 360;
    const cosSunrise = clamp(-Math.tan(lat) * Math.tan(decl), -1, 1);
    const dayLengthHours = (2 * Math.acos(cosSunrise) / DEG) / 15;

    // --- weather ---
    const tick = this.tickAt(Math.floor(timeHours / this.weatherStepHours));
    const profile = PROFILES[tick.weather];
    const cloudCover = lerp(profile.cloudCover[0], profile.cloudCover[1], tick.intensity);
    const clearSky = clamp(sinAlt, 0, 1);
    const sunIntensity = clamp(Math.pow(clearSky, 0.8) * (1 - 0.8 * cloudCover), 0, 1);

    // --- temperature ---
    const diurnal = Math.sin(2 * Math.PI * (hourOfDay - 9) / 24); // peak 15:00
    const temperatureC = this.baseTempC +
      this.seasonalAmplitudeC * seasonalFactor +
      this.diurnalAmplitudeC * diurnal +
      profile.tempOffsetC * (0.5 + 0.5 * tick.intensity);

    return {
      timeHours,
      dayIndex,
      hourOfDay,
      dayPhase: hourOfDay / 24,
      yearPhase,
      season,
      seasonPhase,
      isDay: sunElevationDeg > 0,
      sunElevationDeg,
      sunAzimuthDeg,
      sunIntensity,
      dayLengthHours,
      weather: tick.weather,
      weatherIntensity: tick.intensity,
      cloudCover,
      precipitation: lerp(profile.precipitation[0], profile.precipitation[1], tick.intensity),
      humidity: lerp(profile.humidity[0], profile.humidity[1], tick.intensity),
      windSpeed: lerp(profile.windSpeed[0], profile.windSpeed[1], tick.intensity),
      temperatureC,
      modifiers: modifiersForWeather(tick.weather, tick.intensity, clamp(clearSky * 2, 0, 1)),
    };
  }

  /**
   * Forecast the next `hours` hourly samples after `fromHours`
   * (default: the live clock). Entry k is at fromHours + k + 1, so
   * forecast(24) covers the coming day and forecast(0) is empty.
   * Reading a forecast never moves the live clock.
   */
  forecast(hours: number, fromHours: number = this.now): ClimateSample[] {
    if (!Number.isInteger(hours) || hours < 0) {
      throw new RangeError(`forecast hours must be an integer >= 0, got ${hours}`);
    }
    this.checkTime(fromHours);
    const out: ClimateSample[] = [];
    for (let k = 1; k <= hours; k++) out.push(this.sampleAt(fromHours + k));
    return out;
  }

  private checkTime(timeHours: number): void {
    if (!Number.isFinite(timeHours) || timeHours < 0) {
      throw new RangeError(`timeHours must be finite and >= 0, got ${timeHours}`);
    }
  }

  /** Base temperature (no weather offset) used to gate precipitation phase. */
  private baseTemperatureAt(timeHours: number): number {
    const yearPhase = frac(timeHours / 24 / this.daysPerYear);
    const seasonalFactor = Math.sin(2 * Math.PI * (yearPhase - 0.125));
    const hourOfDay = timeHours - Math.floor(timeHours / 24) * 24;
    return this.baseTempC +
      this.seasonalAmplitudeC * seasonalFactor +
      this.diurnalAmplitudeC * Math.sin(2 * Math.PI * (hourOfDay - 9) / 24);
  }

  /** Weather tick by index, extending the seeded chain as far as needed. */
  private tickAt(index: number): WeatherTick {
    while (this.ticks.length <= index) {
      const prev = this.ticks[this.ticks.length - 1];
      const tickStart = this.ticks.length * this.weatherStepHours;
      const { season } = this.seasonAt(tickStart);
      const baseTemp = this.baseTemperatureAt(tickStart);
      const edges = TRANSITIONS[prev.weather];
      let total = 0;
      const weights: [WeatherKind, number][] = [];
      for (const kind of WEATHER_KINDS) {
        let w = edges[kind] ?? 0;
        if (w <= 0) continue;
        w *= SEASON_BIAS[season][kind] ?? 1;
        // Precipitation phase gate: snow needs cold air, rain/storm need
        // air above deep-freeze; gated weight is removed, not moved, so
        // the remaining edges renormalize.
        if (kind === 'snow' && baseTemp > 3) w = 0;
        if ((kind === 'rain' || kind === 'storm') && baseTemp < -2) w = 0;
        if (w > 0) { weights.push([kind, w]); total += w; }
      }
      // Every state keeps at least one ungated edge (self/cloud/clear), so
      // total > 0 always; guard anyway to keep the chain total.
      let next: WeatherKind = prev.weather;
      if (total > 0) {
        let roll = this.rng() * total;
        for (const [kind, w] of weights) {
          roll -= w;
          if (roll < 0) { next = kind; break; }
        }
      }
      this.ticks.push({ weather: next, intensity: this.rng() });
    }
    return this.ticks[index];
  }
}
