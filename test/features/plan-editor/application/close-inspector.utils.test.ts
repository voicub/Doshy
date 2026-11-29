import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeInspector } from '@/features/plan-editor/application/close-inspector.utils';
import { useEditUi } from '@/features/plan-editor/application/edit.store';
import { useStore } from '@/features/plans/application/plans.store';
import { makePlan, makeWall } from '@test/features/plans/domain/plan.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
vi.mock('@/core/services/db/db-storage.utils', () => ({
  dbStorage: () => ({
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
    bind: () => undefined,
  }),
}));

/** The page's viewport class (`data-vp` on the root element). */
const viewport = (vp: string) =>
  vi.stubGlobal('document', { documentElement: { dataset: { vp } } });

describe('closeInspector', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ plan: makePlan({ walls: [makeWall()] }) });
    useStore.setState({ view: 'plan', sel: { type: 'wall', id: 'w1' } });
    useEditUi.setState({ inspectorOpen: true });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(['tiny', 'small'])('keeps the selection and closes the sheet on a %s screen', (vp) => {
    viewport(vp);
    closeInspector();
    expect(useEditUi.getState().inspectorOpen).toBe(false);
    expect(useStore.getState().sel).toEqual({ type: 'wall', id: 'w1' });
  });

  it('deselects on a regular screen and leaves the sheet flag alone', () => {
    viewport('regular');
    closeInspector();
    expect(useStore.getState().sel).toBeNull();
    expect(useEditUi.getState().inspectorOpen).toBe(true);
  });

  it('deselects in Home Assistant mode even on a compact screen', () => {
    viewport('small');
    useStore.setState({ view: 'ha' });
    closeInspector();
    expect(useStore.getState().sel).toBeNull();
  });

  it('deselects when nothing is selected to keep', () => {
    viewport('small');
    useStore.setState({ sel: null });
    closeInspector();
    expect(useEditUi.getState().inspectorOpen).toBe(true);
  });
});
