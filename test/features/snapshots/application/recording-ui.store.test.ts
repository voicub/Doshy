import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRecordingUi } from '@/features/snapshots/application/recording-ui.store';

describe('useRecordingUi', () => {
  beforeEach(() => useRecordingUi.getState().dismiss());

  it('is idle until a recording begins', () => {
    expect(useRecordingUi.getState()).toMatchObject({ phase: 'idle', progress: 0, cancel: null });
  });

  it('shows the progress of a recording and hands out the way to cancel it', () => {
    const cancel = vi.fn();
    useRecordingUi.getState().begin(10, cancel);
    useRecordingUi.getState().setProgress(0.3);
    expect(useRecordingUi.getState()).toMatchObject({
      phase: 'recording',
      seconds: 10,
      progress: 0.3,
    });
    useRecordingUi.getState().cancel?.();
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('ends a finished clip at full progress with its message and no cancel', () => {
    useRecordingUi.getState().begin(5, () => undefined);
    useRecordingUi.getState().finish('done', 'Saved.');
    expect(useRecordingUi.getState()).toMatchObject({
      phase: 'done',
      progress: 1,
      message: 'Saved.',
      cancel: null,
    });
  });

  it('ends a failed clip at zero progress and the bar goes away once dismissed', () => {
    useRecordingUi.getState().begin(5, () => undefined);
    useRecordingUi.getState().setProgress(0.6);
    useRecordingUi.getState().finish('failed', 'Out of memory.');
    expect(useRecordingUi.getState()).toMatchObject({
      phase: 'failed',
      progress: 0,
      message: 'Out of memory.',
    });
    useRecordingUi.getState().dismiss();
    expect(useRecordingUi.getState()).toMatchObject({ phase: 'idle', message: '', progress: 0 });
  });
});
