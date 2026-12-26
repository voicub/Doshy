import { fail } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import type { ILinkSource, IModelSource } from '@/features/models/domain/model.source.interface';
import type {
  LinkCredit,
  ModelSourceId,
  SourcePage,
  SourceQuery,
} from '@/features/models/domain/model-source.model';

/**
 * A library the test scripts: `page` (or `pages`, one per call) is what a search answers, `throws` makes it throw, `never` makes it ignore the
 * signal and never answer, `delayMs` makes it answer late. Set `thumb` for a library that proxies its pictures. Calls are remembered.
 */
export class FakeModelSource implements IModelSource {
  readonly label: string;
  readonly licenses: readonly LicenseSlug[] = ['cc0', 'by', 'by-sa'];
  ready = true;
  page: SourcePage | Failure = { hits: [], next: null, hidden: 0 };
  pages: (SourcePage | Failure)[] = [];
  throws: Error | null = null;
  never = false;
  delayMs = 0;
  downloadReply: ImportOk | Failure = fail('not_allowed', 'This model cannot be downloaded.');
  thumb?: (url: string) => Promise<{ bytes: Uint8Array; mime: string } | Failure>;
  readonly searches: SourceQuery[] = [];
  readonly signals: AbortSignal[] = [];
  readonly downloads: string[] = [];

  constructor(
    readonly id: ModelSourceId,
    readonly needsKey = false,
  ) {
    this.label = id;
  }

  isReady(): boolean {
    return this.ready;
  }

  async search(query: SourceQuery, signal: AbortSignal): Promise<SourcePage | Failure> {
    this.searches.push(query);
    this.signals.push(signal);
    if (this.never) return Promise.withResolvers<SourcePage>().promise;
    if (this.delayMs) await new Promise((r) => setTimeout(r, this.delayMs));
    if (this.throws) throw this.throws;
    return this.pages.shift() ?? this.page;
  }

  async download(uid: string): Promise<ImportOk | Failure> {
    this.downloads.push(uid);
    return this.downloadReply;
  }
}

/** "From a link": remembers the links it was asked for. */
export class FakeLinkSource extends FakeModelSource implements ILinkSource {
  readonly links: { url: string; credit: LinkCredit }[] = [];
  linkReply: ImportOk | Failure = fail('not_allowed', 'This link cannot be imported.');

  constructor() {
    super('url');
  }

  async downloadLink(url: string, credit: LinkCredit): Promise<ImportOk | Failure> {
    this.links.push({ url, credit });
    return this.linkReply;
  }
}

export const page = (hits: SourcePage['hits'], next: string | null = null, hidden = 0): SourcePage => ({
  hits,
  next,
  hidden,
});
