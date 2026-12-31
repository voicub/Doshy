import { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { readInputs, type SkyInputs } from '@/features/sky/domain/live-sky.utils';
import { skyFromInputs, type SkyState } from '@/features/sky/domain/sky.utils';
import { useSkySettings } from './sky-settings.store';
import { useStore } from '@/features/plans/application/plans.store';
import { dateOfDay } from '@/features/vegetation/domain/season-year.utils';
import { useSeasonPreview } from '@/features/vegetation/application/season-preview.store';
import { usePressure } from '@/features/appliances/application/use-pressure';
import { useNow } from '@/core/hooks/use-now';

const SKY_TICK_MS = 30_000;

// Many components call useSky for the same states object: read it once, not once per component.
let last: { states: Record<string, HAState>; choice: string; inputs: SkyInputs } | null = null;
function inputsOf(states: Record<string, HAState>, choice: string): SkyInputs {
  if (last?.states === states && last.choice === choice) return last.inputs;
  last = { states, choice, inputs: readInputs(states, choice) };
  return last.inputs;
}

/**
 * Live sky: re-evaluated every 30 s (the sun and HA's `sun.sun` move slowly) and when something the sky reads changes: the sun, the home position,
 * the weather entity, the wind sensors, the moon or a setting. A poll that changes nothing else keeps the same inputs, so it re-renders nothing.
 */
export function useSky(): SkyState {
  const choice = useSkySettings((s) => s.weatherEntity);
  const inputs = useStore(useShallow((s) => inputsOf(s.states, choice)));
  const manual = useStore((s) => s.time);
  const pressureDelta3h = usePressure((s) => s.tendency?.deltaHpa3h);
  const settings = useSkySettings(
    useShallow((s) => ({
      timeMode: s.timeMode,
      weatherMode: s.weatherMode,
      seasonMode: s.seasonMode,
      holidayMode: s.holidayMode,
      easterRite: s.easterRite,
      windMode: s.windMode,
      windSpeed: s.windSpeed,
      windFrom: s.windFrom,
    })),
  );
  const nowMs = useNow(SKY_TICK_MS);
  const now = useMemo(() => new Date(nowMs), [nowMs]);
  const previewDay = useSeasonPreview((s) => s.day);
  const preview = previewDay !== null;
  // a previewed day keeps today's clock: the sun, the holiday window and the season all follow that date, the weather stays today's
  const at = useMemo(
    () => (previewDay === null ? now : dateOfDay(now.getFullYear(), previewDay, now)),
    [now, previewDay],
  );
  return useMemo(
    () => skyFromInputs({ ...inputs, pressureDelta3h }, at, { ...settings, preview }, manual),
    [inputs, pressureDelta3h, at, settings, preview, manual],
  );
}
