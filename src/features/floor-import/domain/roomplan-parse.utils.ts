// Reads Apple RoomPlan JSON (a `CapturedRoom` from `JSONEncoder().encode(capturedRoom)`, a `CapturedStructure` `{ "rooms": [...] }`, or an array of rooms) into measured
// walls, doors, windows, furniture and room outlines. This is the only scanning format implemented here.
// The field names follow Apple's documented CapturedRoom API (walls, doors, windows, openings, floors, objects, sections, story; per element category, dimensions,
// transform, curve, polygonCorners). The exact JSON of a real device export could NOT be verified here, so the reader is tolerant: categories as `"wall"` or
// `{"wall":{}}`, transforms as 16 numbers or 4 columns (or `{columns}`), dimensions as `[x,y,z]` or `{x,y,z}`. A curved wall's `center` is assumed to be in the wall's own frame.
// World axes are ARKit's (metres, Y up); the plan is the top view: plan x = world x, plan y = world z.
import { isRecord } from '@/core/utils/guards.utils';
import type { Pt } from '@/features/plans/domain/plan.model';
import { MAX_FLOOR_FILE_BYTES, MAX_WALLS, failParse } from './floor-import.model';
import type { MObject, MOpening, MRoom, MWall, ParseResult } from './floor-import.model';
import { arcPoints } from './import-geom.utils';

/** RoomPlan object category to catalog kind id. Categories not listed here (dishwasher, unknown ...) are skipped with a note. */
export const ROOMPLAN_KINDS: Record<string, string> = {
  bed: 'bed_frame',
  sofa: 'ektorp',
  table: 'dining_table',
  chair: 'dining_chair',
  toilet: 'toilet',
  bathtub: 'bathtub',
  sink: 'basin',
  refrigerator: 'fridge',
  stove: 'stove',
  oven: 'stove',
  washerDryer: 'washer',
  storage: 'tall_cabinet',
  television: 'besta_tv',
  fireplace: 'ap_fireplace_electric',
  stairs: 'stairs_straight_open',
};

const SECTION_NAMES: Record<string, string> = {
  livingRoom: 'Living room',
  bedroom: 'Bedroom',
  bathroom: 'Bathroom',
  kitchen: 'Kitchen',
  diningRoom: 'Dining room',
};

const MAX_ROOMS = 50;
const MAX_ITEMS = 5000;
const DOOR_SILL_SNAP_M = 0.05;
const MAX_SKIPPED_LISTED = 5;
const RAD_TO_DEG = 180 / Math.PI;

/** Column-major 4x4: element (column c, row r) is at [c * 4 + r]. */
type Mat = number[];
type Vec3 = [number, number, number];
type Item = { cat: string; dim: Vec3; m: Mat; story: number; raw: Record<string, unknown> };

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function numbers(v: unknown, n: number): number[] | null {
  return Array.isArray(v) && v.length >= n && v.slice(0, n).every(finite)
    ? (v.slice(0, n) as number[])
    : null;
}

function vec3(v: unknown): Vec3 | null {
  const a = numbers(v, 3);
  if (a) return [a[0], a[1], a[2]];
  return isRecord(v) && finite(v.x) && finite(v.y) && finite(v.z) ? [v.x, v.y, v.z] : null;
}

function matrix(v: unknown): Mat | null {
  if (isRecord(v)) return matrix(v.columns);
  const flat = numbers(v, 16);
  if (flat) return flat;
  if (!Array.isArray(v) || v.length < 4) return null;
  const cols = v.slice(0, 4).map((c) => numbers(c, 4));
  return cols.every((c) => c !== null) ? cols.flatMap((c) => c.slice(0, 4)) : null;
}

/** World position of local point `p` through `m`. */
const toWorld = (m: Mat, p: Vec3): Vec3 => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
];

function categoryOf(v: unknown): string {
  if (typeof v === 'string') return v;
  return isRecord(v) ? (Object.keys(v)[0] ?? '') : '';
}

function itemOf(raw: unknown, fallbackStory: number): Item | null {
  if (!isRecord(raw)) return null;
  const dim = vec3(raw.dimensions);
  const m = matrix(raw.transform);
  if (!dim || !m) return null;
  return {
    cat: categoryOf(raw.category),
    dim,
    m,
    story: finite(raw.story) ? raw.story : fallbackStory,
    raw,
  };
}

