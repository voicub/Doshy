// The Map's calls to our own /api/ha/zones and /api/ha/persons routes (the Home Assistant token never leaves the server). Every write starts with assertLive,
// goes through haFetch (so it reaches the home on screen) and fails with one plain sentence. The rules a body must meet are src/features/map/domain/map-zones.utils.ts, the same ones the server applies.
import { injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { MapClientError } from '@/features/map/domain/map.errors';
import type {
  IMapRepository,
  LayerInfo,
} from '@/features/map/domain/map.repository.interface';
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
import { haFetch } from '@/core/services/home-assistant/ha-home.utils';
import { assertLive } from '@/features/replay/domain/replay-gate.utils';
import type { TileLayer } from '@/features/site/domain/site-tiles.utils';

const UNREACHABLE = 'Doshy could not be reached. Check the connection and try again.';
const UNEXPECTED = 'Home Assistant sent something unexpected.';
const DEFAULT_SATELLITE_CREDIT = 'Imagery: Esri, Maxar, Earthstar Geographics';
const SATELLITE_FALLBACK_ZOOM = 17;

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';
type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

async function call(method: Method, url: string, body?: unknown): Promise<Record<string, unknown>> {
  if (method !== 'GET') {
    try {
      assertLive();
    } catch (e) {
      throw new MapClientError(e instanceof Error ? e.message : UNREACHABLE); // the replay and guest sentences are ours
    }
  }
  let res: Response;
  try {
    res = await haFetch(url, {
      method,
      cache: 'no-store',
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new MapClientError(UNREACHABLE);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok)
    throw new MapClientError(
      isRecord(json) && typeof json.error === 'string' && json.error
        ? json.error
        : `Home Assistant did not accept that (error ${res.status}).`,
    );
  if (!isRecord(json)) throw new MapClientError(UNEXPECTED);
  return json;
}

const rows = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []); // rows come from our own server, built by src/features/map/domain/map-zones.utils.ts
const editError = (j: Record<string, unknown>) =>
  typeof j.editError === 'string' ? { editError: j.editError } : {};

/** Check a body with the shared rules, so a mistake is told in words before anything is sent. */
function checked<T>(r: Checked<T>): T {
  if (!r.ok) throw new MapClientError(r.error);
  return r.value;
}

function zoneOf(j: Record<string, unknown>): ZoneRow {
  if (!isRecord(j.zone)) throw new MapClientError(UNEXPECTED);
  return j.zone as ZoneRow;
}
function personOf(j: Record<string, unknown>): PersonRow {
  if (!isRecord(j.person)) throw new MapClientError(UNEXPECTED);
  return j.person as PersonRow;
}

@injectable()
export class MapHttpRepository implements IMapRepository {
  async readZones(): Promise<ZonesReply> {
    const j = await call('GET', '/api/ha/zones');
    return { zones: rows<ZoneRow>(j.zones), ...editError(j) };
  }

  async readPersons(): Promise<PersonsReply> {
    const j = await call('GET', '/api/ha/persons');
    return {
      persons: rows<PersonRow>(j.persons),
      trackers: rows<TrackerRow>(j.trackers),
      ...editError(j),
    };
  }

  async createZone(body: unknown): Promise<ZoneRow> {
    return zoneOf(await call('POST', '/api/ha/zones', checked(parseZoneInput(body, 'create'))));
  }

  async updateZone(body: unknown): Promise<ZoneRow> {
    return zoneOf(await call('PUT', '/api/ha/zones', checked(parseZoneInput(body, 'update'))));
  }

  async deleteZone(zoneId: string): Promise<void> {
    checked(parseDelete({ zoneId, confirm: true }, 'zone'));
    await call('DELETE', '/api/ha/zones', { zoneId, confirm: true });
  }

  async createPerson(body: unknown, known: ReadonlySet<string>): Promise<PersonRow> {
    return personOf(
      await call('POST', '/api/ha/persons', checked(parsePersonInput(body, 'create', known))),
    );
  }

  async updatePerson(body: unknown, known: ReadonlySet<string>): Promise<PersonRow> {
    return personOf(
      await call('PUT', '/api/ha/persons', checked(parsePersonInput(body, 'update', known))),
    );
  }

  async deletePerson(personId: string): Promise<void> {
    checked(parseDelete({ personId, confirm: true }, 'person'));
    await call('DELETE', '/api/ha/persons', { personId, confirm: true });
  }

  /** Asks for the one-tile world picture, which the server keeps on disk. */
  async probeLayer(
    layer: TileLayer,
    openStreetMapCredit: string,
    streetsMaxZoom: number,
  ): Promise<LayerInfo> {
    const fallback: LayerInfo =
      layer === 'streets'
        ? { ok: false, credit: openStreetMapCredit, maxZoom: streetsMaxZoom, message: '' }
        : {
            ok: false,
            credit: DEFAULT_SATELLITE_CREDIT,
            maxZoom: SATELLITE_FALLBACK_ZOOM,
            message: '',
          };
    try {
      const res = await fetch(`/api/site/tile/0/0/0?layer=${layer}`);
      if (res.ok) {
        const zoom = Number(res.headers.get('x-tile-max-zoom'));
        // the streets credit has a © that an HTTP header would garble, so only the satellite credit is read from the header
        return {
          ok: true,
          credit:
            layer === 'streets'
              ? fallback.credit
              : res.headers.get('x-tile-credit') || fallback.credit,
          maxZoom: Number.isInteger(zoom) && zoom > 0 ? zoom : fallback.maxZoom,
          message: '',
        };
      }
      const json: unknown = await res.json().catch(() => null);
      return {
        ...fallback,
        message:
          isRecord(json) && typeof json.error === 'string'
            ? json.error
            : 'The map pictures could not be loaded.',
      };
    } catch {
      return { ...fallback, message: UNREACHABLE };
    }
  }
}
