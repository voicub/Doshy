import { beforeEach, describe, expect, it } from 'vitest';
import { presetOf, usePillarUi } from '@/features/plan-editor/application/pillar-ui.store';
import { PILLAR_PRESETS } from '@/features/plans/domain/pillars.utils';

describe('Pillar tool preset', () => {
  beforeEach(() => usePillarUi.setState(usePillarUi.getInitialState(), true));

  it('starts with the first preset', () => {
    expect(usePillarUi.getState().preset).toBe(PILLAR_PRESETS[0].id);
  });

  it('remembers the picked preset', () => {
    usePillarUi.getState().set('rd40');
    expect(presetOf(usePillarUi.getState().preset)).toMatchObject({
      id: 'rd40',
      kind: 'column_round',
    });
  });

  it('falls back to the first preset for an unknown id', () => {
    expect(presetOf('gone')).toBe(PILLAR_PRESETS[0]);
  });
});
