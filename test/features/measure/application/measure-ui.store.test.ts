import { beforeEach, describe, expect, it } from 'vitest';
import { closeArea, useMeasureUi } from '@/features/measure/application/measure-ui.store';

const square = [
  { x: 0, y: 0 },
  { x: 2, y: 0 },
  { x: 2, y: 2 },
  { x: 0, y: 2 },
];

describe('measure ui store', () => {
  beforeEach(() => {
    useMeasureUi.setState({
      mode: 'distance',
      first: null,
      measures: [],
      areas: [],
      draft: [],
      roomId: null,
    });
  });

  it('forgets what is half done but keeps what was measured', () => {
    const kept = { id: 'm1', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, level: 'l1' };
    useMeasureUi
      .getState()
      .set({ first: { x: 1, y: 1 }, draft: square, roomId: 'r', measures: [kept] });
    useMeasureUi.getState().clear();
    expect(useMeasureUi.getState()).toMatchObject({
      first: null,
      draft: [],
      roomId: null,
      measures: [kept],
    });
  });

  it('closes a drawn polygon into a kept area on its level and empties the draft', () => {
    useMeasureUi.getState().set({ draft: square });
    closeArea('l2');
    const s = useMeasureUi.getState();
    expect(s.draft).toEqual([]);
    expect(s.areas).toHaveLength(1);
    expect(s.areas[0]).toMatchObject({ level: 'l2', pts: square });
    expect(s.areas[0].id).toMatch(/\S/);
  });

  it('closes nothing under three points', () => {
    useMeasureUi.getState().set({ draft: square.slice(0, 2) });
    closeArea('l1');
    expect(useMeasureUi.getState().areas).toEqual([]);
    expect(useMeasureUi.getState().draft).toHaveLength(2);
  });

  it('remembers only the eight newest areas, newest first', () => {
    for (let i = 0; i < 10; i++) {
      useMeasureUi.getState().set({ draft: square });
      closeArea(`l${i}`);
    }
    const levels = useMeasureUi.getState().areas.map((a) => a.level);
    expect(levels).toHaveLength(8);
    expect(levels[0]).toBe('l9');
    expect(levels[7]).toBe('l2');
  });
});
