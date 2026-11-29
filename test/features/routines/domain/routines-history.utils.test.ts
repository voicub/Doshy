import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DAYS,
  MAX_EVENTS_PER_ENTITY,
  historyPaths,
  parseRoutinesQuery,
  shapeChanges,
  spanFor,
} from '@/features/routines/domain/routines-history.utils';

const query = (s: string) => parseRoutinesQuery(new URLSearchParams(s));
const FROM = Date.UTC(2026, 10, 1);

describe('parseRoutinesQuery', () => {
  it('accepts plain device ids of the kinds a routine may touch, with the default days', () => {
    const ok = query('entities=light.hall,cover.bed,binary_sensor.door');
    expect(ok).toEqual({
      ok: true,
      entities: ['light.hall', 'cover.bed', 'binary_sensor.door'],
      days: DEFAULT_DAYS,
    });
    expect(query('entities=light.hall&days=30')).toMatchObject({ ok: true, days: 30 });
  });

  it.each([
    '',
    'entities=',
    'entities=light.hall&days=6',
    'entities=light.hall&days=31',
    'entities=light.hall&days=2.5',
    'entities=light.hall&days=x',
    'entities=Light.Hall',
    'entities=lock.front',
    'entities=alarm_control_panel.home',
    'entities=sensor.temp',
    `entities=${Array.from({ length: 151 }, (_, i) => `light.l${i}`).join(',')}`,
  ])('refuses %s', (bad) => {
    expect(query(bad).ok).toBe(false);
  });

  it('collapses repeated ids', () => {
    expect(query('entities=light.a,light.a')).toMatchObject({ ok: true, entities: ['light.a'] });
  });
});

describe('spanFor', () => {
  it('reaches back the asked days plus today and a day of slack', () => {
    const { from, to } = spanFor(14, 1_000_000_000_000);
    expect(to - from).toBe(16 * 86_400_000);
    expect(to).toBe(1_000_000_000_000);
  });
});

describe('historyPaths', () => {
  it('asks covers and thermostats with their attributes, everything else without', () => {
    const paths = historyPaths(
      ['light.hall', 'cover.bed', 'climate.house', 'binary_sensor.door'],
      FROM,
      FROM + 86_400_000,
    );
    expect(paths).toHaveLength(2);
    const rich = paths.find((p) => p.includes('significant_changes_only=0'));
    const plain = paths.find((p) => p.includes('minimal_response'));
    expect(rich).toContain('filter_entity_id=cover.bed,climate.house');
    expect(plain).toContain('filter_entity_id=light.hall,binary_sensor.door');
    expect(plain).toContain('no_attributes');
  });

  it('omits the query nobody needs', () => {
    expect(historyPaths(['light.hall'], FROM, FROM + 1000)).toHaveLength(1);
  });
});

describe('shapeChanges', () => {
  const rows = (id: string, list: [string, string, Record<string, unknown>?][]) =>
    list.map(([at, state, attributes]) => ({
      entity_id: id,
      state,
      last_updated: at,
      ...(attributes ? { attributes } : {}),
    }));

  it('clamps to the start, drops repeats and keeps the number that matters', () => {
    const answer = [
      [
        rows('cover.bed', [
          ['2026-10-31T20:00:00Z', 'closed', { current_position: 0 }],
          ['2026-11-01T06:00:00Z', 'opening', { current_position: 0 }],
          ['2026-11-01T06:00:20Z', 'open', { current_position: 100 }],
          ['2026-11-01T06:00:30Z', 'open', { current_position: 100 }],
        ]),
      ],
      [
        rows('light.hall', [
          ['2026-10-31T23:00:00Z', 'on'],
          ['2026-11-01T21:10:00Z', 'off'],
          ['2026-11-01T21:10:00Z', 'off'],
        ]),
        rows('light.other', [['2026-11-01T01:00:00Z', 'on']]),
      ],
      'not a list',
    ];
    const out = shapeChanges(answer, ['cover.bed', 'light.hall'], FROM);
    expect(out['cover.bed']).toEqual([
      [FROM, 'closed', 0],
      [Date.UTC(2026, 10, 1, 6), 'opening', 0],
      [Date.UTC(2026, 10, 1, 6, 0, 20), 'open', 100],
    ]);
    expect(out['light.hall']).toEqual([
      [FROM, 'on'],
      [Date.UTC(2026, 10, 1, 21, 10), 'off'],
    ]);
    expect(out['light.other']).toBeUndefined();
  });

  it('cuts a very busy device to its newest changes', () => {
    const busy = Array.from({ length: MAX_EVENTS_PER_ENTITY + 200 }, (_, i) => ({
      entity_id: 'light.hall',
      state: i % 2 ? 'on' : 'off',
      last_updated: new Date(FROM + (i + 1) * 60_000).toISOString(),
    }));
    const out = shapeChanges([[busy]], ['light.hall'], FROM);
    expect(out['light.hall']).toHaveLength(MAX_EVENTS_PER_ENTITY);
    expect(out['light.hall'].at(-1)?.[0]).toBe(FROM + (MAX_EVENTS_PER_ENTITY + 200) * 60_000);
  });
});
