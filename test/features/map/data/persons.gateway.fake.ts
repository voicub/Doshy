import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { MapError } from '@/features/map/domain/map.errors';
import {
  parseDelete,
  parsePersonInput,
  type PersonRow,
  type PersonsReply,
  type TrackerRow,
} from '@/features/map/domain/map-zones.utils';
import type { IPersonsGateway } from '@/features/map/domain/persons.gateway.interface';

/** In-memory persons that refuse a bad body, or a tracker that does not exist, with the same MapError 400 the real gateway answers. */
export class FakePersonsGateway extends FakeBase<keyof IPersonsGateway> implements IPersonsGateway {
  persons: PersonRow[] = [];
  trackers: TrackerRow[] = [];
  private next = 1;

  private known = () => new Set(this.trackers.map((t) => t.entityId));

  async list(home: HaHome): Promise<PersonsReply> {
    await this.enter('list', [home]);
    return { persons: [...this.persons], trackers: [...this.trackers] };
  }

  async create(home: HaHome, body: unknown): Promise<{ person: PersonRow }> {
    await this.enter('create', [home, body]);
    const v = parsePersonInput(body, 'create', this.known());
    if (!v.ok) throw new MapError(400, v.error);
    const personId = `person_${this.next++}`;
    const person: PersonRow = { ...v.value, entityId: `person.${personId}`, personId, editable: true };
    this.persons = [...this.persons, person];
    return { person };
  }

  async update(home: HaHome, body: unknown): Promise<{ person: PersonRow }> {
    await this.enter('update', [home, body]);
    const v = parsePersonInput(body, 'update', this.known());
    if (!v.ok) throw new MapError(400, v.error);
    const old = this.persons.find((p) => p.personId === v.value.personId);
    if (!old) throw new MapError(404, 'That person cannot be edited here.');
    const person = { ...old, ...v.value };
    this.persons = this.persons.map((p) => (p === old ? person : p));
    return { person };
  }

  async delete(home: HaHome, body: unknown): Promise<{ ok: true }> {
    await this.enter('delete', [home, body]);
    const v = parseDelete(body, 'person');
    if (!v.ok) throw new MapError(400, v.error);
    this.persons = this.persons.filter((p) => p.personId !== v.value);
    return { ok: true };
  }
}
