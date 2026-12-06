import { MapClientError } from '@/features/map/domain/map.errors';
import { FakeBase } from '@test/support/fake-base';
import type { IMapRepository, LayerInfo } from '@/features/map/domain/map.repository.interface';
import {
  parseDelete,
  parsePersonInput,
  parseZoneInput,
  type PersonRow,
  type PersonsReply,
  type TrackerRow,
  type ZoneRow,
  type ZonesReply,
} from '@/features/map/domain/map-zones.utils';

const UNKNOWN_ZONE = 'That zone cannot be edited here.';
const UNKNOWN_PERSON = 'That person cannot be edited here.';

/**
 * In-memory Map data, as the routes would serve it. Writes are checked with the same shared rules the real repository applies (so a bad body fails with
 * the rule's sentence before anything is "sent"), ids are generated, and lists are replaced rather than changed.
 */
export class FakeMapRepository extends FakeBase<keyof IMapRepository> implements IMapRepository {
  zones: ZoneRow[];
  persons: PersonRow[];
  trackers: TrackerRow[];
  /** Why editing is off, as the server reports it (null when it is on). */
  editError: string | null = null;
  layer: LayerInfo = { ok: true, credit: 'Credit', maxZoom: 19, message: '' };
  private next = 1;

  constructor(seed: { zones?: ZoneRow[]; persons?: PersonRow[]; trackers?: TrackerRow[] } = {}) {
    super();
    this.zones = seed.zones ?? [];
    this.persons = seed.persons ?? [];
    this.trackers = seed.trackers ?? [];
  }

  async readZones(): Promise<ZonesReply> {
    await this.enter('readZones', []);
    return { zones: [...this.zones], ...(this.editError ? { editError: this.editError } : {}) };
  }

  async readPersons(): Promise<PersonsReply> {
    await this.enter('readPersons', []);
    return {
      persons: [...this.persons],
      trackers: [...this.trackers],
      ...(this.editError ? { editError: this.editError } : {}),
    };
  }

  async createZone(body: unknown): Promise<ZoneRow> {
    await this.enter('createZone', [body]);
    const parsed = parseZoneInput(body, 'create');
    if (!parsed.ok) throw new MapClientError(parsed.error);
    const zoneId = `zone_${this.next++}`;
    const row: ZoneRow = { ...parsed.value, entityId: `zone.${zoneId}`, zoneId, editable: true };
    this.zones = [...this.zones, row];
    return row;
  }

  async updateZone(body: unknown): Promise<ZoneRow> {
    await this.enter('updateZone', [body]);
    const parsed = parseZoneInput(body, 'update');
    if (!parsed.ok) throw new MapClientError(parsed.error);
    const { zoneId, ...fields } = parsed.value;
    const old = this.zones.find((z) => z.zoneId === zoneId);
    if (!old) throw new MapClientError(UNKNOWN_ZONE);
    const row = { ...old, ...fields };
    this.zones = this.zones.map((z) => (z === old ? row : z));
    return row;
  }

  async deleteZone(zoneId: string): Promise<void> {
    await this.enter('deleteZone', [zoneId]);
    const checked = parseDelete({ zoneId, confirm: true }, 'zone');
    if (!checked.ok) throw new MapClientError(checked.error);
    if (!this.zones.some((z) => z.zoneId === zoneId)) throw new MapClientError(UNKNOWN_ZONE);
    this.zones = this.zones.filter((z) => z.zoneId !== zoneId);
  }

  async createPerson(body: unknown, known: ReadonlySet<string>): Promise<PersonRow> {
    await this.enter('createPerson', [body, known]);
    const parsed = parsePersonInput(body, 'create', known);
    if (!parsed.ok) throw new MapClientError(parsed.error);
    const personId = `person_${this.next++}`;
    const row: PersonRow = {
      ...parsed.value,
      entityId: `person.${personId}`,
      personId,
      editable: true,
    };
    this.persons = [...this.persons, row];
    return row;
  }

  async updatePerson(body: unknown, known: ReadonlySet<string>): Promise<PersonRow> {
    await this.enter('updatePerson', [body, known]);
    const parsed = parsePersonInput(body, 'update', known);
    if (!parsed.ok) throw new MapClientError(parsed.error);
    const { personId, ...fields } = parsed.value;
    const old = this.persons.find((p) => p.personId === personId);
    if (!old) throw new MapClientError(UNKNOWN_PERSON);
    const row = { ...old, ...fields };
    this.persons = this.persons.map((p) => (p === old ? row : p));
    return row;
  }

  async deletePerson(personId: string): Promise<void> {
    await this.enter('deletePerson', [personId]);
    const checked = parseDelete({ personId, confirm: true }, 'person');
    if (!checked.ok) throw new MapClientError(checked.error);
    if (!this.persons.some((p) => p.personId === personId))
      throw new MapClientError(UNKNOWN_PERSON);
    this.persons = this.persons.filter((p) => p.personId !== personId);
  }

  async probeLayer(): Promise<LayerInfo> {
    await this.enter('probeLayer', []);
    return this.layer;
  }
}
