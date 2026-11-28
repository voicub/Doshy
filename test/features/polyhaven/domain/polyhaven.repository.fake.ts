import { FakeBase } from '@test/support/fake-base';
import type { IPolyHavenClient } from '@/features/polyhaven/domain/polyhaven.repository.interface';
import type { HdriRes, PhItem, PhPage, PhType } from '@/features/polyhaven/domain/polyhaven.utils';

/** The browser client in memory: pages come from `setPage`, downloads from `setFile`, kept resources get ids `kept-1`, `kept-2`. */
export class FakePolyHavenClient
  extends FakeBase<keyof IPolyHavenClient>
  implements IPolyHavenClient
{
  private readonly pages = new Map<PhType, PhPage>();
  private readonly files = new Map<string, ArrayBuffer>();
  readonly kept: {
    kind: 'hdri' | 'material';
    item: Pick<PhItem, 'id' | 'name' | 'authors'>;
    bytes: ArrayBuffer;
  }[] = [];

  setPage(type: PhType, page: PhPage): this {
    this.pages.set(type, page);
    return this;
  }

  setFile(kind: string, id: string, bytes: ArrayBuffer): this {
    this.files.set(`${kind}:${id}`, bytes);
    return this;
  }

  async browse(
    type: PhType,
    p: { q: string; filter?: string; page: number },
    signal?: AbortSignal,
  ): Promise<PhPage> {
    await this.enter('browse', [type, p, signal]);
    return this.pages.get(type) ?? { items: [], total: 0, page: p.page, limit: 48 };
  }

  async download(
    kind: 'hdri' | 'material' | 'model',
    id: string,
    res: HdriRes = '1k',
    signal?: AbortSignal,
  ): Promise<ArrayBuffer> {
    await this.enter('download', [kind, id, res, signal]);
    const bytes = this.files.get(`${kind}:${id}`);
    if (!bytes) throw new Error(`no ${kind} ${id}`);
    return bytes;
  }

  async keepAsResource(
    kind: 'hdri' | 'material',
    item: Pick<PhItem, 'id' | 'name' | 'authors'>,
    bytes: ArrayBuffer,
  ): Promise<string> {
    await this.enter('keepAsResource', [kind, item, bytes]);
    this.kept.push({ kind, item, bytes });
    return `kept-${this.kept.length}`;
  }
}
