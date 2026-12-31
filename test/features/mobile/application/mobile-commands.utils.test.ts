import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makePaletteContext } from '@test/features/commands/domain/palette-context.fixture';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import type { MobileSummary } from '@/features/mobile/domain/mobile-dashboard.model';
import { mobileCommandProvider } from '@/features/mobile/application/mobile-commands.utils';
import { useMobile } from '@/features/mobile/application/mobile-dashboards.store';
import { useMobileConfigUi } from '@/features/mobile/application/mobile-config-ui.store';

const mocks = vi.hoisted(() => ({ init: vi.fn(), release: vi.fn() }));
vi.mock('@/features/mobile/application/mobile-dashboards.store', async () => {
  const { create } = await import('zustand');
  return {
    useMobile: create<{ list: MobileSummary[] | null }>(() => ({ list: null })),
    retainMobileDashboards: () => {
      mocks.init();
      return mocks.release;
    },
  };
});

const summary = (id: number, name: string, cards: number) => ({ id, name, cards }) as MobileSummary;

describe('mobileCommandProvider', () => {
  beforeEach(() => {
    mocks.init.mockClear();
    mocks.release.mockClear();
    useMobile.setState({ list: null });
  });

  it('with no dashboards offers the list and the new row in the mobile slot', () => {
    const blocks = mobileCommandProvider.blocks(makePaletteContext());

    expect(blocks.map((b) => b.slot)).toEqual([COMMAND_SLOT.mobile]);
    expect(blocks[0].rows.map((r) => r.id)).toEqual(['mobile:list', 'mobile:new']);
  });

  it('adds an Edit row per dashboard, counting its cards', () => {
    useMobile.setState({ list: [summary(1, 'Home', 1), summary(2, 'Garage', 3)] });

    const rows = mobileCommandProvider.blocks(makePaletteContext())[0].rows;

    expect(rows.slice(2).map((r) => [r.id, r.label, r.meta])).toEqual([
      ['mobile:edit:1', 'Edit mobile dashboard: Home', '1 card'],
      ['mobile:edit:2', 'Edit mobile dashboard: Garage', '3 cards'],
    ]);
  });

  it('running a row opens the configurator on it', () => {
    const show = vi.spyOn(useMobileConfigUi.getState(), 'show').mockImplementation(() => undefined);
    useMobile.setState({ list: [summary(7, 'Home', 1)] });
    const rows = mobileCommandProvider.blocks(makePaletteContext())[0].rows;

    rows[0].run();
    rows[1].run();
    rows[2].run();

    expect(show.mock.calls).toEqual([[], [{ do: 'new' }], [{ do: 'edit', id: 7 }]]);
  });

  it('watch loads the dashboards once, notifies when the list changes and stops on cleanup', () => {
    const notify = vi.fn();

    const stop = mobileCommandProvider.watch?.(notify);
    useMobile.setState({ list: [summary(1, 'Home', 1)] });
    stop?.();
    useMobile.setState({ list: [] });

    expect(mocks.init).toHaveBeenCalledTimes(1);
    expect(mocks.release).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('watch ignores store changes that leave the list alone', () => {
    const notify = vi.fn();
    const stop = mobileCommandProvider.watch?.(notify);

    useMobile.setState((s) => ({ ...s }));
    stop?.();

    expect(notify).not.toHaveBeenCalled();
  });
});
