import { FakeBase } from '@test/support/fake-base';
import type { ICarImportClient } from '@/features/cars/domain/car-import.http.repository.interface';
import type { AutoDownload, ModelDownload } from '@/features/cars/domain/car-import.model';
import type { SearchPage } from '@/features/models/domain/model-library.model';
import { makeAutoDownload } from './car-model.fixture';

/** The model library of the server, in memory: a search page, a download, the next automatic pick and whether the token is set. */
export class FakeCarImportClient
  extends FakeBase<keyof ICarImportClient>
  implements ICarImportClient
{
  page: SearchPage = { hits: [], next: null, canDownload: true };
  file: ModelDownload = makeAutoDownload();
  picks: AutoDownload[] = [];
  token = true;

  async search(q: string, opts: { cursor?: string | null; heavy: boolean }): Promise<SearchPage> {
    await this.enter('search', [q, opts]);
    return this.page;
  }

  async download(uid: string): Promise<ModelDownload> {
    await this.enter('download', [uid]);
    return this.file;
  }

  /** Answers the queued picks in order; the last one repeats. */
  async autoDownload(carId: string, skip: string[]): Promise<AutoDownload> {
    await this.enter('autoDownload', [carId, [...skip]]); // a copy: the caller goes on adding to its list
    return (this.picks.length > 1 ? this.picks.shift() : this.picks[0]) ?? makeAutoDownload();
  }

  async tokenStatus(): Promise<boolean> {
    await this.enter('tokenStatus', []);
    return this.token;
  }
}
