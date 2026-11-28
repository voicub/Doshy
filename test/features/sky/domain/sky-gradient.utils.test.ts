import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  acesFilmic,
  inverseAces,
  makeSkyLook,
  skyLook,
  type Rgb,
  type SkyInput,
  type SkyLook,
} from '@/features/sky/domain/sky-gradient.utils';
import { cloudNoiseAt, cloudNoiseTexels } from '@/features/sky/domain/sky-noise.utils';

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** daylight as the sky store derives it from the sun's height */
const daylightOf = (el: number) => smooth(-8, 10, el);

const lum = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const sat = (c: Rgb) => Math.max(...c) - Math.min(...c);

const at = (el: number, extra: Partial<SkyInput> = {}) =>
  skyLook(
    {
      sunElevation: el,
      daylight: daylightOf(el),
      cloud: 0,
      rain: 0,
      snow: 0,
      fog: 0,
      moonElevation: -90,
      moonIllumination: 0.5,
      light: false,
      ...extra,
    },
    makeSkyLook(),
  );

const numbers = (l: SkyLook): number[] => [
  ...l.zenith,
  ...l.mid,
  ...l.horizon,
  ...l.glow,
  l.glowAmount,
  ...l.sunGlow,
  l.sunGlowAmount,
  l.sunDisc,
  ...l.moonGlow,
  l.moonGlowAmount,
  l.stars,
  l.cloudCover,
  ...l.cloudLit,
  ...l.cloudShade,
];

test('every number is finite and in range, for every sun height, weather and theme', () => {
  for (let el = -40; el <= 90; el += 2.5) {
    for (const w of [
      {},
      { cloud: 1 },
      { rain: 1, cloud: 1 },
      { snow: 1, cloud: 0.8 },
      { fog: 1 },
      { moonElevation: 40, moonIllumination: 1 },
      { light: true },
    ]) {
      for (const n of numbers(at(el, w)))
        assert.ok(Number.isFinite(n) && n >= 0 && n <= 1, `el ${el} ${JSON.stringify(w)}: ${n}`);
    }
  }
  for (const n of numbers(at(Number.NaN)))
    assert.ok(Number.isFinite(n), 'an unknown sun still gives a sky');
});

test('deterministic, and writing into a reused object gives the same sky as a fresh one', () => {
  const reused = makeSkyLook();
  skyLook(
    {
      sunElevation: 50,
      daylight: 1,
      cloud: 1,
      rain: 1,
      snow: 0,
      fog: 0,
      moonElevation: 10,
      moonIllumination: 1,
      light: true,
    },
    reused,
  );
  const input: SkyInput = {
    sunElevation: -3,
    daylight: daylightOf(-3),
    cloud: 0.2,
    rain: 0,
    snow: 0,
    fog: 0.1,
    moonElevation: 20,
    moonIllumination: 0.4,
    light: false,
  };
  assert.deepEqual(skyLook(input, reused), skyLook(input));
});

test('clear sky: the zenith only gets brighter as the sun climbs, from deep navy to blue', () => {
  let last = -1;
  for (let el = -25; el <= 60; el += 1) {
    const l = lum(at(el).zenith);
    assert.ok(l >= last - 1e-9, `zenith brightness fell at ${el} degrees`);
    last = l;
  }
  assert.ok(lum(at(-30).zenith) < 0.07, 'deep night is deep navy');
  const noon = at(48);
  assert.ok(noon.zenith[2] > noon.zenith[0] * 1.5, 'the day sky is blue');
  assert.ok(
    lum(noon.zenith) < lum(noon.horizon),
    'deeper blue overhead, paler haze at the horizon',
  );
  assert.ok(
    lum(noon.mid) > lum(noon.zenith) && lum(noon.mid) < lum(noon.horizon),
    'the middle sits between',
  );
});

test('noon: no horizon band, a full sun, no stars', () => {
  const l = at(48);
  assert.equal(l.glowAmount, 0);
  assert.ok(l.sunGlowAmount > 0.99 && l.sunDisc > 0.99);
  assert.equal(l.stars, 0);
  assert.equal(l.moonGlowAmount, 0);
});

