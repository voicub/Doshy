import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Plan = { id: number; haConnection: string | null };
const plan = (id: number, haConnection: string | null) => ({ id, haConnection }) as never;

/** A fresh plan state and a fresh adapter per test (both keep module level state). `browser`: a page that waits for the plan list. */
async function load(browser = true) {
  vi.resetModules();
  if (browser) vi.stubGlobal('window', {});
  const { publish } = await import('@/features/plans/domain/plan-state.utils');
  const { HomeScopeService, KNOWN_FALLBACK_MS } =
    await import('@/features/homes/application/home-scope.service');
  const scope = new HomeScopeService();
  const show = (id: number, list: Plan[]) =>
    publish({ id, list: list as never[], status: 'ready' });
  return { scope, publish, show, KNOWN_FALLBACK_MS };
}

describe('HomeScopeService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('knows the main home at once where there is no plan list to wait for', async () => {
    const { scope } = await load(false);
    await scope.whenKnown();
    expect(scope.current()).toBeNull();
    expect(scope.headers()).toEqual({});
  });

  it('keeps requests waiting until the plan on screen says which home it shows', async () => {
    const { scope, show } = await load();
    let released = false;
    void scope.whenKnown().then(() => (released = true));
    await vi.advanceTimersByTimeAsync(10);
    expect(released).toBe(false);
    show(2, [plan(1, null), plan(2, 'cabin')]);
    await vi.advanceTimersByTimeAsync(0);
    expect(released).toBe(true);
    expect(scope.current()).toBe('cabin');
    expect(scope.headers()).toEqual({ 'X-Doshy-Home': 'cabin' });
  });

  it('assumes the main home when no plan ever says (offline at start)', async () => {
    const { scope, KNOWN_FALLBACK_MS } = await load();
    let released = false;
    void scope.whenKnown().then(() => (released = true));
    await vi.advanceTimersByTimeAsync(KNOWN_FALLBACK_MS - 1);
    expect(released).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(released).toBe(true);
    expect(scope.current()).toBeNull();
  });

  it('does not decide while the first sync is booting or a plan is switching', async () => {
    const { scope, publish, show } = await load();
    show(1, [plan(1, 'cabin'), plan(2, null)]);
    publish({ id: 2, status: 'switching' });
    expect(scope.current()).toBe('cabin');
    publish({ status: 'ready' });
    expect(scope.current()).toBeNull();
    publish({ id: 1, status: 'booting' });
    expect(scope.current()).toBeNull();
  });

  it('tells the listeners only when another home comes on screen', async () => {
    const { scope, show } = await load();
    const heard: (string | null)[] = [];
    const off = scope.onChange((id) => heard.push(id));
    show(1, [plan(1, 'cabin'), plan(2, 'cabin'), plan(3, null)]);
    show(2, [plan(1, 'cabin'), plan(2, 'cabin'), plan(3, null)]); // another plan of the same home
    show(3, [plan(1, 'cabin'), plan(2, 'cabin'), plan(3, null)]);
    off();
    show(1, [plan(1, 'cabin')]);
    expect(heard).toEqual(['cabin', null]);
  });

  it('follows a pinned home instead of the plan on screen', async () => {
    const { scope, show } = await load();
    const heard: (string | null)[] = [];
    scope.onChange((id) => heard.push(id));
    scope.pin('garage');
    show(1, [plan(1, 'cabin')]);
    expect(scope.current()).toBe('garage');
    expect(heard).toEqual(['garage']);
  });

  it('releases the waiting requests when a page pins its home', async () => {
    const { scope } = await load();
    let released = false;
    void scope.whenKnown().then(() => (released = true));
    scope.pin(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(released).toBe(true);
  });
});
