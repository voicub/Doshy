// Home Assistant persons for the Map: list (states + storage), create, update, delete. Only the four person/* commands leave, and never `user_id` or `picture`.
import { inject, injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { MapError, plainError } from '@/features/map/domain/map.errors';
import type { IMapGateway } from '@/features/map/domain/map.gateway.interface';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import { readStorage } from '@/features/map/domain/map-storage.utils';
import {
  buildPersonRows,
  buildTrackers,
  parseDelete,
  parsePersonInput,
  personCreateCommand,
  personDeleteCommand,
  personListCommand,
  personUpdateCommand,
  type PersonRow,
  type PersonsReply,
} from '@/features/map/domain/map-zones.utils';
import type { IPersonsGateway } from '@/features/map/domain/persons.gateway.interface';

const NOT_EDITABLE =
  'That person cannot be edited here: people from configuration.yaml are changed in Home Assistant (Settings, People).';
/** `person/list` answers `{ storage, config }`; only `storage` can be changed. */
const pickStorage = (r: unknown) => (isRecord(r) && Array.isArray(r.storage) ? r.storage : []);

@injectable()
export class PersonsGateway implements IPersonsGateway {
  constructor(@inject(MAP_TYPES.MapGateway) private readonly map: IMapGateway) {}

  async list(home: HaHome): Promise<PersonsReply> {
    const [states, { storage, editError }] = await Promise.all([
      this.map.states(home),
      readStorage(() => this.map.run(home, personListCommand()), pickStorage, NOT_EDITABLE),
    ]);
    return {
      persons: buildPersonRows(states, storage),
      trackers: buildTrackers(states),
      ...(editError ? { editError } : {}),
    };
  }

  async create(home: HaHome, body: unknown): Promise<{ person: PersonRow }> {
    const v = parsePersonInput(body, 'create', await this.knownTrackers(home));
    if (!v.ok) throw new MapError(400, v.error);
    const made = await this.write(home, personCreateCommand(v.value));
    return {
      person: await this.rowFor(home, isRecord(made) && typeof made.id === 'string' ? made.id : ''),
    };
  }

  async update(home: HaHome, body: unknown): Promise<{ person: PersonRow }> {
    const v = parsePersonInput(body, 'update', await this.knownTrackers(home));
    if (!v.ok) throw new MapError(400, v.error);
    await this.write(home, personUpdateCommand(v.value));
    return { person: await this.rowFor(home, v.value.personId) };
  }

  async delete(home: HaHome, body: unknown): Promise<{ ok: true }> {
    const v = parseDelete(body, 'person');
    if (!v.ok) throw new MapError(400, v.error);
    await this.write(home, personDeleteCommand(v.value));
    return { ok: true };
  }

  private async rowFor(home: HaHome, personId: string): Promise<PersonRow> {
    const found = (await this.list(home)).persons.find((p) => p.personId === personId);
    if (found) return found;
    throw new MapError(502, 'Home Assistant saved the person but did not list them afterwards.');
  }

  private async write(home: HaHome, command: Record<string, unknown>): Promise<unknown> {
    try {
      return await this.map.run(home, command);
    } catch (e) {
      throw plainError(e, NOT_EDITABLE);
    }
  }

  /** The device_tracker entities that exist right now: a person can only be given those. */
  private async knownTrackers(home: HaHome): Promise<Set<string>> {
    return new Set(buildTrackers(await this.map.states(home)).map((t) => t.entityId));
  }
}
