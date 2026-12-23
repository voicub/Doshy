import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '@/features/plans/application/plans.store';
import type { Plan } from '@/features/plans/domain/plan.model';
import { openRackView } from '@/features/racks/application/rack-commands.utils';
import {
  askRackDelete,
  heldCount,
  useRackDelete,
} from '@/features/racks/application/rack-delete.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';
import { rackAdd, rackEdit, rackPatch } from '@/features/racks/application/use-rack-edit';
import { setReplaying } from '@/features/replay/domain/replay-gate.utils';
import { moveGear, removeGear } from '@/features/racks/domain/rack-ops.utils';
import { syncMounts } from '@/features/racks/domain/rack-layout.utils';
import { emptyPlan, gearItem, rackItem } from '@test/features/racks/domain/rack-core.fixture';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

const RACK = 'rk_cab_42u_800x1000';
const plan = (): Plan =>
  syncMounts(
    emptyPlan([
      rackItem('rack', RACK, 2, 3),
      rackItem('empty', RACK, 5, 3),
      gearItem('sw', 'rg_switch_24', { rack: 'rack', u: 40 }),
      gearItem('nas', 'rg_nas_2u_8bay', { rack: 'rack', u: 10 }),
    ]),
  );

function load() {
  useStore.setState(useStore.getInitialState(), true);
  useStore.setState({ plan: plan() });
  useRackUi.setState({ open: null, selected: null, face: 'front', doorShut: false });
  useRackDelete.setState({ id: null });
}

describe('the Rack panel actions on the plan store', () => {
  beforeEach(() => {
    vi.useFakeTimers(); // the persisted store schedules its save with a timer
    load();
  });
  afterEach(() => {
    setReplaying(false);
    vi.useRealTimers();
  });

  it('a move through rackEdit is one undo step', () => {
    expect(rackEdit((p) => moveGear(p, 'nas', { u: 20 }))).toBe(true);
    expect(useStore.getState().plan.items.find((i) => i.id === 'nas')?.mount?.u).toBe(20);
    useStore.getState().undo();
    expect(useStore.getState().plan.items.find((i) => i.id === 'nas')?.mount?.u).toBe(10);
  });

  it('a move that does not fit is refused and changes nothing', () => {
    const before = useStore.getState().plan;
    expect(rackEdit((p) => moveGear(p, 'nas', { u: 40 }))).toBe(false);
    expect(useStore.getState().plan).toBe(before);
  });

  it('an edit that finds nothing to change is a quiet success', () => {
    const before = useStore.getState().plan;
    expect(rackEdit((p) => moveGear(p, 'nas', { u: 10 }))).toBe(true);
    expect(useStore.getState().plan).toBe(before);
  });

  it('nothing is edited while a past moment is replayed', () => {
    setReplaying(true);
    const before = useStore.getState().plan;
    expect(rackEdit((p) => removeGear(p, 'nas'))).toBe(false);
    expect(rackPatch('sw', { entity: 'switch.sw' })).toBe(false);
    expect(rackAdd('rack', 'rg_server_1u', { u: 20 })).toBeNull();
    expect(useStore.getState().plan).toBe(before);
  });

  it('adding returns the id of the new piece, mounted where it was asked, or null when it does not fit', () => {
    const id = rackAdd('rack', 'rg_server_1u', { u: 20, face: 'front' });
    expect(id).toBeTruthy();
    expect(useStore.getState().plan.items.find((i) => i.id === id)?.mount).toEqual({
      rack: 'rack',
      u: 20,
      face: 'front',
    });
    expect(rackAdd('rack', 'rg_server_1u', { u: 20, face: 'front' })).toBeNull();
  });

  it('a patch of an item is one undo step', () => {
    expect(rackPatch('sw', { gear: { label: 'Core switch' }, entity: 'switch.sw' })).toBe(true);
    const sw = () => useStore.getState().plan.items.find((i) => i.id === 'sw');
    expect(sw()?.gear?.label).toBe('Core switch');
    useStore.getState().undo();
    expect(sw()?.gear).toBeUndefined();
    expect(sw()?.entity).toBeUndefined();
  });

  it('opening a rack turns to the Live view and opens the panel on it, with the door not shut', () => {
    useStore.setState({ view: 'plan' });
    useRackUi.setState({ doorShut: true });
    openRackView('rack');
    expect(useStore.getState().view).toBe('live');
    expect(useRackUi.getState()).toMatchObject({ open: 'rack', doorShut: false });
    openRackView('gone');
    expect(useRackUi.getState().open).toBe('rack');
  });

  it('closing the rack lets the door be a view door again', () => {
    useRackUi.getState().openRack('rack');
    useRackUi.getState().setDoorShut(true);
    useRackUi.getState().closeRack();
    expect(useRackUi.getState()).toMatchObject({ open: null, doorShut: false });
  });
});

describe('deleting a rack that holds equipment', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    load();
  });
  afterEach(() => vi.useRealTimers());

  it('asks first: the dialog opens and the plan keeps the rack and its equipment', () => {
    const before = useStore.getState().plan;
    useStore.getState().remove('item', 'rack');
    expect(useRackDelete.getState().id).toBe('rack');
    expect(useStore.getState().plan).toBe(before);
    expect(heldCount(before, 'rack')).toBe(2);
  });

  it('an empty rack is removed at once, and a piece of equipment never asks', () => {
    expect(askRackDelete(useStore.getState().plan, 'empty')).toBe(false);
    useStore.getState().remove('item', 'empty');
    expect(useStore.getState().plan.items.some((i) => i.id === 'empty')).toBe(false);
    useStore.getState().remove('item', 'sw');
    expect(useRackDelete.getState().id).toBeNull();
    expect(useStore.getState().plan.items.some((i) => i.id === 'sw')).toBe(false);
  });
});
