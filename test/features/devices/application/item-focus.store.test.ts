import { beforeEach, describe, expect, it } from 'vitest';
import { useItemFocus } from '@/features/devices/application/item-focus.store';

beforeEach(() => useItemFocus.setState({ hover: null, pulse: null, frame: null }));

describe('useItemFocus', () => {
  it('starts with nothing focused', () => {
    expect(useItemFocus.getState()).toMatchObject({ hover: null, pulse: null, frame: null });
  });

  it('sets and clears the hover', () => {
    useItemFocus.getState().setHover('a');
    expect(useItemFocus.getState().hover).toBe('a');
    useItemFocus.getState().setHover(null);
    expect(useItemFocus.getState().hover).toBeNull();
  });

  it('pulses an item and counts up for the same id', () => {
    useItemFocus.getState().pulseItem('a');
    expect(useItemFocus.getState().pulse).toEqual({ id: 'a', n: 1 });
    useItemFocus.getState().pulseItem('a');
    expect(useItemFocus.getState().pulse).toEqual({ id: 'a', n: 2 });
    useItemFocus.getState().pulseItem('b');
    expect(useItemFocus.getState().pulse).toEqual({ id: 'b', n: 3 });
  });

  it('frames an item and pulses it', () => {
    useItemFocus.getState().frameItem('a');
    expect(useItemFocus.getState().frame).toEqual({ id: 'a', n: 1 });
    expect(useItemFocus.getState().pulse).toEqual({ id: 'a', n: 1 });
    useItemFocus.getState().frameItem('a');
    expect(useItemFocus.getState().frame?.n).toBe(2);
    expect(useItemFocus.getState().pulse?.n).toBe(2);
  });

  it('shares the pulse counter between pulseItem and frameItem', () => {
    useItemFocus.getState().pulseItem('a');
    useItemFocus.getState().frameItem('b');
    expect(useItemFocus.getState().pulse).toEqual({ id: 'b', n: 2 });
    expect(useItemFocus.getState().frame).toEqual({ id: 'b', n: 1 });
  });

  it('pulses an opening or a room with its type', () => {
    useItemFocus.getState().pulseTarget('o1', 'opening');
    expect(useItemFocus.getState().pulse).toEqual({ id: 'o1', type: 'opening', n: 1 });
    useItemFocus.getState().pulseTarget('r1', 'room');
    expect(useItemFocus.getState().pulse).toEqual({ id: 'r1', type: 'room', n: 2 });
  });

  it('drops the type again on a plain item pulse', () => {
    useItemFocus.getState().pulseTarget('r1', 'room');
    useItemFocus.getState().pulseItem('r1');
    expect(useItemFocus.getState().pulse).toEqual({ id: 'r1', n: 2 });
  });

  it('leaves the hover alone', () => {
    useItemFocus.getState().setHover('h');
    useItemFocus.getState().frameItem('a');
    expect(useItemFocus.getState().hover).toBe('h');
  });
});
