import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PLACE } from '@/features/daylight/domain/daylight.utils';
import { useDaylightPreview } from '@/features/daylight/application/daylight-preview.store';

describe('the sunlight preview state', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 21, 14, 30)); // 21 June 2026, a Sunday
    useDaylightPreview.getState().close();
  });
  afterEach(() => vi.useRealTimers());

  it('is closed, on the default place, until the panel opens it', () => {
    expect(useDaylightPreview.getState()).toMatchObject({
      active: false,
      sun: null,
      place: DEFAULT_PLACE,
      heat: true,
      mode: 'hours',
      result: null,
      lit: null,
      playing: false,
    });
  });

  it('opens on today and the real hour', () => {
    useDaylightPreview.getState().open();

    const s = useDaylightPreview.getState();
    expect(s.active).toBe(true);
    expect(s.year).toBe(2026);
    expect(s.doy).toBe(172);
    expect(s.hour).toBeCloseTo(14.5);
  });

  it('patches only what it is given', () => {
    useDaylightPreview.getState().open();

    useDaylightPreview.getState().patch({ hour: 9, playing: true });

    expect(useDaylightPreview.getState()).toMatchObject({
      active: true,
      hour: 9,
      playing: true,
      doy: 172,
    });
  });

  it('closing forgets the date, the sun and the result but keeps the typed place and the overlay choice', () => {
    const place = { lat: 51.5, lon: -0.12 };
    useDaylightPreview.getState().open();
    useDaylightPreview.getState().patch({
      place,
      heat: false,
      mode: 'now',
      hour: 9,
      playing: true,
      levelId: 'L1',
      lit: new Uint8Array(4),
    });

    useDaylightPreview.getState().close();

    expect(useDaylightPreview.getState()).toMatchObject({
      active: false,
      playing: false,
      sun: null,
      result: null,
      levelId: null,
      lit: null,
      place,
      heat: false,
      mode: 'now',
    });
  });

  it('opening again keeps the typed place and the overlay choice too', () => {
    const place = { lat: 35.7, lon: 139.7 };
    useDaylightPreview.getState().patch({ place, heat: false });

    useDaylightPreview.getState().open();

    expect(useDaylightPreview.getState()).toMatchObject({ active: true, place, heat: false });
  });
});
