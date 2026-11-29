import type { Rect } from '@/features/trace/domain/trace-geom.utils';
import type { Imported, TracePixels } from '@/features/trace/domain/trace-import.model';

export interface ITraceImportService {
  /** Decodes a chosen file, scales it, stores it and returns the `Trace` that fits it to `view`. Never rejects: a failure is `ok: false` with plain words. */
  importFile(file: File, view: Rect | null): Promise<Imported>;
  /** The stored picture's pixels, or null when the server no longer has it. Rejects when it cannot be read. */
  readPixels(resourceId: string): Promise<TracePixels | null>;
}
