import { describe, expect, it } from 'vitest';
import { readHistory, shapeSeries } from '@/features/time-machine/domain/series-shape.utils';
import type { NumericSeries } from '@/features/time-machine/domain/series.model';

const DAY = 24 * 3_600_000;
const FROM = Date.UTC(2026, 4, 1);
const TO = FROM + 30 * DAY;

describe('series shaping at scale', () => {
  it('shapes 40 numeric entities of 30 days at one reading a minute into 240 buckets well under 2 s', () => {
    const answer = Array.from({ length: 40 }, (_, e) =>
      Array.from({ length: 43_200 }, (_, i) => ({
        entity_id: `sensor.s${e}`,
        state: String(20 + Math.sin(i / 100) * 5),
        last_updated: new Date(FROM + i * 60_000).toISOString(),
      })),
    );
    const ids = answer.map((_, e) => `sensor.s${e}`);
    const started = process.cpuUsage(); // CPU time, not wall time: a loaded machine must not fail it
    const history = readHistory([answer], new Set(ids), FROM, TO);
    const out = ids.map(
      (id) => shapeSeries(id, history.get(id), undefined, FROM, TO, 240) as NumericSeries,
    );
    const used = process.cpuUsage(started);
    const took = (used.user + used.system) / 1000;
    expect(out).toHaveLength(40);
    expect(out[0].t).toHaveLength(240);
    expect(out[0].stepMs).toBe(3 * 3_600_000);
    expect(took).toBeLessThan(2000);
  });
});
