'use client';
// "Why was it cold": gathers what the room's history says around one moment (the room's temperature, its thermostat's setpoint and heating, its windows, the outdoor
// temperature, the sun) and hands it to the rule engine in src/features/thermal/domain/cold-causes.utils.ts. Two history requests, both cached: the hours around the moment,
// and the last seven days (for "colder than usual").
import { useMemo } from 'react';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { sunPosition } from '@/features/sky/domain/sky.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { onIntervals } from '@/features/live/domain/stats.utils';
import { useHistorySeries } from '@/features/time-machine/application/history-series.service';
import { toStepSeries } from '@/features/thermal/domain/series-adapter.utils';
import { explainCold, type ColdReport } from '@/features/thermal/domain/cold-causes.utils';
import { isLeakOpen } from '@/features/thermal/domain/leak.utils';
import {
  climateOf,
  outdoorTempEntity,
  placeOf,
  windowsOf,
} from '@/features/thermal/domain/room-links.utils';
import { roomPicks } from '@/features/thermal/domain/room-sensors.utils';
import { DAY_MS, HOUR_MS, isOnState } from '@/features/thermal/domain/series-math.utils';
import { resolveThermal } from '@/features/thermal/domain/thermal.model';
import { whyChart, type WhyChart } from '@/features/thermal/domain/why-chart.utils';

const LOOKBACK = 6 * HOUR_MS;
const AHEAD = HOUR_MS;
const MINUTE = 60_000;
export const WHY_WIDTH = 360;
export const WHY_HEIGHT = 130;

export type WhyCold = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  /** Asks the history again after a failure. */
  retry: () => void;
  report: ColdReport | null;
  chart: WhyChart | null;
  /** Names of what was used, for the plain "based on" line. */
  used: string[];
  /** The coldest moment of the last 24 hours (for the default question), or null. */
  coldest: number | null;
};

const floorMin = (t: number) => Math.floor(t / MINUTE) * MINUTE;

export function useWhyCold(roomId: string | null, at: number | null): WhyCold {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const entityArea = useAreas((s) => s.entityArea);
  const areas = useAreas((s) => s.areas);
  const room = plan.rooms.find((r) => r.id === roomId);
  const links = useMemo(() => {
    if (!room) return null;
    const ctx = { entityArea, areas };
    const temp = roomPicks(plan, states, ctx)[room.id]?.temperature?.ids[0];
    const climate = climateOf(plan, states, room, ctx)[0];
    return {
      temp,
      climate,
      windows: windowsOf(plan, room.id),
      outdoor: outdoorTempEntity(states),
    };
    // states only decide which sensors exist, not their values: a new poll must not re-ask the history
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, room, entityArea, areas, Object.keys(states).length]);
  const entities = useMemo(
    () =>
      links
        ? [
            ...(links.temp ? [links.temp] : []),
            ...(links.climate
              ? [`${links.climate}|temperature`, `${links.climate}|hvac_action`]
              : []),
            ...links.windows.map((w) => w.entity),
            ...(links.outdoor ? [links.outdoor] : []),
          ]
        : [],
    [links],
  );
  const now = floorMin(Date.now());
  const target = at ?? now;
  const detail = useHistorySeries(
    entities,
    floorMin(target - LOOKBACK - HOUR_MS),
    Math.min(now, floorMin(target + AHEAD)),
    {
      points: 240,
      enabled: !!links && at !== null,
    },
  );
  const week = useHistorySeries(
    links?.temp ? [links.temp] : [],
    floorMin(target - 7 * DAY_MS),
    now,
    {
      points: 168,
      enabled: !!links?.temp,
    },
  );
  const result = useMemo<Pick<WhyCold, 'report' | 'chart' | 'used'>>(() => {
    if (!room || !links || at === null || !detail.bundle)
      return { report: null, chart: null, used: [] };
    const get = (k: string | undefined) => (k ? toStepSeries(detail.bundle?.series[k]) : undefined);
    const temp = get(links.temp);
    const outdoor = get(links.outdoor);
    const setpoint = get(links.climate && `${links.climate}|temperature`);
    const heating = get(links.climate && `${links.climate}|hvac_action`);
    const windows = links.windows.map((w) => ({
      id: w.openingId,
      label: states[w.entity]?.attributes.friendly_name ?? (w.type === 'door' ? 'Door' : 'Window'),
      series: get(w.entity),
      exterior: true,
    }));
    const place = placeOf(plan, states);
    const typicalSeries =
      week.bundle && links.temp ? toStepSeries(week.bundle.series[links.temp]) : undefined;
    const report = explainCold({
      at,
      lookbackMs: LOOKBACK,
      room: { id: room.id, name: room.name },
      temp,
      setpoint,
      heating,
      windows,
      outdoor,
      sunElevation: (t) => sunPosition(new Date(t), place.lat, place.lon).elevation,
      typical: typicalSeries ? Array.from({ length: 6 }, () => typicalSeries) : undefined,
      comfort: { tempMin: resolveThermal(plan).comfort.tempMin },
    });
    const from = at - LOOKBACK;
    const to = Math.min(now, at + AHEAD);
    const heat = heating?.kind === 'state' ? onIntervals(heating.changes, from, to, isOnState) : [];
    const open = windows.flatMap((w) =>
      w.series?.kind === 'state' ? onIntervals(w.series.changes, from, to, isLeakOpen) : [],
    );
    const chart = whyChart({
      from,
      to,
      at,
      temp,
      outdoor,
      setpoint,
      heating: heat,
      windows: open,
      width: WHY_WIDTH,
      height: WHY_HEIGHT,
      hold: 3 * HOUR_MS,
    });
    const used = [
      temp && 'room temperature',
      setpoint && 'thermostat setting',
      heating && 'heating',
      windows.some((w) => w.series) && 'windows',
      outdoor && 'outdoor temperature',
    ].filter((x): x is string => !!x);
    return { report, chart, used };
  }, [room, links, at, detail.bundle, week.bundle, plan, states, now]);
  // the coldest hour of the last 24: where the question starts when nobody has asked a time
  const coldest = useMemo(() => {
    const s = links?.temp ? week.bundle?.series[links.temp] : undefined;
    if (!s || s.kind !== 'numeric') return null;
    let best: number | null = null;
    let low = Infinity;
    s.t.forEach((t, i) => {
      if (t >= now - DAY_MS && s.v[i] < low) {
        low = s.v[i];
        best = t;
      }
    });
    return best;
  }, [links, week.bundle, now]);
  return {
    status:
      detail.status === 'error'
        ? 'error'
        : detail.status === 'loading'
          ? 'loading'
          : detail.status === 'ready'
            ? 'ready'
            : 'idle',
    error: detail.error,
    retry: () => {
      detail.retry();
      week.retry();
    },
    ...result,
    coldest,
  };
}
