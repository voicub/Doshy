import { afterEach, describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { useExploded } from '@/core/lib/exploded.store';
import { toolById } from '@/features/tools/application/tool-registry.store';
import { toolsCommandProvider } from '@/features/tools/application/tools-commands.utils';
import '@/app/_shell/tools.registry';

// Every store resolves its repositories when it loads; nothing here calls them, so an inert stand-in is enough.
vi.mock('@/core/di/container', () => {
  const inert: unknown = new Proxy(() => undefined, { get: () => inert, apply: () => inert });
  return { getInjection: () => inert, registerModule: () => undefined };
});

describe('the Exploded view tool', () => {
  afterEach(() => useExploded.getState().setAmount(0));

  it('is registered for the 3D modes with the O key', () => {
    const tool = toolById('exploded');

    expect(tool?.hotkey).toBe('O');
    expect(tool?.modes).toEqual(['live', 'furniture', 'ha']);
    expect(tool?.group).toBe('explore');
  });

  it('has a palette row that turns the view on and off', () => {
    const row = toolsCommandProvider
      .blocks(makePaletteContext())[0]
      .rows.find((r) => r.id === 'act:exploded');
    const tool = toolById('exploded');

    expect(row?.label).toBe('Exploded view');
    expect(row?.hay).toContain('exploded');
    tool?.run?.('open');
    expect(useExploded.getState().amount).toBeGreaterThan(0);
    tool?.run?.('open');
    expect(useExploded.getState().amount).toBe(0);
  });
});
