import { beforeEach, describe, expect, it } from 'vitest';
import { useSeasonPreview } from '@/features/vegetation/application/season-preview.store';

describe('season preview store', () => {
  beforeEach(() => useSeasonPreview.getState().set(null));

  it('starts on today', () => {
    expect(useSeasonPreview.getState().day).toBeNull();
  });

  it('shows the chosen day of the year', () => {
    useSeasonPreview.getState().set(120);
    expect(useSeasonPreview.getState().day).toBe(120);
  });

  it('rounds to a whole day and keeps it inside 0..364', () => {
    const { set } = useSeasonPreview.getState();
    set(10.6);
    expect(useSeasonPreview.getState().day).toBe(11);
    set(-20);
    expect(useSeasonPreview.getState().day).toBe(0);
    set(900);
    expect(useSeasonPreview.getState().day).toBe(364);
  });

  it('goes back to today', () => {
    const { set } = useSeasonPreview.getState();
    set(200);
    set(null);
    expect(useSeasonPreview.getState().day).toBeNull();
  });
});
