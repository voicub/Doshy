import { describe, expect, it } from 'vitest';
import { shapeLogbook } from '@/features/time-machine/domain/events-shape.utils';
import { MAX_EVENT_ENTRIES } from '@/features/time-machine/domain/events.model';
import { epochMs } from '@/features/time-machine/domain/time-stamp.utils';

const T = Date.UTC(2026, 5, 10, 12);
const item = (o: Record<string, unknown>) => ({
  when: T / 1000,
  entity_id: 'light.a',
  state: 'on',
  ...o,
});

describe('epochMs', () => {
  it('reads seconds, milliseconds and ISO text', () => {
    expect(epochMs(T / 1000)).toBe(T);
    expect(epochMs(T / 1000 + 0.5)).toBe(T + 500);
    expect(epochMs(T)).toBe(T);
    expect(epochMs(new Date(T).toISOString())).toBe(T);
  });

  it('answers null for anything else', () => {
    for (const v of [undefined, null, '', 'soon', NaN, {}, true]) expect(epochMs(v)).toBeNull();
  });
});

describe('shapeLogbook', () => {
  it('maps when as seconds, ms or ISO to ms', () => {
    const w = shapeLogbook(
      [
        item({ when: T / 1000 }),
        item({ when: T + 1000, entity_id: 'light.b' }),
        item({ when: new Date(T + 2000).toISOString(), entity_id: 'light.c' }),
      ],
      T - 1,
      T + 9000,
    );
    expect(w).toEqual({
      from: T - 1,
      to: T + 9000,
      truncated: false,
      entries: [
        { t: T, entity: 'light.a', state: 'on' },
        { t: T + 1000, entity: 'light.b', state: 'on' },
        { t: T + 2000, entity: 'light.c', state: 'on' },
      ],
    });
  });

  it('skips items without an entity, a state or a readable time', () => {
    const w = shapeLogbook(
      [
        { when: T / 1000, name: 'Night schedule', message: 'triggered', domain: 'automation' },
        item({ entity_id: undefined }),
        item({ state: undefined }),
        item({ state: '' }),
        item({ when: 'never' }),
        item({ entity_id: 'Not An Id' }),
        null,
        item({}),
      ],
      0,
      1,
    );
    expect(w.entries).toHaveLength(1);
  });

  it('chooses the cause: entity name, then context name, then service', () => {
    const w = shapeLogbook(
      [
        item({
          when: 1_000_000_001,
          context_entity_id_name: 'Night schedule',
          context_name: 'Ann',
          context_service: 'turn_on',
        }),
        item({
          when: 1_000_000_002,
          context_entity_id_name: ' ',
          context_name: 'Ann',
          context_service: 'turn_on',
        }),
        item({ when: 1_000_000_003, context_service: 'turn_on' }),
        item({ when: 1_000_000_004, context_name: 'N'.repeat(100) }),
        item({ when: 1_000_000_005 }),
      ],
      0,
      1,
    );
    expect(w.entries.map((e) => e.by)).toEqual([
      'Night schedule',
      'Ann',
      'turn_on',
      'N'.repeat(60),
      undefined,
    ]);
    expect('by' in w.entries[4]).toBe(false);
  });

  it('sorts oldest first and cuts a long state to 80 characters', () => {
    const w = shapeLogbook([item({ when: T / 1000 + 5, state: 'x'.repeat(120) }), item({})], 0, 1);
    expect(w.entries.map((e) => e.t)).toEqual([T, T + 5000]);
    expect(w.entries[1].state).toHaveLength(80);
  });

  it('keeps the newest entries and says it truncated', () => {
    const items = Array.from({ length: MAX_EVENT_ENTRIES + 5 }, (_, i) =>
      item({ when: T / 1000 + i }),
    );
    const w = shapeLogbook(items, 0, 1);
    expect(w.truncated).toBe(true);
    expect(w.entries).toHaveLength(MAX_EVENT_ENTRIES);
    expect(w.entries[0].t).toBe(T + 5000);
    expect(w.entries[MAX_EVENT_ENTRIES - 1].t).toBe(T + (MAX_EVENT_ENTRIES + 4) * 1000);
  });

  it('answers an empty feed for a malformed answer', () => {
    expect(shapeLogbook(null, 1, 2)).toEqual({ from: 1, to: 2, entries: [], truncated: false });
  });
});
