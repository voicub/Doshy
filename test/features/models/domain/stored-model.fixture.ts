import type { StoredModel } from '@/features/models/domain/model-template.model';

/** A model file as the browser keeps it (the bytes are only a marker, nothing here parses them). */
export function makeStoredModel(overrides: Partial<StoredModel> = {}, marker = 1): StoredModel {
  return { ext: 'glb', buf: new Uint8Array([marker, 2, 3]).buffer, ...overrides };
}
