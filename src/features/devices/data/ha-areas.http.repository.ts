import { injectable } from 'inversify';
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { isRecord } from '@/core/utils/guards.utils';
import { REQUEST_TIMEOUT_MS, within } from '@/core/utils/request-timeout.utils';
import type { IHaAreasClient } from '@/features/devices/domain/ha-areas.http.repository.interface';
import { parseAreas } from '@/features/devices/domain/ha-areas.utils';

@injectable()
export class HaAreasHttpRepository implements IHaAreasClient {
  async fetch() {
    const res = await haFetch('/api/ha/areas', { cache: 'no-store', signal: within(REQUEST_TIMEOUT_MS) });
    if (!res.ok) {
      const sent: unknown = await res.json().catch(() => null);
      throw new Error(isRecord(sent) && typeof sent.error === 'string' ? sent.error : `HTTP ${res.status}`);
    }
    const data = parseAreas(await res.json());
    if (!data) throw new Error('The server sent an area list this page cannot read.');
    return data;
  }
}
