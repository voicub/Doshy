import type {
  IModelSourceEnv,
  ModelKeyName,
} from '@/features/models/domain/model-source-env.service.interface';

/** An `IModelSourceEnv` for tests: set keys with `keys`, switch links with `links`. */
export class FakeSourceEnv implements IModelSourceEnv {
  readonly userAgent = 'Doshy/test (+https://example.test; 3D model finder)';

  constructor(
    public keys: Partial<Record<ModelKeyName, string>> = {},
    public links = true,
  ) {}

  key(name: ModelKeyName): string | undefined {
    return this.keys[name]?.trim() || undefined;
  }

  linksAllowed(): boolean {
    return this.links;
  }
}
