import { fail } from '@/features/models/domain/model-library.errors';
import type {
  Failure,
  ImportOk,
  SearchPage,
  SearchParams,
} from '@/features/models/domain/model-library.model';
import type { ISketchfabGateway } from '@/features/models/domain/sketchfab.gateway.interface';
import { FakeBase } from '@test/support/fake-base';

/**
 * In-memory Sketchfab: every search answers `page` (or what `onSearch` says), a download answers what `downloads` holds for that uid, and
 * an unknown uid is refused like a private model.
 */
export class FakeSketchfabGateway
  extends FakeBase<keyof ISketchfabGateway>
  implements ISketchfabGateway
{
  token: string | undefined = 'tok';
  page: SearchPage | Failure = { hits: [], next: null, canDownload: true };
  onSearch: ((p: SearchParams) => SearchPage | Failure) | null = null;
  readonly downloads = new Map<string, ImportOk | Failure>();

  hasToken(): boolean {
    this.record('hasToken', []);
    return !!this.token;
  }

  async search(p: SearchParams): Promise<SearchPage | Failure> {
    await this.enter('search', [p]);
    return this.onSearch ? this.onSearch(p) : this.page;
  }

  async download(uid: string): Promise<ImportOk | Failure> {
    await this.enter('download', [uid]);
    return this.downloads.get(uid) ?? fail('not_allowed', 'This model cannot be downloaded.');
  }
}
