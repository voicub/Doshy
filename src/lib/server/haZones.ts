// Home Assistant zones for the Map: list (states + storage), create, update, delete. Only the four zone/* commands leave; every field was validated by src/lib/mapZones.ts.
import { isRecord } from "@/core/utils/guards.utils";
import { buildZoneRows, parseDelete, parseZoneInput, zoneCreateCommand, zoneDeleteCommand, zoneListCommand, zoneUpdateCommand, type ZoneRow, type ZonesReply } from "@/lib/mapZones";
import { MapError, gated, plainError, readStorage, type MapDeps } from "./haMapShared";

const NOT_EDITABLE = "That zone cannot be edited here: zone.home and zones from configuration.yaml are changed in Home Assistant (Settings, Areas & zones, Zones).";
const pickList = (r: unknown) => (Array.isArray(r) ? r : []);

/** Every zone on the map. Rows come from the live states; with an admin token the UI-created ones are marked editable, without one `editError` says why. */
export async function listZones(deps: MapDeps): Promise<ZonesReply> {
  const run = gated(deps.run);
  const [states, { storage, editError }] = await Promise.all([deps.states(), readStorage({ ...deps, run }, zoneListCommand(), pickList, NOT_EDITABLE)]);
  return { zones: buildZoneRows(states, storage), ...(editError ? { editError } : {}) };
}

async function rowFor(deps: MapDeps, zoneId: string): Promise<ZoneRow> {
  const found = (await listZones(deps)).zones.find((z) => z.zoneId === zoneId);
  if (found) return found;
  throw new MapError(502, "Home Assistant saved the zone but did not list it afterwards.");
}

/** Runs one write; HA's own failure text never reaches the caller. */
async function write(deps: MapDeps, command: Record<string, unknown>): Promise<unknown> {
  try {
    return await gated(deps.run)(command);
  } catch (e) {
    throw plainError(e, NOT_EDITABLE);
  }
}

export async function createZone(deps: MapDeps, body: unknown): Promise<{ zone: ZoneRow }> {
  const v = parseZoneInput(body, "create");
  if (!v.ok) throw new MapError(400, v.error);
  const made = await write(deps, zoneCreateCommand(v.value));
  return { zone: await rowFor(deps, isRecord(made) && typeof made.id === "string" ? made.id : "") };
}

export async function updateZone(deps: MapDeps, body: unknown): Promise<{ zone: ZoneRow }> {
  const v = parseZoneInput(body, "update");
  if (!v.ok) throw new MapError(400, v.error);
  await write(deps, zoneUpdateCommand(v.value));
  return { zone: await rowFor(deps, v.value.zoneId) };
}

export async function deleteZone(deps: MapDeps, body: unknown): Promise<{ ok: true }> {
  const v = parseDelete(body, "zone");
  if (!v.ok) throw new MapError(400, v.error);
  await write(deps, zoneDeleteCommand(v.value));
  return { ok: true };
}
