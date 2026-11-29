import { describe, expect, it } from 'vitest';
import { describePick } from '@/features/plan-editor/domain/pick-info.utils';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import {
  makeItem,
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';

const plan = makePlan({
  walls: [makeWall()],
  rooms: [makeRoom({ id: 'r1', name: 'Kitchen' })],
  openings: [
    makeOpening({ id: 'o1', type: 'window' }),
    makeOpening({ id: 'o2', entity: 'binary_sensor.door' }),
  ],
  items: [
    makeItem({ id: 'i1', kind: 'ektorp' }),
    makeItem({ id: 'i2', kind: 'ektorp', entity: 'light.sofa' }),
  ],
});

describe('describePick', () => {
  it('names a room by its name and falls back for a room that is gone', () => {
    expect(describePick(plan, {}, { type: 'room', id: 'r1' })).toEqual({ name: 'Kitchen' });
    expect(describePick(plan, {}, { type: 'room', id: 'nope' })).toEqual({ name: 'Room' });
  });

  it('capitalises the kind of an opening and shows its linked entity as not found without a state', () => {
    expect(describePick(plan, {}, { type: 'opening', id: 'o1' })).toEqual({
      name: 'Window',
      sub: undefined,
    });
    expect(describePick(plan, {}, { type: 'opening', id: 'o2' })).toEqual({
      name: 'Door',
      sub: 'binary_sensor.door / not found',
    });
    expect(describePick(plan, {}, { type: 'opening', id: 'gone' }).name).toBe('Door or window');
  });

  it('names an item by its catalog label, or by the friendly name of its entity', () => {
    const label = CATALOG.ektorp?.label ?? 'ektorp';
    expect(describePick(plan, {}, { type: 'item', id: 'i1' })).toEqual({
      name: label,
      sub: undefined,
    });
    const states = {
      'light.sofa': makeHaState('light.sofa', 'on', { friendly_name: 'Sofa lamp' }),
    };
    expect(describePick(plan, states, { type: 'item', id: 'i2' })).toEqual({
      name: 'Sofa lamp',
      sub: 'light.sofa / on',
    });
    expect(describePick(plan, {}, { type: 'item', id: 'i2' }).sub).toBe('light.sofa / not found');
    expect(describePick(plan, {}, { type: 'item', id: 'gone' })).toEqual({ name: 'Item' });
  });
});
