import { beforeEach, describe, expect, it } from 'vitest';
import { useArrivalUi } from '@/features/arrival/application/arrival-ui.store';

describe('arrival sheet state', () => {
  beforeEach(() => useArrivalUi.setState(useArrivalUi.getInitialState(), true));

  it('opens on the welcome tab by default and on the departure tab when asked', () => {
    useArrivalUi.getState().open();
    expect(useArrivalUi.getState()).toMatchObject({ visible: true, kind: 'arrival' });
    useArrivalUi.getState().open('departure');
    expect(useArrivalUi.getState()).toMatchObject({ visible: true, kind: 'departure' });
  });

  it('closes without forgetting the tab', () => {
    useArrivalUi.getState().open('departure');
    useArrivalUi.getState().close();
    expect(useArrivalUi.getState()).toMatchObject({ visible: false, kind: 'departure' });
  });
});
