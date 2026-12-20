import { describe, expect, it, vi } from 'vitest';
import {
  roomFanCommandProvider,
  roomFanCommands,
} from '@/features/plans/application/room-fan-commands.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { FAN, LIGHT, bathStates } from '@test/features/devices/domain/bathroom-switches.fixture';
import { makePlan, makeRoom } from '@test/features/plans/domain/plan.fixture';

const plan = (fans?: string[]) =>
  makePlan({
    rooms: [
      makeRoom({ id: 'bath', name: 'Bathroom', x: 0, y: 0, w: 4, h: 3, ...(fans ? { fans } : {}) }),
      makeRoom({ id: 'alc', name: 'Alcove', x: 0, y: 0, w: 1, h: 1, parent: 'bath' }),
      makeRoom({ id: 'hall', name: 'Hall', x: 5, y: 0, w: 2, h: 2 }),
    ],
    items: [],
  });

describe('room fans in the command palette', () => {
  it('has one row per room with fans, off the fan when it is on', () => {
    const rows = roomFanCommands(plan([FAN]), bathStates('on'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      label: 'Switch the Bathroom fan off',
      group: 'Appliances',
      on: true,
    });
    expect(rows[0].hay).toMatch(/Bathroom.*fan.*fans.*ventilation.*extractor/);
  });

  it('offers to switch on when every fan is off, and says fans for several', () => {
    const states = bathStates('off', 'off');
    const rows = roomFanCommands(plan([FAN, LIGHT]), states);
    expect(rows[0].label).toBe('Switch the Bathroom fans on');
    expect(rows[0].on).toBe(false);
  });

  it('has no row for rooms without fans', () => {
    expect(roomFanCommands(plan(), bathStates())).toEqual([]);
  });

  it('toggles the targets read from the store at run time', () => {
    const toggleMany = vi.fn(() => Promise.resolve());
    const stale = roomFanCommands(plan([FAN]), bathStates('off'));
    useStore.setState({ plan: plan([FAN]), states: bathStates('on'), toggleMany } as never);
    stale[0].run();
    expect(toggleMany).toHaveBeenCalledWith([FAN]);
  });

  it('the provider lists the rows of the palette context', () => {
    const blocks = roomFanCommandProvider.blocks({
      plan: plan([FAN]),
      states: bathStates(),
    } as never);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].rows.map((r) => r.id)).toEqual(['roomfan:bath']);
  });
});
