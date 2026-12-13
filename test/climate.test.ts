// Unit tests for world/climate.ts: deterministic day/night, seasons,
// seeded weather state machine, sun, temperature, gameplay modifiers,
// and hourly forecast. Runs in node (node:test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Climate, modifiersForWeather, canTransition, WEATHER_KINDS,
} from '../src/world/climate.js';
import type { WeatherKind } from '../src/world/climate.js';

const SEED = 20261213;
const DAY = 24;
// Default config: 360-day year, so each season quarter is exactly 90 days.

test('climate: same seed is deterministic, different seed diverges', () => {
  const a = new Climate(SEED);
  const b = new Climate(SEED);
  for (const t of [0, 5.5, 12, 100.25, 24 * 200 + 13, 24 * 359 + 23]) {
    assert.deepEqual(a.sampleAt(t), b.sampleAt(t), `sample at t=${t}`);
  }
  assert.deepEqual(a.forecast(72, 1000), b.forecast(72, 1000));
  // A different seed produces a different weather history somewhere.
  const c = new Climate(SEED + 1);
  const weatherOf = (cl: Climate) =>
    Array.from({ length: 24 * 60 }, (_, h) => cl.sampleAt(h).weather).join(',');
  assert.notEqual(weatherOf(a), weatherOf(c));
});

test('climate: sampling order does not change results (cache is pure)', () => {
  const fresh = new Climate(SEED);
  const expected = [10, 500, 5000].map((t) => fresh.sampleAt(t));
  const jumped = new Climate(SEED);
  jumped.sampleAt(24 * 365); // extend the chain far past the probes first
  jumped.forecast(48, 24 * 300);
  assert.deepEqual([10, 500, 5000].map((t) => jumped.sampleAt(t)), expected);
});

test('climate: all sample fields stay within bounds over a full year', () => {
  const cl = new Climate(SEED);
  for (let t = 0; t < DAY * 360; t += 3) {
    const s = cl.sampleAt(t);
    assert.ok(WEATHER_KINDS.includes(s.weather), `weather ${s.weather}`);
    assert.ok(s.hourOfDay >= 0 && s.hourOfDay < 24);
    assert.ok(s.dayPhase >= 0 && s.dayPhase < 1);
    assert.ok(s.yearPhase >= 0 && s.yearPhase < 1);
    assert.ok(s.seasonPhase >= 0 && s.seasonPhase < 1);
    assert.ok(s.sunElevationDeg >= -90 && s.sunElevationDeg <= 90);
    assert.ok(s.sunAzimuthDeg >= 0 && s.sunAzimuthDeg < 360);
    assert.ok(s.sunIntensity >= 0 && s.sunIntensity <= 1);
    assert.ok(s.dayLengthHours >= 0 && s.dayLengthHours <= 24);
    assert.ok(s.weatherIntensity >= 0 && s.weatherIntensity <= 1);
    assert.ok(s.cloudCover >= 0 && s.cloudCover <= 1);
    assert.ok(s.precipitation >= 0 && s.precipitation <= 1);
    assert.ok(s.humidity >= 0 && s.humidity <= 1);
    assert.ok(s.windSpeed >= 0);
    assert.ok(Number.isFinite(s.temperatureC));
    assert.ok(s.modifiers.visibility > 0 && s.modifiers.visibility <= 1);
    assert.ok(s.modifiers.traction > 0 && s.modifiers.traction <= 1);
    assert.ok(s.modifiers.staminaDrain >= 1 && s.modifiers.staminaDrain <= 3);
    if (!s.isDay) assert.equal(s.sunIntensity, 0, 'no sunlight below horizon');
    if (s.weather === 'clear' || s.weather === 'cloud') {
      assert.equal(s.precipitation, 0, `${s.weather} must not precipitate`);
    }
  }
});

test('climate: season quarters, phase, and summer/winter contrast', () => {
  const cl = new Climate(SEED);
  assert.equal(cl.seasonAt(0).season, 'spring');
  assert.equal(cl.seasonAt(DAY * 90).season, 'summer');
  assert.equal(cl.seasonAt(DAY * 180).season, 'autumn');
  assert.equal(cl.seasonAt(DAY * 270).season, 'winter');
  assert.equal(cl.seasonAt(DAY * 360).season, 'spring', 'year wraps');
  // Mid-season phase is ~0.5; phase resets at each quarter boundary.
  assert.ok(Math.abs(cl.seasonAt(DAY * 45).seasonPhase - 0.5) < 1e-9);
  assert.ok(cl.seasonAt(DAY * 90 - 1).seasonPhase > 0.99);
  assert.ok(cl.seasonAt(DAY * 90).seasonPhase < 0.01);
  // Mid-summer noon is warmer and the sun rides higher than mid-winter noon,
  // and summer days are longer at latitude 40.
  const summerNoon = cl.sampleAt(DAY * 135 + 12);
  const winterNoon = cl.sampleAt(DAY * 315 + 12);
  assert.equal(summerNoon.season, 'summer');
  assert.equal(winterNoon.season, 'winter');
  assert.ok(summerNoon.temperatureC > winterNoon.temperatureC + 10,
    `summer ${summerNoon.temperatureC} vs winter ${winterNoon.temperatureC}`);
  assert.ok(summerNoon.sunElevationDeg > winterNoon.sunElevationDeg);
  assert.ok(summerNoon.dayLengthHours > winterNoon.dayLengthHours);
});

