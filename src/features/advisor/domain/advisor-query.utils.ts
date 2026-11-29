import { HttpError } from '@/core/services/http/http.errors';
import type { AdvisorPlace } from '@/features/advisor/domain/advisor-data.model';

/** The optional `?lat=&lon=` of the data request: both or neither, finite and in range (HttpError 400 otherwise). */
export function advisorQueryPlace(query: URLSearchParams): AdvisorPlace | undefined {
  const latText = query.get('lat');
  const lonText = query.get('lon');
  if (latText === null && lonText === null) return undefined;
  const lat = Number(latText);
  const lon = Number(lonText);
  if (
    !latText?.trim() ||
    !lonText?.trim() ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    throw new HttpError(400, 'bad_location', 'Send valid latitude and longitude together.');
  return { lat, lon };
}
