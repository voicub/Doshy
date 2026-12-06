import { useEffect, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/trace/domain/trace.module';
import type { Trace } from '@/features/plans/domain/design-types.model';
import type { ITraceDetectUseCase } from '@/features/trace/domain/trace-detect.usecase.interface';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';
import { useTraceUi } from './trace-ui.store';

type Run = { busy: boolean; progress: number; note: string | null; failed?: boolean };

/** Looks for walls in the picture, in slices so the screen keeps working; cancelled when the panel goes away. */
export function useTraceDetect(t: Trace) {
  const [run, setRun] = useState<Run>({ busy: false, progress: 0, note: null });
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const start = async () => {
    control.current?.abort();
    const mine = new AbortController();
    control.current = mine;
    setRun({ busy: true, progress: 0, note: null });
    const ui = useTraceUi.getState();
    const got = await getInjection<ITraceDetectUseCase>(TRACE_TYPES.DetectUseCase)
      .detect(
        t.resourceId,
        ui.sensitivity,
        mine.signal,
        (progress) => !mine.signal.aborted && setRun((r) => ({ ...r, progress })),
      )
      .catch(() => ({ ok: false as const, message: 'Looking for walls stopped unexpectedly.' }));
    if (mine.signal.aborted) return;
    if (!got.ok) return setRun({ busy: false, progress: 0, note: got.message, failed: true });
    ui.setSuggestions(t.resourceId, got.segs);
    setRun({
      busy: false,
      progress: 1,
      note: got.segs.length
        ? null
        : 'No walls found. Try "Many lines", or trace by hand with the Wall tool.',
    });
  };
  const cancel = () => {
    control.current?.abort();
    setRun({ busy: false, progress: 0, note: null });
  };
  return { run, start, cancel };
}
