import { inject, injectable } from 'inversify';
import { fromBase64, toBase64 } from '@/core/utils/base64.utils';
import type { Plan } from '@/features/plans/domain/plan.model';
import type { PlanFileParts } from '@/features/plans/domain/plan-file.utils';
import {
  TRACE_NOTES,
  readTraceImage,
  traceMimeOf,
  type TraceImageBlock,
} from '@/features/plans/domain/plan-trace-file.utils';
import type { ITraceImagesRepository } from '@/features/trace/domain/trace-images.repository.interface';
import type { ITracePlanFileUseCase } from '@/features/trace/domain/trace-plan-file.usecase.interface';
import { sanitizeTrace, withTrace } from '@/features/trace/domain/trace.utils';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';

@injectable()
export class TracePlanFileUseCase implements ITracePlanFileUseCase {
  constructor(
    @inject(TRACE_TYPES.ImagesRepository) private readonly images: ITraceImagesRepository,
  ) {}

  /** The plan's floor plan image for its file, or null when it has none or the server cannot give it now (the file is then still a good plan; opening it says the picture is missing). */
  async imageFor(plan: Plan): Promise<TraceImageBlock | null> {
    const trace = sanitizeTrace(plan.trace);
    if (!trace) return null;
    try {
      const file = await this.images.getFile(trace.resourceId);
      const mime = file && traceMimeOf(file.mime);
      return file && mime ? { mime, b64: toBase64(file.buf) } : null;
    } catch {
      return null;
    }
  }

  /** A plan file's plan with its floor plan picture restored on this server. When that is not possible the plan comes back without `trace` and `note` says why: it must still load. */
  async restore(parts: PlanFileParts): Promise<{ plan: Plan; note: string | null }> {
    const note = await this.putBack(parts.plan, parts.traceImage);
    return note ? { plan: withTrace(parts.plan, null), note } : { plan: parts.plan, note: null };
  }

  /** Puts the picture back on this server unless it is already there. Null when the plan can show it, else the plain reason it cannot. */
  private async putBack(plan: Plan, block: unknown): Promise<string | null> {
    const trace = sanitizeTrace(plan.trace);
    if (!trace) return null;
    try {
      if (await this.images.hasImage(trace.resourceId)) return null; // never overwrites a stored file
      const image = readTraceImage(block, plan.trace);
      if (!image) return TRACE_NOTES.missing;
      await this.images.putImage(
        image.id,
        image.mime,
        'Floor plan image',
        { use: 'trace', w: trace.w, h: trace.h },
        fromBase64(image.b64),
      );
      return null;
    } catch {
      return TRACE_NOTES.failed;
    }
  }
}
