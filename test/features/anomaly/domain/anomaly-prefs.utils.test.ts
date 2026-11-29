import { describe, expect, it } from 'vitest';
import {
  bannerWorthy,
  COOLDOWN_MS,
  EMPTY_PREFS,
  isHidden,
  markNormal,
  MAX_TOLERANCE,
  parsePrefs,
  restoreAll,
  SNOOZE_MS,
  snooze,
  visible,
  withScan,
} from '@/features/anomaly/domain/anomaly-prefs.utils';
import type { Anomaly } from '@/features/anomaly/domain/anomaly.model';

const NOW = 5 * COOLDOWN_MS;
const warning: Anomaly = {
  id: 'level:sensor.temp',
  rule: 'level',
  entity: 'sensor.temp',
  name: 'Temperature',
  severity: 'warning',
  title: 'Warm',
  message: 'Warmer than normal',
  hints: [],
  since: 1,
  teachable: true,
  ratio: 2,
};
const battery: Anomaly = {
  ...warning,
  id: 'battery:sensor.door_battery',
  rule: 'battery',
  entity: 'sensor.door_battery',
  teachable: false,
};

describe('parsePrefs', () => {
  it('is the empty prefs for anything that is not a record', () => {
    for (const raw of [null, undefined, 'x', 3, []]) expect(parsePrefs(raw)).toEqual(EMPTY_PREFS);
  });

  it('keeps a valid record as it was', () => {
    const prefs = {
      alerts: 'quiet',
      snoozed: { 'level:sensor.temp': 100 },
      ignored: ['battery:sensor.door_battery'],
      tolerance: { 'sensor.temp': 3 },
      raised: { 'level:sensor.temp': 50 },
      scan: { at: 10, count: 2 },
    };
    expect(parsePrefs(prefs)).toEqual(prefs);
  });

  it('drops what is not a valid id, time or factor', () => {
    const out = parsePrefs({
      alerts: 'anything',
      snoozed: { 'level:sensor.temp': 'soon', nonsense: 5, 'level:sensor.ok': 7 },
      ignored: ['bad', 4, 'battery:sensor.x', 'battery:sensor.x'],
      tolerance: { 'sensor.temp': -1, 'sensor.a': 0.5, 'sensor.b': 99, 'not an id': 3 },
      raised: { 'level:sensor.temp': Number.NaN },
      scan: { at: 'now', count: 3 },
    });
    expect(out).toEqual({
      alerts: 'banner',
      snoozed: { 'level:sensor.ok': 7 },
      ignored: ['battery:sensor.x'],
      tolerance: { 'sensor.b': MAX_TOLERANCE },
      raised: {},
      scan: null,
    });
  });

  it('clamps the scan count', () => {
    expect(parsePrefs({ scan: { at: 1, count: 5000 } }).scan).toEqual({ at: 1, count: 999 });
    expect(parsePrefs({ scan: { at: 1, count: -3 } }).scan).toEqual({ at: 1, count: 0 });
  });
});

describe('hiding', () => {
  it('a snooze hides for a week, then the card is back', () => {
    const hidden = snooze(EMPTY_PREFS, warning.id, NOW);
    expect(hidden.snoozed[warning.id]).toBe(NOW + SNOOZE_MS);
    expect(visible(hidden, [warning], NOW)).toEqual([]);
    expect(visible(hidden, [warning], NOW + SNOOZE_MS + 1)).toEqual([warning]);
  });

  it('dropping expired snoozes on the way', () => {
    const old = {
      ...EMPTY_PREFS,
      snoozed: { 'level:sensor.old': NOW - 1, 'level:sensor.live': NOW + 5 },
    };
    expect(Object.keys(snooze(old, warning.id, NOW).snoozed).sort()).toEqual([
      'level:sensor.live',
      warning.id,
    ]);
  });

  it('an ignored id stays hidden', () => {
    expect(isHidden({ ...EMPTY_PREFS, ignored: [warning.id] }, warning.id, NOW)).toBe(true);
    expect(isHidden(EMPTY_PREFS, warning.id, NOW)).toBe(false);
  });
});

