import { create } from "zustand";
import { onGuestPage } from "@/lib/guestMode";
import { zoneChanges } from "@/lib/mapZoneEdit";
import type { PersonRow, TrackerRow, ZoneFields, ZoneRow } from "@/lib/mapZones";
import type { TileLayer } from "@/lib/siteTiles";

export type MapSel = { kind: "zone" | "person"; id: string };
/** The zone being edited: a copy of the form's fields, shown on the map while they change. Ids null = a new zone, not saved yet. */
export type ZoneWork = { entityId: string | null; zoneId: string | null; fields: ZoneFields };
export type Notice = { text: string; bad: boolean };
/** Ask the view to go somewhere (a list row was chosen). `n` makes a repeated request count. */
export type FlyTo = { latitude: number; longitude: number; radius: number; n: number };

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
  setLayer: (layer: TileLayer) => void;
  notify: (text: string, bad?: boolean) => void;
};

export const useMapUi = create<MapUi>()((set) => ({
  open: false,
  layer: "streets",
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
  close: () => set({ open: false, ready: false, sel: null, adding: false, work: null, notice: null }),
  setLayer: (layer) => set({ layer }),
  notify: (text, bad = false) => set({ notice: { text, bad } }),
}));

const get = useMapUi.getState;

/** Does the editor hold changes that are not saved? A new zone always does. */
export function isDirty(work: ZoneWork | null, zones: readonly ZoneRow[]): boolean {
  if (!work) return false;
  const base = zones.find((z) => z.entityId === work.entityId);
  return !base || Object.keys(zoneChanges(base, work.fields)).length > 0;
}

/** Choose a zone or person (or nothing). Refused with a word while the editor holds unsaved changes. */
export function select(sel: MapSel | null, fly?: Omit<FlyTo, "n">): void {
  const { work, zones, sel: now, busy } = get();
  if (busy) return;
  const flight = fly ? { flyTo: { ...fly, n: Date.now() } } : {};
  if (sel && now && sel.kind === now.kind && sel.id === now.id) return void useMapUi.setState(flight); // the same one again keeps its edits
  if (isDirty(work, zones)) {
    get().notify(`You have unsaved changes${work?.fields.name ? ` to ${work.fields.name}` : " to the new zone"}. Save or cancel them first.`, true);
    return;
  }
  useMapUi.setState({ sel, work: null, adding: false, notice: null, ...flight });
}
