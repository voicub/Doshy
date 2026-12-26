import { inject, injectable } from 'inversify';
import type { Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import type { ModelHit, SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import type { IModelSource } from '@/features/models/domain/model.source.interface';
import type { ISketchfabGateway } from '@/features/models/domain/sketchfab.gateway.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

/** Sketchfab as one of the finder's libraries: a thin adapter over the gateway, which keeps all of its own rules (categories, licences, timeouts). */
@injectable()
export class SketchfabSource implements IModelSource {
  readonly id = 'sketchfab';
  readonly label = 'Sketchfab';
  readonly needsKey = true;
  readonly licenses: readonly LicenseSlug[] = ['cc0', 'by', 'by-sa'];

  constructor(@inject(MODELS_TYPES.SketchfabGateway) private readonly gateway: ISketchfabGateway) {}

  isReady(): boolean {
    return this.gateway.hasToken();
  }

  // The gateway has its own timeouts and ignores the signal; the use case races it.
  async search(q: SourceQuery, _signal?: AbortSignal): Promise<SourcePage | Failure> {
    const r = await this.gateway.search({
      q: q.text,
      scope: 'home',
      filter: q.filter,
      license: q.license,
      maxTriangles: q.maxTriangles,
      pbr: q.pbr,
      cursor: q.cursor,
    });
    if ('error' in r) return r;
    const hits = r.hits.map((h): ModelHit => ({ ...h, source: 'sketchfab' }));
    return { hits, next: r.next, hidden: 0 };
  }

  download(uid: string, _signal?: AbortSignal): Promise<ImportOk | Failure> {
    return this.gateway.download(uid);
  }
}
