import { beforeEach, describe, expect, it } from 'vitest';
import { useShareUi } from '@/features/sharing/application/share-ui.store';

describe('useShareUi', () => {
  beforeEach(() => useShareUi.getState().close());

  it('is closed until something asks for it', () => {
    expect(useShareUi.getState()).toMatchObject({ page: null, planId: null });
  });

  it('opens on the list of things to share by default', () => {
    useShareUi.getState().show();
    expect(useShareUi.getState()).toMatchObject({ page: 'menu', planId: null });
  });

  it('opens straight on a page and remembers the plan a link is about', () => {
    useShareUi.getState().show('link', 7);
    expect(useShareUi.getState()).toMatchObject({ page: 'link', planId: 7 });
  });

  it('moves between pages without forgetting the plan, and forgets it on close', () => {
    useShareUi.getState().show('link', 7);
    useShareUi.getState().setPage('menu');
    expect(useShareUi.getState()).toMatchObject({ page: 'menu', planId: 7 });
    useShareUi.getState().close();
    expect(useShareUi.getState()).toMatchObject({ page: null, planId: null });
  });
});
