import { FakeBase } from '@test/support/fake-base';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { MapError } from '@/features/map/domain/map.errors';
import {
  parseDelete,
  parseZoneInput,
  type ZoneRow,
  type ZonesReply,
} from '@/features/map/domain/map-zones.utils';
import type { IZonesGateway } from '@/features/map/domain/zones.gateway.interface';

/** In-memory zones that refuse a bad body with the same MapError 400 the real gateway answers. */
export class FakeZonesGateway extends FakeBase<keyof IZonesGateway> implements IZonesGateway {
  zones: ZoneRow[] = [];
  private next = 1;

  async list(home: HaHome): Promise<ZonesReply> {
    await this.enter('list', [home]);
    return { zones: [...this.zones] };
  }

  async create(home: HaHome, body: unknown): Promise<{ zone: ZoneRow }> {
    await this.enter('create', [home, body]);
    const v = parseZoneInput(body, 'create');
    if (!v.ok) throw new MapError(400, v.error);
    const zoneId = `zone_${this.next++}`;
    const zone: ZoneRow = { ...v.value, entityId: `zone.${zoneId}`, zoneId, editable: true };
    this.zones = [...this.zones, zone];
    return { zone };
  }

  async update(home: HaHome, body: unknown): Promise<{ zone: ZoneRow }> {
    await this.enter('update', [home, body]);
    const v = parseZoneInput(body, 'update');
    if (!v.ok) throw new MapError(400, v.error);
    const old = this.zones.find((z) => z.zoneId === v.value.zoneId);
    if (!old) throw new MapError(404, 'That zone cannot be edited here.');
    const zone = { ...old, ...v.value };
    this.zones = this.zones.map((z) => (z === old ? zone : z));
    return { zone };
  }

  async delete(home: HaHome, body: unknown): Promise<{ ok: true }> {
    await this.enter('delete', [home, body]);
    const v = parseDelete(body, 'zone');
    if (!v.ok) throw new MapError(400, v.error);
    this.zones = this.zones.filter((z) => z.zoneId !== v.value);
    return { ok: true };
  }
}
