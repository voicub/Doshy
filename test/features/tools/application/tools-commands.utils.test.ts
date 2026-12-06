import { describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { SUGGESTED_IDS } from '@/features/commands/domain/command-start.utils';
import { useToolRegistry } from '@/features/tools/application/tool-registry.store';
import { toolsCommandProvider } from '@/features/tools/application/tools-commands.utils';
import '@/app/_shell/tools.registry';

// Every store resolves its repositories when it loads; the rows never call them, so an inert stand-in is enough here.
vi.mock('@/core/di/container', () => {
  const inert: unknown = new Proxy(() => undefined, { get: () => inert, apply: () => inert });
  return { getInjection: () => inert, registerModule: () => undefined };
});

const tools = () => useToolRegistry.getState().tools;

describe('toolsCommandProvider', () => {
  it('puts every row in the tools slot as one block', () => {
    const blocks = toolsCommandProvider.blocks(makePaletteContext());

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.tools]);
  });

  it('has one act:<id> row for each tool the palette lists, in registry order, and none for the others', () => {
    const rows = toolsCommandProvider.blocks(makePaletteContext())[0].rows;

    expect(rows.map((r) => r.id)).toEqual(
      tools()
        .filter((t) => t.palette !== false)
        .map((t) => `act:${t.id}`),
    );
    for (const t of tools().filter((x) => x.palette === false))
      expect(rows.some((r) => r.id === `act:${t.id}`)).toBe(false);
  });

  it('running a row hands the tool id to onTool', () => {
    const ctx = makePaletteContext();
    const rows = toolsCommandProvider.blocks(ctx)[0].rows;

    for (const r of rows) r.run();

    expect(vi.mocked(ctx.handlers.onTool).mock.calls).toEqual(
      rows.map((r) => [r.id.slice('act:'.length)]),
    );
  });

  it('has every row the empty palette suggests', () => {
    const ids = toolsCommandProvider.blocks(makePaletteContext())[0].rows.map((r) => r.id);

    for (const id of SUGGESTED_IDS) expect(ids).toContain(id);
  });
});
