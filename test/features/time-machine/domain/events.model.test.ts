import { describe, expect, it } from 'vitest';
import { MAX_EVENT_ENTRIES, parseEventsWire } from '@/features/time-machine/domain/events.model';

const wire = (entries: unknown[], extra: Record<string, unknown> = {}) => ({
  from: 1,
  to: 9,
  entries,
  ...extra,
});

describe('parseEventsWire', () => {
  it('reads the lines oldest first, with the cause when there is one', () => {
    const out = parseEventsWire(
      wire(
        [
          { t: 5, entity: 'light.b', state: 'on', by: 'Night schedule' },
          { t: 2, entity: 'light.a', state: 'off' },
        ],
        { truncated: true },
      ),
    );
    expect(out).toEqual({
      from: 1,
      to: 9,
      truncated: true,
      entries: [
        { t: 2, entity: 'light.a', state: 'off' },
        { t: 5, entity: 'light.b', state: 'on', by: 'Night schedule' },
      ],
    });
  });

  it('is not truncated unless it says so', () => {
    expect(parseEventsWire(wire([])).truncated).toBe(false);
    expect(parseEventsWire(wire([], { truncated: 'yes' })).truncated).toBe(false);
  });

  it('cuts a cause to 60 characters and leaves an empty or non-text one out', () => {
    const out = parseEventsWire(
      wire([
        { t: 1, entity: 'light.a', state: 'on', by: 'x'.repeat(90) },
        { t: 2, entity: 'light.a', state: 'off', by: '' },
        { t: 3, entity: 'light.a', state: 'on', by: 5 },
      ]),
    );
    expect(out.entries[0].by).toHaveLength(60);
    expect(out.entries[1]).not.toHaveProperty('by');
    expect(out.entries[2]).not.toHaveProperty('by');
  });

  it('drops lines that are malformed, for an odd entity id or with a state over 80 characters', () => {
    const out = parseEventsWire(
      wire([
        null,
        { t: 'x', entity: 'light.a', state: 'on' },
        { t: 1, entity: 'light.a' },
        { t: 1, entity: 4, state: 'on' },
        { t: 1, entity: 'Light A', state: 'on' },
        { t: 1, entity: 'light.a', state: 'x'.repeat(81) },
        { t: 1, entity: 'light.a', state: 'on' },
      ]),
    );
    expect(out.entries).toHaveLength(1);
  });

  it('reads at most the first 3000 lines', () => {
    const many = Array.from({ length: MAX_EVENT_ENTRIES + 10 }, (_, i) => ({
      t: i,
      entity: 'light.a',
      state: 'on',
    }));
    expect(parseEventsWire(wire(many)).entries).toHaveLength(MAX_EVENT_ENTRIES);
  });

  it('throws when the whole is not in shape', () => {
    for (const bad of [
      null,
      {},
      { from: 1, to: 2 },
      { from: 1, to: 'x', entries: [] },
      { from: 1, to: 2, entries: {} },
    ])
      expect(() => parseEventsWire(bad)).toThrow(
        'The logbook answer was not in the expected shape',
      );
  });
});
