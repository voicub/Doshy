// Pure helpers for the zone editor: what the form holds, what actually changed, and the plain sentence for a zone that cannot be edited.
//
import {
  DEFAULT_ZONE_RADIUS,
  RADIUS_MAX,
  RADIUS_MIN,
  type ZoneFields,
  type ZoneRow,
} from './map-zones.utils';

export const fieldsOf = (z: ZoneRow): ZoneFields => ({
  name: z.name,
  latitude: z.latitude,
  longitude: z.longitude,
  radius: z.radius,
  passive: z.passive,
  icon: z.icon,
});

/** A new zone where the map was tapped (about 11 cm is plenty of digits), 100 m wide and with no name yet. */
export const draftAt = (latitude: number, longitude: number): ZoneFields => ({
  name: '',
  latitude: Math.round(latitude * 1e6) / 1e6,
  longitude: Math.round(longitude * 1e6) / 1e6,
  radius: DEFAULT_ZONE_RADIUS,
  passive: false,
  icon: '',
});

export const clampRadius = (m: number): number =>
  Math.min(RADIUS_MAX, Math.max(RADIUS_MIN, Math.round(m)));

/** Only the fields that differ from the saved zone, the body of an update. An icon cannot be emptied once set (Home Assistant refuses that), so an emptied icon counts as unchanged. */
export function zoneChanges(base: ZoneFields, next: ZoneFields): Partial<ZoneFields> {
  const out: Partial<ZoneFields> = {};
  if (next.name.trim() !== base.name) out.name = next.name.trim();
  if (next.latitude !== base.latitude) out.latitude = next.latitude;
  if (next.longitude !== base.longitude) out.longitude = next.longitude;
  if (next.radius !== base.radius) out.radius = next.radius;
  if (next.passive !== base.passive) out.passive = next.passive;
  if (next.icon !== base.icon && next.icon !== '') out.icon = next.icon;
  return out;
}

/** Why a zone cannot be changed here, in words ("" when it can). `editError` is the server's reason when the whole list is locked (not an admin). */
export function readOnlyReason(z: ZoneRow, editError: string | null): string {
  if (z.editable) return '';
  if (z.entityId === 'zone.home')
    return 'The Home zone is set in Home Assistant, under Settings, System, General. Change it there.';
  if (editError) return editError;
  return "This zone is set in Home Assistant's configuration file, so it cannot be changed here. Change it there.";
}

// A radius runs from 1 m to 100 km: a slider over that needs a log scale (0 to 100 is five decades) or the first metres would take one pixel.
const DECADES = Math.log10(RADIUS_MAX / RADIUS_MIN);
export const radiusToSlider = (m: number): number =>
  Math.round((100 * Math.log10(clampRadius(m) / RADIUS_MIN)) / DECADES);
export const sliderToRadius = (v: number): number =>
  clampRadius(RADIUS_MIN * 10 ** ((v * DECADES) / 100));
