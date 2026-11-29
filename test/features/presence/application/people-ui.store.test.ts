import { describe, expect, it } from 'vitest';
import { usePeopleUi } from '@/features/presence/application/people-ui.store';

describe('usePeopleUi', () => {
  it('opens and closes the People sheet', () => {
    expect(usePeopleUi.getState().open).toBe(false);
    usePeopleUi.getState().setOpen(true);
    expect(usePeopleUi.getState().open).toBe(true);
    usePeopleUi.getState().setOpen(false);
    expect(usePeopleUi.getState().open).toBe(false);
  });
});
