import { describe, expect, it } from 'vitest';
import { withDesign } from '@/features/plans/domain/design-fields.utils';
import { splitPlanFile } from '@/features/plans/domain/plan-file.utils';
import { migratePlanState } from '@/features/plans/domain/plan-persist.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import { STARTER_VERSION } from '@/features/plans/domain/starter-plan.utils';
import { guestPlan } from '@/features/guests/domain/guest-plan.utils';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

const thermal = {
  comfort: { tempMin: 18, tempMax: 23 },
  leak: { windMs: 4 },
  overheat: { limit: 27, mass: 'heavy' as const },
};
const sensors = { co2: 'sensor.office_co2', light: 'sensor.office_lux' };
const withBoth = () =>
  makePlan({ thermal, rooms: [makeRoom({ id: 'r1', name: 'Office', sensors })] });

describe('thermal fields in a plan', () => {
  it('survive the persisted state migration at the current version', () => {
    const next = migratePlanState({ plan: withBoth() }, STARTER_VERSION);
    expect(next.plan?.thermal).toEqual(thermal);
    expect(next.plan?.rooms[0].sensors).toEqual(sensors);
  });

  it('are cleaned by the migration when hand edited with garbage', () => {
    const dirty = makePlan({
      thermal: { comfort: { tempMin: 1, tempMax: 'hot', evil: 1 }, junk: true } as never,
      rooms: [
        makeRoom({ sensors: { co2: 'sensor.ok', light: '../etc/passwd', x: 'a.b' } as never }),
      ],
    });
    const next = migratePlanState({ plan: dirty }, STARTER_VERSION);
    expect(next.plan?.thermal).toEqual({ comfort: { tempMin: 5 } });
    expect(next.plan?.rooms[0].sensors).toEqual({ co2: 'sensor.ok' });
  });

  it('a plan without them stays without them', () => {
    const next = migratePlanState({ plan: makePlan({ rooms: [makeRoom()] }) }, STARTER_VERSION);
    expect(next.plan?.thermal).toBeUndefined();
    expect('sensors' in (next.plan?.rooms[0] ?? {})).toBe(false);
  });
});

describe('withDesign', () => {
  it('returns the same plan when both fields are valid', () => {
    const plan = withBoth();
    expect(withDesign(plan)).toBe(plan);
  });

  it('cleans a hand edited plan.thermal and room.sensors', () => {
    const plan = makePlan({
      thermal: { leak: { windMs: 900, ventScale: 'x' }, overheat: { mass: 'lead' } } as never,
      rooms: [makeRoom({ sensors: { noise: 'NOT AN ID', co2: 'sensor.co2' } as never })],
    });
    const out = withDesign(plan);
    expect(out.thermal).toEqual({ leak: { windMs: 15 } });
    expect(out.rooms[0].sensors).toEqual({ co2: 'sensor.co2' });
  });

  it('drops a thermal block and sensors that hold nothing valid', () => {
    const plan: Plan = makePlan({
      thermal: { comfort: { tempMin: 'x' } } as never,
      rooms: [makeRoom({ sensors: { co2: 5 } as never })],
    });
    const out = withDesign(plan);
    expect('thermal' in out).toBe(false);
    expect('sensors' in out.rooms[0]).toBe(false);
  });
});

describe('guestPlan', () => {
  it('never carries thermal settings, room sensors or a real entity id', () => {
    const raw = {
      ...withBoth(),
      rooms: [
        makeRoom({
          id: 'r1',
          name: 'Office',
          sensors,
          tempEntity: 'sensor.office_t',
          powerEntities: ['sensor.office_w'],
        }),
      ],
    };
    for (const live of [false, true]) {
      const { plan } = guestPlan(raw, { location: false, live });
      expect('thermal' in plan).toBe(false);
      for (const room of plan.rooms) expect('sensors' in room).toBe(false);
      const text = JSON.stringify(plan);
      for (const real of [
        'sensor.office_co2',
        'sensor.office_lux',
        'sensor.office_t',
        'sensor.office_w',
      ])
        expect(text).not.toContain(real);
    }
  });

  it('keeps the rooms themselves', () => {
    const { plan } = guestPlan(withBoth(), { location: false, live: false });
    expect(plan.rooms.map((r) => r.name)).toEqual(['Office']);
  });
});

describe('splitPlanFile', () => {
  it('keeps thermal and room sensors when a plan file is split', () => {
    const file = { ...withBoth(), custom: { pieces: [] }, dashboard: { name: 'Home' } };
    const { plan } = splitPlanFile(file);
    expect(plan.thermal).toEqual(thermal);
    expect(plan.rooms[0].sensors).toEqual(sensors);
    expect('custom' in plan).toBe(false);
  });
});
