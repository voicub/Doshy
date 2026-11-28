// Home Assistant persons for the Map: list (states + storage), create, update, delete. Only the four person/* commands leave, and never `user_id` or `picture`.
import { isRecord } from "@/core/utils/guards.utils";
import { buildPersonRows, buildTrackers, parseDelete, parsePersonInput, personCreateCommand, personDeleteCommand, personListCommand, personUpdateCommand, type PersonRow, type PersonsReply } from "@/lib/mapZones";
import { MapError, gated, plainError, readStorage, type MapDeps } from "./haMapShared";

const NOT_EDITABLE = "That person cannot be edited here: people from configuration.yaml are changed in Home Assistant (Settings, People).";
/** `person/list` answers `{ storage, config }`; only `storage` can be changed. */
const pickStorage = (r: unknown) => (isRecord(r) && Array.isArray(r.storage) ? r.storage : []);

/** Every person, the device trackers one can be given, and (without an admin token) why nothing is editable. */
export async function listPersons(deps: MapDeps): Promise<PersonsReply> {
  const run = gated(deps.run);
  const [states, { storage, editError }] = await Promise.all([deps.states(), readStorage({ ...deps, run }, personListCommand(), pickStorage, NOT_EDITABLE)]);
  return { persons: buildPersonRows(states, storage), trackers: buildTrackers(states), ...(editError ? { editError } : {}) };
}

async function rowFor(deps: MapDeps, personId: string): Promise<PersonRow> {
  const found = (await listPersons(deps)).persons.find((p) => p.personId === personId);
  if (found) return found;
  throw new MapError(502, "Home Assistant saved the person but did not list them afterwards.");
}

async function write(deps: MapDeps, command: Record<string, unknown>): Promise<unknown> {
  try {
    return await gated(deps.run)(command);
  } catch (e) {
    throw plainError(e, NOT_EDITABLE);
  }
}

/** The device_tracker entities that exist right now: a person can only be given those. */
async function knownTrackers(deps: MapDeps): Promise<Set<string>> {
  return new Set(buildTrackers(await deps.states()).map((t) => t.entityId));
}

export async function createPerson(deps: MapDeps, body: unknown): Promise<{ person: PersonRow }> {
  const v = parsePersonInput(body, "create", await knownTrackers(deps));
  if (!v.ok) throw new MapError(400, v.error);
  const made = await write(deps, personCreateCommand(v.value));
  return { person: await rowFor(deps, isRecord(made) && typeof made.id === "string" ? made.id : "") };
}

export async function updatePerson(deps: MapDeps, body: unknown): Promise<{ person: PersonRow }> {
  const v = parsePersonInput(body, "update", await knownTrackers(deps));
  if (!v.ok) throw new MapError(400, v.error);
  await write(deps, personUpdateCommand(v.value));
  return { person: await rowFor(deps, v.value.personId) };
}

export async function deletePerson(deps: MapDeps, body: unknown): Promise<{ ok: true }> {
  const v = parseDelete(body, "person");
  if (!v.ok) throw new MapError(400, v.error);
  await write(deps, personDeleteCommand(v.value));
  return { ok: true };
}
