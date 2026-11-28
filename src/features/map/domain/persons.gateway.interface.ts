import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import type { PersonRow, PersonsReply } from './map-zones.utils';

/** Home Assistant persons for the Map. `body` is what a client sent: it is validated here, a refusal is a MapError with its status and sentence. */
export interface IPersonsGateway {
  /** Every person, the device trackers one can be given and (without an admin token) why nothing is editable. */
  list(home: HaHome): Promise<PersonsReply>;
  create(home: HaHome, body: unknown): Promise<{ person: PersonRow }>;
  update(home: HaHome, body: unknown): Promise<{ person: PersonRow }>;
  delete(home: HaHome, body: unknown): Promise<{ ok: true }>;
}
