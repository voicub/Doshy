export type MarkerKind = 'ring' | 'sensor' | 'run' | 'badge' | 'camera' | 'link' | 'flow' | 'chip';
/** Higher stays put and is drawn on top. Alerts add ALERT_BOOST. */
export const PRIORITY: Record<MarkerKind, number> = {
  ring: 60,
  camera: 50,
  chip: 45,
  run: 40,
  flow: 35,
  sensor: 30,
  badge: 30,
  link: 20,
};
export const ALERT_BOOST = 100;
export const OPEN_PRIORITY = 80;
export const FAN_Z = 300;
/** Labels that sit right on their device (no stem above it). */
export const CENTERED: readonly MarkerKind[] = ['ring', 'link', 'flow'];
export const STEM = 12; // px between a label's bottom edge and its device (the CSS stem draws it)
export const DOT_PX = 18;
export const TOUCH_PX = 44;
export const ZOOM_IN = 75; // px per metre: from here a calm sensor shows its full badge
export const ZOOM_OUT = 64;
export const CULL_MARGIN = 40;
export const SMOOTH = 16; // 1/s: how quickly a label slides to a new spot
export const LEADER_SLACK = 1;
