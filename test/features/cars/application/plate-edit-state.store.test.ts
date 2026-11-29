import { beforeEach, describe, expect, it } from 'vitest';
import { usePlateEdit } from '@/features/cars/application/plate-edit-state.store';

beforeEach(() => usePlateEdit.setState({ editing: null, own: [] }));

describe('usePlateEdit', () => {
  it('says which plate the inspector has open, and clears it', () => {
    usePlateEdit.getState().setEditing({ id: 'item1', end: 'rear' });
    expect(usePlateEdit.getState().editing).toEqual({ id: 'item1', end: 'rear' });

    usePlateEdit.getState().setEditing(null);
    expect(usePlateEdit.getState().editing).toBeNull();
  });

  it('lists the models that carry a plate of their own, once each', () => {
    const { setOwn } = usePlateEdit.getState();
    setOwn('model-a', true);
    setOwn('model-a', true);
    setOwn('model-b', true);
    expect(usePlateEdit.getState().own).toEqual(['model-a', 'model-b']);

    setOwn('model-a', false);
    expect(usePlateEdit.getState().own).toEqual(['model-b']);
  });

  it('keeps the same list when nothing changed, so nothing redraws', () => {
    usePlateEdit.getState().setOwn('model-a', true);
    const before = usePlateEdit.getState().own;

    usePlateEdit.getState().setOwn('model-a', true);
    usePlateEdit.getState().setOwn('model-z', false);

    expect(usePlateEdit.getState().own).toBe(before);
  });
});
