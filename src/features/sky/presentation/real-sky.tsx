'use client';
import { useShallow } from 'zustand/react/shallow';
import { entityLabel, liveSummary, weatherIds } from '@/features/sky/domain/live-sky.utils';
import { MOON_LABEL, type Moon } from '@/features/sky/domain/moon.utils';
import { useSkySettings } from '@/features/sky/application/sky-settings.store';
import { useSky } from '@/features/sky/application/use-sky';
import { useStore } from '@/features/plans/application/plans.store';
import Segmented from '@/core/components/ui/segmented';
import { setRealSky, useFollowsReality } from '@/features/sky/application/sky-controls.utils';
import './real-sky.css';

/** The moon's phase in plain words, and where it came from. */
export const moonText = (moon: Moon, source: 'ha' | 'computed') =>
  `${MOON_LABEL[moon.name]}, ${Math.round(moon.illumination * 100)}% lit${source === 'ha' ? ' (from Home Assistant)' : ''}`;

/** The one switch for "show what is really outside": time, weather and wind all follow reality, or the owner's own choices (restored when it is switched off). A full-width row of the Scene popover. */
export function RealSkyRow() {
  const real = useFollowsReality();
  const sky = useSky();
  return (
    <button
      type="button"
      className="more-row cm-real"
      aria-pressed={real}
      onClick={() => setRealSky(!real, sky)}
    >
      <span className="more-text">
        Real sky and weather
        <small>
          {real ? `Live: ${liveSummary(sky)}` : 'Off: your own choices. Tap to follow reality.'}
        </small>
      </span>
    </button>
  );
}

/** Which `weather.*` entity auto follows: ids to pick from, "auto" first, and the one in force (a pick that vanished from Home Assistant counts as automatic). */
function useWeatherSource() {
  const ids = useStore(useShallow((s) => weatherIds(s.states)));
  const choice = useSkySettings((s) => s.weatherEntity);
  const set = useSkySettings((s) => s.setWeatherEntity);
  return { options: ['auto', ...ids], shown: ids.includes(choice) ? choice : 'auto', set };
}

const sourceLabel = (id: string) => (id === 'auto' ? 'automatic' : entityLabel(id));

/** The weather entity to follow as inline buttons (nothing to choose when the home has at most one). */
export function WeatherSourceChoices() {
  const { options, shown, set } = useWeatherSource();
  if (options.length < 3) return null;
  return (
    <Segmented
      className="cm-seg"
      label="Weather from"
      value={shown}
      options={options}
      onChange={set}
      format={sourceLabel}
    />
  );
}
