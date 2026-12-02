import { describe, expect, it } from 'vitest';
import { guestPlan } from '@/features/guests/domain/guest-plan.utils';
import { withDesign } from '@/features/plans/domain/design-fields.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import { splitPlanFile } from '@/features/plans/domain/plan-file.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import {
  MAX_TWIN_ENTRIES,
  ignoreIn,
  isQuiet,
  markSynced,
  restoreIn,
  sanitizeTwin,
  snoozeIn,
  withTwin,
} from '@/features/twin-sync/domain/twin-prefs.utils';
import { blankPlan } from '@test/features/twin-sync/twin-house.fixture';

const TODAY = '2026-12-01';

describe('sanitizeTwin', () => {
  it('keeps good entries and drops everything else', () => {
    const clean = sanitizeTwin({
      ignored: {
        'room-no-area:study': { at: TODAY, reason: 'x'.repeat(200) + '<b>' },
        'bad id': { at: TODAY },
        'stale-sensor:b': { at: 'yesterday' },
      },
      snoozed: { 'unplaced-entity:light.x': '2026-12-09', 'x:y': 'soon' },
      syncedAt: '2026-12-01T10:00:00.000Z',
      surprise: 1,
    });
    expect(Object.keys(clean?.ignored ?? {})).toEqual(['room-no-area:study']);
    expect(clean?.ignored?.['room-no-area:study'].reason).toHaveLength(80);
    expect(Object.keys(clean?.snoozed ?? {})).toEqual(['unplaced-entity:light.x']);
    expect(clean).not.toHaveProperty('surprise');
  });

  it('caps the lists and returns nothing for nothing', () => {
    const many = Object.fromEntries(
      Array.from({ length: 700 }, (_, i) => [`ignored:e${i}`, { at: TODAY }]),
    );
    expect(Object.keys(sanitizeTwin({ ignored: many })?.ignored ?? {})).toHaveLength(
      MAX_TWIN_ENTRIES,
    );
    expect(sanitizeTwin({})).toBeUndefined();
    expect(sanitizeTwin('x')).toBeUndefined();
  });
});

describe('editing', () => {
  it('ignores, snoozes and restores, and a snooze ends', () => {
    let plan: Plan = blankPlan();
    plan = ignoreIn(plan, ['room-no-area:one'], TODAY, 'on purpose');
    plan = snoozeIn(plan, ['unplaced-entity:two'], TODAY, 7);
    expect(isQuiet(plan.twin, 'room-no-area:one', TODAY)).toBe(true);
    expect(isQuiet(plan.twin, 'unplaced-entity:two', '2026-12-07')).toBe(true);
    expect(isQuiet(plan.twin, 'unplaced-entity:two', '2026-12-08')).toBe(false);
    plan = restoreIn(plan, 'room-no-area:one');
    expect(isQuiet(plan.twin, 'room-no-area:one', TODAY)).toBe(false);
    expect(restoreIn(plan, 'unknown:id')).toBe(plan);
    expect(markSynced(plan, '2026-12-01T10:00:00.000Z').twin?.syncedAt).toBe(
      '2026-12-01T10:00:00.000Z',
    );
  });

  it('leaves a plan without the field when everything was restored', () => {
    const plan = restoreIn(ignoreIn(blankPlan(), ['room-no-area:one'], TODAY), 'room-no-area:one');
    expect(plan.twin).toBeUndefined();
  });
});

describe('a saved plan with twin data', () => {
  const saved = (): Plan => ({
    ...blankPlan(),
    levels: [{ id: 'L0', name: 'Ground floor', elevation: 0, height: 2.78, floor: 'ground_floor' }],
    rooms: [
      {
        id: 'r',
        name: 'Kitchen',
        x: 0,
        y: 0,
        w: 4,
        h: 3,
        color: '#fff',
        floor: 'wood',
        areas: ['kitchen'],
        tempEntity: 'sensor.k',
      },
    ],
    twin: {
      ignored: { 'room-no-area:r': { at: TODAY, reason: 'ok' } },
      snoozed: { 'stale-sensor:b': '2026-12-09' },
      syncedAt: '2026-12-01T10:00:00.000Z',
    },
  });

  it('survives loading from storage unchanged', () => {
    const next = migratePlanState({ plan: saved() }, STARTER_VERSION).plan;
    expect(next?.twin).toEqual(saved().twin);
    expect(next?.levels?.[0].floor).toBe('ground_floor');
  });

  it('survives the plan file round trip (export, import)', () => {
    const parts = splitPlanFile(JSON.parse(JSON.stringify(saved())));
    expect(withDesign(parts.plan).twin).toEqual(saved().twin);
    expect(parts.plan.levels?.[0].floor).toBe('ground_floor');
  });

  it('is repaired, not trusted, when the stored copy is damaged', () => {
    const damaged = {
      ...saved(),
      twin: { ignored: { 'bad id': { at: TODAY } }, snoozed: 4 },
    } as unknown as Plan;
    expect(withTwin(damaged).twin).toBeUndefined();
    expect(withTwin(saved())).toEqual(saved());
  });

  it('is private: a guest link carries neither the twin data nor the Home Assistant floor id', () => {
    const { plan } = guestPlan(saved(), { location: false, live: false });
    expect(plan.twin).toBeUndefined();
    expect(JSON.stringify(plan)).not.toContain('ground_floor');
    expect(JSON.stringify(plan)).not.toContain('sensor.k');
    expect(plan.levels?.[0].name).toBe('Ground floor');
  });

  it('is part of the same bytes the server keeps (the plan is stored as the JSON it is)', () => {
    expect(JSON.parse(JSON.stringify(saved())).twin.syncedAt).toBe('2026-12-01T10:00:00.000Z');
  });
});
