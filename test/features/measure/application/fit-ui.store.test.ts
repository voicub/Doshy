import { describe, expect, it } from 'vitest';
import { useFitUi } from '@/features/measure/application/fit-ui.store';

describe('fit ui store', () => {
  it('lets the ghost leave the plan but keeps the piece and its settings for the next try', () => {
    const piece = { kind: 'sofa', label: 'Sofa', w: 2, d: 0.9 };
    useFitUi.getState().set({ piece, turned: true, opens: true, at: { x: 1, y: 2 }, held: true });
    useFitUi.getState().clear();
    expect(useFitUi.getState()).toMatchObject({
      at: null,
      held: false,
      piece,
      turned: true,
      opens: true,
    });
  });
});
