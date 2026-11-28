import type { PersonRow, PersonsReply, ZoneRow, ZonesReply } from './map-zones.utils';
import type { TileLayer } from '@/features/site/domain/site-tiles.utils';

export type LayerInfo = { ok: boolean; credit: string; maxZoom: number; message: string };

/**
 * The browser's way to the Map's data: our own /api/ha/zones, /api/ha/persons and the tile route (the Home Assistant token never leaves the server).
 * A write is checked with the shared rules before it is sent, and every failure is one plain sentence.
 */
export interface IMapRepository {
  readZones(): Promise<ZonesReply>;
  readPersons(): Promise<PersonsReply>;
  createZone(body: unknown): Promise<ZoneRow>;
  updateZone(body: unknown): Promise<ZoneRow>;
  deleteZone(zoneId: string): Promise<void>;
  /** `known`: the device trackers that exist, the only ones a person can be given. */
  createPerson(body: unknown, known: ReadonlySet<string>): Promise<PersonRow>;
  updatePerson(body: unknown, known: ReadonlySet<string>): Promise<PersonRow>;
  deletePerson(personId: string): Promise<void>;
  /** Is this picture layer usable, how deep does it go and whose credit goes on the screen? */
  probeLayer(
    layer: TileLayer,
    openStreetMapCredit: string,
    streetsMaxZoom: number,
  ): Promise<LayerInfo>;
}
