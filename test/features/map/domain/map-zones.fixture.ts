import type {
  HaState,
  PersonRow,
  TrackerRow,
  ZoneRow,
} from '@/features/map/domain/map-zones.utils';

export const makeZoneRow = (overrides: Partial<ZoneRow> = {}): ZoneRow => ({
  entityId: 'zone.gym',
  zoneId: 'gym',
  name: 'Gym',
  latitude: 3,
  longitude: 4,
  radius: 50,
  passive: false,
  icon: '',
  editable: true,
  ...overrides,
});

/** The Home zone: set in Home Assistant itself, so never editable here. */
export const makeHomeZoneRow = (overrides: Partial<ZoneRow> = {}): ZoneRow =>
  makeZoneRow({
    entityId: 'zone.home',
    zoneId: null,
    name: 'Home',
    latitude: 1,
    longitude: 2,
    radius: 100,
    editable: false,
    ...overrides,
  });

export const makePersonRow = (overrides: Partial<PersonRow> = {}): PersonRow => ({
  entityId: 'person.ann',
  personId: 'ann',
  name: 'Ann',
  deviceTrackers: [],
  editable: true,
  ...overrides,
});

export const makeTrackerRow = (overrides: Partial<TrackerRow> = {}): TrackerRow => ({
  entityId: 'device_tracker.phone',
  name: 'Phone',
  ...overrides,
});

/** One entity of Home Assistant's `GET /api/states`. */
export const makeHaState = (
  entity_id: string,
  attributes: object = {},
  state = 'x',
): HaState & { entity_id: string } => ({ entity_id, state, attributes });
