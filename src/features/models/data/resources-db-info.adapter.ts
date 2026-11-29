import type { DatabaseSync } from 'node:sqlite';
import { injectable } from 'inversify';
import type { IDbInfoContributor } from '@/core/services/db/info.service.interface';
import type { ResourcesDbInfo } from '@/features/models/domain/resources-db-info.model';
import { resourceTotals } from './resources.sqlite.repository';

@injectable()
export class ResourcesDbInfoAdapter implements IDbInfoContributor {
  contribute(db: DatabaseSync): { info: ResourcesDbInfo; changedAt: number | null } {
    return { info: { resources: resourceTotals(db) }, changedAt: null };
  }
}
