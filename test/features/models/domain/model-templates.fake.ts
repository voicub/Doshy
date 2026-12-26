import { FakeBase } from '@test/support/fake-base';
import type { Template, ThumbSize } from '@/features/models/domain/model-template.model';
import type { IModelTemplates } from '@/features/models/domain/model-templates.service.interface';
import { makeTemplate } from '@test/features/models/domain/template.fixture';

/** Parsed models in memory: `acquire` gives the template of an id in `ids` (null for any other), `release` is recorded so a test can pair the two. */
export class FakeModelTemplates extends FakeBase<keyof IModelTemplates> implements IModelTemplates {
  readonly ids = new Set<string>();
  /** How many holds are open per id (acquires minus releases). */
  readonly held = new Map<string, number>();

  async acquire(id: string): Promise<Template | null> {
    this.held.set(id, (this.held.get(id) ?? 0) + 1); // a hold exists from the call, as in the real cache
    await this.enter('acquire', [id]);
    return this.ids.has(id) ? makeTemplate() : null;
  }

  release(id: string): void {
    this.record('release', [id]);
    this.held.set(id, (this.held.get(id) ?? 0) - 1);
  }

  prime(id: string, t: Template): void {
    this.record('prime', [id, t]);
    this.ids.add(id);
  }

  async renderThumb(t: Template, dims: { w: number; d: number; h: number }, px?: ThumbSize) {
    await this.enter('renderThumb', [t, dims, px]);
    return '';
  }
}
