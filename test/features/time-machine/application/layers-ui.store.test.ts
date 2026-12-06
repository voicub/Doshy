import { beforeEach, describe, expect, it } from 'vitest';
import { useEventsUi } from '@/features/time-machine/application/events-ui.store';
import { useLayersUi } from '@/features/time-machine/application/layers-ui.store';

beforeEach(() => {
  useLayersUi.setState({ open: false, tab: 'overlay' });
  useEventsUi.setState({ scope: { kind: 'house' }, hours: 24, filters: [] });
});

describe('the Layers sheet state', () => {
  it('opens on the tab it was left on, or on the one asked for', () => {
    useLayersUi.getState().show('time');
    expect(useLayersUi.getState()).toMatchObject({ open: true, tab: 'time' });
    useLayersUi.getState().close();
    useLayersUi.getState().show();
    expect(useLayersUi.getState().tab).toBe('time');
  });

  it('toggles: a second press on the same tab closes it, another tab switches', () => {
    const s = () => useLayersUi.getState();
    s().toggle();
    expect(s().open).toBe(true);
    s().toggle('events');
    expect(s()).toMatchObject({ open: true, tab: 'events' });
    s().toggle('events');
    expect(s().open).toBe(false);
    s().toggle();
    expect(s().open).toBe(true);
    s().toggle();
    expect(s().open).toBe(false);
  });

  it('opens the Events tab for a room or a device', () => {
    useEventsUi.getState().show({ kind: 'room', roomId: 'kitchen' });
    expect(useLayersUi.getState()).toMatchObject({ open: true, tab: 'events' });
    expect(useEventsUi.getState().scope).toEqual({ kind: 'room', roomId: 'kitchen' });
    useEventsUi.getState().show();
    expect(useEventsUi.getState().scope).toEqual({ kind: 'room', roomId: 'kitchen' });
  });
});
