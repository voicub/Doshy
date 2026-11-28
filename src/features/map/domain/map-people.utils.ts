// What the Map says about each person, from the live states (no extra polling: the dashboard already refreshes them every few seconds).
// Pure.
import type { HAState } from '@/features/devices/domain/ha-state.model';
import { timeAgo } from '@/features/offline/domain/offline-status.utils';

export type MapPerson = {
  entityId: string;
  name: string;
  /** Home Assistant's own word: "home", "not_home", or the name of the zone they are in. */
  state: string;
  /** Null when no tracker gives a position: such a person is listed but not drawn. */
  at: { latitude: number; longitude: number } | null;
  /** How far off the position may be, in metres. */
  accuracy: number | null;
  /** The tracker the position comes from, when Home Assistant says. */
  source: string | null;
  changedMs: number | null;
};

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Every `person.*` in the states, by name. */
export function mapPeople(states: Record<string, HAState>): MapPerson[] {
  const out: MapPerson[] = [];
  for (const st of Object.values(states)) {
    if (!st.entity_id.startsWith('person.')) continue;
    const a = st.attributes;
    const at =
      finite(a.latitude) &&
      finite(a.longitude) &&
      Math.abs(a.latitude) <= 90 &&
      Math.abs(a.longitude) <= 180
        ? { latitude: a.latitude, longitude: a.longitude }
        : null;
    const changed = st.last_changed ? Date.parse(st.last_changed) : NaN;
    out.push({
      entityId: st.entity_id,
      name: a.friendly_name?.trim() || st.entity_id.slice('person.'.length).replace(/_/g, ' '),
      state: st.state,
      at,
      accuracy: at && finite(a.gps_accuracy) && a.gps_accuracy > 0 ? a.gps_accuracy : null,
      source: a.source ?? null,
      changedMs: Number.isFinite(changed) ? changed : null,
    });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name));
}

/** "Home", "Away", or the zone's name ("Work"); "Unknown" while Home Assistant does not know. */
export function whereWord(state: string): string {
  if (state === 'home') return 'Home';
  if (state === 'not_home') return 'Away';
  if (state === 'unknown' || state === 'unavailable') return 'Unknown';
  return state;
}

/** "Changed 12 min ago": when Home Assistant last saw their home / away / zone change (the states list carries no fresher "last seen"), or "" when unknown. */
export function changedText(p: Pick<MapPerson, 'changedMs'>, now: number): string {
  return p.changedMs === null ? '' : `Changed ${timeAgo(p.changedMs, now)}`;
}