test('golden hour and sunset: a warm horizon band, a low orange sun', () => {
  for (const el of [0, 3]) {
    const l = at(el);
    assert.ok(l.glowAmount > 0.6, `band at ${el}`);
    assert.ok(l.glow[0] > l.glow[2] * 1.4, 'the band is warm');
    assert.ok(l.horizon[0] > l.horizon[2], 'the horizon itself is amber');
    assert.ok(l.sunGlow[0] > l.sunGlow[2] * 1.2, 'a low sun is orange');
  }
  assert.ok(
    at(1).glowAmount > at(25).glowAmount && at(1).glowAmount > at(-18).glowAmount,
    'the band peaks around sunset',
  );
});

test('civil, nautical and astronomical twilight: violet and deep blue banding that darkens step by step, stars coming out', () => {
  const civil = at(-5);
  const nautical = at(-10);
  const astro = at(-16);
  assert.ok(
    lum(civil.horizon) > lum(nautical.horizon) && lum(nautical.horizon) > lum(astro.horizon),
    'the horizon darkens',
  );
  assert.ok(
    civil.glowAmount > nautical.glowAmount && nautical.glowAmount > astro.glowAmount,
    'the band fades',
  );
  assert.ok(
    civil.horizon[2] > civil.horizon[1] || civil.glow[0] > civil.glow[1],
    'rose and violet, not yellow',
  );
  assert.ok(nautical.zenith[2] > nautical.zenith[0] * 2, 'deep blue overhead');
  assert.ok(
    civil.stars < nautical.stars && nautical.stars < astro.stars,
    'stars come out as the sky darkens',
  );
  assert.ok(civil.stars < 0.2 && astro.stars > 0.9);
  let last = -1;
  for (let el = 4; el >= -25; el -= 1) {
    const s = at(el).stars;
    assert.ok(s >= last - 1e-9, `the stars only get stronger as the sun sinks (${el})`);
    last = s;
  }
});

test('night: deep navy with stars; a bright moon above the horizon glows and lifts it, a new or a set moon does not', () => {
  const dark = at(-35);
  assert.ok(dark.stars > 0.95 && dark.moonGlowAmount === 0 && dark.glowAmount === 0);
  assert.ok(
    dark.zenith[2] > dark.zenith[0] * 3 && lum(dark.horizon) < 0.22 && lum(dark.horizon) > 0.05,
    'navy, not black',
  );
  const full = at(-35, { moonElevation: 40, moonIllumination: 1 });
  const crescent = at(-35, { moonElevation: 40, moonIllumination: 0.1 });
  const set = at(-35, { moonElevation: -20, moonIllumination: 1 });
  assert.ok(
    full.moonGlowAmount > 0.9 &&
      crescent.moonGlowAmount < full.moonGlowAmount * 0.2 &&
      set.moonGlowAmount === 0,
  );
  assert.ok(
    lum(full.horizon) > lum(dark.horizon) && full.stars < dark.stars,
    'moonlight lifts the sky and drowns the faint stars',
  );
  assert.equal(
    at(30, { moonElevation: 40, moonIllumination: 1 }).moonGlowAmount,
    0,
    'no moon glow in daylight',
  );
});

test('overcast: flat grey-blue, the sun and stars gone, a cloud mass', () => {
  const clear = at(40);
  const grey = at(40, { cloud: 1 });
  assert.ok(
    sat(grey.horizon) < sat(clear.horizon) * 0.65 && sat(grey.zenith) < sat(clear.zenith) * 0.4,
    'the colour is out of the sky',
  );
  assert.ok(grey.zenith[2] >= grey.zenith[0], 'still a cool grey');
  assert.ok(
    Math.abs(lum(grey.zenith) - lum(grey.horizon)) <
      Math.abs(lum(clear.zenith) - lum(clear.horizon)),
    'flatter',
  );
  assert.ok(grey.sunDisc < 0.02 && grey.sunGlowAmount < 0.15 && grey.cloudCover === 1);
  assert.equal(at(-30, { cloud: 1 }).stars, 0, 'no stars through an overcast night');
  assert.ok(at(40, { cloud: 0.5 }).cloudCover === 0.5);
});

