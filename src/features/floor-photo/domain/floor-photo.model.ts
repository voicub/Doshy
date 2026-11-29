// A room floor made from a photo of the real floor (`room.floorPhoto`): the plan field and reading it safely out of a saved plan. Plan operations and the scale and
// crop maths are floor-photo.utils.ts, the pixel work floor-photo-pixels.utils.ts. Pure.
//
import { isRecord } from '@/core/utils/guards.utils';
import { turnOf } from '@/features/trace/domain/trace.utils';

/**
 * The photo of a floor: `resourceId` is the stored, already seamless texture (a resource of kind "floor-photo"), `scaleM` the real width in metres one
 * repeat of it covers, `rotation` the turn in degrees (-180, 180], and `avg` its average colour: Eco and Light draw that alone and never fetch the picture.
 */
export type FloorPhoto = { resourceId: string; scaleM: number; rotation: number; avg: string };

/** A stored floor texture is at most 1024 x 1024 px (src/features/floor-photo/domain/floor-photo-pixels.utils.ts): 6 MB is far above a PNG of even noisy pixels. The server (src/features/models/data/resources.sqlite.repository.ts) enforces it, a plan file is checked against it. */
export const MAX_FLOOR_PHOTO_BYTES = 6 * 1024 * 1024;

/** Metres one repeat of the texture covers. A patch of floor is a few planks or tiles wide; a whole 6 m is already a mural. */
export const SCALE_RANGE_M = { min: 0.05, max: 6 } as const;
export const DEFAULT_SCALE_M = 0.4;
export const DEFAULT_AVG = '#b4b4b4';

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/; // what the resource store accepts as an id (src/features/models/data/resources.sqlite.repository.ts)
const HEX = /^#[0-9a-f]{6}$/i;

/** The resource id of a stored floor texture: "floor-" and the first 24 hex digits of the SHA-256 of its bytes, so the same texture is stored once. */
export const floorPhotoIdOf = (sha256Hex: string): string => `floor-${sha256Hex.slice(0, 24)}`;

export const clampOr = (v: unknown, lo: number, hi: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;

/** The floor photo of a room loaded from anywhere (storage, the database, a file), or undefined when it is not usable. Numbers are clamped, the turn is normalised. */
export function sanitizeFloorPhoto(v: unknown): FloorPhoto | undefined {
  if (!isRecord(v) || typeof v.resourceId !== 'string' || !ID_RE.test(v.resourceId))
    return undefined;
  return {
    resourceId: v.resourceId,
    scaleM: clampOr(v.scaleM, SCALE_RANGE_M.min, SCALE_RANGE_M.max, DEFAULT_SCALE_M),
    rotation: turnOf(clampOr(v.rotation, -1e6, 1e6, 0)),
    avg: typeof v.avg === 'string' && HEX.test(v.avg) ? v.avg.toLowerCase() : DEFAULT_AVG,
  };
}
