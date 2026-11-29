import { beforeEach, describe, expect, it } from 'vitest';
import { useEnergyUi } from '@/features/energy/application/energy-ui.store';

describe('useEnergyUi', () => {
  beforeEach(() => useEnergyUi.setState({ open: false, setup: false }));

  it('toggles the panel', () => {
    useEnergyUi.getState().toggle();
    expect(useEnergyUi.getState().open).toBe(true);
    useEnergyUi.getState().toggle();
    expect(useEnergyUi.getState().open).toBe(false);
  });

  it('opening the setup opens the panel with the sources unfolded until the panel says it did', () => {
    useEnergyUi.getState().openSetup();
    expect(useEnergyUi.getState()).toMatchObject({ open: true, setup: true });
    useEnergyUi.getState().clearSetup();
    expect(useEnergyUi.getState()).toMatchObject({ open: true, setup: false });
  });
});
