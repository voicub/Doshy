// Operations on the floor photos of a plan and the maths that turns "this patch is about 40 cm wide" into tile sizes and a crop box. Pure.
//
import { isRecord } from '@/core/utils/guards.utils';
import {
  DEFAULT_SCALE_M,
  SCALE_RANGE_M,
  clampOr,
  sanitizeFloorPhoto,
  type FloorPhoto,
} from '@/features/floor-photo/domain/floor-photo.model';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

/** The plan with every room's `floorPhoto` made valid (bad ones are dropped). The same object when there is nothing to fix, which is nearly always. */
export function withFloorPhotos(plan: Plan): Plan {
  if (
    !Array.isArray(plan.rooms) ||
    !plan.rooms.some((r) => isRecord(r) && r.floorPhoto !== undefined)
  )
    return plan;
  let changed = false;
  const rooms = plan.rooms.map((r): Room => {
    if (!isRecord(r) || r.floorPhoto === undefined) return r;
    const fixed = sanitizeFloorPhoto(r.floorPhoto);
    if (fixed && JSON.stringify(fixed) === JSON.stringify(r.floorPhoto)) return r;
    changed = true;
    const { floorPhoto: _gone, ...rest } = r;
    return fixed ? { ...rest, floorPhoto: fixed } : rest;
  });
  return changed ? { ...plan, rooms } : plan;
}

/** Every distinct texture the plan's rooms use, in room order. */
export function floorPhotoIds(plan: Pick<Plan, 'rooms'>): string[] {
  const ids = new Set<string>();
  for (const r of Array.isArray(plan.rooms) ? plan.rooms : []) {
    const p = isRecord(r) ? sanitizeFloorPhoto(r.floorPhoto) : undefined;
    if (p) ids.add(p.resourceId);
  }
  return [...ids];
}

/** The plan with room `roomId` wearing `photo` (a Poly Haven floor material comes off: one or the other), or its photo taken off when `photo` is null. The same plan back when nothing changes (no undo step). */
export function setFloorPhoto(plan: Plan, roomId: string, photo: FloorPhoto | null): Plan {
  const room = plan.rooms.find((r) => r.id === roomId);
  if (!room) return plan;
  if (!photo && room.floorPhoto === undefined) return plan;
  if (
    photo &&
    JSON.stringify(room.floorPhoto) === JSON.stringify(photo) &&
    room.floorMaterial === undefined
  )
    return plan;
  const { floorPhoto: _old, floorMaterial: _mat, ...rest } = room;
  const next: Room = photo
    ? { ...rest, floorPhoto: photo }
    : { ...rest, ...(room.floorMaterial ? { floorMaterial: room.floorMaterial } : {}) };
  return { ...plan, rooms: plan.rooms.map((r) => (r.id === roomId ? next : r)) };
}

/** The plan with the photos of the textures `ids` taken off every room (a plan file whose picture could not be brought along). The same plan back when none uses them. */
export function withoutFloorPhotos(plan: Plan, ids: readonly string[]): Plan {
  const uses = (r: Room) => !!r.floorPhoto && ids.includes(r.floorPhoto.resourceId);
  if (!plan.rooms.some(uses)) return plan;
  return {
    ...plan,
    rooms: plan.rooms.map((r) => {
      if (!uses(r)) return r;
      const { floorPhoto: _gone, ...rest } = r;
      return rest;
    }),
  };
}

// ---- scale ------------------------------------------------------------------------------------------------------------------

/** "This patch is about 40 cm wide" as the metres one repeat of the texture covers (the whole cropped patch is one repeat), kept within range. */
export const scaleFromPatchCm = (cm: number): number =>
  clampOr(cm / 100, SCALE_RANGE_M.min, SCALE_RANGE_M.max, DEFAULT_SCALE_M);

/** The patch width in cm for a scale, to show in a field: whole cm above 10, one decimal below. */
export const patchCmOf = (scaleM: number): number =>
  scaleM >= 0.1 ? Math.round(scaleM * 100) : Math.round(scaleM * 1000) / 10;

/** How many times the texture repeats across a room `w` x `h` metres: the uv span the room's floor covers (the floor's uvs are in metres divided by `scaleM`). */
export const uvRepeat = (w: number, h: number, scaleM: number): { u: number; v: number } => ({
  u: w / scaleM,
  v: h / scaleM,
});

// ---- the crop box -----------------------------------------------------------------------------------------------------------

export const ZOOM_RANGE = { min: 1, max: 8 } as const;

/**
 * The square patch of an `imgW` x `imgH` picture for a crop centre (`cx`, `cy`, in picture pixels) and a zoom: at 1 the square is the picture's short side, at
 * 8 an eighth of it. The square always lies inside the picture (the centre is pulled in), and its side is at least 1 px.
 */
export function cropBox(
  imgW: number,
  imgH: number,
  cx: number,
  cy: number,
  zoom: number,
): { x: number; y: number; side: number } {
  const z = clampOr(zoom, ZOOM_RANGE.min, ZOOM_RANGE.max, 1);
  const side = Math.max(1, Math.round(Math.min(imgW, imgH) / z));
  const x = Math.round(clampOr(cx - side / 2, 0, Math.max(0, imgW - side), 0));
  const y = Math.round(clampOr(cy - side / 2, 0, Math.max(0, imgH - side), 0));
  return { x, y, side };
}

/** The stored texture's address (the route answers with the stored type and an ETag). */
export const floorPhotoUrl = (resourceId: string): string =>
  `/api/db/resources/${encodeURIComponent(resourceId)}`;
