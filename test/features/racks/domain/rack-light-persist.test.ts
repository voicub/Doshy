import { describe, expect, it } from 'vitest';
import { guestPlan } from '@/features/guests/domain/guest-plan.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Item, Plan } from '@/features/plans/domain/plan.model';
import { entitiesOfItem, unlinkedCopy } from '@/features/racks/domain/rack-consumers.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { duplicateRack } from '@/features/racks/domain/rack-ops.utils';
import { cleanRackMeta, withRacks } from '@/features/racks/domain/rack-sanitize.utils';
import { rebind } from '@/features/twin-sync/domain/twin-fixes.utils';
import { bindingsOf, refKey } from '@/features/twin-sync/domain/twin-index.utils';
import { diffPlan } from '@/features/twin-sync/domain/twin-diff.utils';
import { NOW } from '@test/features/twin-sync/twin-house.fixture';
import { emptyPlan, rackItem } from './rack-core.fixture';
import { REGISTRY, STATES } from './rack-import.fixture';

const RACK = 'rk_cab_42u_800x1000';
const LIGHT = 'light.rack_led';

describe('cleanRackMeta light', () => {
  it('keeps a valid entity, style and colour (lower case)', () => {
    expect(
      cleanRackMeta({ light: { entity: LIGHT, style: 'front-rails', color: '#FFAA00' } }),
    ).toEqual({ light: { entity: LIGHT, style: 'front-rails', color: '#ffaa00' } });
  });

  it('drops what is not valid and the whole light when nothing is left', () => {
    expect(cleanRackMeta({ light: { entity: 'nope', style: 'x', color: 'red' } })).toBeUndefined();
    expect(
      cleanRackMeta({ light: { entity: 'a'.repeat(300) + '.b', color: '#12345' } }),
    ).toBeUndefined();
    expect(cleanRackMeta({ light: 'x', alertMin: 5 })).toEqual({ alertMin: 5 });
    expect(cleanRackMeta({ light: { entity: LIGHT, style: 'top', extra: 1 } })).toEqual({
      light: { entity: LIGHT, style: 'top' },
    });
  });
});

describe('persistence', () => {
  it('withRacks keeps the light as stored, and a stored plan with a damaged one is repaired', () => {
    const good = emptyPlan([
      rackItem('r', RACK, 2, 3, 0, { rack: { light: { entity: LIGHT, style: 'all' } } }),
    ]);
    const kept = withRacks(good);
    expect(kept).toBe(good);
    expect(kept.items[0].rack?.light).toEqual({ entity: LIGHT, style: 'all' });
    const bad = withRacks(
      emptyPlan([
        rackItem('r', RACK, 2, 3, 0, {
          rack: {
            light: { entity: LIGHT, style: 'bogus', color: 'blue' },
          } as unknown as Item['rack'],
        }),
      ]),
    );
    expect(bad.items[0].rack?.light).toEqual({ entity: LIGHT });
  });

  it('survives a JSON round trip', () => {
    const plan = withRacks(
      emptyPlan([rackItem('r', RACK, 2, 3, 0, { rack: { light: { color: '#00ff00' } } })]),
    );
    const again = withRacks(JSON.parse(JSON.stringify(plan)) as Plan);
    expect(again.items[0].rack?.light).toEqual({ color: '#00ff00' });
  });
});

describe('guest links', () => {
  const raw = () => ({
    walls: [],
    openings: [],
    rooms: [],
    items: [
      rackItem('r', RACK, 2, 3, 0, {
        rack: {
          door: 'binary_sensor.rack_door',
          light: { entity: LIGHT, style: 'top', color: '#ff8800' },
        },
      }),
      rackItem('s', RACK, 5, 3, 0, { rack: { light: { entity: 'light.other_led' } } }),
    ],
  });

  it.each([false, true])('keeps style and colour, never an entity (live %s)', (live) => {
    const { plan } = guestPlan(raw(), { location: false, live });
    expect(JSON.stringify(plan)).not.toMatch(/rack_led|rack_door|other_led/);
    expect(plan.items[0].rack).toEqual({ light: { style: 'top', color: '#ff8800' } });
    expect(plan.items[1].rack).toBeUndefined();
  });
});

describe('duplicate rack', () => {
  it('keeps the strip look and never the light entity', () => {
    const base = syncMounts(
      emptyPlan([
        rackItem('r', RACK, 2, 3, 0, {
          rack: {
            door: 'binary_sensor.rack_door',
            light: { entity: LIGHT, style: 'top', color: '#ff8800' },
          },
        }),
      ]),
    );
    const { plan, id } = duplicateRack(base, 'r') ?? { plan: base, id: '' };
    const copy = plan.items.find((i) => i.id === id);
    expect(copy?.rack).toEqual({ light: { style: 'top', color: '#ff8800' } });
    const plain = duplicateRack(
      emptyPlan([rackItem('r', RACK, 2, 3, 0, { rack: { light: { entity: LIGHT } } })]),
      'r',
    );
    expect(plain?.plan.items[1].rack).toBeUndefined();
  });
});

describe('paste to another level', () => {
  it('unlinkedCopy keeps the strip look and drops the light entity', () => {
    const src = rackItem('r', RACK, 2, 3, 0, {
      rack: { door: 'binary_sensor.rack_door', light: { entity: LIGHT, color: '#ff8800' } },
    });
    expect(unlinkedCopy(src, new Map()).rack).toEqual({ light: { color: '#ff8800' } });
  });
});

describe('twin binding', () => {
  const plan = () =>
    emptyPlan([
      rackItem('r', RACK, 2, 3, 0, {
        gear: { label: 'Main rack' },
        rack: { light: { entity: LIGHT, style: 'top' } },
      }),
    ]);

  it('the light is a binding and a consumer of its entity', () => {
    const b = bindingsOf(plan(), () => 'room').filter((x) => x.entity === LIGHT);
    expect(b).toHaveLength(1);
    expect(b[0].ref).toEqual({ site: 'item', id: 'r', field: 'light' });
    expect(refKey(b[0].ref)).toBe('item.r.light');
    expect(entitiesOfItem(plan().items[0])).toContain(LIGHT);
  });

  it('a light that is gone reads as a missing entity of the rack, with relink or unbind', () => {
    const states: Record<string, HAState> = Object.fromEntries(STATES.map((s) => [s.entity_id, s]));
    const out = diffPlan({ plan: plan(), states, registry: REGISTRY, now: NOW });
    const f = out.findings.find(
      (x) => x.id.startsWith('missing-entity:') && x.id.includes('item.r.light'),
    );
    expect(f?.title).toBe('The light of Main rack is linked to something that is gone');
    expect(f?.fixes.some((x) => x.action.type === 'unbind')).toBe(true);
  });

  it('relink and unbind rewrite rack.light.entity and keep the look', () => {
    const ref = { site: 'item', id: 'r', field: 'light' } as const;
    const moved = rebind(plan(), ref, 'light.new_led');
    expect(moved.items[0].rack?.light).toEqual({ entity: 'light.new_led', style: 'top' });
    const unbound = rebind(plan(), ref, undefined);
    expect(unbound.items[0].rack?.light).toEqual({ style: 'top' });
    const bare = rebind(
      emptyPlan([rackItem('r', RACK, 2, 3, 0, { rack: { light: { entity: LIGHT } } })]),
      ref,
      undefined,
    );
    expect(bare.items[0].rack).toBeUndefined();
  });
});
