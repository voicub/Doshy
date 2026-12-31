// The Map's state and its reads and writes. A write is shown at once and rolled back with a sentence when Home Assistant says no; afterwards the states are refreshed.
// Every write goes through the IMapRepository, which starts with assertLive and sends only what src/features/map/domain/map-zones.utils.ts allows.
import { create } from 'zustand';
import { getInjection } from '@/core/di/container';
import '@/features/map/domain/map.module';
import { clientMessage } from '@/features/map/domain/map.errors';
import { draftAt, fieldsOf, zoneChanges } from '@/features/map/domain/map-zone-edit.utils';
import type { IMapRepository, LayerInfo } from '@/features/map/domain/map.repository.interface';
import { MAP_TYPES } from '@/features/map/domain/map.types';
import type {
  PersonRow,
  TrackerRow,
  ZoneFields,
  ZoneRow,
} from '@/features/map/domain/map-zones.utils';
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import {
  OSM_CREDIT,
  STREETS_MAX_ZOOM,
  type TileLayer,
} from '@/features/site/domain/site-tiles.utils';
import { useStore } from '@/features/plans/application/plans.store';

export type MapSel = { kind: 'zone' | 'person'; id: string };
/** The zone being edited: a copy of the form's fields, shown on the map while they change. Ids null = a new zone, not saved yet. */
export type ZoneWork = { entityId: string | null; zoneId: string | null; fields: ZoneFields };
export type Notice = { text: string; bad: boolean };
/** Ask the view to go somewhere (a list row was chosen). `n` makes a repeated request count. */
export type FlyTo = { latitude: number; longitude: number; radius: number; n: number };

type MapActions = {
  /** Read both lists (the Map screen opened, or the home changed). */
  init: () => Promise<void>;
  /** Forget the screen's selection and edits. */
  destroy: () => void;
  /** Read both lists. `quiet`: after a write, keep what is on screen while it loads. */
  load: (quiet?: boolean) => Promise<void>;
  setLayer: (layer: TileLayer) => void;
  notify: (text: string, bad?: boolean) => void;
  /** Choose a zone or person (or nothing). Refused with a word while the editor holds unsaved changes. */
  select: (sel: MapSel | null, fly?: Omit<FlyTo, 'n'>) => void;
  startAddZone: () => void;
  cancelAddZone: () => void;
  /** The map was tapped while adding: the new zone appears there, waiting for a name. */
  placeZone: (latitude: number, longitude: number) => void;
  /** Change the form's fields (a drag, the slider, typing). The first change of a saved zone starts the editor from `base`; the map shows the change at once, nothing is sent until Save. */
  patchZone: (change: Partial<ZoneFields>, base?: ZoneRow) => void;
  /** Cancel: a new zone disappears, an edited one goes back to what is saved. */
  cancelZone: () => void;
  saveZone: () => Promise<void>;
  removeZone: (zone: ZoneRow) => Promise<void>;
  savePerson: (
    person: PersonRow,
    change: { name?: string; deviceTrackers?: string[] },
  ) => Promise<boolean>;
  addPerson: (name: string, deviceTrackers: string[]) => Promise<boolean>;
  removePerson: (person: PersonRow) => Promise<void>;
  /** What is known about a picture layer (deepest zoom, credit, whether it works), asked once; a failed answer is asked again next time. */
  probeLayer: (layer: TileLayer) => Promise<LayerInfo>;
};

type MapUi = {
  open: boolean;
  layer: TileLayer;
  zones: ZoneRow[];
  persons: PersonRow[];
  trackers: TrackerRow[];
  /** Why editing is off for this Home Assistant (e.g. the token is not an admin's), null when it is on. */
  editError: string | null;
  loading: boolean;
  /** The first read of zones and people has finished (well or badly): the view may fit what there is. */
  ready: boolean;
  loadError: string | null;
  sel: MapSel | null;
  /** "Add a zone" was tapped: the next tap on the map puts it there. */
  adding: boolean;
  work: ZoneWork | null;
  /** A save or delete is on its way to Home Assistant. */
  busy: boolean;
  notice: Notice | null;
  flyTo: FlyTo | null;
  show: () => void;
  close: () => void;
  actions: MapActions;
};

const NEW = 'new';
/** What the screen holds while it is open: gone when it closes. */
const SCREEN_RESET = {
  busy: false,
  loading: false,
  ready: false,
  sel: null,
  adding: false,
  work: null,
  notice: null,
} as const;

