import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { importIntoRack, linkRackDoor } from '@/features/racks/application/use-rack-import';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { buildCandidates, linkedEntityIds } from '@/features/racks/domain/rack-import.utils';
import { previewImport } from '@/features/racks/domain/rack-import-preview.utils';
import { defaultPicks, placeOrder } from '@/features/racks/domain/rack-import-view.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { mountedIn } from '@/features/racks/domain/rack-ops.utils';
import { setReplaying } from '@/features/replay/domain/replay-gate.utils';
import { emptyPlan, gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';
import { REGISTRY, STATES } from '@test/features/racks/domain/rack-import.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const homelab = (): Plan =>
  syncMounts(
    emptyPlan([
      rackItem('r', 'rk_cab_42u_800x1000', 2, 3, 0, { gear: { label: 'Main rack' } }),
      gearItem(
        'keep',
        'rg_server_2u',
        { rack: 'r', u: 20 },
        { entity: 'device_tracker.ubuntu_server' },
      ),
    ]),
  );

function load() {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: homelab() });
  useRackUi.setState({ open: null, selected: null });
}
const lines = () => {
  const plan = useStore.getState().plan;
  const c = buildCandidates(STATES, REGISTRY, linkedEntityIds(plan));
  const picks = defaultPicks(c);
  return previewImport(plan, 'r', c, picks, placeOrder(c, picks, 'top', [])).lines;
};

describe('importing into a rack', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    load();
  });
  afterEach(() => {
    setReplaying(false);
    vi.useRealTimers();
  });

  it('adds every previewed device as ONE undo step and selects the first one', () => {
    const before = useStore.getState().plan;
    const l = lines();
    const out = importIntoRack('r', l);
    expect(out).toEqual({ ids: expect.any(Array), left: 0 });
    expect(out?.ids).toHaveLength(l.length);
    const after = useStore.getState().plan;
    expect(mountedIn(after, 'r')).toHaveLength(mountedIn(before, 'r').length + l.length);
    expect(after.items.find((i) => i.id === 'keep')).toEqual(
      before.items.find((i) => i.id === 'keep'),
    );
    expect(useRackUi.getState().selected).toBe(out?.ids[0]);
    expect(useRackUi.getState().open).toBe('r');
    useStore.getState().undo();
    expect(useStore.getState().plan.items.map((i) => i.id)).toEqual(before.items.map((i) => i.id));
  });

  it('running it twice adds nothing the second time', () => {
    importIntoRack('r', lines());
    const once = useStore.getState().plan;
    expect(lines()).toEqual([]);
    expect(importIntoRack('r', lines())).toBeNull();
    expect(useStore.getState().plan).toBe(once);
  });

  it('does nothing while a past moment is shown', () => {
    const before = useStore.getState().plan;
    const l = lines();
    setReplaying(true);
    expect(importIntoRack('r', l)).toBeNull();
    expect(linkRackDoor('r', 'binary_sensor.rack_door')).toBe(false);
    expect(useStore.getState().plan).toBe(before);
  });

  it('links a door contact in one undo step, and only when the rack has none', () => {
    expect(linkRackDoor('r', 'binary_sensor.rack_door')).toBe(true);
    const door = (): string | undefined =>
      useStore.getState().plan.items.find((i) => i.id === 'r')?.rack?.door;
    expect(door()).toBe('binary_sensor.rack_door');
    expect(linkRackDoor('r', 'binary_sensor.other')).toBe(false);
    expect(door()).toBe('binary_sensor.rack_door');
    useStore.getState().undo();
    expect(door()).toBeUndefined();
  });
});
