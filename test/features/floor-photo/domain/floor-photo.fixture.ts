import type { FloorPhoto } from '@/features/floor-photo/domain/floor-photo.model';
import type { Pixels } from '@/features/floor-photo/domain/floor-photo-pixels.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

export const makeFloorPhoto = (overrides: Partial<FloorPhoto> = {}): FloorPhoto => ({
  resourceId: 'floor-0123456789abcdef01234567',
  scaleM: 0.4,
  rotation: 0,
  avg: '#a08060',
  ...overrides,
});

export const makeRoom = (id: string, extra: Partial<Room> = {}): Room => ({
  id,
  name: id,
  x: 0,
  y: 0,
  w: 4,
  h: 3,
  color: '#ffffff',
  floor: 'wood',
  ...extra,
});

export const makePlan = (...rooms: Room[]): Plan => ({ walls: [], openings: [], rooms, items: [] });

/** A plan with one room per texture id, each wearing a photo of it. */
export const planWithPhotos = (...ids: string[]): Plan =>
  makePlan(
    ...ids.map((id, i) => makeRoom(`r${i}`, { floorPhoto: makeFloorPhoto({ resourceId: id }) })),
  );

/** A `size` x `size` picture of one grey, as a canvas would give it. */
export const makePixels = (size = 4, grey = 128): Pixels => ({
  data: new Uint8ClampedArray(
    Array.from({ length: size * size * 4 }, (_, i) => (i % 4 === 3 ? 255 : grey)),
  ),
  w: size,
  h: size,
});
