import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '@/features/plans/application/plans.store';
import { useRackUi } from '@/features/racks/application/rack-ui.store';

vi.mock(
  '@/core/di/container',
  async () => (await import('@test/core/di/container.fake')).containerModule,
);

afterEach(() => {
  useRackUi.setState({ pinned: false });
  useRackUi.getState().closeRack();
  useStore.setState({ isolatedRoom: null });
});

describe('opening a rack', () => {
  it('leaves Room mode, whose device list would sit on the Rack panel', () => {
    useStore.setState({ isolatedRoom: 'office' });

    useRackUi.getState().openRack('r1');

    expect(useStore.getState().isolatedRoom).toBeNull();
    expect(useRackUi.getState().open).toBe('r1');
  });

  it('opens a rack the usual way when no room is isolated', () => {
    useRackUi.getState().openRack('r1');
    const n = useRackUi.getState().frame?.n ?? 0;
    useRackUi.getState().openRack('r2');

    expect(useRackUi.getState().open).toBe('r2');
    expect(useRackUi.getState().frame).toEqual({ id: 'r2', n: n + 1 });
  });
});

describe('an embedded rack view', () => {
  it('opens the rack and keeps it open when a close is asked', () => {
    useRackUi.getState().pinRack('r1');
    useRackUi.getState().closeRack();

    expect(useRackUi.getState()).toMatchObject({ open: 'r1', pinned: true });
  });

  it('an ordinary rack closes', () => {
    useRackUi.getState().openRack('r1');
    useRackUi.getState().closeRack();

    expect(useRackUi.getState().open).toBeNull();
  });
});
