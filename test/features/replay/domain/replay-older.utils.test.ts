import { describe, expect, it } from 'vitest';
import { wantsOlderNumbers, withOlderNumbers } from '@/features/replay/domain/replay-older.utils';
import type { ReplayWire } from '@/features/replay/domain/timeline.utils';
import type { NumericSeries } from '@/features/time-machine/domain/series.model';

const H = 3_600_000;
const FROM = Date.UTC(2026, 4, 1);
const wire = (entities: ReplayWire['entities']): ReplayWire => ({
  from: FROM,
  to: FROM + 30 * 24 * H,
  bucketMs: 30 * 60_000,
  entities,
});
const numeric = (t: number[], v: number[], source: NumericSeries['source']): NumericSeries => ({
  kind: 'numeric',
  source,
  stepMs: H,
  t,
  v,
  lo: v,
  hi: v,
  gaps: [],
});

describe('older numbers for the 30 day replay', () => {
  it('asks for numeric tracks that start late and for sensors the recorder returned nothing for', () => {
    const w = wire({
      'sensor.late': [[FROM + 20 * 24 * H, '20.5']],
      'sensor.full': [[FROM, '21']],
      'light.lamp': [[FROM + 20 * 24 * H, 'on']],
      'sensor.mixed': [
        [FROM + 20 * 24 * H, '4'],
        [FROM + 21 * 24 * H, 'unavailable'],
      ],
    });
    expect(
      wantsOlderNumbers(w, [
        'sensor.late',
        'sensor.full',
        'light.lamp',
        'sensor.none',
        'switch.none',
        'sensor.mixed',
      ]),
    ).toEqual(['sensor.late', 'sensor.none']);
  });

  it('puts the statistics buckets in front of the first recorded change and nothing else', () => {
    const first = FROM + 20 * 24 * H;
    const w = wire({ 'sensor.late': [[first, '20.5']], 'light.lamp': [[first, 'on']] });
    const merged = withOlderNumbers(w, {
      'sensor.late': numeric([FROM + H, FROM + 2 * H, first + H], [18.123, 19, 99], 'mixed'),
      'sensor.none': numeric([FROM + H], [7], 'statistics'),
      'sensor.recorder': numeric([FROM + H], [1], 'history'),
      'light.lamp': { kind: 'state', t: [FROM], s: ['on'], source: 'history' },
    });
    expect(merged.entities['sensor.late']).toEqual([
      [FROM + H, '18.12'],
      [FROM + 2 * H, '19'],
      [first, '20.5'],
    ]);
    expect(merged.entities['sensor.none']).toEqual([[FROM + H, '7']]);
    expect(merged.entities['sensor.recorder']).toBeUndefined();
    expect(merged.entities['light.lamp']).toEqual([[first, 'on']]);
    expect(w.entities['sensor.late']).toHaveLength(1); // the input is not changed
  });
});
