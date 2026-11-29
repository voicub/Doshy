'use client';
import type { Cmd } from '@/features/commands/domain/command.model';
import type { ICommandProvider } from '@/features/commands/domain/command-provider.service.interface';
import { actionRow } from '@/features/commands/domain/command-row.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useSkyChartUi } from '@/features/sky/application/sky-chart-ui.store';
import {
  setTimeChoice,
  TIME_CHOICES,
  WEATHER_CHOICES,
} from '@/features/sky/application/sky-controls.utils';
import { useSkySettings } from '@/features/sky/application/sky-settings.store';
import { HOLIDAY_IDS, SEASONS } from '@/features/vegetation/domain/season.utils';

/** The time of day, the weather, the season and the holiday. */
export function skyCommands(time: string, timeMode: string, weatherMode: string): Cmd[] {
  const out: Cmd[] = [];
  const timeNow = timeMode === 'auto' ? 'auto' : time;
  for (const t of TIME_CHOICES)
    out.push(
      actionRow(
        `time:${t}`,
        `Time: ${t}`,
        () => setTimeChoice(t),
        t === timeNow ? 'Current' : t === 'auto' ? 'Real sun' : undefined,
      ),
    );
  for (const w of WEATHER_CHOICES)
    out.push(
      actionRow(
        `weather:${w}`,
        `Weather: ${w}`,
        () => useSkySettings.getState().setWeatherMode(w),
        w === weatherMode ? 'Current' : w === 'auto' ? 'Follows HA' : undefined,
      ),
    );
  for (const se of ['auto', ...SEASONS] as const)
    out.push(
      actionRow(
        `season:${se}`,
        `Season: ${se}`,
        () => useSkySettings.getState().setSeasonMode(se),
        se === 'auto' ? 'Follows the date' : undefined,
      ),
    );
  for (const hd of ['auto', 'none', ...HOLIDAY_IDS] as const)
    out.push(
      actionRow(
        `holiday:${hd}`,
        `Holiday: ${hd.toLowerCase().replace(/_/g, ' ')}`,
        () => useSkySettings.getState().setHolidayMode(hd),
        hd === 'auto' ? 'Follows the calendar' : undefined,
      ),
    );
  return out;
}

/** "Night sky...". */
export function nightSkyCommands(): Cmd[] {
  return [
    actionRow(
      'night-sky',
      'Night sky...',
      () => useSkyChartUi.getState().show(),
      'Tonight’s stars, planets, Moon and ISS',
    ),
  ];
}

/** The sky feature in the palette: time, weather, season, holiday and the night sky chart. */
export const skyCommandProvider: ICommandProvider = {
  blocks: (ctx) => [
    { slot: COMMAND_SLOT.sky, rows: skyCommands(ctx.time, ctx.timeMode, ctx.weatherMode) },
    { slot: COMMAND_SLOT.nightSky, rows: nightSkyCommands() },
  ],
};
