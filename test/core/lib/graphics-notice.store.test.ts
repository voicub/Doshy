import { beforeEach, describe, expect, it } from 'vitest';
import { useGraphicsNotice } from '@/core/lib/graphics-notice.store';

describe('graphics notice', () => {
  beforeEach(() => useGraphicsNotice.setState(useGraphicsNotice.getInitialState(), true));

  it('shows the step the governor lowered to, and clears it', () => {
    expect(useGraphicsNotice.getState().lowered).toBeNull();
    useGraphicsNotice.getState().show('low');
    expect(useGraphicsNotice.getState().lowered).toBe('low');
    useGraphicsNotice.getState().show('godrays');
    expect(useGraphicsNotice.getState().lowered).toBe('godrays');
    useGraphicsNotice.getState().show('volumetric');
    expect(useGraphicsNotice.getState().lowered).toBe('volumetric');
    useGraphicsNotice.getState().clear();
    expect(useGraphicsNotice.getState().lowered).toBeNull();
  });
});
