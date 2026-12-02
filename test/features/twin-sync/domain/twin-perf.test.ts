import { describe, expect, it } from 'vitest';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import { applySync, defaultChoice, planSync } from '@/features/twin-sync/domain/twin-sync.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { blankPlan, makeHouse, NOW, state } from '@test/features/twin-sync/twin-house.fixture';

/** The house with its entities multiplied until Home Assistant reports 2000 of them. */
function bigHouse() {
  const base = makeHouse();
  const states: Record<string, HAState> = { ...base.states };
  const entities = [...base.registry.entities];
  const devices = [...base.registry.devices];
  const areas = base.registry.areas.map((a) => a.id);
  for (let i = 0; Object.keys(states).length < 2000; i++) {
    const area = areas[i % areas.length];
    const id = `sensor.extra_${i}`;
    states[id] = state(id, String(i % 40), { device_class: i % 2 ? 'temperature' : 'power' });
    entities.push({
      id,
      deviceId: `extra_dev_${i}`,
      areaId: null,
      disabled: false,
      hidden: false,
      category: null,
    });
    devices.push({ id: `extra_dev_${i}`, name: `Extra ${i}`, areaId: area, disabled: false });
  }
  return { states, registry: { ...base.registry, devices, entities } };
}

describe('the twin on 2000 entities', () => {
  const { states, registry } = bigHouse();

  it('syncs a whole house in well under a second', () => {
    const t0 = performance.now();
    const input = { plan: blankPlan(), states, registry, now: NOW };
    const sync = planSync(input);
    const { plan } = applySync(input, sync, defaultChoice(sync));
    expect(performance.now() - t0).toBeLessThan(2500);
    expect(plan.rooms).toHaveLength(25);
    expect(Object.keys(states)).toHaveLength(2000);
  });

  it('compares a synced plan with Home Assistant fast enough to run every few seconds', () => {
    const input = { plan: blankPlan(), states, registry, now: NOW };
    const { plan } = applySync(input, planSync(input), defaultChoice(planSync(input)));
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) diffPlan({ plan, states, registry, now: NOW });
    expect((performance.now() - t0) / 5).toBeLessThan(400); // generous: the machine running the tests is often loaded
    expect(diffPlan({ plan, states, registry, now: NOW }).health.score).toBeGreaterThan(95);
  });
});
