import { describe, expect, it } from 'vitest';
import {
  CLUTTER_MIN_H,
  CLUTTER_RADIUS,
  isClutter,
} from '@/features/racks/domain/rack-rig-clutter.utils';

const rack = { id: 'r', x: 5, y: 5, w: 0.8, d: 1, level: undefined };
const piece = { id: 'p', x: 6, y: 5, h: 1, level: undefined, mount: undefined };

describe('isClutter', () => {
  it('hides a tall piece close to the open rack', () => {
    expect(isClutter(rack, piece, {})).toBe(true);
  });

  it('leaves the rack, its equipment, wall pieces, pillars, stairs and flat things alone', () => {
    expect(isClutter(rack, { ...piece, id: 'r' }, {})).toBe(false);
    expect(isClutter(rack, { ...piece, mount: { rack: 'r', u: 1 } }, {})).toBe(false);
    expect(isClutter(rack, piece, { wall: true })).toBe(false);
    expect(isClutter(rack, piece, { pillar: true })).toBe(false);
    expect(isClutter(rack, piece, { stair: 'up' })).toBe(false);
    expect(isClutter(rack, { ...piece, h: CLUTTER_MIN_H - 0.01 }, {})).toBe(false);
  });

  it("keeps to the rack's reach and its storey", () => {
    const reach = CLUTTER_RADIUS + 0.5;
    expect(isClutter(rack, { ...piece, x: 5 + reach - 0.01, y: 5 }, {})).toBe(true);
    expect(isClutter(rack, { ...piece, x: 5 + reach + 0.01, y: 5 }, {})).toBe(false);
    expect(isClutter(rack, { ...piece, level: 'up' }, {})).toBe(false);
    expect(isClutter({ ...rack, level: 'up' }, { ...piece, level: 'up' }, {})).toBe(true);
  });

  it('answers false when the rack or the kind is unknown', () => {
    expect(isClutter(undefined, piece, {})).toBe(false);
    expect(isClutter(rack, piece, undefined)).toBe(false);
  });
});