function itemsOf(
  room: Record<string, unknown>,
  key: string,
  fallbackStory: number,
  limit: number,
): Item[] {
  const list = room[key];
  if (!Array.isArray(list)) return [];
  return list.slice(0, limit).flatMap((r) => itemOf(r, fallbackStory) ?? []);
}

function angleOf(v: unknown): number | null {
  if (finite(v)) return v;
  if (!isRecord(v) || !finite(v.value)) return null;
  const unit = isRecord(v.unit) ? v.unit.symbol : v.unit;
  return typeof unit === 'string' && /deg|\u00b0/i.test(unit) ? v.value / RAD_TO_DEG : v.value;
}

/** A curved wall as points along its arc, or null when the curve is missing or unusable. */
function curvePoints(it: Item): Pt[] | null {
  const c = it.raw.curve;
  if (!isRecord(c) || !finite(c.radius) || c.radius <= 0) return null;
  const centre = numbers(c.center, 2);
  const [a0, a1] = [angleOf(c.startAngle), angleOf(c.endAngle)];
  if (!centre || a0 === null || a1 === null || Math.abs(a1 - a0) > 2 * Math.PI || a0 === a1)
    return null;
  return arcPoints({ x: centre[0], y: centre[1] }, c.radius, a0, a1).map((p) => {
    const w = toWorld(it.m, [p.x, 0, p.y]);
    return { x: w[0], y: w[2] };
  });
}

function wallsOf(it: Item, notes: { curved: number }): MWall[] {
  const arc = curvePoints(it);
  if (arc) return arc.slice(1).map((b, i) => ({ a: arc[i], b, layer: 'RoomPlan' }));
  if (isRecord(it.raw.curve)) notes.curved++;
  const half = it.dim[0] / 2;
  const [a, b] = [toWorld(it.m, [-half, 0, 0]), toWorld(it.m, [half, 0, 0])];
  return half > 0 ? [{ a: { x: a[0], y: a[2] }, b: { x: b[0], y: b[2] }, layer: 'RoomPlan' }] : [];
}

const openingOf = (it: Item, type: 'door' | 'window', floorY: number): MOpening => {
  const centre = toWorld(it.m, [0, 0, 0]);
  const sill = Math.max(0, centre[1] - it.dim[1] / 2 - floorY);
  return {
    at: { x: centre[0], y: centre[2] },
    width: it.dim[0],
    height: it.dim[1],
    sill: type === 'door' && sill < DOOR_SILL_SNAP_M ? 0 : sill,
    type,
    angle: Math.atan2(it.m[2], it.m[0]),
  };
};

function objectOf(it: Item, kind: string, floorY: number): MObject {
  const c = toWorld(it.m, [0, 0, 0]);
  const rot = Math.atan2(it.m[2], it.m[0]) * RAD_TO_DEG;
  return {
    kind,
    at: { x: c[0], y: c[2] },
    rot: (rot + 360) % 360,
    w: it.dim[0],
    d: it.dim[2],
    h: it.dim[1],
    elev: Math.max(0, c[1] - it.dim[1] / 2 - floorY),
    label: it.cat,
  };
}

function roomsOf(floors: Item[], sections: Item[]): MRoom[] {
  const named = sections.flatMap((s) => {
    const centre = vec3(s.raw.center);
    const label = categoryOf(s.raw.label);
    return centre && Object.hasOwn(SECTION_NAMES, label)
      ? [{ x: centre[0], y: centre[2], name: SECTION_NAMES[label] }]
      : [];
  });
  return floors.flatMap((f) => {
    const corners = Array.isArray(f.raw.polygonCorners)
      ? f.raw.polygonCorners.slice(0, MAX_ITEMS).flatMap((c) => [vec3(c)].filter((v) => v !== null))
      : [];
    if (corners.length < 3) return [];
    const poly = corners.map((c) => toWorld(f.m, c)).map((w) => ({ x: w[0], y: w[2] }));
    const mid = {
      x: poly.reduce((s, p) => s + p.x, 0) / poly.length,
      y: poly.reduce((s, p) => s + p.y, 0) / poly.length,
    };
    const nearest = named.reduce<(typeof named)[number] | null>(
      (best, s) =>
        !best || Math.hypot(s.x - mid.x, s.y - mid.y) < Math.hypot(best.x - mid.x, best.y - mid.y)
          ? s
          : best,
      null,
    );
    return [{ poly, ...(nearest ? { name: nearest.name } : {}) }];
  });
}

