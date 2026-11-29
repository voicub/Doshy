import assert from 'node:assert/strict';
import { test } from 'vitest';
import { DEFAULT_SCALE_M, SCALE_RANGE_M } from '@/features/floor-photo/domain/floor-photo.model';
import {
  cropBox,
  floorPhotoIds,
  floorPhotoUrl,
  patchCmOf,
  scaleFromPatchCm,
  setFloorPhoto,
  uvRepeat,
  withFloorPhotos,
  withoutFloorPhotos,
} from '@/features/floor-photo/domain/floor-photo.utils';
import { withDesign } from '@/features/plans/domain/design-fields.utils';
import {
  mergeBrush,
  paintHit,
  sampleHit,
  type Brush,
} from '@/features/polyhaven/domain/materials.utils';
import type { Plan, Room } from '@/features/plans/domain/plan.model';

const room = (id: string, extra: Partial<Room> = {}): Room => ({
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
const plan = (...rooms: Room[]): Plan => ({ walls: [], openings: [], rooms, items: [] });
const good = {
  resourceId: 'floor-0123456789abcdef01234567',
  scaleM: 0.4,
  rotation: 90,
  avg: '#a08060',
};

test("loading a plan repairs the rooms' photos and leaves a clean plan alone", () => {
  const clean = plan(room('a', { floorPhoto: good }), room('b'));
  assert.equal(withFloorPhotos(clean), clean);
  assert.equal(withDesign(clean), clean, 'the plan loader goes through withDesign');
  const messy = plan(
    room('a', { floorPhoto: { ...good, scaleM: 500, rotation: 360 } }),
    room('b', { floorPhoto: { resourceId: 'no way' } as never }),
    room('c'),
  );
  const fixed = withDesign(messy);
  assert.equal(fixed.rooms[0].floorPhoto?.scaleM, SCALE_RANGE_M.max);
  assert.equal(fixed.rooms[0].floorPhoto?.rotation, 0);
  assert.equal(
    'floorPhoto' in fixed.rooms[1],
    false,
    'a garbage photo is taken off, the room stays',
  );
  assert.equal(fixed.rooms[2], messy.rooms[2]);
});

test('the textures a plan uses are listed once each', () => {
  const other = { ...good, resourceId: 'floor-aaaaaaaaaaaaaaaaaaaaaaaa' };
  assert.deepEqual(
    floorPhotoIds(
      plan(
        room('a', { floorPhoto: good }),
        room('b', { floorPhoto: good }),
        room('c', { floorPhoto: other }),
        room('d'),
      ),
    ),
    [good.resourceId, other.resourceId],
  );
});

test("setting and removing a room's photo", () => {
  const p = plan(room('a'), room('b'));
  const on = setFloorPhoto(p, 'a', good);
  assert.deepEqual(on.rooms[0].floorPhoto, good);
  assert.equal(on.rooms[1], p.rooms[1]);
  assert.equal(
    setFloorPhoto(on, 'a', good),
    on,
    'the same photo again is no change (no undo step)',
  );
  assert.equal('floorPhoto' in setFloorPhoto(on, 'a', null).rooms[0], false);
  assert.equal(setFloorPhoto(p, 'a', null), p);
  assert.equal(setFloorPhoto(p, 'nope', good), p);
});

test('a 40 cm patch is 0.4 m per repeat, and a 4 x 3 m room shows it 10 x 7.5 times', () => {
  assert.equal(scaleFromPatchCm(40), 0.4);
  assert.deepEqual(uvRepeat(4, 3, scaleFromPatchCm(40)), { u: 10, v: 7.5 });
  assert.deepEqual(uvRepeat(6, 2, 2), { u: 3, v: 1 });
  assert.equal(
    scaleFromPatchCm(1),
    SCALE_RANGE_M.min,
    'a patch of 1 cm is not believable: kept in range',
  );
  assert.equal(scaleFromPatchCm(5000), SCALE_RANGE_M.max);
  assert.equal(scaleFromPatchCm(NaN), DEFAULT_SCALE_M);
  assert.deepEqual([0.4, 0.05, 1.234].map(patchCmOf), [40, 5, 123]);
});

test('the crop square stays inside the picture and shrinks with the zoom', () => {
  assert.deepEqual(cropBox(400, 300, 200, 150, 1), { x: 50, y: 0, side: 300 });
  assert.deepEqual(cropBox(400, 300, 200, 150, 2), { x: 125, y: 75, side: 150 });
  assert.deepEqual(
    cropBox(400, 300, -50, 999, 3),
    { x: 0, y: 200, side: 100 },
    'a centre beyond the edge is pulled in',
  );
  assert.deepEqual(
    cropBox(400, 300, 200, 150, 100),
    { x: 181, y: 131, side: 38 },
    'the zoom is capped at 8x',
  );
  assert.equal(cropBox(10, 10, 5, 5, NaN).side, 10);
});

test("the paint bucket lays a photo on a room's floor, and any other paint takes it off again", () => {
  const p = plan(room('a'), room('b', { floor: 'oak', color: '#c8a273' }));
  const photoBrush: Brush = { material: null, color: good.avg, floorPhoto: good };
  const on = paintHit(p, { type: 'room', id: 'a' }, photoBrush);
  assert.deepEqual(on.rooms[0].floorPhoto, good);
  assert.equal(on.rooms[0].floor, 'wood', 'the floor kind underneath is kept');
  assert.equal(
    paintHit(on, { type: 'room', id: 'a' }, { ...photoBrush, roomWalls: true }).rooms[0].floorPhoto
      ?.resourceId,
    good.resourceId,
    'a stale walls setting does not turn a photo into wall paint',
  );
  assert.equal(
    paintHit(on, { type: 'room', id: 'a' }, photoBrush),
    on,
    'the same photo again is no change',
  );
  const colour = paintHit(on, { type: 'room', id: 'a' }, { material: null, color: '#445566' });
  assert.equal('floorPhoto' in colour.rooms[0], false);
  assert.equal(colour.rooms[0].color, '#445566');
  const kind = paintHit(
    on,
    { type: 'room', id: 'a' },
    { material: { kind: 'floor', id: 'marble' }, color: null },
  );
  assert.deepEqual([kind.rooms[0].floor, 'floorPhoto' in kind.rooms[0]], ['marble', false]);
  const natural = paintHit(on, { type: 'room', id: 'a' }, { material: null, color: '#ffffff' });
  assert.equal(
    'floorPhoto' in natural.rooms[0],
    false,
    "even a brush that matches the room's colour takes the photo off",
  );
});

test('a photo brush leaves walls alone and the eyedropper picks a photo floor back up', () => {
  const wall = { id: 'w', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, style: 'brick' } as never;
  const p = { ...plan(room('a', { floorPhoto: good })), walls: [wall] };
  const brush: Brush = { material: null, color: good.avg, floorPhoto: good };
  assert.equal(paintHit(p, { type: 'wall', id: 'w', face: 'A' }, brush), p);
  assert.deepEqual(sampleHit(p, { type: 'room', id: 'a' }), brush);
});

test("a new material or colour replaces the brush's photo; other settings leave it", () => {
  const held: Brush = { material: null, color: good.avg, floorPhoto: good };
  assert.deepEqual(mergeBrush(held, { roomWalls: true }).floorPhoto, good);
  assert.equal('floorPhoto' in mergeBrush(held, { material: { kind: 'floor', id: 'oak' } }), false);
  assert.equal(
    'floorPhoto' in mergeBrush(held, { color: '#123456' }),
    false,
    'the eyedropper on furniture',
  );
  assert.equal('floorPhoto' in mergeBrush(held, { material: null, color: '#123456' }), false);
  const other = { ...good, resourceId: 'floor-bbbbbbbbbbbbbbbbbbbbbbbb' };
  assert.deepEqual(
    mergeBrush(held, { material: null, color: other.avg, floorPhoto: other }).floorPhoto,
    other,
  );
});

test('photos of the given textures are taken off every room, the other rooms stay', () => {
  const other = { ...good, resourceId: 'floor-aaaaaaaaaaaaaaaaaaaaaaaa' };
  const p = plan(room('a', { floorPhoto: good }), room('b', { floorPhoto: other }), room('c'));
  const next = withoutFloorPhotos(p, [good.resourceId]);
  assert.equal('floorPhoto' in next.rooms[0], false);
  assert.deepEqual(next.rooms[1].floorPhoto, other);
  assert.equal(next.rooms[2], p.rooms[2]);
  assert.equal(
    withoutFloorPhotos(p, ['floor-zzzzzzzzzzzzzzzzzzzzzzzz']),
    p,
    'the same plan when none uses them',
  );
});

test('a texture is fetched from the resource route, the id escaped', () => {
  assert.equal(floorPhotoUrl('floor-abc'), '/api/db/resources/floor-abc');
  assert.equal(floorPhotoUrl('a/b c'), '/api/db/resources/a%2Fb%20c');
});
