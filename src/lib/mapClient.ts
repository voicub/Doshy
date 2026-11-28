// The Map's calls to our own /api/ha/zones and /api/ha/persons routes (the Home Assistant token never leaves the server). Every write starts with assertLive,
// goes through haFetch (so it reaches the home on screen) and fails with one plain sentence. The rules a body must meet are src/lib/mapZones.ts, the same ones the server applies.
import { isRecord } from "@/core/utils/guards.utils";
import { haFetch } from "./haHome";
import { parseDelete, parsePersonInput, parseZoneInput, type PersonRow, type PersonsReply, type TrackerRow, type ZoneRow, type ZonesReply } from "./mapZones";
import { assertLive } from "./replayGate";
import type { TileLayer } from "./siteTiles";

const UNREACHABLE = "Doshy could not be reached. Check the connection and try again.";

async function call(method: "GET" | "POST" | "PUT" | "DELETE", url: string, body?: unknown): Promise<Record<string, unknown>> {
  if (method !== "GET") assertLive();
  let res: Response;
  try {
    res = await haFetch(url, { method, cache: "no-store", ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) });
  } catch {
    throw new Error(UNREACHABLE);
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw new Error(isRecord(json) && typeof json.error === "string" && json.error ? json.error : `Home Assistant did not accept that (error ${res.status}).`);
  if (!isRecord(json)) throw new Error("Home Assistant sent something unexpected.");
  return json;
}

const rows = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []); // rows come from our own server, built by src/lib/mapZones.ts

export async function readZones(): Promise<ZonesReply> {
  const j = await call("GET", "/api/ha/zones");
  return { zones: rows<ZoneRow>(j.zones), ...(typeof j.editError === "string" ? { editError: j.editError } : {}) };
}

export async function readPersons(): Promise<PersonsReply> {
  const j = await call("GET", "/api/ha/persons");
  return { persons: rows<PersonRow>(j.persons), trackers: rows<TrackerRow>(j.trackers), ...(typeof j.editError === "string" ? { editError: j.editError } : {}) };
}

/** Check a body with the shared rules, so a mistake is told in words before anything is sent. */
function checked<T>(r: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

const zoneOf = (j: Record<string, unknown>): ZoneRow => {
  if (!isRecord(j.zone)) throw new Error("Home Assistant sent something unexpected.");
  return j.zone as ZoneRow;
};
const personOf = (j: Record<string, unknown>): PersonRow => {
  if (!isRecord(j.person)) throw new Error("Home Assistant sent something unexpected.");
  return j.person as PersonRow;
};

export const createZone = async (body: unknown): Promise<ZoneRow> => zoneOf(await call("POST", "/api/ha/zones", checked(parseZoneInput(body, "create"))));
export const updateZone = async (body: unknown): Promise<ZoneRow> => zoneOf(await call("PUT", "/api/ha/zones", checked(parseZoneInput(body, "update"))));
export const deleteZone = async (zoneId: string): Promise<void> => {
  checked(parseDelete({ zoneId, confirm: true }, "zone"));
  await call("DELETE", "/api/ha/zones", { zoneId, confirm: true });
};
export const createPerson = async (body: unknown, known: ReadonlySet<string>): Promise<PersonRow> => personOf(await call("POST", "/api/ha/persons", checked(parsePersonInput(body, "create", known))));
export const updatePerson = async (body: unknown, known: ReadonlySet<string>): Promise<PersonRow> => personOf(await call("PUT", "/api/ha/persons", checked(parsePersonInput(body, "update", known))));
export const deletePerson = async (personId: string): Promise<void> => {
  checked(parseDelete({ personId, confirm: true }, "person"));
  await call("DELETE", "/api/ha/persons", { personId, confirm: true });
};

export type LayerInfo = { ok: boolean; credit: string; maxZoom: number; message: string };
const DEFAULT_SATELLITE_CREDIT = "Imagery: Esri, Maxar, Earthstar Geographics";
const SATELLITE_FALLBACK_ZOOM = 17;

/** Is this picture layer usable, how deep does it go and whose credit goes on the screen? Asks for the one-tile world picture, which the server keeps on disk. */
export async function probeLayer(layer: TileLayer, openStreetMapCredit: string, streetsMaxZoom: number): Promise<LayerInfo> {
  const fallback: LayerInfo = layer === "streets" ? { ok: false, credit: openStreetMapCredit, maxZoom: streetsMaxZoom, message: "" } : { ok: false, credit: DEFAULT_SATELLITE_CREDIT, maxZoom: SATELLITE_FALLBACK_ZOOM, message: "" };
  try {
    const res = await fetch(`/api/site/tile/0/0/0?layer=${layer}`);
    if (res.ok) {
      const zoom = Number(res.headers.get("x-tile-max-zoom"));
      // the streets credit has a © that an HTTP header would garble, so only the satellite credit is read from the header
      return { ok: true, credit: layer === "streets" ? fallback.credit : res.headers.get("x-tile-credit") || fallback.credit, maxZoom: Number.isInteger(zoom) && zoom > 0 ? zoom : fallback.maxZoom, message: "" };
    }
    const json: unknown = await res.json().catch(() => null);
    return { ...fallback, message: isRecord(json) && typeof json.error === "string" ? json.error : "The map pictures could not be loaded." };
  } catch {
    return { ...fallback, message: UNREACHABLE };
  }
}
