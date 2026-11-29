import { beforeEach, describe, expect, it } from 'vitest';
import { useAnnotateUi } from '@/features/plan-editor/application/annotate-ui.store';
import { DEFAULT_COLOR } from '@/features/plan-editor/domain/annotation-tools.utils';

const get = () => useAnnotateUi.getState();

describe('Notes tool state', () => {
  beforeEach(() => useAnnotateUi.setState(useAnnotateUi.getInitialState(), true));

  it('starts on a cyan note with nothing half done', () => {
    expect(get()).toMatchObject({
      kind: 'note',
      color: DEFAULT_COLOR,
      pin: false,
      sel: null,
      first: null,
      zone: null,
    });
  });

  it('set changes only the given fields', () => {
    get().set({ kind: 'arrow', pin: true });
    expect(get()).toMatchObject({ kind: 'arrow', pin: true, color: DEFAULT_COLOR });
  });

  it('clear forgets the half done arrow and zone but keeps the selection', () => {
    get().set({ first: { x: 1, y: 1 }, zone: { a: { x: 0, y: 0 }, b: { x: 1, y: 1 } }, sel: 'n1' });
    get().clear();
    expect(get()).toMatchObject({ first: null, zone: null, sel: 'n1' });
  });

  it('clear(true) drops the selection too', () => {
    get().set({ first: { x: 1, y: 1 }, sel: 'n1' });
    get().clear(true);
    expect(get()).toMatchObject({ first: null, zone: null, sel: null });
  });
});
