'use client';
import type { ReactNode } from 'react';
import { HOLIDAY_IDS, HOLIDAY_LABEL, SEASONS } from '@/features/vegetation/domain/season.utils';
import { useSkySettings } from '@/features/sky/application/sky-settings.store';
import { useSky } from '@/features/sky/application/use-sky';
import { useStore } from '@/features/plans/application/plans.store';
import { WIND_PRESETS, compass8 } from '@/features/weather/domain/wind.utils';
import Segmented from '@/core/components/ui/segmented';
import {
  TIME_CHOICES,
  WEATHER_CHOICES,
  setTimeChoice,
  type TimeChoice,
} from '@/features/sky/application/sky-controls.utils';
import { RealSkyRow, WeatherSourceChoices, moonText } from './real-sky';

const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
const HOLIDAY_CHOICES = ['auto', 'none', ...HOLIDAY_IDS] as const;
const SEASON_CHOICES = ['auto', ...SEASONS] as const;

export const Group = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="cm-group" role="group" aria-label={label}>
    <span className="label">{label}</span>
    {children}
  </div>
);

/** Time of day, weather, wind and season as plain inline choices (the desktop bar hides these in pop-up menus). */
export function SkyControls({ seasonPreview }: { seasonPreview: ReactNode }) {
  const sky = useSky();
  const s = useSkySettings();
  const time = useStore((st) => st.time);
  const timeValue: TimeChoice = s.timeMode === 'auto' ? 'auto' : time;
  const el = Math.round(sky.elevation);
  const windValue =
    s.windMode === 'auto'
      ? 'auto'
      : (WIND_PRESETS.find((p) => Math.abs(p.speed - s.windSpeed) < 0.5)?.label.toLowerCase() ??
        '');
  const windOptions = ['auto', ...WIND_PRESETS.map((p) => p.label.toLowerCase())] as const;
  return (
    <>
      <div className="more-grid">
        <RealSkyRow />
      </div>
      <Group
        label={`Time of day${s.timeMode === 'auto' ? `, sun ${el >= 0 ? '+' : '-'}${Math.abs(el)} degrees` : ''}${sky.phase !== 'day' ? `, ${moonText(sky.moon, sky.moonSource)}` : ''}`}
      >
        <Segmented
          className="cm-seg"
          label="Time of day"
          value={timeValue}
          options={TIME_CHOICES}
          onChange={setTimeChoice}
        />
      </Group>
      <Group label="Weather">
        <Segmented
          className="cm-seg"
          label="Weather"
          value={s.weatherMode}
          options={WEATHER_CHOICES}
          onChange={s.setWeatherMode}
          format={(c) => (c === 'auto' ? 'auto (from Home Assistant)' : c)}
        />
        <WeatherSourceChoices />
      </Group>
      <Group label="Wind">
        <Segmented
          className="cm-seg"
          label="Wind strength"
          value={windValue}
          options={windOptions}
          onChange={(v) =>
            v === 'auto'
              ? s.setWindMode('auto')
              : s.setWind({
                  windSpeed:
                    WIND_PRESETS.find((p) => p.label.toLowerCase() === v)?.speed ?? s.windSpeed,
                })
          }
        />
        {s.windMode === 'manual' && (
          <Segmented
            className="cm-seg"
            label="Wind comes from"
            value={compass8(s.windFrom)}
            options={DIRS}
            onChange={(d) => s.setWind({ windFrom: DIRS.indexOf(d) * 45 })}
          />
        )}
      </Group>
      <Group label="Season">
        <Segmented
          className="cm-seg"
          label="Season"
          value={s.seasonMode}
          options={SEASON_CHOICES}
          onChange={s.setSeasonMode}
          format={(c) => (c === 'auto' ? 'follow the real date' : c)}
        />
        {seasonPreview}
      </Group>
      <details className="cm-details">
        <summary>Holidays</summary>
        <Segmented
          className="cm-seg"
          label="Holiday decoration"
          value={s.holidayMode}
          options={HOLIDAY_CHOICES}
          onChange={s.setHolidayMode}
          format={(c) => (c === 'auto' || c === 'none' ? c : HOLIDAY_LABEL[c])}
        />
        <Segmented
          className="cm-seg"
          label="Easter rite"
          value={s.easterRite}
          options={['orthodox', 'western'] as const}
          onChange={s.setEasterRite}
        />
      </details>
    </>
  );
}
