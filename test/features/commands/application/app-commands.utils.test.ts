import { afterEach, describe, expect, it, vi } from 'vitest';
import { useQuality } from '@/core/lib/quality.store';
import { appCommandProvider } from '@/features/commands/application/app-commands.utils';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';

const rows = (ctx: PaletteContext) => appCommandProvider.blocks(ctx).flatMap((b) => b.rows);
const find = (ctx: PaletteContext, id: string) => {
  const row = rows(ctx).find((r) => r.id === id);
  if (!row) throw new Error(`no row ${id}`);
  return row;
};

afterEach(() => vi.restoreAllMocks());

describe('appCommandProvider', () => {
  it('puts its blocks in the slots the palette always had', () => {
    const slots = appCommandProvider.blocks(makePaletteContext()).map((b) => b.slot);
    expect(slots).toEqual([
      COMMAND_SLOT.ask,
      COMMAND_SLOT.theme,
      COMMAND_SLOT.importAll,
      COMMAND_SLOT.graphics,
      COMMAND_SLOT.quality,
      COMMAND_SLOT.cards,
    ]);
  });

  it('narrows the palette instead of closing it for "Ask Doshy..." and "Open device card..."', () => {
    const narrow = vi.fn();
    const ctx = makePaletteContext({ narrow });
    const ask = find(ctx, 'act:ask');
    const cards = find(ctx, 'act:cards');
    expect([ask.stay, cards.stay]).toEqual([true, true]);
    ask.run();
    cards.run();
    expect(narrow.mock.calls).toEqual([['ask'], ['cards']]);
  });

  it('hands the import and lighting rows to the shell callbacks', () => {
    const ctx = makePaletteContext();
    const { handlers } = ctx;
    find(ctx, 'act:import-all').run();
    find(ctx, 'act:lighting').run();
    expect(handlers.onData).toHaveBeenCalledTimes(1);
    expect(handlers.onGraphics).toHaveBeenCalledTimes(1);
  });

  it('marks the current graphics choice and applies another', () => {
    const choose = vi.spyOn(useQuality.getState(), 'choose').mockImplementation(() => undefined);
    const ctx = makePaletteContext({ quality: 'auto' });
    expect(find(ctx, 'act:graphics:auto')).toMatchObject({
      label: 'Graphics: Automatic',
      meta: 'Current',
    });
    const other = rows(ctx).find(
      (r) =>
        r.id.startsWith('act:graphics:') && r.id !== 'act:graphics:auto' && r.id !== 'act:graphics',
    );
    expect(other?.meta).toBeUndefined();
    other?.run();
    expect(choose).toHaveBeenCalledWith(other?.id.slice('act:graphics:'.length));
  });
});
