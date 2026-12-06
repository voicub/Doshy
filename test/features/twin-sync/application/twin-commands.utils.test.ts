import { describe, expect, it } from 'vitest';
import { twinCommandProvider } from '@/features/twin-sync/application/twin-commands.utils';
import { useTwinUi } from '@/features/twin-sync/application/twin-ui.store';

describe('the twin in the command palette', () => {
  it('has a row for the sync, opening its tab', () => {
    const rows = twinCommandProvider.blocks({} as never).flatMap((b) => b.rows);
    expect(rows.map((r) => r.label)).toEqual(['Sync plan from Home Assistant']);
    rows[0].run();
    expect(useTwinUi.getState()).toMatchObject({ tab: 'sync', n: 1 });
  });
});
