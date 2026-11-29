import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindFake } from '@test/core/di/container.fake';
import { FakeHaAreasClient } from '@test/features/devices/data/ha-areas.http.repository.fake';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';
import { DEVICES_TYPES } from '@/features/devices/domain/devices.types';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import type { Plan } from '@/features/plans/domain/plan.model';

type Listener = (id: string | null) => void;
const homeListeners = vi.hoisted((): Listener[] => []);

const state = (
  entity_id: string,
  value: string,
  attributes: HAState['attributes'] = {},
): HAState => ({
  entity_id,
  state: value,
  attributes,
});
const byId = (...list: HAState[]) => Object.fromEntries(list.map((s) => [s.entity_id, s]));

const HOUSE_POWER = state('sensor.house_power_power', '350', { unit_of_measurement: 'W' });
const KITCHEN = makeRoom({ id: 'kitchen', name: 'Kitchen', tempEntity: 'sensor.kitchen_temp' });
const KITCHEN_TEMP = state('sensor.kitchen_temp', '21.5', { unit_of_measurement: '°C' });

/** A fresh store wired to fake plan and area stores, as the browser wires it when the module loads. */
async function load() {
  vi.resetModules();
  homeListeners.length = 0;
  vi.stubGlobal('window', globalThis);
  vi.doMock(
    '@/core/di/container',
    async () => (await import('@test/core/di/container.fake')).containerModule,
  );
  bindFake(DEVICES_TYPES.AreasClient, new FakeHaAreasClient());
  // doMock, not mock: every load gets fresh stores (mock factories are cached across resetModules)
  vi.doMock('@/core/services/home-assistant/ha-home.utils', () => ({
    onHomeChange: (fn: Listener) => {
      homeListeners.push(fn);
      return () => undefined;
    },
  }));
  vi.doMock('@/features/plans/application/plans.store', async () => {
    const { create } = await import('zustand');
    return {
      useStore: create(() => ({
        plan: { rooms: [] } as unknown as Plan,
        states: {} as Record<string, HAState>,
      })),
      usePoll: create(() => ({ at: 0 })),
    };
  });
  const plans = await import('@/features/plans/application/plans.store');
  const areas = await import('@/features/devices/application/ha-areas.store');
  const live = await import('@/features/live/application/live.store');
  const setPlan = (plan: Plan) => plans.useStore.setState({ plan });
  const setStates = (states: Record<string, HAState>) => plans.useStore.setState({ states });
  const poll = () => plans.usePoll.setState((s) => ({ at: s.at + 1 }));
  return { ...live, areas: areas.useAreas, setPlan, setStates, poll };
}

