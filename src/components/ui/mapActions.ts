// The Map's reads and writes. A write is shown at once and rolled back with a sentence when Home Assistant says no; afterwards the states are refreshed.
// Every write goes through src/lib/mapClient.ts, which starts with assertLive and sends only what src/lib/mapZones.ts allows.
import { errorMessage } from "@/core/utils/guards.utils";
import { createPerson, createZone, deletePerson, deleteZone, readPersons, readZones, updatePerson, updateZone } from "@/lib/mapClient";
import { draftAt, fieldsOf, zoneChanges } from "@/lib/mapZoneEdit";
import type { PersonRow, ZoneFields, ZoneRow } from "@/lib/mapZones";
import { useStore } from "@/lib/store";
import { useMapUi, type ZoneWork } from "./mapUi";

const get = useMapUi.getState;
const set = useMapUi.setState;
const NEW = "new";

/** Read both lists. `quiet`: after a write, keep what is on screen while it loads. */
export async function loadMap(quiet = false): Promise<void> {
  if (!quiet) set({ loading: true, loadError: null });
  try {
    const [z, p] = await Promise.all([readZones(), readPersons()]);
    set({ zones: z.zones, persons: p.persons, trackers: p.trackers, editError: z.editError ?? p.editError ?? null, loading: false, ready: true, loadError: null });
  } catch (e) {
    if (!quiet) set({ loading: false, ready: true, loadError: errorMessage(e) });
  }
}

/** Run a write: show its result first (`apply`), put it back with a sentence when it fails (`rollback`), refresh afterwards. */
async function write(what: string, verb: "saved" | "deleted", apply: () => void, send: () => Promise<void>, rollback: () => void): Promise<boolean> {
  set({ busy: true, notice: null });
  apply();
  try {
    await send();
    set({ busy: false, notice: { text: `${what} ${verb}.`, bad: false } });
    void useStore.getState().refreshStates();
    void loadMap(true);
    return true;
  } catch (e) {
    rollback();
    set({ busy: false, notice: { text: `${what} was not ${verb}: ${errorMessage(e)} It is back as it was.`, bad: true } });
    return false;
  }
}

// ---- zones -------------------------------------------------------------------------------------------------------------------------------

export const startAddZone = () => set({ adding: true, sel: null, work: null, notice: null });
export const cancelAddZone = () => set({ adding: false });

/** The map was tapped while adding: the new zone appears there, waiting for a name. */
export const placeZone = (latitude: number, longitude: number) => set({ adding: false, sel: { kind: "zone", id: NEW }, work: { entityId: null, zoneId: null, fields: draftAt(latitude, longitude) }, notice: null });

/** Change the form's fields (a drag, the slider, typing). The first change of a saved zone starts the editor from `base`; the map shows the change at once, nothing is sent until Save. */
export function patchZone(change: Partial<ZoneFields>, base?: ZoneRow): void {
  const { work } = get();
  const cur: ZoneWork | null = work ?? (base ? { entityId: base.entityId, zoneId: base.zoneId, fields: fieldsOf(base) } : null);
  if (cur) set({ work: { ...cur, fields: { ...cur.fields, ...change } }, notice: null });
}

/** Cancel: a new zone disappears, an edited one goes back to what is saved. */
export function cancelZone(): void {
  const { work } = get();
  set({ work: null, notice: null, ...(work?.entityId === null ? { sel: null } : {}) });
}

export async function saveZone(): Promise<void> {
  const { work, zones, busy } = get();
  if (!work || busy) return;
  if (work.zoneId === null) return void (await saveNewZone(work));
  const base = zones.find((z) => z.entityId === work.entityId);
  if (!base) return;
  const changes = zoneChanges(base, work.fields);
  if (!Object.keys(changes).length) return void set({ work: null, notice: { text: "Nothing changed.", bad: false } });
  const before = zones;
  const name = changes.name ?? base.name;
  let saved: ZoneRow | undefined;
  await write(
    `Zone ${name}`,
    "saved",
    () => set({ work: null, zones: zones.map((z) => (z === base ? { ...z, ...changes } : z)) }),
    async () => void (saved = await updateZone({ zoneId: work.zoneId, ...changes })),
    () => set({ zones: before }),
  );
  if (saved) set({ zones: get().zones.map((z) => (z.entityId === base.entityId ? saved! : z)) });
}

async function saveNewZone(work: ZoneWork): Promise<void> {
  set({ busy: true, notice: null });
  try {
    const row = await createZone(work.fields);
    set({ busy: false, work: null, zones: [...get().zones, row], sel: { kind: "zone", id: row.entityId }, notice: { text: `Zone ${row.name} added.`, bad: false } });
    void useStore.getState().refreshStates();
    void loadMap(true);
  } catch (e) {
    set({ busy: false, notice: { text: `The zone was not added: ${errorMessage(e)}`, bad: true } }); // the draft stays, so it can be fixed and tried again
  }
}

export async function removeZone(z: ZoneRow): Promise<void> {
  if (!z.zoneId || get().busy) return;
  const before = get().zones;
  const zoneId = z.zoneId;
  await write(
    `Zone ${z.name}`,
    "deleted",
    () => set({ zones: before.filter((x) => x !== z), sel: null, work: null }),
    () => deleteZone(zoneId),
    () => set({ zones: before }),
  );
}

// ---- persons -----------------------------------------------------------------------------------------------------------------------------

const known = () => new Set(get().trackers.map((t) => t.entityId));

export async function savePerson(p: PersonRow, change: { name?: string; deviceTrackers?: string[] }): Promise<boolean> {
  if (!p.personId || get().busy) return false;
  const before = get().persons;
  const personId = p.personId;
  let saved: PersonRow | undefined;
  const ok = await write(
    change.name ?? p.name,
    "saved",
    () => set({ persons: before.map((x) => (x === p ? { ...x, ...change } : x)) }),
    async () => void (saved = await updatePerson({ personId, ...change }, known())),
    () => set({ persons: before }),
  );
  if (saved) set({ persons: get().persons.map((x) => (x.personId === personId ? saved! : x)) });
  return ok;
}

export async function addPerson(name: string, deviceTrackers: string[]): Promise<boolean> {
  if (get().busy) return false;
  set({ busy: true, notice: null });
  try {
    const row = await createPerson({ name, deviceTrackers }, known());
    set({ busy: false, persons: [...get().persons, row], sel: { kind: "person", id: row.entityId }, notice: { text: `${row.name} added.`, bad: false } });
    void useStore.getState().refreshStates();
    void loadMap(true);
    return true;
  } catch (e) {
    set({ busy: false, notice: { text: `The person was not added: ${errorMessage(e)}`, bad: true } });
    return false;
  }
}

export async function removePerson(p: PersonRow): Promise<void> {
  if (!p.personId || get().busy) return;
  const before = get().persons;
  const personId = p.personId;
  await write(
    p.name,
    "deleted",
    () => set({ persons: before.filter((x) => x !== p), sel: null }),
    () => deletePerson(personId),
    () => set({ persons: before }),
  );
}
