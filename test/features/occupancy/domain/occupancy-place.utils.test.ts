import { test } from 'vitest';
import assert from 'node:assert/strict';
import { buildGrid } from '@/features/ambient/domain/vacuum-grid.utils';
import { firstLevelId } from '@/features/plans/domain/levels.utils';
import type { Occupant, RoomOccupancy } from '@/features/occupancy/domain/occupancy.model';
import { placeOccupants, spotsAround } from '@/features/occupancy/domain/occupancy-place.utils';
import { plan, room } from '@test/features/occupancy/occupancy.fixture';

const occ = (id: string, roomId: string): Occupant => ({
  id,
  kind: id.startsWith('anon') ? 'unknown' : 'person',
  roomId,
  roomName: roomId,
  confidence: 1,
  source: 'room',
  evidence: [],
});
const roomOcc = (roomId: string, over: Partial<RoomOccupancy> = {}): RoomOccupancy => ({
  roomId,
  confidence: 1,
  count: 1,
  evidence: [],
  targets: [],
  ...over,
});

test('a radar target is the place, rounded to a decimetre so sensor noise does not move the figure', () => {
  const p = plan();
  const rooms = new Map([['liv', roomOcc('liv', { targets: [{ x: 2.04, y: 1.96 }] })]]);
  const a = placeOccupants([occ('person.a', 'liv')], rooms, p, () => null);
  assert.deepEqual(a.at.get('person.a'), { x: 2, y: 2 });
  assert.equal(a.tracked.has('person.a'), true);
  const b = placeOccupants(
    [occ('person.a', 'liv')],
    new Map([['liv', roomOcc('liv', { targets: [{ x: 2.01, y: 2.03 }] })]]),
    p,
    () => null,
  );
  assert.deepEqual(b.at.get('person.a'), a.at.get('person.a'));
});

test('two people keep the target nearest to where they stood, and a third without a target is placed by the room', () => {
  const p = plan();
  const targets = [
    { x: 1, y: 1 },
    { x: 4, y: 3 },
  ];
  const rooms = new Map([['liv', roomOcc('liv', { targets, count: 3 })]]);
  const prev = new Map([
    ['person.b', { x: 4.1, y: 3.1 }],
    ['person.a', { x: 0.9, y: 1 }],
  ]);
  const out = placeOccupants(
    [occ('person.a', 'liv'), occ('person.b', 'liv'), occ('anon:liv:0', 'liv')],
    rooms,
    p,
    () => null,
    prev,
  );
  assert.deepEqual(out.at.get('person.a'), { x: 1, y: 1 });
  assert.deepEqual(out.at.get('person.b'), { x: 4, y: 3 });
  assert.deepEqual(out.at.get('anon:liv:0'), { x: 2.5, y: 2 }, 'no grid: the middle of the room');
  assert.equal(out.tracked.has('anon:liv:0'), false);
});

test('without a radar the figure stands near the sensor that fired last, on free floor, apart from the others', () => {
  const r = room('liv', 'Living', 0, 0, 5, 4);
  const p = { ...plan({ rooms: [r] }), walls: [], items: [] };
  const grid = buildGrid(p, firstLevelId(p));
  assert.ok(grid);
  const spots = spotsAround(grid, r, { x: 4, y: 3 }, ['a', 'b'], []);
  const [a, b] = [spots.get('a'), spots.get('b')];
  assert.ok(a && b);
  assert.ok(Math.hypot(a.x - 4, a.y - 3) < 1, 'close to the sensor');
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 0.6 - 1e-9, 'two people keep apart');
  for (const s of [a, b])
    assert.ok(s.x > 0.3 && s.x < 4.7 && s.y > 0.3 && s.y < 3.7, 'inside the room, off the walls');
  const again = spotsAround(grid, r, { x: 4, y: 3 }, ['a', 'b'], []);
  assert.deepEqual(again.get('a'), a, 'the same input stands still');
});
