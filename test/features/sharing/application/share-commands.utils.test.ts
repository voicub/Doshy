import { beforeEach, describe, expect, it } from 'vitest';
import { COMMAND_SLOT } from '@/features/commands/domain/command-slots.constants';
import { useShareUi } from '@/features/sharing/application/share-ui.store';
import {
  shareCommands,
  sharingCommandProvider,
} from '@/features/sharing/application/share-commands.utils';

describe('shareCommands', () => {
  beforeEach(() => useShareUi.getState().close());

  it('offers the list of ways to share and one row for each of them, all under Actions', () => {
    const rows = shareCommands();
    expect(rows.map((r) => r.id)).toEqual([
      'act:share',
      'act:snapshot',
      'act:video',
      'act:link',
      'act:pack',
    ]);
    expect(rows.every((r) => r.group === 'Actions')).toBe(true);
  });

  it('opens the Share dialog on the page of the row that was run', () => {
    const rows = shareCommands();
    rows.find((r) => r.id === 'act:video')?.run();
    expect(useShareUi.getState().page).toBe('video');
    rows.find((r) => r.id === 'act:share')?.run();
    expect(useShareUi.getState().page).toBe('menu');
  });

  it('lists its rows in the share block of the palette', () => {
    const blocks = sharingCommandProvider.blocks(
      {} as Parameters<typeof sharingCommandProvider.blocks>[0],
    );
    expect(blocks).toHaveLength(1);
    expect(blocks[0].slot).toBe(COMMAND_SLOT.share);
    expect(blocks[0].rows).toHaveLength(5);
  });
});