/** Does the editor hold changes that are not saved? A new zone always does. */
export function isDirty(work: ZoneWork | null, zones: readonly ZoneRow[]): boolean {
  if (!work) return false;
  const base = zones.find((z) => z.entityId === work.entityId);
  return !base || Object.keys(zoneChanges(base, work.fields)).length > 0;
}

/**
 * `repository` is resolved on first use, not when the store is created: the container loads MapModule, which binds MapNavigator, which uses this store, so
 * resolving at import time would run before the container exists when the container is the first module to load.
 */
const createStore = (repository: () => IMapRepository) =>
  create<MapUi>()((set, get) => {
    const known = () => new Set(get().trackers.map((t) => t.entityId));
    const layerInfo = new Map<TileLayer, Promise<LayerInfo>>();
    let generation = 0; // close and destroy move it on: a read that answers after them writes nothing

    /** The states and both lists are read again after a write, in the background. */
    const refreshAfterWrite = () => {
      void useStore.getState().refreshStates();
      void get().actions.load(true);
    };

    /** Run a write: show its result first (`apply`), put it back with a sentence when it fails (`rollback`), refresh afterwards. */
    async function write(
      what: string,
      verb: 'saved' | 'deleted',
      apply: () => void,
      send: () => Promise<void>,
      rollback: () => void,
    ): Promise<boolean> {
      const mine = generation;
      set({ busy: true, notice: null });
      apply();
      try {
        await send();
        if (mine !== generation) return true; // the screen closed meanwhile: it has no notice to show and the next open reads again
        set({ busy: false, notice: { text: `${what} ${verb}.`, bad: false } });
        refreshAfterWrite();
        return true;
      } catch (e) {
        rollback();
        if (mine !== generation) return false;
        set({
          busy: false,
          notice: {
            text: `${what} was not ${verb}: ${clientMessage(e)} It is back as it was.`,
            bad: true,
          },
        });
        return false;
      }
    }

    async function saveNewZone(work: ZoneWork): Promise<void> {
      const mine = generation;
      set({ busy: true, notice: null });
      try {
        const row = await repository().createZone(work.fields);
        if (mine !== generation) return;
        set({
          busy: false,
          work: null,
          zones: [...get().zones, row],
          sel: { kind: 'zone', id: row.entityId },
          notice: { text: `Zone ${row.name} added.`, bad: false },
        });
        refreshAfterWrite();
      } catch (e) {
        if (mine !== generation) return;
        set({
          busy: false,
          notice: { text: `The zone was not added: ${clientMessage(e)}`, bad: true },
        }); // the draft stays, so it can be fixed and tried again
      }
    }

    const load = async (quiet = false): Promise<void> => {
      const mine = generation;
      if (!quiet) set({ loading: true, loadError: null });
      try {
        const [z, p] = await Promise.all([repository().readZones(), repository().readPersons()]);
        if (mine !== generation) return;
        set({
          zones: z.zones,
          persons: p.persons,
          trackers: p.trackers,
          editError: z.editError ?? p.editError ?? null,
          loading: false,
          ready: true,
          loadError: null,
        });
      } catch (e) {
        if (mine !== generation) return;
        if (!quiet)
          set({
            loading: false,
            ready: true,
            loadError: clientMessage(e, 'The zones and people could not be loaded.'),
          });
      }
    };

    return {
      open: false,
      layer: 'streets',
      zones: [],
      persons: [],
      trackers: [],
      editError: null,
      loading: false,
      ready: false,
      loadError: null,
      sel: null,
      adding: false,
      work: null,
      busy: false,
      notice: null,
      flyTo: null,
      show: () => set({ open: !onGuestPage() }), // a guest link is read-only and never talks to Home Assistant
      close: () => {
        generation++;
        set({ open: false, ...SCREEN_RESET });
      },
      actions: {
        init: () => load(),
        destroy: () => {
          generation++;
          set(SCREEN_RESET);
        },
        load,
        setLayer: (layer) => set({ layer }),
        notify: (text, bad = false) => set({ notice: { text, bad } }),
        select: (sel, fly) => {
          const { work, zones, sel: now, busy } = get();
          if (busy) return;
          const flight = fly ? { flyTo: { ...fly, n: Date.now() } } : {};
          if (sel && now && sel.kind === now.kind && sel.id === now.id) return void set(flight); // the same one again keeps its edits
          if (isDirty(work, zones)) {
            get().actions.notify(
              `You have unsaved changes${work?.fields.name ? ` to ${work.fields.name}` : ' to the new zone'}. Save or cancel them first.`,
              true,
            );
            return;
          }
          set({ sel, work: null, adding: false, notice: null, ...flight });
        },

        // ---- zones -------------------------------------------------------------------------------------------------------------------

        startAddZone: () => set({ adding: true, sel: null, work: null, notice: null }),
        cancelAddZone: () => set({ adding: false }),
        placeZone: (latitude, longitude) =>
          set({
            adding: false,
            sel: { kind: 'zone', id: NEW },
            work: { entityId: null, zoneId: null, fields: draftAt(latitude, longitude) },
            notice: null,
          }),
        patchZone: (change, base) => {
          const { work } = get();
          const cur: ZoneWork | null =
            work ??
            (base
              ? { entityId: base.entityId, zoneId: base.zoneId, fields: fieldsOf(base) }
              : null);
          if (cur) set({ work: { ...cur, fields: { ...cur.fields, ...change } }, notice: null });
        },
        cancelZone: () => {
          const { work } = get();
          set({ work: null, notice: null, ...(work?.entityId === null ? { sel: null } : {}) });
        },
        saveZone: async () => {
          const { work, zones, busy } = get();
          if (!work || busy) return;
          if (work.zoneId === null) return void (await saveNewZone(work));
          const base = zones.find((z) => z.entityId === work.entityId);
          if (!base) return;
          const changes = zoneChanges(base, work.fields);
          if (!Object.keys(changes).length)
            return void set({ work: null, notice: { text: 'Nothing changed.', bad: false } });
          const name = changes.name ?? base.name;
          let saved: ZoneRow | undefined;
          await write(
            `Zone ${name}`,
            'saved',
            () =>
              set({ work: null, zones: zones.map((z) => (z === base ? { ...z, ...changes } : z)) }),
            async () =>
              void (saved = await repository().updateZone({ zoneId: work.zoneId, ...changes })),
            () => set({ zones }),
          );
          if (saved)
            set({ zones: get().zones.map((z) => (z.entityId === base.entityId ? saved! : z)) });
        },
        removeZone: async (z) => {
          if (!z.zoneId || get().busy) return;
          const before = get().zones;
          const zoneId = z.zoneId;
          await write(
            `Zone ${z.name}`,
            'deleted',
            () => set({ zones: before.filter((x) => x !== z), sel: null, work: null }),
            () => repository().deleteZone(zoneId),
            () => set({ zones: before }),
          );
        },

        // ---- persons -----------------------------------------------------------------------------------------------------------------

        savePerson: async (p, change) => {
          if (!p.personId || get().busy) return false;
          const before = get().persons;
          const personId = p.personId;
          let saved: PersonRow | undefined;
          const ok = await write(
            change.name ?? p.name,
            'saved',
            () => set({ persons: before.map((x) => (x === p ? { ...x, ...change } : x)) }),
            async () =>
              void (saved = await repository().updatePerson({ personId, ...change }, known())),
            () => set({ persons: before }),
          );
          if (saved)
            set({ persons: get().persons.map((x) => (x.personId === personId ? saved! : x)) });
          return ok;
        },
        addPerson: async (name, deviceTrackers) => {
          if (get().busy) return false;
          const mine = generation;
          set({ busy: true, notice: null });
          try {
            const row = await repository().createPerson({ name, deviceTrackers }, known());
            if (mine !== generation) return true;
            set({
              busy: false,
              persons: [...get().persons, row],
              sel: { kind: 'person', id: row.entityId },
              notice: { text: `${row.name} added.`, bad: false },
            });
            refreshAfterWrite();
            return true;
          } catch (e) {
            if (mine !== generation) return false;
            set({
              busy: false,
              notice: { text: `The person was not added: ${clientMessage(e)}`, bad: true },
            });
            return false;
          }
        },
        removePerson: async (p) => {
          if (!p.personId || get().busy) return;
          const before = get().persons;
          const personId = p.personId;
          await write(
            p.name,
            'deleted',
            () => set({ persons: before.filter((x) => x !== p), sel: null }),
            () => repository().deletePerson(personId),
            () => set({ persons: before }),
          );
        },
        probeLayer: (layer) => {
          let info = layerInfo.get(layer);
          if (!info) {
            info = repository().probeLayer(layer, OSM_CREDIT, STREETS_MAX_ZOOM);
            layerInfo.set(layer, info);
            void info.then((i) => i.ok || layerInfo.delete(layer));
          }
          return info;
        },
      },
    };
  });

export const useMapUi = createStore(() => getInjection<IMapRepository>(MAP_TYPES.MapRepository));
