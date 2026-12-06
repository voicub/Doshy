import type { HallwayLook, Plan, Room } from '@/features/plans/domain/plan.model';

type P = { x: number; y: number };
/** A point turned `quarters` quarter turns clockwise (y down) about the origin, then moved so everything stays positive. */
const turn = (p: P, quarters: number): P => {
  let [x, y] = [p.x, p.y];
  for (let i = 0; i < quarters; i++) [x, y] = [-y + 20, x];
  return { x, y };
};

/** A flat 10 m wide and 3 m deep with its front door in the middle of one wall, the floor `elevation` m above the ground. `quarters` turns the whole flat, so the facade looks north (0), east (1), south (2) or west (3). */
export function facadeFlat(quarters = 0, elevation = 1, hallway?: HallwayLook): Plan {
  const wall = (id: string, a: [number, number], b: [number, number]) => ({
    id,
    a: turn({ x: a[0], y: a[1] }, quarters),
    b: turn({ x: b[0], y: b[1] }, quarters),
    style: 'plaster' as const,
  });
  const [c0, c1] = [turn({ x: 0, y: 0 }, quarters), turn({ x: 10, y: 3 }, quarters)];
  const room: Room = {
    id: 'hall',
    name: 'hall',
    x: Math.min(c0.x, c1.x),
    y: Math.min(c0.y, c1.y),
    w: Math.abs(c1.x - c0.x),
    h: Math.abs(c1.y - c0.y),
    floor: 'wood',
    color: '#fff',
  };
  return {
    walls: [
      wall('n', [0, 0], [10, 0]),
      wall('e', [10, 0], [10, 3]),
      wall('s', [10, 3], [0, 3]),
      wall('w', [0, 3], [0, 0]),
    ],
    rooms: [room],
    items: [],
    levels: [{ id: 'L0', name: 'Ground floor', elevation, height: 2.78 }],
    building: { type: 'apartment', ...(hallway ? { hallway } : {}) },
    openings: [{ id: 'd', wallId: 'n', t: 0.5, width: 0.9, height: 2.1, sill: 0, type: 'door' }],
  };
}

/** The middle of the flat's front door in plan metres, and a spot inside the flat in front of it. */
export const frontDoorOf = (quarters: number) => ({
  door: turn({ x: 5, y: 0 }, quarters),
  inside: turn({ x: 5, y: 2 }, quarters),
});
