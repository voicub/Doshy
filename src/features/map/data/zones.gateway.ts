// Home Assistant zones for the Map: list (states + storage), create, update, delete. Only the four zone/* commands leave; every field was validated by src/features/map/domain/map-zones.utils.ts.
import { inject, injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import type { HaHome } from '@/core/services/home-assistant/home-assistant.service.interface';
import { MapError, plainError } from '@/features/map/domain/map.errors';
import type { IMapGateway } from '@/features/map/domain/map.gateway.interface';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import { readStorage } from '@/features/map/domain/map-storage.utils';
import {
  buildZoneRows,
  parseDelete,
  parseZoneInput,
  zoneCreateCommand,
  zoneDeleteCommand,
  zoneListCommand,
  zoneUpdateCommand,
  type ZoneRow,
  type ZonesReply,
} from '@/features/map/domain/map-zones.utils';
import type { IZonesGateway } from '@/features/map/domain/zones.gateway.interface';

const NOT_EDITABLE =
  'That zone cannot be edited here: zone.home and zones from configuration.yaml are changed in Home Assistant (Settings, Areas & zones, Zones).';
const pickList = (r: unknown) => (Array.isArray(r) ? r : []);

@injectable()
export class ZonesGateway implements IZonesGateway {
  constructor(@inject(MAP_TYPES.MapGateway) private readonly map: IMapGateway) {}

  async list(home: HaHome): Promise<ZonesReply> {
    const [states, { storage, editError }] = await Promise.all([
      this.map.states(home),
      readStorage(() => this.map.run(home, zoneListCommand()), pickList, NOT_EDITABLE),
    ]);
    return { zones: buildZoneRows(states, storage), ...(editError ? { editError } : {}) };
  }

  async create(home: HaHome, body: unknown): Promise<{ zone: ZoneRow }> {
    const v = parseZoneInput(body, 'create');
    if (!v.ok) throw new MapError(400, v.error);
    const made = await this.write(home, zoneCreateCommand(v.value));
    return { zone: await this.rowFor(home, isRecord(made) && typeof made.id === 'string' ? made.id : '') };
  }

  async update(home: HaHome, body: unknown): Promise<{ zone: ZoneRow }> {
    const v = parseZoneInput(body, 'update');
    if (!v.ok) throw new MapError(400, v.error);
    await this.write(home, zoneUpdateCommand(v.value));
    return { zone: await this.rowFor(home, v.value.zoneId) };
  }

  async delete(home: HaHome, body: unknown): Promise<{ ok: true }> {
    const v = parseDelete(body, 'zone');
    if (!v.ok) throw new MapError(400, v.error);
    await this.write(home, zoneDeleteCommand(v.value));
    return { ok: true };
  }

  private async rowFor(home: HaHome, zoneId: string): Promise<ZoneRow> {
    const found = (await this.list(home)).zones.find((z) => z.zoneId === zoneId);
    if (found) return found;
    throw new MapError(502, 'Home Assistant saved the zone but did not list it afterwards.');
  }

  /** Runs one write; HA's own failure text never reaches the caller. */
  private async write(home: HaHome, command: Record<string, unknown>): Promise<unknown> {
    try {
      return await this.map.run(home, command);
    } catch (e) {
      throw plainError(e, NOT_EDITABLE);
    }
  }
}
