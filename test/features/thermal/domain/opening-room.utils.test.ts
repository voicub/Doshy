import { describe, expect, it } from 'vitest';
import { leakOpenings } from '@/features/thermal/domain/leak.utils';
import { servedOnLevel } from '@/features/thermal/domain/opening-room.utils';
import {
  makeOpening,
  makePlan,
  makeRoom,
  makeWall,
} from '@test/features/plans/domain/plan.fixture';

/** Two storeys with the same footprint: the south wall of each has a window. */
const stacked = () =>
  makePlan({
    levels: [
      { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
      { id: 'L1', name: 'Upstairs', elevation: 2.78, height: 2.78 },
    ],
    walls: [
      makeWall({ id: 'w0', a: { x: 0, y: 4 }, b: { x: 6, y: 4 }, level: 'L0' }),
      makeWall({ id: 'w1', a: { x: 0, y: 4 }, b: { x: 6, y: 4 }, level: 'L1' }),
    ],
    rooms: [
      makeRoom({ id: 'down', name: 'Living', x: 0, y: 0, w: 6, h: 4, level: 'L0' }),
      makeRoom({ id: 'up', name: 'Bedroom', x: 0, y: 0, w: 6, h: 4, level: 'L1' }),
    ],
    openings: [
      makeOpening({
        id: 'od',
        wallId: 'w0',
        type: 'window',
        level: 'L0',
        entity: 'binary_sensor.down',
      }),
      makeOpening({
        id: 'ou',
        wallId: 'w1',
        type: 'window',
        level: 'L1',
        entity: 'binary_sensor.up',
      }),
    ],
  });

describe('servedOnLevel', () => {
  it('gives an upper window to the upper room, not to the room below it', () => {
    const plan = stacked();
    const up = plan.openings.find((o) => o.id === 'ou');
    expect(up && servedOnLevel(plan, up).rooms.map((r) => r.id)).toEqual(['up']);
  });

  it('keeps every window with the room of its own storey in the leak list', () => {
    const rooms = Object.fromEntries(leakOpenings(stacked()).map((o) => [o.openingId, o.roomId]));
    expect(rooms).toEqual({ od: 'down', ou: 'up' });
  });
});
