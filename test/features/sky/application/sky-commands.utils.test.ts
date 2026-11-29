import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';

const sky = vi.hoisted(() => ({
  setWeatherMode: vi.fn(),
  setSeasonMode: vi.fn(),
  setHolidayMode: vi.fn(),
}));
const show = vi.hoisted(() => vi.fn());
const setTimeChoice = vi.hoisted(() => vi.fn());
vi.mock('@/features/sky/application/sky-settings.store', () => ({
  useSkySettings: { getState: () => sky },
}));
vi.mock('@/features/sky/application/sky-chart-ui.store', () => ({
  useSkyChartUi: { getState: () => ({ show }) },
}));
vi.mock('@/features/sky/application/sky-controls.utils', () => ({
  TIME_CHOICES: ['auto', 'dawn', 'noon'],
  WEATHER_CHOICES: ['auto', 'rain'],
  setTimeChoice,
}));

import { skyCommandProvider } from '@/features/sky/application/sky-commands.utils';

const ctx = (over: Partial<PaletteContext>) =>
  ({ time: 'noon', timeMode: 'manual', weatherMode: 'auto', ...over }) as PaletteContext;

describe('the sky commands of the palette', () => {
  beforeEach(() => vi.clearAllMocks());

  it('has the sky block then the night sky block', () => {
    const blocks = skyCommandProvider.blocks(ctx({}));

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.sky, COMMAND_SLOT.nightSky]);
    const ids = blocks[0].rows.map((r) => r.id);
    expect(ids.slice(0, 5)).toEqual([
      'act:time:auto',
      'act:time:dawn',
      'act:time:noon',
      'act:weather:auto',
      'act:weather:rain',
    ]);
    expect(ids).toContain('act:season:auto');
    expect(ids).toContain('act:holiday:none');
    expect(blocks[1].rows.map((r) => r.id)).toEqual(['act:night-sky']);
  });

  it('marks the current time and weather', () => {
    const rows = skyCommandProvider.blocks(ctx({}))[0].rows;
    const meta = (id: string) => rows.find((r) => r.id === id)?.meta;

    expect(meta('act:time:noon')).toBe('Current');
    expect(meta('act:time:auto')).toBe('Real sun');
    expect(meta('act:weather:auto')).toBe('Current');
    expect(meta('act:weather:rain')).toBeUndefined();
    expect(meta('act:season:auto')).toBe('Follows the date');
  });

  it('auto time mode marks auto as current', () => {
    const rows = skyCommandProvider.blocks(ctx({ timeMode: 'auto' }))[0].rows;

    expect(rows.find((r) => r.id === 'act:time:auto')?.meta).toBe('Current');
    expect(rows.find((r) => r.id === 'act:time:noon')?.meta).toBeUndefined();
  });

  it('running a row calls its setter', () => {
    const [blockSky, blockNight] = skyCommandProvider.blocks(ctx({}));
    const run = (id: string) => blockSky.rows.find((r) => r.id === id)?.run();

    run('act:time:dawn');
    run('act:weather:rain');
    run('act:season:auto');
    run('act:holiday:none');
    blockNight.rows[0].run();

    expect(setTimeChoice).toHaveBeenCalledWith('dawn');
    expect(sky.setWeatherMode).toHaveBeenCalledWith('rain');
    expect(sky.setSeasonMode).toHaveBeenCalledWith('auto');
    expect(sky.setHolidayMode).toHaveBeenCalledWith('none');
    expect(show).toHaveBeenCalledTimes(1);
  });
});
