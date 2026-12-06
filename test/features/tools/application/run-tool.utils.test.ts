import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ToolDef, ToolIcon, ToolShell } from '@/features/tools/application/tool.model';

const store = vi.hoisted(() => ({ view: 'live', setView: vi.fn() }));
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => store },
}));

import { runTool } from '@/features/tools/application/run-tool.utils';

const icon: ToolIcon = () => null;
const base: ToolDef = { id: 't', label: 'T', hint: 'h', icon, group: 'home' };
const shell = (): ToolShell => ({ isOpen: vi.fn(), open: vi.fn(), toggle: vi.fn() });

beforeEach(() => {
  vi.useFakeTimers();
  store.view = 'live';
  store.setView.mockReset();
});
afterEach(() => vi.useRealTimers());

describe('runTool', () => {
  it('toggles a shell panel from the bar and opens it from the palette', () => {
    const s = shell();
    const tool = { ...base, panel: 'climate' } as const;
    runTool(tool, s, 'toggle');
    runTool(tool, s, 'open');
    expect(s.toggle).toHaveBeenCalledWith('climate');
    expect(s.open).toHaveBeenCalledWith('climate');
  });

  it('runs a tool of its own and tells it how it was asked', () => {
    const run = vi.fn();
    runTool({ ...base, run }, shell(), 'open');
    expect(run).toHaveBeenCalledWith('open');
  });

  it('switches to the tool first mode when it does not show in this one, and opens it once the change has settled', () => {
    const s = shell();
    store.view = 'plan';
    runTool({ ...base, modes: ['live'], panel: 'stats' }, s, 'open');
    expect(store.setView).toHaveBeenCalledWith('live');
    expect(s.open).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(s.open).toHaveBeenCalledWith('stats');
  });

  it('does not switch mode when the tool shows in the current one', () => {
    store.view = 'ha';
    runTool({ ...base, modes: ['live', 'ha'], run: vi.fn() }, shell(), 'toggle');
    expect(store.setView).not.toHaveBeenCalled();
  });
});
