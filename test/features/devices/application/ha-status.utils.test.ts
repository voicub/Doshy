import { describe, expect, it } from 'vitest';
import { haStatusOf } from '@/features/devices/application/ha-status.utils';

describe('haStatusOf', () => {
  it('is loading before the first answer and with no error', () => {
    expect(haStatusOf(0, null)).toEqual({ loading: true, error: null });
  });

  it('is an error when the poll failed and nothing is known', () => {
    expect(haStatusOf(0, 'fetch failed')).toEqual({ loading: false, error: 'fetch failed' });
  });

  it('keeps showing the last known states when a later poll fails', () => {
    expect(haStatusOf(12, 'fetch failed')).toEqual({ loading: false, error: null });
  });

  it('is neither loading nor failed once states are there', () => {
    expect(haStatusOf(3, null)).toEqual({ loading: false, error: null });
  });
});
