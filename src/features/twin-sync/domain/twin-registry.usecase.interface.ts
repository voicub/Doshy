import type { HaRegistry } from './twin-registry.model';

export interface ITwinRegistryUseCase {
  /** The registries of the home a request is about. Unknown home or Home Assistant down: throws (HttpError keeps its status). */
  registry(req: Request): Promise<HaRegistry>;
}
