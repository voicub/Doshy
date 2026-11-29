import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAINTENANCE_EVENT,
  openMaintenance,
  useMaintenanceUi,
} from '@/features/maintenance/application/maintenance-ui.store';

const initial = useMaintenanceUi.getState();
beforeEach(() => useMaintenanceUi.setState(initial, true));
afterEach(() => vi.unstubAllGlobals());

describe('useMaintenanceUi', () => {
  it('starts closed with an empty board', () => {
    expect(useMaintenanceUi.getState()).toMatchObject({
      n: 0,
      open: false,
      board: { items: [], hidden: [], counts: { now: 0, soon: 0, later: 0, healthy: 0 } },
    });
  });

  it('show counts one more request and remembers the task to open on', () => {
    useMaintenanceUi.getState().show('t1');
    useMaintenanceUi.getState().show();
    expect(useMaintenanceUi.getState().n).toBe(2);
    expect(useMaintenanceUi.getState().taskId).toBeUndefined();
    useMaintenanceUi.getState().show('t2');
    expect(useMaintenanceUi.getState()).toMatchObject({ n: 3, taskId: 't2' });
  });

  it('show does not open by itself: the panel host does when it sees a new request', () => {
    useMaintenanceUi.getState().show('t1');
    expect(useMaintenanceUi.getState().open).toBe(false);
  });
});

describe('openMaintenance', () => {
  it('announces the request on the document with the task id', () => {
    const target = new EventTarget();
    vi.stubGlobal('document', target);
    const seen: unknown[] = [];
    target.addEventListener(MAINTENANCE_EVENT, (e) => seen.push((e as CustomEvent).detail));
    openMaintenance('t9');
    openMaintenance();
    expect(seen).toEqual([{ taskId: 't9' }, { taskId: undefined }]);
  });

  it('uses the event name the left panel listens for', () => {
    expect(MAINTENANCE_EVENT).toBe('housey:maintenance');
  });
});
