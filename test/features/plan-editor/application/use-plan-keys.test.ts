import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerEscapeClaim } from '@/core/utils/escape-claim.utils';
import { usePlanKeys, type PlanActions } from '@/features/plan-editor/application/use-plan-keys';
import { useStore } from '@/features/plans/application/plans.store';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);
// the hook is one effect: run it where it is called
vi.mock('react', () => ({ useEffect: (fn: () => void) => void fn() }));

const handlers: Record<string, (e: KeyboardEvent) => void> = {};
const actions: PlanActions = { finish: vi.fn(), fit: vi.fn(), finishLine: vi.fn() };
const setWallStart = vi.fn();

function pressEscape(extra: Partial<KeyboardEvent> = {}) {
  handlers.keydown({
    key: 'Escape',
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    target: null,
    preventDefault: () => undefined,
    ...extra,
  } as KeyboardEvent);
}

describe('plan keys: Escape', () => {
  beforeEach(() => {
    vi.stubGlobal('Element', class {});
    vi.stubGlobal('window', {
      addEventListener: (type: string, h: (e: KeyboardEvent) => void) => (handlers[type] = h),
      removeEventListener: () => undefined,
    });
    vi.mocked(actions.finish).mockClear();
    setWallStart.mockClear();
    useStore.setState(useStore.getInitialState(), true);
    useStore.setState({ view: 'plan', tool: 'wall' });
    usePlanKeys({ current: actions }, { current: null }, () => undefined, setWallStart);
  });

  it('ends the gesture, the wall chain and the tool', () => {
    pressEscape();
    expect(actions.finish).toHaveBeenCalled();
    expect(setWallStart).toHaveBeenCalledWith(null);
    expect(useStore.getState().tool).toBe('select');
  });

  it('leaves the tool alone while a panel or dialog takes the key', () => {
    const release = registerEscapeClaim(() => true);
    pressEscape();
    expect(useStore.getState().tool).toBe('wall');
    expect(actions.finish).not.toHaveBeenCalled();
    release();
  });

  it('leaves the tool alone when a field or menu already used the key', () => {
    pressEscape({ defaultPrevented: true });
    expect(useStore.getState().tool).toBe('wall');
  });
});
