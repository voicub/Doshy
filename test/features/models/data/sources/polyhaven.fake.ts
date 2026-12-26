import type { DownloadKind, Download, IPolyHavenGateway } from '@/features/polyhaven/domain/polyhaven.gateway.interface';
import type { PhItem, PhType } from '@/features/polyhaven/domain/polyhaven.utils';

/** An in-memory Poly Haven gateway for the source tests. `failWith` is thrown by every call when set. */
export class FakePolyHaven implements IPolyHavenGateway {
  failWith: Error | null = null;
  file: Uint8Array = new Uint8Array();
  readonly downloads: { kind: DownloadKind; id: string; res: string }[] = [];

  constructor(public items: PhItem[] = []) {}

  async list(type: PhType): Promise<PhItem[]> {
    if (this.failWith) throw this.failWith;
    return this.items.filter((i) => i.type === type);
  }

  async item(type: PhType, id: string): Promise<PhItem | undefined> {
    return (await this.list(type)).find((i) => i.id === id);
  }

  async thumb(): Promise<Uint8Array> {
    return new Uint8Array();
  }

  async download(kind: DownloadKind, id: string, res: '1k' | '2k'): Promise<Download> {
    if (this.failWith) throw this.failWith;
    this.downloads.push({ kind, id, res });
    return { bytes: this.file, mime: 'model/gltf-binary' };
  }
}

export const phItem = (id: string, over: Partial<PhItem> = {}): PhItem => ({
  id,
  type: 'models',
  name: id.replaceAll('_', ' '),
  cats: ['furniture'],
  tags: [],
  authors: ['Kirill Sannikov'],
  downloads: 10,
  ...over,
});
