import { beforeEach, describe, expect, it } from 'vitest';
import { useGroundUi } from '@/features/garden/application/ground-ui.store';
import { GROUND_PRESETS } from '@/features/garden/domain/ground.utils';

const ui = () => useGroundUi.getState();

describe('ground ui store', () => {
  beforeEach(() => useGroundUi.setState(useGroundUi.getInitialState(), true));

  it('starts with grey pavers as an area and the first preset stamp', () => {
    expect(ui()).toMatchObject({
      kind: 'pavers_grey',
      mode: 'area',
      edge: 'none',
      size: GROUND_PRESETS[0].size,
    });
  });

  it('water turns an area into a pond with a kerb, and another surface turns it back', () => {
    ui().setKind('water');
    expect(ui()).toMatchObject({ kind: 'water', mode: 'pond', edge: 'kerb' });

    ui().setKind('grass');
    expect(ui()).toMatchObject({ kind: 'grass', mode: 'area' });
  });

  it('switching the mode drops the stamp, and leaving the pond restores the default surface', () => {
    ui().setMode('pond');
    expect(ui()).toMatchObject({ kind: 'water', edge: 'kerb', size: null });

    ui().setMode('area');
    expect(ui()).toMatchObject({ kind: 'pavers_grey', edge: 'none', mode: 'area' });
  });

  it('a preset sets surface, mode, edge and stamp together', () => {
    const preset = GROUND_PRESETS[GROUND_PRESETS.length - 1];

    ui().preset(preset);

    expect(ui()).toMatchObject({
      kind: preset.kind,
      mode: preset.mode,
      edge: preset.edge,
      size: preset.size,
    });
  });
});
