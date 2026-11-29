import { describe, expect, it, vi } from 'vitest';
import type { PaletteContext } from '@/features/commands/domain/command.model';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';

const setView = vi.hoisted(() => vi.fn());
const show = vi.hoisted(() => vi.fn());
vi.mock('@/features/plans/application/plans.store', () => ({
  useStore: { getState: () => ({ setView }) },
}));
vi.mock('@/features/replay/application/replay.store', () => ({
  useReplay: { getState: () => ({ show }) },
}));

import { replayCommandProvider } from '@/features/replay/application/replay-commands.utils';

describe('the replay command of the palette', () => {
  it('is the history row in the history slot', () => {
    const [block] = replayCommandProvider.blocks({} as PaletteContext);

    expect(block.slot).toBe(COMMAND_SLOT.history);
    expect(block.rows.map((r) => [r.id, r.label, r.meta])).toEqual([
      ['act:history', 'History replay', 'Y'],
    ]);
  });

  it('running it goes live then shows the replay', () => {
    replayCommandProvider.blocks({} as PaletteContext)[0].rows[0].run();

    expect(setView).toHaveBeenCalledWith('live');
    expect(show).toHaveBeenCalledTimes(1);
    expect(setView.mock.invocationCallOrder[0]).toBeLessThan(show.mock.invocationCallOrder[0]);
  });
});