test('storm: dark slate, darker than the same hour of a clear or an overcast day', () => {
  const clear = at(40);
  const overcast = at(40, { cloud: 1 });
  const storm = at(40, { cloud: 1, rain: 1 });
  assert.ok(
    lum(storm.horizon) < lum(overcast.horizon) &&
      lum(storm.zenith) < lum(overcast.zenith) &&
      lum(overcast.horizon) < lum(clear.horizon),
  );
  assert.ok(storm.cloudLit[0] < overcast.cloudLit[0], 'the clouds are darker too');
  assert.ok(storm.glowAmount === 0 && storm.sunDisc === 0);
});

test('snow: bright and milky by day, a pale glimmer at night; brighter than a rainy sky', () => {
  const snow = at(40, { snow: 1, cloud: 0.9 });
  assert.ok(lum(snow.horizon) > 0.7 && sat(snow.horizon) < 0.12, 'milky white');
  assert.ok(lum(snow.horizon) > lum(at(40, { rain: 1, cloud: 1 }).horizon));
  assert.ok(
    lum(at(-35, { snow: 1, cloud: 0.9 }).horizon) > lum(at(-35).horizon),
    'snow lifts the night',
  );
});

test("fog: the whole sky takes the fog's colour, a day fog bright and a night fog dark", () => {
  const day = at(40, { fog: 1 });
  for (const c of [day.zenith, day.mid, day.horizon]) assert.ok(sat(c) < 0.11);
  assert.ok(Math.abs(lum(day.zenith) - lum(day.horizon)) < 0.03, 'nothing shows through it');
  assert.ok(lum(day.horizon) > 0.6 && lum(at(-35, { fog: 1 }).horizon) < 0.15);
  assert.ok(day.sunDisc === 0 && at(-35, { fog: 1 }).stars === 0);
});

test('light theme: a lighter night, the day unchanged', () => {
  assert.ok(lum(at(-35, { light: true }).zenith) > lum(at(-35).zenith) * 1.5, 'lifted');
  assert.ok(lum(at(-35, { light: true }).zenith) < 0.15, 'still plainly night');
  assert.deepEqual(at(48, { light: true }), at(48), 'daylight does not depend on the theme');
});

test('the cloud noise repeats seamlessly, is deterministic and uses its whole range', () => {
  assert.ok(
    Math.abs(cloudNoiseAt(0.31, 0.77) - cloudNoiseAt(1.31, 3.77)) < 1e-9,
    'periodic in both directions',
  );
  assert.equal(cloudNoiseAt(0.123, 0.456), cloudNoiseAt(0.123, 0.456));
  const t = cloudNoiseTexels(64);
  assert.equal(t.length, 64 * 64);
  assert.deepEqual(t, cloudNoiseTexels(64));
  const mean = t.reduce((a, b) => a + b, 0) / t.length / 255;
  const sd = Math.sqrt(t.reduce((a, b) => a + (b / 255 - mean) ** 2, 0) / t.length);
  assert.ok(mean > 0.35 && mean < 0.65, `mean ${mean}`);
  assert.ok(sd > 0.12, `contrast ${sd}`);
  let rough = 0;
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 63; x++) rough += Math.abs(t[y * 64 + x + 1] - t[y * 64 + x]) / 255;
  assert.ok(rough / (64 * 63) < 0.08, 'soft, not static');
});

test('the inverse tone map undoes ACES, so the sky is drawn as authored', () => {
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (const el of [-30, -10, -3, 2, 12, 40]) {
    for (const c of [at(el).zenith, at(el).mid, at(el).horizon, at(el, { cloud: 1 }).horizon]) {
      const shown: Rgb = [linear(c[0]), linear(c[1]), linear(c[2])];
      const back = acesFilmic(inverseAces(shown));
      for (let k = 0; k < 3; k++)
        assert.ok(Math.abs(back[k] - shown[k]) < 0.01, `el ${el}: ${shown} came back as ${back}`);
    }
  }
  assert.ok(
    inverseAces([0.4, 0.6, 0.9])[2] > 0.9,
    'a saturated blue has to be drawn brighter than it appears',
  );
});
