import type { DbScope } from '@/core/services/db/database.service.interface';
import type {
  NewResource,
  PutResource,
  ResourceInfo,
  ResourceTotals,
  StoredResource,
} from '@/features/models/domain/resource.model';
import { MAX_TOTAL_BYTES } from '@/features/models/domain/resources.constants';
import type { IResourcesRepository } from '@/features/models/domain/resources.repository.interface';
import { checkNewResource } from '@/features/models/domain/resources.utils';
import { FakeBase } from '@test/support/fake-base';

/** In-memory resource store: one database for every scope. It validates like the SQLite one (same `checkNewResource`), lists newest first and keeps the creation time on a replace. */
export class FakeResourcesRepository
  extends FakeBase<keyof IResourcesRepository>
  implements IResourcesRepository
{
  private readonly rows = new Map<string, StoredResource>();

  put(_scope: DbScope, r: NewResource, now = 1000, totalLimit = MAX_TOTAL_BYTES): PutResource {
    this.record('put', [r, now, totalLimit]);
    const { mime, name, meta } = checkNewResource(r);
    const before = this.rows.get(r.id);
    const info: ResourceInfo = {
      id: r.id,
      kind: r.kind,
      name,
      mime,
      size: r.data.byteLength,
      hash: `hash-${r.data.byteLength}-${r.data[0] ?? 0}`,
      meta: JSON.parse(meta),
      createdAt: before ? before.info.createdAt : now,
    };
    this.rows.set(r.id, { info, data: r.data });
    return { ...info, deduped: false };
  }

  list(_scope: DbScope, opts: { kind?: string; inline?: boolean } = {}) {
    this.record('list', [opts]);
    return [...this.rows.values()]
      .map((r) => r.info)
      .filter((i) => !opts.kind || i.kind === opts.kind)
      .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  }

  get(_scope: DbScope, id: string): StoredResource | null {
    this.record('get', [id]);
    return this.rows.get(id) ?? null;
  }

  info(_scope: DbScope, id: string): ResourceInfo | null {
    this.record('info', [id]);
    return this.rows.get(id)?.info ?? null;
  }

  remove(_scope: DbScope, id: string): boolean {
    this.record('remove', [id]);
    return this.rows.delete(id);
  }

  totals(): ResourceTotals {
    this.record('totals', []);
    const bytes = [...this.rows.values()].reduce((n, r) => n + r.info.size, 0);
    return { count: this.rows.size, bytes, limit: MAX_TOTAL_BYTES };
  }
}
