import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import { setReplaying } from '@/features/replay/domain/replay-gate.utils';
import { useStore } from '@/features/plans/application/plans.store';
import {
  commitDeskHeight,
  moveDesk,
  sendDeskHeight,
  storeDeskMemory,
} from '@/features/standing-desk/application/desk-command.service';
import {
  deskHeight,
  deskMemory,
  deskRange,
} from '@/features/standing-desk/domain/desk-height.utils';
import { bindFake } from '@test/core/di/container.fake';
import { FakeDeviceActionsService } from '@test/features/devices/application/device-actions.service.fake';
import { makeHaState } from '@test/features/devices/domain/ha-state.fixture';
import type { Item } from '@/features/plans/domain/plan.model';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const def = CATALOG.sd_gen_160x80;
const range = deskRange(def)!;
const desk = (over = {}) =>
  makeItem({
    id: 'desk',
    kind: 'sd_gen_160x80',
    x: 2,
    y: 2,
    w: def.w,
    d: def.d,
    h: def.h,
    ...over,
  });
const monitor = makeItem({
  id: 'mon',
  kind: 'it_monitor_27_black',
  x: 1.6,
  y: 2,
  w: 0.6,
  d: 0.2,
  h: 0.4,
  elev: 0.72,
});

function load(items = [desk(), monitor]) {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: makePlan({ items }) });
  return () => useStore.getState().plan.items;
}
const byId = (items: Item[], id: string) => items.find((i) => i.id === id)!;

describe('desk commands', () => {
  let actions: FakeDeviceActionsService;
  beforeEach(() => {
    vi.useFakeTimers();
    actions = bindFake<FakeDeviceActionsService>(
      DEVICES_TYPES.ActionsService,
      new FakeDeviceActionsService(),
    );
  });
  afterEach(() => {
    setReplaying(false);
    vi.useRealTimers();
  });

  it('changes the desk and what stands on it as one undo step, and undo puts both back', () => {
    const items = load();
    commitDeskHeight('desk', 1.1);
    expect(deskHeight(byId(items(), 'desk').params, range)).toBe(1.1);
    expect(byId(items(), 'mon').elev).toBeCloseTo(1.1, 3);
    expect(useStore.getState().past).toHaveLength(1);

    useStore.getState().undo();
    expect(byId(items(), 'desk').params).toBeUndefined();
    expect(byId(items(), 'mon').elev).toBe(0.72);
  });

  it('makes a drag of many steps one undo step', () => {
    const items = load();
    useStore.getState().beginEdit();
    for (let i = 1; i <= 20; i++) commitDeskHeight('desk', 0.72 + i * 0.02);
    useStore.getState().endEdit();
    expect(useStore.getState().past).toHaveLength(1);
    expect(byId(items(), 'mon').elev).toBeCloseTo(1.12, 3);
  });

  it('does nothing for a piece that is not a desk, and stores nothing in a replay', () => {
    const items = load();
    commitDeskHeight('mon', 1);
    expect(byId(items(), 'mon').params).toBeUndefined();
    setReplaying(true);
    commitDeskHeight('desk', 1.1);
    expect(byId(items(), 'desk').params).toBeUndefined();
  });

  it('stores the current height in a memory slot as one undo step', () => {
    const items = load([desk({ params: { height: 0.95 } })]);
    storeDeskMemory('desk', 3);
    expect(deskMemory(byId(items(), 'desk').params, range, 3)).toBe(0.95);
    expect(deskHeight(byId(items(), 'desk').params, range)).toBe(0.95);
    expect(useStore.getState().past).toHaveLength(1);
  });

  it('asks a linked cover for the position through the guarded service path', async () => {
    load([desk({ entity: 'cover.desk' })]);
    useStore.setState({
      states: { 'cover.desk': makeHaState('cover.desk', 'open', { current_position: 10 }) },
    });
    expect(await moveDesk('desk', 1.28)).toBeNull();
    expect(actions.callsTo('runService').map((c) => c.args[0])).toEqual([
      {
        domain: 'cover',
        service: 'set_cover_position',
        entity_id: 'cover.desk',
        data: { position: 100 },
      },
    ]);
  });

  it('asks a linked number for the height in its own unit', async () => {
    load([desk({ entity: 'number.desk_height' })]);
    useStore.setState({
      states: {
        'number.desk_height': makeHaState('number.desk_height', '72', {
          unit_of_measurement: 'cm',
        }),
      },
    });
    await moveDesk('desk', 1.1);
    expect(actions.callsTo('runService').map((c) => c.args[0])).toEqual([
      {
        domain: 'number',
        service: 'set_value',
        entity_id: 'number.desk_height',
        data: { value: 110 },
      },
    ]);
  });

  it('says why when Home Assistant refuses, and still keeps the height in the plan', async () => {
    const items = load([desk({ entity: 'cover.desk' })]);
    actions.failNext('runService', 'no connection');
    expect(await moveDesk('desk', 1.2)).toBe('Could not move the desk: no connection');
    expect(deskHeight(byId(items(), 'desk').params, range)).toBe(1.2);
  });

  it('sends nothing for a desk with no entity, a sensor, or in a replay', async () => {
    load([desk()]);
    expect(await sendDeskHeight('desk')).toBeNull();
    load([desk({ entity: 'sensor.desk_height' })]);
    useStore.setState({
      states: { 'sensor.desk_height': makeHaState('sensor.desk_height', '1.1') },
    });
    expect(await moveDesk('desk', 1.2)).toBeNull();
    load([desk({ entity: 'cover.desk' })]);
    setReplaying(true);
    await moveDesk('desk', 1.2);
    expect(actions.callsTo('runService')).toHaveLength(0);
  });
});
