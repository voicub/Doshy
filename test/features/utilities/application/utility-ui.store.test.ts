import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePlan } from '@test/features/plans/domain/plan.fixture';
import { KINDS, MAX_POINTS } from '@/features/utilities/domain/utilities.utils';

// the tool writes through the plan store: a stand-in that records the two actions it calls
const plans = vi.hoisted(() => ({ addUtility: vi.fn(), removeUtility: vi.fn() }));
vi.mock('@/features/plans/application/plans.store', async () => {
  const { create } = await import('zustand');
  return {
    useStore: create(() => ({
      plan: {},
      activeLevel: 'L0',
      addUtility: plans.addUtility,
      removeUtility: plans.removeUtility,
    })),
  };
});

async function load() {
  vi.resetModules();
  const { useStore } = await import('@/features/plans/application/plans.store');
  useStore.setState({ plan: makePlan(), activeLevel: 'L0' }, false);
  return import('@/features/utilities/application/utility-ui.store');
}

const pts = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i, y: 0 }));

describe('the pipe tool state', () => {
  beforeEach(() => {
    plans.addUtility.mockClear();
    plans.removeUtility.mockClear();
  });

  it("starts on cold water with that kind's height and diameter", async () => {
    const { useUtilityUi } = await load();

    expect(useUtilityUi.getState()).toMatchObject({
      kind: 'cold',
      h: KINDS.cold.h,
      width: KINDS.cold.width,
      points: [],
      sel: null,
      placing: null,
    });
  });

  it('picking another kind takes its height and diameter and drops the selection and the pipe being drawn', async () => {
    const { useUtilityUi } = await load();
    useUtilityUi.getState().set({ points: pts(3), sel: 'p1', vertex: 1, placing: 'ut_water_main' });

    useUtilityUi.getState().pick('gas');

    expect(useUtilityUi.getState()).toMatchObject({
      kind: 'gas',
      h: KINDS.gas.h,
      width: KINDS.gas.width,
      points: [],
      sel: null,
      vertex: null,
      placing: null,
    });
  });

  it('finishing a pipe adds it to the plan on the working floor and selects it', async () => {
    const { useUtilityUi, finishUtility } = await load();
    useUtilityUi.getState().set({ points: pts(3) });

    expect(finishUtility()).toBe(true);

    expect(plans.addUtility).toHaveBeenCalledTimes(1);
    const line = plans.addUtility.mock.calls[0][0];
    expect(line).toMatchObject({
      kind: 'cold',
      pts: pts(3),
      h: KINDS.cold.h,
      width: KINDS.cold.width,
    });
    expect(useUtilityUi.getState()).toMatchObject({ points: [], sel: line.id, vertex: null });
  });

  it('keeps a pipe to 40 points', async () => {
    const { useUtilityUi, finishUtility } = await load();
    useUtilityUi.getState().set({ points: pts(MAX_POINTS + 5) });

    finishUtility();

    expect(plans.addUtility.mock.calls[0][0].pts).toHaveLength(MAX_POINTS);
  });

  it('drops a single point without adding a pipe, and does nothing with no points', async () => {
    const { useUtilityUi, finishUtility } = await load();
    expect(finishUtility()).toBe(false);
    useUtilityUi.getState().set({ points: pts(1) });

    expect(finishUtility()).toBe(true);

    expect(plans.addUtility).not.toHaveBeenCalled();
    expect(useUtilityUi.getState().points).toEqual([]);
  });

  it('deleting removes the selected pipe from the plan and clears the selection', async () => {
    const { useUtilityUi, deleteUtility } = await load();
    useUtilityUi.getState().set({ sel: 'p9', vertex: 2 });

    deleteUtility();

    expect(plans.removeUtility).toHaveBeenCalledWith('p9');
    expect(useUtilityUi.getState()).toMatchObject({ sel: null, vertex: null });
  });

  it('deleting with nothing selected removes nothing', async () => {
    const { deleteUtility } = await load();

    deleteUtility();

    expect(plans.removeUtility).not.toHaveBeenCalled();
  });
});
