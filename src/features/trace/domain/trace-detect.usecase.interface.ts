import type { Sensitivity } from '@/features/trace/domain/trace-detect.utils';
import type { DetectResult } from '@/features/trace/domain/trace-import.model';

export interface ITraceDetectUseCase {
  /** Looks for walls in the stored picture in small slices; `signal` aborts (the result is then `ok: false` with an empty message); `onProgress` hears 0..1. */
  detect(
    resourceId: string,
    sensitivity: Sensitivity,
    signal: AbortSignal,
    onProgress: (done: number) => void,
  ): Promise<DetectResult>;
}
