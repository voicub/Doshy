'use client';
import {
  CloudFogIcon,
  CloudIcon,
  CloudLightningIcon,
  CloudRainIcon,
  CloudSnowIcon,
  MoonIcon,
  SunIcon,
  type Icon,
} from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { subscribeClock } from '@/core/utils/shared-clock.utils';
import { useHouseLive } from '@/features/live/application/live.store';
import { useSky } from '@/features/sky/application/use-sky';
import type { WeatherKind } from '@/features/sky/domain/sky.utils';

export const WEATHER_ICON: Record<WeatherKind, Icon> = {
  clear: SunIcon,
  cloudy: CloudIcon,
  fog: CloudFogIcon,
  rain: CloudRainIcon,
  storm: CloudLightningIcon,
  snow: CloudSnowIcon,
};

/** HH:MM, refreshed every few seconds. Empty until mounted so the server markup stays stable. */
export function useClockText(): string {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    return subscribeClock(5000, () => setNow(new Date()));
  }, []);
  return now ? now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '--:--';
}

/** The numbers of the glance strips (outside, inside, power) with the sentence a screen reader gets for them. Shared by the regular and the compact strip. */
export function useGlance() {
  const sky = useSky();
  const house = useHouseLive();
  const w = sky.weather;
  const Glyph = w.kind === 'clear' && sky.phase === 'night' ? MoonIcon : WEATHER_ICON[w.kind];
  const outside = house.outsideTemp ?? w.temp;
  const out = outside === undefined ? '--' : `${Math.round(outside)}°`;
  const inside = house.meanTemp === undefined ? '--' : `${house.meanTemp.toFixed(1)}°`;
  const power = house.powerW === undefined ? undefined : Math.round(house.powerW);
  const summary = `Outside ${out === '--' ? 'unknown' : `${out} C`}, inside ${inside === '--' ? 'unknown' : `${inside} C`}${power === undefined ? '' : `, ${power} watts`}`;
  return { Glyph, out, inside, power, summary };
}
