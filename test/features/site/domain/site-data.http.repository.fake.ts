import { FakeBase } from '@test/support/fake-base';
import { makeSiteData } from '@test/features/site/domain/site-data.fixture';
import type { ISiteDataClient } from '@/features/site/domain/site-data.http.repository.interface';
import type { SiteData } from '@/features/site/domain/site.model';

/** Answers every place with `answer` (a small fixture by default), rejects like a fetch when the signal aborted. */
export class FakeSiteDataClient extends FakeBase<keyof ISiteDataClient> implements ISiteDataClient {
  answer: SiteData = makeSiteData();

  async load(
    lat: number,
    lon: number,
    radius: number,
    fresh: boolean,
    signal: AbortSignal,
  ): Promise<SiteData> {
    await this.enter('load', [lat, lon, radius, fresh, signal]);
    signal.throwIfAborted();
    return this.answer;
  }
}
