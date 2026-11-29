import { isRecord } from '@/core/utils/guards.utils';
import type { HaFetch } from './ha-call.utils';

/** The home's time zone and place from Home Assistant's config; null where it does not say. */
export type HomePlace = { zone: string | null; lat: number | null; lon: number | null };

const finiteOrNull = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? v : null;

/** The home's time zone and place; nulls when Home Assistant does not say (the browser then uses its own zone and has no sun-relative routines). Never throws. */
export async function homePlace(fetchHa: HaFetch): Promise<HomePlace> {
  const none: HomePlace = { zone: null, lat: null, lon: null };
  try {
    const res = await fetchHa('config');
    const body: unknown = res.ok ? await res.json() : null;
    if (!isRecord(body)) return none;
    return {
      zone: typeof body.time_zone === 'string' ? body.time_zone : null,
      lat: finiteOrNull(body.latitude),
      lon: finiteOrNull(body.longitude),
    };
  } catch {
    return none;
  }
}