describe('live store', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-01T12:00:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows nothing until Home Assistant has reported', async () => {
    const { useLive, setPlan } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    expect(useLive.getState()).toMatchObject({ rooms: {}, house: { persons: [] }, history: {} });
  });

  it('computes the room and house figures from the states', async () => {
    const { useLive, setPlan, setStates } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    setStates(byId(HOUSE_POWER, KITCHEN_TEMP));
    const { rooms, house } = useLive.getState();
    expect(house.powerW).toBe(350);
    expect(rooms.kitchen.temp).toEqual({ value: 21.5, unit: '°C', entity: 'sensor.kitchen_temp' });
  });

  it('lets an alcove share the figures of its parent room', async () => {
    const { useLive, setPlan, setStates } = await load();
    const nook = makeRoom({ id: 'nook', name: 'Nook', parent: 'kitchen' });
    setPlan(makePlan({ rooms: [KITCHEN, nook] }));
    setStates(byId(KITCHEN_TEMP));
    const { rooms } = useLive.getState();
    expect(rooms.nook).toBe(rooms.kitchen);
  });

  it('keeps the identity of everything that did not change', async () => {
    const { useLive, setPlan, setStates } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    setStates(byId(HOUSE_POWER, KITCHEN_TEMP));
    const before = useLive.getState();
    setStates(byId({ ...HOUSE_POWER }, { ...KITCHEN_TEMP })); // a poll that brought the same values in new objects
    const after = useLive.getState();
    expect(after.rooms).toBe(before.rooms);
    expect(after.house).toBe(before.house);
    setStates(
      byId(state('sensor.house_power_power', '400', { unit_of_measurement: 'W' }), KITCHEN_TEMP),
    );
    expect(useLive.getState().house).not.toBe(before.house);
    expect(useLive.getState().rooms).toBe(before.rooms);
  });

  it('recomputes when the areas arrive', async () => {
    const { useLive, areas, setPlan, setStates } = await load();
    const hall = makeRoom({ id: 'hall', name: 'Hall' });
    setPlan(makePlan({ rooms: [hall] }));
    setStates(
      byId(
        state('sensor.hall_temp', '19', { unit_of_measurement: '°C', device_class: 'temperature' }),
      ),
    );
    expect(useLive.getState().rooms.hall.temp).toBeUndefined();
    areas.setState({
      areas: [{ id: 'a1', name: 'Hall' }],
      entityArea: { 'sensor.hall_temp': 'a1' },
    });
    expect(useLive.getState().rooms.hall.temp?.value).toBe(19);
  });

  it('adds one sample per series at every poll, even when nothing changed', async () => {
    const { useLive, setPlan, setStates, poll } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    setStates(byId(HOUSE_POWER, KITCHEN_TEMP));
    poll();
    vi.advanceTimersByTime(3000);
    poll();
    const { history } = useLive.getState();
    expect(history.house.v).toEqual([350, 350]);
    expect(history['t:kitchen'].v).toEqual([21.5, 21.5]);
    expect(history['t:kitchen'].t[1] - history['t:kitchen'].t[0]).toBe(3000);
  });

  it('ignores a refresh that comes right after the last sample', async () => {
    const { useLive, setPlan, setStates, poll } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    setStates(byId(HOUSE_POWER, KITCHEN_TEMP));
    poll();
    vi.advanceTimersByTime(500);
    poll();
    expect(useLive.getState().history.house.v).toHaveLength(1);
  });

  it('keeps 5 minutes of samples: the oldest drop out', async () => {
    const { useLive, setPlan, setStates, poll } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    setStates(byId(HOUSE_POWER));
    for (let i = 0; i < 130; i++) {
      poll();
      vi.advanceTimersByTime(3000);
    }
    expect(useLive.getState().history.house.t).toHaveLength(100);
  });

  it('keeps the buffer of a sensor that drops out for a moment', async () => {
    const { useLive, setPlan, setStates, poll } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    setStates(byId(HOUSE_POWER, KITCHEN_TEMP));
    poll();
    vi.advanceTimersByTime(3000);
    setStates(byId(HOUSE_POWER));
    poll();
    const { history } = useLive.getState();
    expect(history['t:kitchen'].v).toEqual([21.5]);
    expect(history.house.v).toEqual([350, 350]);
  });

  it('forgets everything when another home comes on screen', async () => {
    const { useLive, setPlan, setStates, poll } = await load();
    setPlan(makePlan({ rooms: [KITCHEN] }));
    setStates(byId(HOUSE_POWER, KITCHEN_TEMP));
    poll();
    homeListeners.forEach((fn) => fn('other')); // the areas store listens too
    expect(useLive.getState()).toMatchObject({ rooms: {}, house: { persons: [] }, history: {} });
  });

  it('exposes the lifetime meter on its own for components that need only it', async () => {
    const { useLive, setPlan, setStates } = await load();
    setPlan(makePlan({ rooms: [] }));
    setStates(byId(state('sensor.house_power_energy', '12.5', { unit_of_measurement: 'kWh' })));
    expect(useLive.getState().house.energyKwh).toBe(12.5);
  });
});
