import type { ReplayWire, Timeline } from '@/features/replay/domain/timeline.utils';

export const T0 = new Date(2026, 5, 10, 12, 0, 0).getTime();
export const HOUR = 3_600_000;

/** A day of history: a lamp that goes on after an hour and the sun. `to` is "now". */
export const makeTimeline = (overrides: Partial<Timeline> = {}): Timeline => ({
  from: T0,
  to: T0 + 24 * HOUR,
  bucketMs: 60_000,
  tracks: {
    'light.lamp': {
      t: [T0, T0 + HOUR],
      s: ['off', 'on'],
      a: [undefined, { brightness: 200 }],
    },
    'sun.sun': { t: [T0], s: ['above_horizon'], a: [undefined] },
  },
  ...overrides,
});

/** The same history in the server's wire shape. */
export const makeWire = (overrides: Partial<ReplayWire> = {}): ReplayWire => ({
  from: T0,
  to: T0 + 24 * HOUR,
  bucketMs: 60_000,
  entities: {
    'light.lamp': [
      [T0, 'off'],
      [T0 + HOUR, 'on', { brightness: 200 }],
    ],
    'sun.sun': [[T0, 'above_horizon']],
  },
  ...overrides,
});
