import { beforeEach, describe, expect, it } from 'vitest';
import { panelInsets, useInsets } from '@/core/lib/view-inset.store';
import { NO_INSETS } from '@/core/lib/view-inset.utils';

const get = () => useInsets.getState();

describe('panel insets', () => {
  beforeEach(() => useInsets.setState(useInsets.getInitialState(), true));

  it('each panel reports its own and clears it again', () => {
    get().report('sheet', { ...NO_INSETS, bottom: 300 });
    get().report('rail', { ...NO_INSETS, left: 80 });
    expect(Object.keys(get().reports)).toEqual(['sheet', 'rail']);
    get().clear('sheet');
    expect(Object.keys(get().reports)).toEqual(['rail']);
  });

  it('clearing a panel that reported nothing changes nothing (no re-render)', () => {
    get().report('sheet', { ...NO_INSETS, bottom: 300 });
    const before = get();
    get().clear('other');
    expect(get()).toBe(before);
  });

  it('a second report of the same panel replaces the first', () => {
    get().report('sheet', { ...NO_INSETS, bottom: 300 });
    get().report('sheet', { ...NO_INSETS, bottom: 120 });
    expect(get().reports.sheet.bottom).toBe(120);
  });

  it('the same numbers reported again keep the same state (a sheet reports on resize, on its observer and after the slide-in: the canvas must not redraw for each)', () => {
    get().report('sheet', { ...NO_INSETS, right: 380 });
    const before = get();
    get().report('sheet', { ...NO_INSETS, right: 380 });
    expect(get()).toBe(before);
    expect(get().reports).toBe(before.reports);
  });

  it('keeps the visible area the scene steers into', () => {
    get().setFree({ x0: 0, y0: 0, x1: 100, y1: 80 });
    expect(get().free).toEqual({ x0: 0, y0: 0, x1: 100, y1: 80 });
    get().setFree(null);
    expect(get().free).toBeNull();
  });

  it('panelInsets is what the open panels cover together, nothing when none is open', () => {
    expect(panelInsets({})).toEqual(NO_INSETS);
    const merged = panelInsets({
      a: { ...NO_INSETS, bottom: 300 },
      b: { ...NO_INSETS, bottom: 120, left: 80 },
    });
    expect(merged.bottom).toBe(300);
    expect(merged.left).toBe(80);
  });
});
