import { describe, expect, it } from 'vitest';
import { addRoomFan, removeRoomFan } from '@/features/plan-editor/domain/room-fan-edit.utils';
import { MAX_ROOM_FANS } from '@/features/plans/domain/room-fans.utils';

describe('room fan edits', () => {
  it('adds to an empty room', () => {
    expect(addRoomFan(undefined, 'switch.a')).toEqual(['switch.a']);
  });
  it('does not add twice', () => {
    expect(addRoomFan(['switch.a'], 'switch.a')).toEqual(['switch.a']);
  });
  it('stops at the cap', () => {
    const full = Array.from({ length: MAX_ROOM_FANS }, (_, i) => `fan.f${i}`);
    expect(addRoomFan(full, 'fan.more')).toEqual(full);
  });
  it('removing the last one gives undefined, never an empty list', () => {
    expect(removeRoomFan(['switch.a'], 'switch.a')).toBeUndefined();
    expect(removeRoomFan(['switch.a', 'fan.b'], 'switch.a')).toEqual(['fan.b']);
    expect(removeRoomFan(undefined, 'x.y')).toBeUndefined();
  });
});