describe('markNormal', () => {
  it('widens the band of a card that has one, at least 1.5 times', () => {
    const once = markNormal(EMPTY_PREFS, { ...warning, ratio: 1 });
    expect(once.tolerance[warning.entity]).toBe(1.5);
    expect(once.ignored).toEqual([]);
  });

  it('widens to cover what was seen', () => {
    expect(markNormal(EMPTY_PREFS, warning).tolerance[warning.entity]).toBe(2.5);
  });

  it('never widens past the cap', () => {
    const wide = { ...EMPTY_PREFS, tolerance: { [warning.entity]: 15 } };
    expect(markNormal(wide, { ...warning, ratio: 10 }).tolerance[warning.entity]).toBe(
      MAX_TOLERANCE,
    );
  });

  it('ignores a card without a band for good, once', () => {
    const once = markNormal(EMPTY_PREFS, battery);
    expect(once.ignored).toEqual([battery.id]);
    expect(markNormal(once, battery).ignored).toEqual([battery.id]);
    expect(once.tolerance).toEqual({});
  });
});

describe('restoreAll and withScan', () => {
  it('forgets snoozes, ignores and tolerances, keeps the mode and the stamps', () => {
    const taught = {
      ...EMPTY_PREFS,
      alerts: 'quiet' as const,
      snoozed: { [warning.id]: NOW },
      ignored: [battery.id],
      tolerance: { [warning.entity]: 3 },
      raised: { [warning.id]: 1 },
    };
    expect(restoreAll(taught)).toEqual({
      ...EMPTY_PREFS,
      alerts: 'quiet',
      raised: { [warning.id]: 1 },
    });
  });

  it('remembers when the last scan was and how much it found', () => {
    expect(withScan(EMPTY_PREFS, 9, 4).scan).toEqual({ at: 9, count: 4 });
  });
});

describe('bannerWorthy', () => {
  it('raises a warning once, then stays quiet for a day', () => {
    const first = bannerWorthy(EMPTY_PREFS, [warning], new Set(), NOW);
    expect(first.alerts).toEqual([warning]);
    const stamped = { ...EMPTY_PREFS, raised: first.raised };
    expect(bannerWorthy(stamped, [warning], new Set(), NOW + 1000).alerts).toEqual([]);
    expect(bannerWorthy(stamped, [warning], new Set(), NOW + COOLDOWN_MS).alerts).toEqual([
      warning,
    ]);
  });

  it('keeps one that is already on screen', () => {
    const stamped = {
      ...EMPTY_PREFS,
      raised: bannerWorthy(EMPTY_PREFS, [warning], new Set(), NOW).raised,
    };
    expect(bannerWorthy(stamped, [warning], new Set([warning.id]), NOW + 1000).alerts).toEqual([
      warning,
    ]);
  });

  it('only warnings, never snoozed or ignored ones', () => {
    const notice = { ...warning, id: 'level:sensor.other', severity: 'notice' as const };
    expect(bannerWorthy(EMPTY_PREFS, [notice], new Set(), NOW).alerts).toEqual([]);
    expect(
      bannerWorthy(snooze(EMPTY_PREFS, warning.id, NOW), [warning], new Set(), NOW).alerts,
    ).toEqual([]);
    expect(
      bannerWorthy({ ...EMPTY_PREFS, ignored: [warning.id] }, [warning], new Set(), NOW).alerts,
    ).toEqual([]);
  });

  it('lets old stamps drop out so the table cannot grow', () => {
    const prefs = { ...EMPTY_PREFS, raised: { 'level:sensor.old': NOW - 4 * COOLDOWN_MS } };
    expect(bannerWorthy(prefs, [], new Set(), NOW).raised).toEqual({});
  });
});
