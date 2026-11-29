import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  makeHandlers,
  makePaletteContext,
} from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { daylightCommandProvider } from '@/features/daylight/application/daylight-commands.utils';
import { useStore } from '@/features/plans/application/plans.store';

describe('daylightCommandProvider', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const row = (handler: () => void) => {
    const [block] = daylightCommandProvider.blocks(
      makePaletteContext({ handlers: makeHandlers({ onDaylight: handler }) }),
    );
    return { block, run: block.rows[0].run };
  };

  it('adds the daylight row in its slot', () => {
    const { block } = row(vi.fn());

    expect(block.slot).toBe(COMMAND_SLOT.daylight);
    expect(block.rows.map((r) => [r.id, r.group, r.label, r.meta])).toEqual([
      ['act:daylight', 'Actions', 'Sunlight in this room...', 'Sun path, hours of direct sun'],
    ]);
  });

  it.each(['plan', 'live'] as const)('calls the handler at once when the view is %s', (view) => {
    const handler = vi.fn();
    useStore.getState().setView(view);

    row(handler).run();

    expect(handler).toHaveBeenCalledTimes(1);
    expect(useStore.getState().view).toBe(view);
  });

  it('switches to live first and calls the handler once the change has settled', () => {
    const handler = vi.fn();
    useStore.getState().setView('furniture');

    row(handler).run();

    expect(useStore.getState().view).toBe('live');
    expect(handler).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
