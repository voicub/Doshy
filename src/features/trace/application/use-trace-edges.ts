import { useEffect, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/trace/domain/trace.module';
import type { Trace } from '@/features/plans/domain/design-types.model';
import { edgeJob } from '@/features/trace/domain/trace-edges.utils';
import type { ITraceImportService } from '@/features/trace/domain/trace-import.service.interface';
import type { TracePixels } from '@/features/trace/domain/trace-import.model';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';
import { useTraceUi } from './trace-ui.store';

type Run = { busy: boolean; progress: number; note: string | null };

const SLICE_MS = 10; // work for this long, then let the browser draw and answer touches
const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Looks for the straight lines in the picture, in slices so the screen keeps working; cancelled when the panel goes away. */
export function useTraceEdges(t: Trace) {
  const [run, setRun] = useState<Run>({ busy: false, progress: 0, note: null });
  const control = useRef<AbortController | null>(null);
  useEffect(() => () => control.current?.abort(), []);
  const start = async () => {
    control.current?.abort();
    const mine = new AbortController();
    control.current = mine;
    setRun({ busy: true, progress: 0, note: null });
    let pixels: TracePixels | null | undefined;
    try {
      pixels = await getInjection<ITraceImportService>(TRACE_TYPES.ImportService).readPixels(
        t.resourceId,
      );
    } catch {
      pixels = undefined;
    }
    if (mine.signal.aborted) return;
    if (pixels === undefined)
      return setRun({
        busy: false,
        progress: 0,
        note: 'The picture could not be read from the server.',
      });
    if (!pixels)
      return setRun({
        busy: false,
        progress: 0,
        note: 'The picture is not on the server any more. Choose it again.',
      });
    const job = edgeJob(pixels);
    while (!job.done) {
      const until = performance.now() + SLICE_MS;
      do job.step();
      while (!job.done && performance.now() < until);
      setRun((r) => ({ ...r, progress: job.progress }));
      await nextTask();
      if (mine.signal.aborted) return;
    }
    useTraceUi.getState().setEdges(t.resourceId, job.result());
    setRun({ busy: false, progress: 1, note: null });
  };
  const cancel = () => {
    control.current?.abort();
    setRun({ busy: false, progress: 0, note: null });
  };
  return { run, start, cancel };
}
