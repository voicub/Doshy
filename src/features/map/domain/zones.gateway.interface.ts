import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { ZoneRow, ZonesReply } from './map-zones.utils';

/** Home Assistant zones for the Map. `body` is what a client sent: it is validated here, a refusal is a MapError with its status and sentence. */
export interface IZonesGateway {
  /** Every zone. With an admin token the UI-created ones are editable, without one `editError` says why. */
  list(home: HaHome): Promise<ZonesReply>;
  create(home: HaHome, body: unknown): Promise<{ zone: ZoneRow }>;
  update(home: HaHome, body: unknown): Promise<{ zone: ZoneRow }>;
  delete(home: HaHome, body: unknown): Promise<{ ok: true }>;
}
