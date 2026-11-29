import { beforeEach, describe, expect, it } from 'vitest';
import { useWallUi } from '@/features/plan-editor/application/wall-ui.store';

describe('Wall tool style', () => {
  beforeEach(() => useWallUi.setState(useWallUi.getInitialState(), true));

  it('starts with plaster', () => {
    expect(useWallUi.getState().style).toBe('plaster');
  });

  it('remembers the fence picked for the next wall', () => {
    useWallUi.getState().setStyle('fence_picket');
    expect(useWallUi.getState().style).toBe('fence_picket');
  });
});
