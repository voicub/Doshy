import type { IModelSource } from './model.source.interface';
import type { ModelSourceId, SourceChoice } from './model-source.model';

/** Every library the finder can search, in the order the chips show them. The sources are resolved on first use, not when the server starts. */
export interface IModelSourceRegistry {
  /** All sources including "From a link" (`url`). */
  all(): IModelSource[];
  get(id: ModelSourceId): IModelSource | undefined;
  /** The sources a chip searches: `all` is every keyless or keyed library except "From a link"; a source that is not ready is still listed (its search answers `needs_key`). */
  searchable(choice: SourceChoice): IModelSource[];
}
