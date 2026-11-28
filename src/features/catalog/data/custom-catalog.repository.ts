import { injectable } from 'inversify';
import { dbStorage } from '@/core/services/db/db-storage.utils';
import type { CustomCatalogStorage, ICustomCatalogRepository } from '@/features/catalog/domain/custom-catalog.repository.interface';

@injectable()
export class CustomCatalogRepository implements ICustomCatalogRepository {
  readonly name = 'housey-custom';
  readonly version = 1;

  storage(): CustomCatalogStorage {
    return dbStorage(this.name, 'pieces', this.version);
  }
}