test('climate: day/night cycle - noon sun, midnight dark, morning rise', () => {
  const cl = new Climate(SEED);
  const noon = cl.sampleAt(DAY * 135 + 12); // mid-summer
  const midnight = cl.sampleAt(DAY * 135);
  assert.ok(noon.isDay && noon.sunElevationDeg > 0 && noon.sunIntensity > 0);
  assert.ok(!midnight.isDay && midnight.sunElevationDeg < 0);
  assert.equal(midnight.sunIntensity, 0);
  // Elevation climbs through the morning and falls through the afternoon.
  const elev = (h: number) => cl.sampleAt(DAY * 135 + h).sunElevationDeg;
  assert.ok(elev(6) < elev(9) && elev(9) < elev(12));
  assert.ok(elev(12) > elev(15) && elev(15) > elev(18));
  // Diurnal temperature peaks in the afternoon, not at dawn.
  const temp = (h: number) => cl.sampleAt(DAY * 135 + h).temperatureC;
  assert.ok(temp(15) > temp(3));
});

test('climate: storm modifiers punish visibility, traction, stamina', () => {
  const clear = modifiersForWeather('clear', 1, 1);
  const storm = modifiersForWeather('storm', 1, 1);
  assert.deepEqual(clear, { visibility: 1, traction: 1, staminaDrain: 1 });
  assert.ok(storm.visibility < clear.visibility);
  assert.ok(storm.traction < clear.traction);
  assert.ok(storm.staminaDrain > clear.staminaDrain);
  // Ordering across states at full intensity in daylight.
  const vis = (w: WeatherKind) => modifiersForWeather(w, 1, 1).visibility;
  assert.ok(vis('fog') < vis('storm') && vis('storm') < vis('rain'));
  assert.ok(vis('rain') < vis('cloud') && vis('cloud') < vis('clear'));
  assert.ok(modifiersForWeather('snow', 1, 1).traction <
    modifiersForWeather('rain', 1, 1).traction);
  // Intensity 0 is neutral; darkness only cuts visibility; inputs clamp.
  assert.deepEqual(modifiersForWeather('storm', 0, 1),
    { visibility: 1, traction: 1, staminaDrain: 1 });
  const night = modifiersForWeather('clear', 1, 0);
  assert.ok(night.visibility < 1 && night.traction === 1);
  assert.deepEqual(modifiersForWeather('storm', 99, 99), storm);
});

test('climate: weather only follows state-machine edges', () => {
  const cl = new Climate(SEED, { weatherStepHours: 1 });
  const seen = new Set<WeatherKind>();
  let prev: WeatherKind | null = null;
  // A full year of hourly ticks: every change must be a legal edge, and
  // snow may only fall in cold air.
  for (let t = 0; t < DAY * 360; t++) {
    const s = cl.sampleAt(t);
    seen.add(s.weather);
    if (prev !== null && s.weather !== prev) {
      assert.ok(canTransition(prev, s.weather), `illegal jump ${prev} -> ${s.weather} at t=${t}`);
    }
    if (s.weather === 'snow') {
      assert.ok(s.temperatureC < 4, `snow at ${s.temperatureC}C, t=${t}`);
    }
    prev = s.weather;
  }
  assert.ok(seen.size >= 4, `expected varied weather, saw ${[...seen].join(',')}`);
  assert.ok(!canTransition('clear', 'storm'));
  assert.ok(!canTransition('fog', 'rain'));
  assert.ok(canTransition('cloud', 'rain'));
});

test('climate: forecast length, spacing, and agreement with sampleAt', () => {
  const cl = new Climate(SEED);
  assert.equal(cl.forecast(0).length, 0);
  assert.equal(cl.forecast(1).length, 1);
  const day = cl.forecast(24, 100);
  assert.equal(day.length, 24);
  assert.equal(day[0].timeHours, 101, 'first entry is one hour ahead');
  assert.equal(day[23].timeHours, 124);
  for (let i = 1; i < day.length; i++) {
    assert.equal(day[i].timeHours - day[i - 1].timeHours, 1);
  }
  // Forecast entries are exactly what the clock will sample when it arrives.
  for (const entry of day) assert.deepEqual(entry, cl.sampleAt(entry.timeHours));
  // Forecasting does not move the live clock.
  cl.advance(50);
  const before = cl.nowHours;
  assert.equal(cl.forecast(48).length, 48);
  assert.equal(cl.forecast(48)[0].timeHours, before + 1);
  assert.equal(cl.nowHours, before);
});

test('climate: clock advance and input validation', () => {
  const a = new Climate(SEED);
  const b = new Climate(SEED);
  assert.equal(a.nowHours, 0);
  const s = a.advance(26.5);
  assert.equal(a.nowHours, 26.5);
  assert.deepEqual(s, b.sampleAt(26.5));
  assert.deepEqual(a.sample(), s);
  assert.throws(() => a.advance(-1), RangeError);
  assert.throws(() => a.sampleAt(-0.5), RangeError);
  assert.throws(() => a.forecast(-1), RangeError);
  assert.throws(() => a.forecast(2.5), RangeError);
  assert.throws(() => new Climate(SEED, { latitudeDeg: 91 }), RangeError);
  assert.throws(() => new Climate(SEED, { daysPerYear: 361 }), RangeError);
  assert.throws(() => new Climate(SEED, { weatherStepHours: 0 }), RangeError);
});
