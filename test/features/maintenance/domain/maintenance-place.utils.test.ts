import { describe, expect, it } from 'vitest';
import { modelTarget, roomOfItem } from '@/features/maintenance/domain/maintenance-place.utils';
import { makeItem, makePlan } from './maintenance.fixture';

const levels = [
  { id: 'L0', name: 'Ground', elevation: 0, height: 2.78 },
  { id: 'L1', name: 'Up', elevation: 2.78, height: 2.78 },
];
const plan = makePlan({
  levels,
  rooms: [
    { id: 'kit', name: 'Kitchen', x: 0, y: 0, w: 4, h: 3, color: '#fff', floor: 'wood' },
    {
      id: 'bed',
      name: 'Bedroom',
      x: 0,
      y: 0,
      w: 4,
      h: 3,
      color: '#fff',
      floor: 'wood',
      level: 'L1',
    },
  ],
  items: [
    makeItem({ id: 'down', x: 1, y: 1 }),
    makeItem({ id: 'up', x: 1, y: 1, level: 'L1' }),
    makeItem({ id: 'out', x: 40, y: 40 }),
  ],
});

describe('roomOfItem', () => {
  it('is the room under the furniture, on its own storey', () => {
    expect(roomOfItem(plan, 'down')).toBe('kit');
    expect(roomOfItem(plan, 'up')).toBe('bed');
  });

  it('is nothing for furniture outside every room, or that is gone', () => {
    expect(roomOfItem(plan, 'out')).toBeUndefined();
    expect(roomOfItem(plan, 'ghost')).toBeUndefined();
  });
});

describe('modelTarget', () => {
  it('shows furniture on its storey, in the room under it, and selects it', () => {
    expect(modelTarget(plan, { itemId: 'up' })).toEqual({
      levelId: 'L1',
      roomId: 'bed',
      itemId: 'up',
    });
  });

  it('prefers the room the board item names over the room under the furniture', () => {
    expect(modelTarget(plan, { itemId: 'down', roomId: 'bed' })).toEqual({
      levelId: 'L0',
      roomId: 'bed',
      itemId: 'down',
    });
  });

  it('shows a room alone on the storey of the room', () => {
    expect(modelTarget(plan, { roomId: 'bed' })).toEqual({ levelId: 'L1', roomId: 'bed' });
  });

  it('has no storey when the room and the furniture are gone, and still names the room to focus', () => {
    expect(modelTarget(plan, { roomId: 'ghost', itemId: 'ghost' })).toEqual({ roomId: 'ghost' });
    expect(modelTarget(plan, {})).toEqual({ roomId: null });
  });

  it('has no room to focus for furniture outside every room', () => {
    expect(modelTarget(plan, { itemId: 'out' })).toEqual({
      levelId: 'L0',
      roomId: null,
      itemId: 'out',
    });
  });
});
