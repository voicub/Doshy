import { inject, injectable } from 'inversify';
import { detectJob, type Sensitivity } from '@/features/trace/domain/trace-detect.utils';
import type { DetectResult, TracePixels } from '@/features/trace/domain/trace-import.model';
import type { ITraceDetectUseCase } from '@/features/trace/domain/trace-detect.usecase.interface';
import type { ITraceImportService } from '@/features/trace/domain/trace-import.service.interface';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';

const SLICE_MS = 10; // work for this long, then let the browser draw and answer touches

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * Looks for walls in the stored picture without freezing the screen: the work (src/features/trace/domain/trace-detect.utils.ts) is cut into small steps and the browser gets a turn
 * between slices. `signal` aborts it (the panel closing); `onProgress` hears 0..1. The picture's pixels are dropped as soon as the walls are found.
 */
@injectable()
export class TraceDetectUseCase implements ITraceDetectUseCase {
  constructor(
    @inject(TRACE_TYPES.ImportService) private readonly pictures: ITraceImportService,
  ) {}

  async detect(
    resourceId: string,
    sensitivity: Sensitivity,
    signal: AbortSignal,
    onProgress: (done: number) => void,
  ): Promise<DetectResult> {
    let pixels: TracePixels | null;
    try {
      pixels = await this.pictures.readPixels(resourceId);
    } catch {
      return { ok: false, message: 'The picture could not be read from the server.' };
    }
    if (!pixels)
      return { ok: false, message: 'The picture is not on the server any more. Choose it again.' };
    const job = detectJob(pixels.data, pixels.w, pixels.h, sensitivity);
    while (!job.done) {
      const until = performance.now() + SLICE_MS;
      do job.step();
      while (!job.done && performance.now() < until);
      onProgress(job.progress);
      if (signal.aborted) return { ok: false, message: '' };
      await nextTask();
    }
    return { ok: true, segs: job.result() };
  }
}
