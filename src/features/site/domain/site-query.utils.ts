import { SITE_RADIUS } from '@/features/site/domain/site.model';

export type SiteQuery = { lat: number; lon: number; radius: number; fresh: boolean };

const RADIUS_BUCKET = 50;
const DECIMAL = /^-?\d{1,3}(?:\.\d{1,15})?$/;

/** The query's numbers, or a sentence saying what is wrong. Only plain decimals pass: nothing else ever reaches an upstream URL. */
export function parseSiteQuery(params: URLSearchParams): SiteQuery | string {
  const lat = params.get('lat');
  const lon = params.get('lon');
  const radius = params.get('radius');
  if (
    lat === null ||
    lon === null ||
    !DECIMAL.test(lat) ||
    !DECIMAL.test(lon) ||
    Math.abs(Number(lat)) > 90 ||
    Math.abs(Number(lon)) > 180
  )
    return 'Give a latitude (-90 to 90) and a longitude (-180 to 180) as plain numbers.';
  if (
    radius === null ||
    !/^\d{2,3}(?:\.\d{1,3})?$/.test(radius) ||
    Number(radius) < SITE_RADIUS.min ||
    Number(radius) > SITE_RADIUS.max
  )
    return `The radius must be a number from ${SITE_RADIUS.min} to ${SITE_RADIUS.max} metres.`;
  return {
    lat: Number(lat),
    lon: Number(lon),
    radius: Number(radius),
    fresh: params.get('fresh') === '1',
  };
}

/** Same place and about the same size share one answer: coordinates to 5 decimals (about a metre), radius rounded up to a 50 m step. */
export function siteKey(q: Pick<SiteQuery, 'lat' | 'lon' | 'radius'>): {
  key: string;
  lat: number;
  lon: number;
  radius: number;
} {
  const lat = Number(q.lat.toFixed(5));
  const lon = Number(q.lon.toFixed(5));
  const radius = Math.min(SITE_RADIUS.max, Math.ceil(q.radius / RADIUS_BUCKET) * RADIUS_BUCKET);
  return { key: `${lat.toFixed(5)}_${lon.toFixed(5)}_r${radius}`, lat, lon, radius };
}
