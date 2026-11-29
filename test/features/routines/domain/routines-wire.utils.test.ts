import { describe, expect, it } from 'vitest';
import { parseRoutines } from '@/features/routines/domain/routines-wire.utils';

describe('parseRoutines', () => {
  it('drops what is malformed and keeps order', () => {
    const w = parseRoutines({
      from: 1,
      to: 2,
      days: 99,
      entities: {
        'light.a': [
          [5, 'on'],
          [3, 'off'],
          ['x', 'on'],
          [4, 'unknown', 1.5],
        ],
        'bad id': [[1, 'on']],
        'light.b': 'no',
      },
      covers: [
        {
          entity: 'light.a',
          verbs: ['turn_off', 'dance'],
          at: [60, 'x'],
          sun: [
            { event: 'sunset', offset: 5 },
            { event: 'noon', offset: 1 },
          ],
          sensors: ['binary_sensor.m', 5],
        },
        'x',
      ],
    });
    expect(w.days).toBe(30);
    expect(w.entities).toEqual({
      'light.a': [
        [3, 'off'],
        [4, 'unknown', 1.5],
        [5, 'on'],
      ],
    });
    expect(w.covers).toEqual([
      {
        entity: 'light.a',
        verbs: ['turn_off'],
        at: [60],
        sun: [{ event: 'sunset', offset: 5 }],
        sensors: ['binary_sensor.m'],
      },
    ]);
  });

  it('refuses a span that runs backwards and reads a missing covers as null', () => {
    expect(() => parseRoutines({ from: 2, to: 1, entities: {}, days: 14 })).toThrow();
    expect(parseRoutines({ from: 1, to: 2, days: 14, entities: {} }).covers).toBeNull();
  });
});
