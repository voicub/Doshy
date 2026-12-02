import { beforeEach, describe, expect, it } from 'vitest';
import { calibHint, traceView, useTraceUi } from '@/features/trace/application/trace-ui.store';
import { makeSeg } from '@test/features/trace/domain/trace.fixture';

const state = () => useTraceUi.getState();

describe('trace ui store', () => {
  beforeEach(() => useTraceUi.setState(useTraceUi.getInitialState(), true));

  describe('calibration points', () => {
    it('starts with no points and stops back to none', () => {
      state().startCalib();
      expect(state().calib).toEqual({});
      state().stopCalib();
      expect(state().calib).toBeNull();
    });

    it('sets a, then b, then moves the nearer of the two', () => {
      state().startCalib();
      state().placePoint({ x: 0, y: 0 });
      expect(state().calib).toEqual({ a: { x: 0, y: 0 } });
      state().placePoint({ x: 10, y: 0 });
      expect(state().calib).toEqual({ a: { x: 0, y: 0 }, b: { x: 10, y: 0 } });

      state().placePoint({ x: 2, y: 1 }); // nearer to a
      expect(state().calib).toEqual({ a: { x: 2, y: 1 }, b: { x: 10, y: 0 } });
      state().placePoint({ x: 9, y: 5 }); // nearer to b
      expect(state().calib).toEqual({ a: { x: 2, y: 1 }, b: { x: 9, y: 5 } });
    });

    it('moves a when the click is exactly between the two', () => {
      state().startCalib();
      state().placePoint({ x: 0, y: 0 });
      state().placePoint({ x: 10, y: 0 });
      state().placePoint({ x: 5, y: 3 });
      expect(state().calib?.a).toEqual({ x: 5, y: 3 });
      expect(state().calib?.b).toEqual({ x: 10, y: 0 });
    });

    it('starts a fresh pair when a point is placed with no calibration running', () => {
      state().placePoint({ x: 1, y: 1 });
      expect(state().calib).toEqual({ a: { x: 1, y: 1 } });
    });
  });

  describe('suggestions', () => {
    it('numbers the strokes from 0 in order and remembers the picture', () => {
      state().setSuggestions('pic', [makeSeg(), makeSeg({ y1: 10, y2: 10 })]);
      expect(state().suggestions.map((s) => s.id)).toEqual([0, 1]);
      expect(state().suggestions[1].y1).toBe(10);
      expect(state().suggestionsFor).toBe('pic');
    });

    it('forgets the picked one when a new list comes', () => {
      state().setSuggestions('pic', [makeSeg()]);
      state().pick(0);
      state().setSuggestions('pic', [makeSeg(), makeSeg()]);
      expect(state().picked).toBeNull();
    });

    it('drops the given ids, keeps the others with their numbers, and unpicks', () => {
      state().setSuggestions('pic', [makeSeg(), makeSeg(), makeSeg()]);
      state().pick(1);
      state().drop([0, 2]);
      expect(state().suggestions.map((s) => s.id)).toEqual([1]);
      expect(state().picked).toBeNull();
    });

    it('drops nothing for an unknown id', () => {
      state().setSuggestions('pic', [makeSeg()]);
      state().drop([7]);
      expect(state().suggestions).toHaveLength(1);
    });

    it('clears the list, the picture and the pick together', () => {
      state().setSuggestions('pic', [makeSeg()]);
      state().pick(0);
      state().clearSuggestions();
      expect(state()).toMatchObject({ suggestions: [], suggestionsFor: null, picked: null });
    });
  });

  describe('picture lines', () => {
    const line = { x1: 0, y1: 0, x2: 100, y2: 0, strength: 1 };

    it('starts with none and snapping on', () => {
      expect(state()).toMatchObject({ edges: [], edgesFor: null, edgeSnap: true });
    });

    it('keeps the lines and the picture they belong to, and clears both', () => {
      state().setEdges('pic', [line]);
      expect(state()).toMatchObject({ edges: [line], edgesFor: 'pic' });
      state().clearEdges();
      expect(state()).toMatchObject({ edges: [], edgesFor: null });
    });

    it('keeps them when the suggestions are cleared, and the suggestions when they are cleared', () => {
      state().setEdges('pic', [line]);
      state().setSuggestions('pic', [makeSeg()]);
      state().clearSuggestions();
      expect(state()).toMatchObject({ edges: [line], edgesFor: 'pic' });
      state().setSuggestions('pic', [makeSeg()]);
      state().clearEdges();
      expect(state().suggestions).toHaveLength(1);
    });

    it('switches snapping on and off', () => {
      state().setEdgeSnap(false);
      expect(state().edgeSnap).toBe(false);
      state().setEdgeSnap(true);
      expect(state().edgeSnap).toBe(true);
    });
  });

  it('starts in the normal sensitivity with the panel shut, and keeps what is set', () => {
    expect(state()).toMatchObject({ sensitivity: 'normal', panel: false });
    state().setSensitivity('many');
    state().setPanel(true);
    expect(state()).toMatchObject({ sensitivity: 'many', panel: true });
  });

  it('keeps the visible rectangle as plain data', () => {
    expect(traceView.rect).toBeNull();
  });

  it('hints the next calibration step', () => {
    expect(calibHint({})).toMatch(/one end/);
    expect(calibHint({ a: { x: 0, y: 0 } })).toMatch(/other end/);
    expect(calibHint({ a: { x: 0, y: 0 }, b: { x: 1, y: 0 } })).toMatch(/real distance/);
  });
});
