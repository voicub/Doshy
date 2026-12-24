import { describe, expect, it } from 'vitest';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import {
  DESK_SIT,
  DESK_STAND,
  MEMORY_SLOTS,
  clampHeight,
  deskDomains,
  deskHeight,
  deskLift,
  deskMemory,
  deskPresets,
  deskRange,
  isDeskKind,
  snapHeight,
  withDeskHeight,
  withDeskMemory,
} from '@/features/standing-desk/domain/desk-height.utils';

const R = { lo: 0.62, hi: 1.28 };

describe('desk height', () => {
  it('reads the range of a desk kind and nothing for other kinds', () => {
    expect(deskRange(CATALOG.sd_gen_160x80)).toEqual({ lo: 0.62, hi: 1.28 });
    expect(deskRange(CATALOG.micke)).toBeNull();
    expect(isDeskKind('sd_bekant_160x80')).toBe(true);
    expect(isDeskKind('micke')).toBe(false);
    expect(isDeskKind('no_such_kind')).toBe(false);
  });

  it('keeps a stored height inside the range and reads a bad one as the sitting height', () => {
    expect(deskHeight({ height: 1.1 }, R)).toBe(1.1);
    expect(deskHeight({ height: 3 }, R)).toBe(1.28);
    expect(deskHeight({ height: 0.1 }, R)).toBe(0.62);
    expect(deskHeight({ height: 'tall' }, R)).toBe(DESK_SIT);
    expect(deskHeight({ height: Number.NaN }, R)).toBe(DESK_SIT);
    expect(deskHeight(undefined, R)).toBe(DESK_SIT);
    expect(deskHeight(undefined, { lo: 0.75, hi: 1.2 })).toBe(0.75); // a desk that cannot go that low
  });

  it('offers a Sitting and a Standing preset inside every range', () => {
    expect(deskPresets(R)).toEqual({ sit: DESK_SIT, stand: DESK_STAND });
    expect(deskPresets({ lo: 0.65, hi: 1.0 })).toEqual({ sit: 0.72, stand: 1.0 });
  });

  it('rounds to the millimetre and clamps', () => {
    expect(snapHeight(1.1049)).toBe(1.105);
    expect(clampHeight(R, 9)).toBe(1.28);
  });

  it('stores a height in the params, none at the default sitting height, and does not touch other params', () => {
    expect(withDeskHeight({ icon: 'x' }, R, 1.1)).toEqual({ icon: 'x', height: 1.1 });
    expect(withDeskHeight({ icon: 'x', height: 1.1 }, R, DESK_SIT)).toEqual({ icon: 'x' });
    expect(withDeskHeight({ height: 1.1 }, R, DESK_SIT)).toBeUndefined();
    expect(withDeskHeight(undefined, R, 5)).toEqual({ height: 1.28 });
  });

  it('keeps four memories, slot 1 sitting and slot 2 standing until stored over', () => {
    expect(MEMORY_SLOTS).toBe(4);
    expect(deskMemory(undefined, R, 1)).toBe(DESK_SIT);
    expect(deskMemory(undefined, R, 2)).toBe(DESK_STAND);
    expect(deskMemory(undefined, R, 3)).toBeNull();
    const p = withDeskMemory(undefined, R, 3, 0.95);
    expect(p).toEqual({ mem3: 0.95 });
    expect(deskMemory(p, R, 3)).toBe(0.95);
    expect(deskMemory(withDeskMemory(p, R, 1, 0.7), R, 1)).toBe(0.7);
    expect(deskMemory({ mem3: 99 }, R, 3)).toBe(1.28);
    expect(withDeskMemory(p, R, 5, 1)).toBe(p); // no such slot
    expect(withDeskMemory(p, R, 0, 1)).toBe(p);
  });

  it('says how far the desktop is above the pose the parts are drawn in', () => {
    const base = { kind: 'sd_gen_160x80' };
    expect(deskLift({ ...base, params: { height: 1.12 } })).toBeCloseTo(0.5);
    expect(deskLift({ ...base, params: undefined })).toBeCloseTo(DESK_SIT - 0.62);
    expect(deskLift({ kind: 'micke', params: { height: 1.2 } })).toBe(0);
  });

  it('links a desk to a cover, a number, a sensor or a contact sensor, and no other kind', () => {
    expect(deskDomains('sd_gen_160x80')).toEqual([
      'cover',
      'number',
      'input_number',
      'sensor',
      'binary_sensor',
    ]);
    expect(deskDomains('micke')).toBeUndefined();
  });
});