function roomList(json: unknown): Record<string, unknown>[] {
  if (Array.isArray(json)) return json.slice(0, MAX_ROOMS).filter(isRecord);
  if (!isRecord(json)) return [];
  return Array.isArray(json.rooms) ? roomList(json.rooms) : [json];
}

export function parseRoomPlan(text: string): ParseResult {
  if (text.length > MAX_FLOOR_FILE_BYTES) return failParse('This file is too large to read.');
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return failParse('This file is not valid JSON, so it could not be read as a room scan.');
  }
  const parts = roomList(json).map((r) => {
    const story = finite(r.story) ? r.story : 0;
    const get = (key: string, limit = MAX_ITEMS) => itemsOf(r, key, story, limit);
    return {
      walls: get('walls', MAX_WALLS),
      doors: get('doors'),
      windows: get('windows'),
      openings: get('openings'),
      floors: get('floors'),
      objects: get('objects'),
      sections: sectionsOf(r, story),
    };
  });
  const stories = parts.flatMap((p) => p.walls.map((w) => w.story));
  if (!stories.length)
    return failParse(
      'No walls were found in this scan. Export the room with RoomPlan so it includes walls, then try again.',
    );
  const story = stories.reduce((a, b) => Math.min(a, b));
  const keep = (list: Item[]) => list.filter((i) => i.story === story);
  const all = (pick: (p: (typeof parts)[number]) => Item[]) => parts.flatMap((p) => keep(pick(p)));

  const wallItems = all((p) => p.walls).slice(0, MAX_WALLS);
  const floorY = wallItems.reduce(
    (low, w) => Math.min(low, toWorld(w.m, [0, 0, 0])[1] - w.dim[1] / 2),
    Infinity,
  );
  const counts = { curved: 0 };
  const walls = wallItems.flatMap((w) => wallsOf(w, counts));
  const openings = [
    ...all((p) => p.doors).map((d) => openingOf(d, 'door', floorY)),
    ...all((p) => p.openings).map((d) => openingOf(d, 'door', floorY)),
    ...all((p) => p.windows).map((d) => openingOf(d, 'window', floorY)),
  ];
  const skipped = new Map<string, number>();
  const objects: MObject[] = [];
  for (const o of all((p) => p.objects)) {
    if (Object.hasOwn(ROOMPLAN_KINDS, o.cat))
      objects.push(objectOf(o, ROOMPLAN_KINDS[o.cat], floorY));
    else
      skipped.set(
        o.cat.slice(0, 40) || 'unknown',
        (skipped.get(o.cat.slice(0, 40) || 'unknown') ?? 0) + 1,
      );
  }
  const rooms = parts.flatMap((p) => roomsOf(keep(p.floors), keep(p.sections)));

  const notes: string[] = [];
  const otherStories = new Set(stories.filter((s) => s !== story)).size;
  if (otherStories)
    notes.push(
      `${otherStories} other ${otherStories === 1 ? 'story was' : 'stories were'} left out; import them one at a time.`,
    );
  if (counts.curved)
    notes.push(
      `${counts.curved} curved ${counts.curved === 1 ? 'wall was' : 'walls were'} drawn as straight.`,
    );
  if (skipped.size) {
    const total = [...skipped.values()].reduce((a, b) => a + b, 0);
    const names = [...skipped.keys()].slice(0, MAX_SKIPPED_LISTED).join(', ');
    notes.push(
      `${total} ${total === 1 ? 'item was' : 'items were'} left out because there is no matching piece in the catalog (${names}).`,
    );
  }
  return {
    ok: true,
    parsed: {
      source: 'roomplan',
      measured: { walls, openings, rooms, objects },
      unit: 'm',
      layers: [{ name: 'RoomPlan', walls: walls.length }],
      notes,
    },
  };
}

function sectionsOf(r: Record<string, unknown>, story: number): Item[] {
  const list = Array.isArray(r.sections) ? r.sections.slice(0, MAX_ITEMS) : [];
  return list.filter(isRecord).map((raw) => ({
    cat: '',
    dim: [0, 0, 0],
    m: [],
    story: finite(raw.story) ? raw.story : story,
    raw,
  }));
}
