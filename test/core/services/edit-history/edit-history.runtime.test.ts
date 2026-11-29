import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IEditHistory } from '@/core/services/edit-history/edit-history.service.interface';

/** A history that counts the steps it opens: it opens one unless one is open. */
function makeHistory(): IEditHistory & { open: boolean; opened: number; closed: number } {
  const h = {
    open: false,
    opened: 0,
    closed: 0,
    begin() {
      if (h.open) return false;
      h.open = true;
      h.opened++;
      return true;
    },
    end() {
      h.open = false;
      h.closed++;
    },
  };
  return h;
}

const load = () => import('@/core/services/edit-history/edit-history.runtime');

describe('edit history runtime', () => {
  beforeEach(() => vi.resetModules()); // the binding is module state: each test starts unbound

  it('never opens a step while nothing is bound', async () => {
    const { editHistory } = await load();
    expect(editHistory.begin()).toBe(false);
    expect(() => editHistory.end()).not.toThrow();
  });

  it('hands begin and end to what is bound', async () => {
    const { bindEditHistory, editHistory } = await load();
    const history = makeHistory();
    bindEditHistory(history);
    expect(editHistory.begin()).toBe(true);
    expect(history.open).toBe(true);
    editHistory.end();
    expect(history.open).toBe(false);
    expect([history.opened, history.closed]).toEqual([1, 1]);
  });

  it('says so when a step is already open, so the caller does not close it', async () => {
    const { bindEditHistory, editHistory } = await load();
    const history = makeHistory();
    bindEditHistory(history);
    editHistory.begin();
    expect(editHistory.begin()).toBe(false);
  });

  it('follows a later binding, as the store binds when its module loads', async () => {
    const { bindEditHistory, editHistory } = await load();
    const first = makeHistory();
    const second = makeHistory();
    bindEditHistory(first);
    bindEditHistory(second);
    editHistory.begin();
    expect([first.opened, second.opened]).toEqual([0, 1]);
  });
});
