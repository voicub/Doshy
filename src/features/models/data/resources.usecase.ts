import { inject, injectable } from 'inversify';
import type { DbScope } from '@/core/services/db/database.service.interface';
import { HttpError } from '@/core/services/http/http.errors';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type {
  PutResource,
  ResourceHead,
  ResourceInfo,
  ResourceTotals,
  StoredResource,
} from '@/features/models/domain/resource.model';
import type { IResourcesRepository } from '@/features/models/domain/resources.repository.interface';
import type { IResourcesUseCase } from '@/features/models/domain/resources.usecase.interface';

const notHere = () => new HttpError(404, 'not_found', 'That file is not here.');

@injectable()
export class ResourcesUseCase implements IResourcesUseCase {
  constructor(
    @inject(MODELS_TYPES.ResourcesRepository) private readonly repository: IResourcesRepository,
  ) {}

  list(
    scope: DbScope,
    query: { kind?: string; inline: boolean },
  ): { resources: (ResourceInfo & { json?: unknown })[]; totals: ResourceTotals } {
    return {
      resources: this.repository.list(scope, query),
      totals: this.repository.totals(scope),
    };
  }

  save(scope: DbScope, head: ResourceHead, mime: string, data: Uint8Array): PutResource {
    return this.repository.put(scope, {
      id: head.id,
      kind: head.kind,
      name: head.name,
      mime,
      meta: head.meta,
      data,
    });
  }

  info(scope: DbScope, id: string): ResourceInfo {
    const known = this.repository.info(scope, id);
    if (!known) throw notHere();
    return known;
  }

  file(scope: DbScope, id: string): StoredResource {
    const stored = this.repository.get(scope, id);
    if (!stored) throw notHere(); // also: deleted since the look at `info`
    return stored;
  }

  remove(scope: DbScope, id: string): void {
    if (!this.repository.remove(scope, id)) throw notHere();
  }
}
