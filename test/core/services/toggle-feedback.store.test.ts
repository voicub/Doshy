import { beforeEach, describe, expect, it } from 'vitest';
import { useToggleFeedback } from '@/core/services/toggle-feedback.store';

beforeEach(() => useToggleFeedback.setState({ failure: null }));

describe('useToggleFeedback', () => {
  it('keeps the failed toggle with its sentence until cleared', () => {
    useToggleFeedback
      .getState()
      .report(['light.a'], 'Could not reach Home Assistant. Tried 1 light.');
    const { failure } = useToggleFeedback.getState();
    expect(failure?.ids).toEqual(['light.a']);
    expect(failure?.text).toBe('Could not reach Home Assistant. Tried 1 light.');
    expect(failure?.at).toBeGreaterThan(0);
    useToggleFeedback.getState().clear();
    expect(useToggleFeedback.getState().failure).toBeNull();
  });
});
