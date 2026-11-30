import { expect, test } from 'vitest';
import {
  statePaint,
  stateKind,
  stateWords,
} from '@/features/lovelace/domain/lovelace-grid-state.utils';

const paint = { maps: [], active: 'ACTIVE', neutral: 'NEUTRAL' } as const;

test('state kinds', () => {
  expect(['on', 'open', 'home', 'playing', 'ON'].map(stateKind)).toEqual([
    'active',
    'active',
    'active',
    'active',
    'active',
  ]);
  expect(['off', 'closed', 'not_home', 'idle', 'standby'].map(stateKind)).toEqual([
    'neutral',
    'neutral',
    'neutral',
    'neutral',
    'neutral',
  ]);
  expect(['unavailable', 'unknown', ''].map(stateKind)).toEqual([
    'unavailable',
    'unavailable',
    'unavailable',
  ]);
  expect(stateKind('buffering')).toBe('other');
  expect(stateKind('21.5')).toBe('other');
});

test('statePaint defaults: active accent, neutral grey, unavailable hatched', () => {
  expect(statePaint('on', paint)).toEqual({ fill: 'ACTIVE', hatched: false });
  expect(statePaint('playing', paint)).toEqual({ fill: 'ACTIVE', hatched: false });
  expect(statePaint('closed', paint)).toEqual({ fill: 'NEUTRAL', hatched: false });
  expect(statePaint('unavailable', paint)).toEqual({ fill: 'NEUTRAL', hatched: true });
  expect(statePaint('unknown', paint).hatched).toBe(true);
  expect(statePaint('heat', paint).fill).toBe('#ff8a3d');
  expect(statePaint('cooling', paint).fill).toBe('#4aa8ff');
});

test('other states get a stable colour of their own', () => {
  const a = statePaint('buffering', paint).fill;
  expect(a).toMatch(/^#[0-9a-f]{6}$/);
  expect(statePaint('buffering', paint).fill).toBe(a);
  const colours = new Set(
    ['auto', 'dry_mode', 'fan_only_x', 'buffering', 'eco', 'boost', 'away_mode', 'sleep'].map(
      (s) => statePaint(s, paint).fill,
    ),
  );
  expect(colours.size).toBeGreaterThan(2);
});

test('statePaint: a lane colour beats the card colour beats the default, any CSS colour or accent', () => {
  const i = {
    maps: [{ on: '#111111' }, { on: '#222222', off: 'accent', open: '#333333' }],
    active: 'ACTIVE',
    neutral: 'NEUTRAL',
  };
  expect(statePaint('on', i).fill).toBe('#111111');
  expect(statePaint('open', i).fill).toBe('#333333');
  expect(statePaint('off', i).fill).toBe('var(--ml-accent)');
  expect(statePaint('home', i).fill).toBe('ACTIVE');
  expect(statePaint('unavailable', { ...i, maps: [{ unavailable: '#444444' }] })).toEqual({
    fill: '#444444',
    hatched: false,
  });
  expect(statePaint('on', { ...paint, maps: [{ on: 'url(javascript:1)' }] }).fill).toBe('ACTIVE');
  expect(statePaint('On', { ...paint, maps: [{ on: '#555555' }] }).fill).toBe('#555555');
  expect(statePaint('on', { ...paint, maps: [undefined, { on: 42 }] }).fill).toBe('ACTIVE');
});

test('stateWords', () => {
  expect(stateWords('not_home')).toBe('Not home');
  expect(stateWords('on')).toBe('On');
  expect(stateWords('')).toBe('Unknown');
});
