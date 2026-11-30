import { isRecord } from '@/core/utils/guards.utils';
import { clamp } from '@/features/lovelace/domain/lovelace-format.utils';

// The floor plan of doshy-floorplan as data: validating the `plan:` object the person pastes into the config (with plain messages), polygon geometry (path, centroid, bounds),
// fitting the plan into the card, pan and zoom limits and the temperature tint. Pure.

export type PlanPoint = { x: number; y: number };
export type PlanRoom = {
  id: string;
  name: string;
  points: PlanPoint[];
  /** a temperature sensor tints the room */ temperature?: string;
  /** an entity that is on (or home) when the room is occupied */ occupancy?: string;
  color?: string;
};
export type PlanDevice = {
  entity: string;
  x: number;
  y: number;
  name?: string;
  icon?: string;
  color?: string;
};
export type Plan = {
  width: number;
  height: number;
  background?: string;
  rooms: PlanRoom[];
  devices: PlanDevice[];
};

const ENTITY = /^[a-z0-9_]+\.[a-z0-9_]+$/;
const MAX_ROOMS = 80;
const LABEL_GRID = 24;
const MAX_DEVICES = 400;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Only web addresses, in-page paths and inline images may be a plan background. */
export const isImageUrl = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^(https?:\/\/[^\s"'<>]+|\/[^\s"'<>]*|data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+)$/i.test(
    v.trim(),
  ) &&
  !v.trim().startsWith('//');

function parseRoom(raw: unknown, i: number, errors: string[]): PlanRoom | null {
  const at = `plan.rooms row ${i + 1}`;
  if (!isRecord(raw)) {
    errors.push(`${at} must be an object with a name and a rect or points.`);
    return null;
  }
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Room ${i + 1}`;
  let points: PlanPoint[] = [];
  if (Array.isArray(raw.rect)) {
    const [x, y, w, h] = raw.rect;
    if (![x, y, w, h].every(finite) || w <= 0 || h <= 0) {
      errors.push(
        `${at} (${name}): rect must be [x, y, width, height] with positive width and height.`,
      );
      return null;
    }
    points = [
      { x, y },
      { x: x + w, y },
      { x: x + w, y: y + h },
      { x, y: y + h },
    ];
  } else if (Array.isArray(raw.points)) {
    const pts = raw.points.map((p: unknown) =>
      Array.isArray(p) && finite(p[0]) && finite(p[1]) ? { x: p[0], y: p[1] } : null,
    );
    if (pts.length < 3 || pts.some((p) => !p)) {
      errors.push(
        `${at} (${name}): points must be a list of at least 3 pairs like [[0, 0], [100, 0], [100, 80]].`,
      );
      return null;
    }
    points = pts as PlanPoint[];
  } else {
    errors.push(`${at} (${name}) needs rect: [x, y, width, height] or points: [[x, y], ...].`);
    return null;
  }
  for (const key of ['temperature', 'occupancy'] as const)
    if (raw[key] !== undefined && !(typeof raw[key] === 'string' && ENTITY.test(raw[key])))
      errors.push(
        `${at} (${name}): ${key} must be an entity id such as sensor.kitchen_temperature.`,
      );
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `room-${i}`,
    name,
    points,
    ...(typeof raw.temperature === 'string' ? { temperature: raw.temperature } : {}),
    ...(typeof raw.occupancy === 'string' ? { occupancy: raw.occupancy } : {}),
    ...(typeof raw.color === 'string' ? { color: raw.color } : {}),
  };
}

function parseDevice(
  raw: unknown,
  i: number,
  plan: { width: number; height: number },
  errors: string[],
): PlanDevice | null {
  const at = `plan.devices row ${i + 1}`;
  if (!isRecord(raw) || typeof raw.entity !== 'string' || !ENTITY.test(raw.entity)) {
    errors.push(`${at} needs an entity id, for example entity: light.kitchen.`);
    return null;
  }
  if (!finite(raw.x) || !finite(raw.y)) {
    errors.push(`${at} (${raw.entity}) needs numbers x and y.`);
    return null;
  }
  if (raw.x < 0 || raw.y < 0 || raw.x > plan.width || raw.y > plan.height)
    errors.push(
      `${at} (${raw.entity}) is outside the plan: x must be 0 to ${plan.width} and y 0 to ${plan.height}.`,
    );
  return {
    entity: raw.entity,
    x: raw.x,
    y: raw.y,
    ...(typeof raw.name === 'string' ? { name: raw.name } : {}),
    ...(typeof raw.icon === 'string' ? { icon: raw.icon } : {}),
    ...(typeof raw.color === 'string' ? { color: raw.color } : {}),
  };
}

/** Reads and checks a plan object: `{ plan }` when it is usable, and in any case the plain sentences about what to fix (empty when fine). */
export function parsePlan(raw: unknown): { plan: Plan | null; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(raw))
    return {
      plan: null,
      errors: [
        '"plan" is required: an object with width, height, rooms and devices (see the doc page).',
      ],
    };
  if (!finite(raw.width) || !finite(raw.height) || raw.width <= 0 || raw.height <= 0)
    return {
      plan: null,
      errors: [
        'plan.width and plan.height must be positive numbers (any unit, for example 1000 and 600).',
      ],
    };
  const rooms = raw.rooms === undefined ? [] : raw.rooms;
  const devices = raw.devices === undefined ? [] : raw.devices;
  if (!Array.isArray(rooms)) errors.push('plan.rooms must be a list.');
  if (!Array.isArray(devices)) errors.push('plan.devices must be a list.');
  if (raw.background !== undefined && !isImageUrl(raw.background))
    errors.push('plan.background must be an image address starting with http://, https:// or /.');
  if (errors.length) return { plan: null, errors };
  if ((rooms as unknown[]).length > MAX_ROOMS)
    errors.push(`plan.rooms has more than ${MAX_ROOMS} rooms.`);
  if ((devices as unknown[]).length > MAX_DEVICES)
    errors.push(`plan.devices has more than ${MAX_DEVICES} devices.`);
  const size = { width: raw.width, height: raw.height };
  const room = (rooms as unknown[])
    .slice(0, MAX_ROOMS)
    .map((r, i) => parseRoom(r, i, errors))
    .filter((r): r is PlanRoom => !!r);
  const device = (devices as unknown[])
    .slice(0, MAX_DEVICES)
    .map((d, i) => parseDevice(d, i, size, errors))
    .filter((d): d is PlanDevice => !!d);
  return {
    plan: {
      ...size,
      ...(typeof raw.background === 'string' ? { background: raw.background.trim() } : {}),
      rooms: room,
      devices: device,
    },
    errors,
  };
}

// ---- geometry ------------------------------------------------------------------------------------------------------------------------

/** The SVG path of a polygon in plan units. */
export const polygonPath = (pts: readonly PlanPoint[]): string =>
  pts.length ? `M${pts.map((p) => `${+p.x.toFixed(2)} ${+p.y.toFixed(2)}`).join('L')}Z` : '';

export function polygonBounds(pts: readonly PlanPoint[]): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 };
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** The centre of mass of a polygon (the area weighted one, so an L shape puts its label in the body); a degenerate polygon gives the average of its points. */
export function polygonCentroid(pts: readonly PlanPoint[]): PlanPoint {
  if (!pts.length) return { x: 0, y: 0 };
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const cross = p.x * q.y - q.x * p.y;
    a += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  if (Math.abs(a) < 1e-9)
    return {
      x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
      y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
    };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

/** Where to write a room's name: the centroid, or when that falls outside the room (an L shape) the point inside nearest to it. */
export function labelPoint(pts: readonly PlanPoint[]): PlanPoint {
  const c = polygonCentroid(pts);
  if (pointInPolygon(c, pts)) return c;
  const b = polygonBounds(pts);
  let best = c;
  let bestD = Infinity;
  for (let i = 0; i <= LABEL_GRID; i++)
    for (let j = 0; j <= LABEL_GRID; j++) {
      const p = { x: b.x + (b.w * i) / LABEL_GRID, y: b.y + (b.h * j) / LABEL_GRID };
      const d = (p.x - c.x) ** 2 + (p.y - c.y) ** 2;
      if (d < bestD && pointInPolygon(p, pts)) [best, bestD] = [p, d];
    }
  return best;
}

/** Is the point inside the polygon? (Even-odd rule.) */
export function pointInPolygon(p: PlanPoint, pts: readonly PlanPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

export type World = { w: number; h: number; scale: number };
/** The plan fitted inside a box with `pad` px around, centred; `w` and `h` are the px size of the plan, `scale` px per plan unit. */
export function fitWorld(planW: number, planH: number, boxW: number, boxH: number, pad = 0): World {
  const s = Math.max(0, Math.min((boxW - 2 * pad) / planW, (boxH - 2 * pad) / planH));
  return { w: planW * s, h: planH * s, scale: s };
}

export type ViewTransform = { k: number; x: number; y: number };
export const IDENTITY: ViewTransform = { k: 1, x: 0, y: 0 };
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 8;

/** Keeps the zoomed plan from being dragged out of the box: smaller than the box it stays centred, larger it covers the box. */
export function clampView(
  v: ViewTransform,
  world: World,
  boxW: number,
  boxH: number,
): ViewTransform {
  const k = clamp(v.k, MIN_ZOOM, MAX_ZOOM);
  const sw = world.w * k;
  const sh = world.h * k;
  const ox = (boxW - world.w) / 2;
  const oy = (boxH - world.h) / 2;
  const cx = sw <= boxW ? (boxW - sw) / 2 - ox : clamp(v.x, boxW - sw - ox, -ox);
  const cy = sh <= boxH ? (boxH - sh) / 2 - oy : clamp(v.y, boxH - sh - oy, -oy);
  return { k, x: cx + 0, y: cy + 0 };
}

/** Zoom by `factor` keeping the box point (px, py) where it is (a wheel, a pinch centre). `world` is positioned at the box centre. */
export function zoomAt(
  v: ViewTransform,
  factor: number,
  px: number,
  py: number,
  world: World,
  boxW: number,
  boxH: number,
): ViewTransform {
  const k = clamp(v.k * factor, MIN_ZOOM, MAX_ZOOM);
  const ox = (boxW - world.w) / 2;
  const oy = (boxH - world.h) / 2;
  const f = k / v.k;
  return clampView(
    { k, x: px - ox - (px - ox - v.x) * f, y: py - oy - (py - oy - v.y) * f },
    world,
    boxW,
    boxH,
  );
}

/** Blue (cold) through green to red (hot): the tint of a room at a temperature between `lo` and `hi`. */
export function tempColor(t: number, lo: number, hi: number): string {
  const f = hi > lo ? clamp((t - lo) / (hi - lo), 0, 1) : 0.5;
  return `hsl(${Math.round(220 - f * 220)} 78% 52%)`;
}
