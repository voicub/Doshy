import { FakeBase } from '@test/support/fake-base';
import { PhError } from '@/features/polyhaven/domain/polyhaven.errors';
import type {
  Download,
  DownloadKind,
  IPolyHavenGateway,
} from '@/features/polyhaven/domain/polyhaven.gateway.interface';
import type { HdriRes, PhItem, PhType } from '@/features/polyhaven/domain/polyhaven.utils';

/** A listing per type, thumbnails and downloads per id; an unknown id is a 404 as for Poly Haven. */
export class FakePolyHavenGateway
  extends FakeBase<keyof IPolyHavenGateway>
  implements IPolyHavenGateway
{
  private readonly listings = new Map<PhType, PhItem[]>();
  readonly thumbs = new Map<string, Uint8Array>();
  readonly files = new Map<string, Download>();

  setListing(type: PhType, items: PhItem[]): this {
    this.listings.set(type, items);
    return this;
  }

  async list(type: PhType): Promise<PhItem[]> {
    await this.enter('list', [type]);
    return this.listings.get(type) ?? [];
  }

  async item(type: PhType, id: string): Promise<PhItem | undefined> {
    await this.enter('item', [type, id]);
    return (this.listings.get(type) ?? []).find((i) => i.id === id);
  }

  async thumb(id: string, size: 128 | 256, v?: string): Promise<Uint8Array> {
    await this.enter('thumb', [id, size, v]);
    const bytes = this.thumbs.get(id);
    if (!bytes) throw new PhError(404, 'Poly Haven does not have that asset.');
    return bytes;
  }

  async download(kind: DownloadKind, id: string, res: HdriRes): Promise<Download> {
    await this.enter('download', [kind, id, res]);
    const file = this.files.get(`${kind}:${id}`);
    if (!file) throw new PhError(404, 'Poly Haven does not have that asset.');
    return file;
  }
}
