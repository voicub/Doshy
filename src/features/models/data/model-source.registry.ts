import { injectable, multiInject } from 'inversify';
import type { IModelSource } from '@/features/models/domain/model.source.interface';
import type { IModelSourceRegistry } from '@/features/models/domain/model-source.registry.interface';
import { MODEL_SOURCES } from '@/features/models/domain/model-source-info.utils';
import type { ModelSourceId, SourceChoice } from '@/features/models/domain/model-source.model';
import { MODELS_TYPES } from '@/features/models/domain/models.types';

/** The sources in chip order (`MODEL_SOURCES`), however the container lists them. */
@injectable()
export class ModelSourceRegistry implements IModelSourceRegistry {
  private readonly ordered: IModelSource[];

  constructor(@multiInject(MODELS_TYPES.Source) sources: IModelSource[]) {
    const rank = (id: ModelSourceId) => MODEL_SOURCES.findIndex((s) => s.id === id);
    this.ordered = [...sources].sort((a, b) => rank(a.id) - rank(b.id));
  }

  all(): IModelSource[] {
    return [...this.ordered];
  }

  get(id: ModelSourceId): IModelSource | undefined {
    return this.ordered.find((s) => s.id === id);
  }

  searchable(choice: SourceChoice): IModelSource[] {
    return this.ordered.filter((s) => (choice === 'all' ? s.id !== 'url' : s.id === choice));
  }
}
