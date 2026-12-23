import { describe, expect, it } from 'vitest';
import { wallBlocksRack } from '@/features/racks/domain/rack-wall.utils';
import { rackItem } from './rack-core.fixture';

const wall = (ax: number, ay: number, bx: number, by: number) => ({
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
});

describe('wallBlocksRack', () => {
  const rack = rackItem('r', 'rk_cab_42u_800x1000', 4, 5, 0);

  it('finds a wall in front of the face and not one behind or beside it', () => {
    expect(wallBlocksRack(wall(0, 7, 9, 7), rack, 'front')).toBe(true); // across the front
    expect(wallBlocksRack(wall(0, 3, 9, 3), rack, 'front')).toBe(false); // behind
    expect(wallBlocksRack(wall(0, 3, 9, 3), rack, 'rear')).toBe(true);
    expect(wallBlocksRack(wall(6, 5, 6, 9), rack, 'front')).toBe(false); // beside the strip
    expect(wallBlocksRack(wall(0, 20, 9, 20), rack, 'front')).toBe(false); // too far
  });

  it('follows the turn of the rack', () => {
    const turned = rackItem('r', 'rk_cab_42u_800x1000', 4, 5, 90); // front looks to plan -x
    expect(wallBlocksRack(wall(1, 0, 1, 9), turned, 'front')).toBe(true);
    expect(wallBlocksRack(wall(7, 0, 7, 9), turned, 'front')).toBe(false);
  });
});
