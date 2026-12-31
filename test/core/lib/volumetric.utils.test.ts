import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  VIEW_FAR,
  VOLUMETRIC_CHOICES,
  VOLUMETRIC_MODES,
  airHaze,
  godraysWithin,
  isVolumetricChoice,
  lampGain,
  quantizeHaze,
  raysHaze,
  resolveVolumetric,
  restoredVolumetric,
  sunShaftGain,
  viewFade,
  volumeLamps,
} from '@/core/lib/volumetric.utils';
import { TIER_ORDER, TIERS, knobsFor, type Tier } from '@/core/lib/quality.store';

const DEVICE = { tier: 'high' as Tier, reasons: [] };
const SOFTWARE = { tier: 'high' as Tier, reasons: [], software: true };

test('by default Eco has none, Light and Balanced the simple layer, Detailed and Ultra the full one', () => {
  const modes = TIER_ORDER.map((t) => knobsFor({ tier: t, device: DEVICE }).volumetric);
  assert.deepEqual(modes, ['off', 'cheap', 'cheap', 'full', 'full']);
  assert.deepEqual(
    TIER_ORDER.map((t) => TIERS[t].volumetric),
    modes,
  );
});

test('a tier never has less volumetric light than the one below it', () => {
  const rank = (m: string) => VOLUMETRIC_MODES.indexOf(m as (typeof VOLUMETRIC_MODES)[number]);
  for (let i = 1; i < TIER_ORDER.length; i++)
    assert.ok(rank(TIERS[TIER_ORDER[i - 1]].volumetric) <= rank(TIERS[TIER_ORDER[i]].volumetric));
});

test('a mode the owner picked is theirs on every tier; Automatic follows the tier', () => {
  for (const tier of TIER_ORDER)
    for (const choice of VOLUMETRIC_MODES)
      assert.equal(knobsFor({ tier, device: DEVICE, volumetric: choice }).volumetric, choice);
  assert.equal(resolveVolumetric('full', 'auto'), 'full');
  assert.equal(resolveVolumetric('off', 'cheap'), 'cheap');
  assert.equal(knobsFor({ tier: 'high', device: SOFTWARE }).volumetric, 'full');
  assert.equal(
    knobsFor({ tier: 'high', device: SOFTWARE }).godrays,
    'off',
    'the raymarch stays off in software unless asked for',
  );
});

test('the rays follow the layer on Automatic: part of Full, none in Simple or Off; the God rays row wins when picked', () => {
  const rays = (volumetric: 'off' | 'cheap' | 'full', godrays: 'auto' | 'off' | 'soft' | 'rich') =>
    knobsFor({ tier: 'high', device: DEVICE, volumetric, godrays }).godrays;
  assert.equal(rays('full', 'auto'), 'soft');
  assert.equal(rays('cheap', 'auto'), 'off');
  assert.equal(rays('off', 'auto'), 'off');
  assert.equal(rays('cheap', 'rich'), 'rich');
  assert.equal(rays('full', 'off'), 'off');
  assert.equal(knobsFor({ tier: 'medium', device: DEVICE, volumetric: 'full' }).godrays, 'soft');
  assert.equal(
    knobsFor({ tier: 'low', device: DEVICE, volumetric: 'full' }).godrays,
    'off',
    'no film post stack: no rays',
  );
  assert.equal(godraysWithin('full', 'rich', 'film', false, 'auto'), 'rich');
});

test('the knobs are one of a fixed set of objects, so they are a stable store selector', () => {
  const a = knobsFor({ tier: 'low', device: DEVICE, volumetric: 'full' });
  assert.equal(knobsFor({ tier: 'low', device: DEVICE, volumetric: 'full' }), a);
  assert.equal(knobsFor({ tier: 'high', device: DEVICE, volumetric: 'auto' }), TIERS.high);
  assert.equal(knobsFor({ tier: 'high', device: DEVICE }), TIERS.high);
});

test('a saved choice: kept when valid, Automatic when missing or damaged', () => {
  for (const c of VOLUMETRIC_CHOICES) assert.equal(restoredVolumetric(c), c);
  assert.equal(restoredVolumetric(undefined), 'auto');
  assert.equal(restoredVolumetric('brilliant'), 'auto');
  assert.equal(isVolumetricChoice(3), false);
});

test('lamps allowed grow with the mode', () => {
  assert.equal(volumeLamps('off'), 0);
  assert.ok(volumeLamps('cheap') > 0);
  assert.ok(volumeLamps('full') > volumeLamps('cheap'));
});

test('haze: clear air is 0, fog is itself, rain and snow count for part, all within 0..1', () => {
  assert.equal(airHaze({ fog: 0, rain: 0, snow: 0 }), 0);
  assert.equal(airHaze({ fog: 0.8, rain: 0, snow: 0 }), 0.8);
  assert.equal(airHaze({ fog: 0, rain: 1, snow: 0 }), 0.5);
  assert.equal(airHaze({ fog: 0, rain: 0, snow: 1 }), 0.6);
  assert.equal(airHaze({ fog: 3, rain: 0, snow: 0 }), 1);
  assert.equal(quantizeHaze(0.52), 0.5);
  assert.equal(quantizeHaze(2), 1);
});

test('thicker air makes beams and halos stronger, and rays denser', () => {
  assert.ok(lampGain(0, 1) > lampGain(0, 0));
  assert.ok(sunShaftGain(1) > sunShaftGain(0));
  assert.equal(sunShaftGain(0), 1);
  assert.equal(raysHaze(0), 1);
  assert.ok(raysHaze(1) > 1);
});

test('a lamp reads full at night, faint under a bright day', () => {
  assert.equal(lampGain(0, 0), 1);
  assert.ok(lampGain(1, 0) < 0.5);
  let last = Infinity;
  for (let d = 0; d <= 1.0001; d += 0.1) {
    const g = lampGain(d, 0);
    assert.ok(g <= last + 1e-9, `daylight ${d}`);
    last = g;
  }
});

test('a walker sees a lamp out to the view limit, fading over the last stretch', () => {
  assert.equal(viewFade(2), 1);
  assert.equal(viewFade(VIEW_FAR), 0);
  assert.equal(viewFade(VIEW_FAR + 20), 0);
  const mid = viewFade(VIEW_FAR - 3);
  assert.ok(mid > 0 && mid < 1);
});
