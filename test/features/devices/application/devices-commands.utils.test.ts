import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeItem, makePlan } from '@test/features/plans/domain/plan.fixture';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { HAState } from '@/features/devices/domain/ha-state.model';

const toggle = vi.hoisted(() => vi.fn());
const getInjection = vi.hoisted(() => vi.fn());
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ toggle }) },
}));
vi.mock('@/core/di/container', () => ({ getInjection, registerModule: () => undefined }));

import { devicesCommandProvider } from '@/features/devices/application/devices-commands.utils';

const st = (entity_id: string, state: string, attributes: Record<string, unknown> = {}) =>
  ({ entity_id, state, attributes }) as unknown as HAState;
const handlers = { onDevice: vi.fn(), onTool: vi.fn() };
const plan = makePlan({
  items: [
    makeItem({ id: 'a', entity: 'light.lamp' }),
    makeItem({ id: 'b', entity: 'sensor.temp' }),
    makeItem({ id: 'c', entity: 'climate.heat' }),
    makeItem({ id: 'd', entity: 'light.lamp' }),
    makeItem({ id: 'e', entity: 'light.gone' }),
  ],
});
const states = {
  'light.lamp': st('light.lamp', 'on', { friendly_name: 'Lamp' }),
  'sensor.temp': st('sensor.temp', '21', { friendly_name: 'Temp', unit_of_measurement: '°C' }),
  'climate.heat': st('climate.heat', 'off', { friendly_name: 'Heat' }),
};
const ctx = (mode: PaletteContext['mode']) =>
  ({ mode, plan, states, handlers }) as unknown as PaletteContext;

describe('the devices commands of the palette', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists each linked entity once, then the export row', () => {
    const blocks = devicesCommandProvider.blocks(ctx('all'));

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.devices, COMMAND_SLOT.exportAll]);
    expect(blocks[0].rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['ent:light.lamp', 'Lights', 'Lamp', 'On'],
      ['ent:sensor.temp', 'Sensors', 'Temp', '21 °C'],
      ['ent:climate.heat', 'Appliances', 'Heat', 'Off'],
    ]);
    expect(blocks[1].rows.map((r) => r.id)).toEqual(['act:export-all']);
  });

  it('in cards mode lists only the device cards', () => {
    const blocks = devicesCommandProvider.blocks(ctx('cards'));

    expect(blocks).toHaveLength(1);
    expect(blocks[0].rows.map((r) => [r.id, r.group, r.meta])).toEqual([
      ['card:light.lamp', 'Device cards', 'on'],
      ['card:sensor.temp', 'Device cards', '21'],
      ['card:climate.heat', 'Device cards', 'off'],
    ]);
    blocks[0].rows[0].run();
    expect(handlers.onDevice).toHaveBeenCalledWith('light.lamp');
  });

  it('running a light toggles it, a sensor opens its card, a climate opens climate', () => {
    const [lamp, temp, heat] = devicesCommandProvider.blocks(ctx('all'))[0].rows;

    lamp.run();
    temp.run();
    heat.run();

    expect(toggle).toHaveBeenCalledWith('light.lamp');
    expect(handlers.onDevice).toHaveBeenCalledWith('sensor.temp');
    expect(handlers.onTool).toHaveBeenCalledWith('climate');
  });

  it('exporting everything builds the file and downloads it', async () => {
    const download = vi.fn();
    const buildEverything = vi.fn().mockResolvedValue({ blob: 'b', name: 'n' });
    getInjection.mockReturnValue({ buildEverything, download });

    devicesCommandProvider.blocks(ctx('all'))[1].rows[0].run();
    await Promise.resolve();
    await Promise.resolve();

    expect(download).toHaveBeenCalledWith('b', 'n');
  });
});
