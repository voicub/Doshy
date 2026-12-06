'use client';
// The overheating study of one day: the weather (the hourly forecast of the home's weather entity, or the summer design day), the sun through every window, and the
// one-zone room model. Computed once per (plan, day, place, settings) however many components ask (the layer is mounted once per level), off the first render, and kept
// until the plan changes. The maths is pure: src/features/daylight/domain/{outdoor-day,solar-gain,overheat}.utils.ts.
import { useEffect } from 'react';
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/weather/domain/weather.module';
import { errorMessage } from '@/core/utils/guards.utils';
import {
  dateOfDay,
  dayOfYear,
  instantOf,
  localOffsetMinutes,
  todayOf,
} from '@/features/daylight/domain/daylight.utils';
import { neighboursOf } from '@/features/daylight/domain/daylight-neighbours.utils';
import { buildScene } from '@/features/daylight/domain/daylight-ray.utils';
import {
  cloudOf,
  flatOutdoorDay,
  outdoorFromForecast,
  presetOutdoorDay,
  type OutdoorDay,
} from '@/features/daylight/domain/outdoor-day.utils';
import { overheatDay, rankRooms, type RoomHeat } from '@/features/daylight/domain/overheat.utils';
import { solarGains, type RoomGain } from '@/features/daylight/domain/solar-gain.utils';
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { useSiteState } from '@/features/site/application/site.store';
import { placeOf } from '@/features/thermal/domain/room-links.utils';
import { resolveThermal } from '@/features/thermal/domain/thermal.model';
import { WEATHER_TYPES } from '@/features/weather/domain/weather.types';
import type { IWeatherRepository } from '@/features/weather/domain/weather.repository.interface';
import { useThermalUi, type OverheatDay } from './thermal-ui.store';

export type OverheatRun = {
  key: string;
  status: 'ready' | 'error';
  error: string | null;
  /** Ranked: most hours above the limit first. */
  rooms: RoomHeat[];
  gains: RoomGain[];
  outdoor: OutdoorDay | null;
  /** "Tue 2 Dec", "summer design day". */
  dayLabel: string;
  limit: number;
};

const useRun = create<{ run: OverheatRun | null; tries: number }>(() => ({ run: null, tries: 0 }));

/** Works the study out again after a failure (the Try again button). */
export const retryOverheat = (): void => {
  inflight = '';
  useRun.setState((s) => ({ run: null, tries: s.tries + 1 }));
};
const ids = new WeakMap<Plan, number>();
let nextId = 1;
let inflight = '';

const planKey = (p: Plan): number => {
  let id = ids.get(p);
  if (!id) ids.set(p, (id = nextId++));
  return id;
};

/** The date studied: a real day, or the longest day of the hemisphere. */
function dayOf(
  day: OverheatDay,
  lat: number,
  now: Date,
): { year: number; doy: number; label: string } {
  const t = todayOf(now);
  if (day === 'summer') {
    const doy = dayOfYear(t.year, lat >= 0 ? 5 : 11, 21);
    return {
      year: t.year,
      doy,
      label: 'the summer design day (21 ' + (lat >= 0 ? 'June' : 'December') + ')',
    };
  }
  const doy = Math.min(365, t.doy + (day === 'tomorrow' ? 1 : 0));
  const { month, day: d } = dateOfDay(t.year, doy);
  return {
    year: t.year,
    doy,
    label: `${day === 'today' ? 'today' : 'tomorrow'}, ${d}/${month + 1}`,
  };
}

/** Today's cover positions: a closed blind blocks most of the sun for the hours still to come (what is known of the past is not). */
function blindsFor(plan: Plan, states: Record<string, HAState>, fromHour: number) {
  return (openingId: string, hour: number): number => {
    const e = plan.openings.find((o) => o.id === openingId)?.entity;
    const st = e?.startsWith('cover.') ? states[e] : undefined;
    const pos = st?.attributes.current_position;
    const closed = typeof pos === 'number' ? 1 - pos / 100 : st?.state === 'closed' ? 1 : 0;
    return hour >= fromHour ? 1 - 0.75 * closed : 1;
  };
}

async function outdoorFor(
  day: OverheatDay,
  states: Record<string, HAState>,
  dayStart: number,
  high: number,
  low: number,
): Promise<OutdoorDay> {
  if (day === 'summer') return presetOutdoorDay(low, high);
  const weather = Object.values(states).find((s) => s.entity_id.startsWith('weather.'));
  if (weather) {
    try {
      const f = await getInjection<IWeatherRepository>(
        WEATHER_TYPES.WeatherRepository,
      ).fetchForecast(weather.entity_id, 'hourly');
      const out = outdoorFromForecast(f.forecast, dayStart);
      if (out) return out;
    } catch {
      // no forecast: fall back to what the weather entity says now
    }
    const t = weather.attributes.temperature;
    if (typeof t === 'number') return flatOutdoorDay(t, cloudOf(weather.state));
  }
  return presetOutdoorDay(low, high);
}

/**
 * The overheating run for the day chosen in the thermal UI. Every caller shares one run; the first one that needs it starts it. `null` while it is being worked out.
 */
export function useOverheat(): OverheatRun | null {
  const plan = useStore((s) => s.plan);
  const siteData = useSiteState((s) => s.data);
  const day = useThermalUi((s) => s.ohDay);
  const run = useRun((s) => s.run);
  const tries = useRun((s) => s.tries);
  useEffect(() => {
    const states = useStore.getState().states;
    const now = new Date();
    const place = placeOf(plan, states);
    const settings = resolveThermal(plan);
    const when = dayOf(day, place.lat, now);
    const key = [
      planKey(plan),
      day,
      when.year,
      when.doy,
      place.lat,
      place.lon,
      JSON.stringify(settings.overheat),
      siteData ? 1 : 0,
    ].join('|');
    if (useRun.getState().run?.key === key || inflight === key) return;
    inflight = key;
    const offsetMin = localOffsetMinutes(when.year, when.doy);
    const dayStart = instantOf(when.year, when.doy, 0, offsetMin).getTime();
    void (async () => {
      try {
        const outdoor = await outdoorFor(
          day,
          states,
          dayStart,
          settings.overheat.presetHigh,
          settings.overheat.presetLow,
        );
        const tick = Promise.withResolvers<void>();
        setTimeout(tick.resolve, 0); // let the first frame paint before the sun is traced
        await tick.promise;
        if (inflight !== key) return;
        const gains = solarGains({
          plan,
          scene: buildScene(plan, neighboursOf(plan, siteData)),
          place,
          year: when.year,
          doy: when.doy,
          offsetMin,
          cloud: outdoor.cloud,
          glassG: settings.overheat.glassG,
          blinds: day === 'today' ? blindsFor(plan, states, now.getHours()) : undefined,
        });
        const rooms = rankRooms(overheatDay({ gains, outdoor, settings: settings.overheat }));
        useRun.setState({
          run: {
            key,
            status: 'ready',
            error: null,
            rooms,
            gains,
            outdoor,
            dayLabel: when.label,
            limit: settings.overheat.limit,
          },
        });
      } catch (e) {
        useRun.setState({
          run: {
            key,
            status: 'error',
            error: errorMessage(e),
            rooms: [],
            gains: [],
            outdoor: null,
            dayLabel: when.label,
            limit: settings.overheat.limit,
          },
        });
      } finally {
        if (inflight === key) inflight = '';
      }
    })();
  }, [plan, day, siteData, tries]);
  return run;
}
