import type { Rect } from '@/features/trace/domain/trace-geom.utils';
import type { Imported, TracePixels } from '@/features/trace/domain/trace-import.model';
import type { ITraceImportService } from '@/features/trace/domain/trace-import.service.interface';
import { FakeBase } from '@test/support/fake-base';
import { makeTrace } from './trace.fixture';

/** Picks pictures from memory: `pixels` by resource id; `importFile` answers `next` (a placed picture by default) and says no to an empty file. */
export class FakeTraceImportService
  extends FakeBase<keyof ITraceImportService>
  implements ITraceImportService
{
  readonly pixels = new Map<string, TracePixels>();
  next: Imported = { ok: true, trace: makeTrace() };

  async importFile(file: File, view: Rect | null): Promise<Imported> {
    await this.enter('importFile', [file, view]);
    return file.size === 0 ? { ok: false, message: 'empty' } : this.next;
  }

  async readPixels(resourceId: string): Promise<TracePixels | null> {
    await this.enter('readPixels', [resourceId]);
    return this.pixels.get(resourceId) ?? null;
  }
}
