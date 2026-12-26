import { inject, injectable } from 'inversify';
import { buildImport, MAX_SOURCE_DOWNLOAD } from '@/features/models/domain/model-import-build.utils';
import { fail, ModelError } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import { linkMeta } from '@/features/models/domain/model-link.utils';
import type { IModelSourceEnv } from '@/features/models/domain/model-source-env.service.interface';
import type { LinkCredit, SourcePage } from '@/features/models/domain/model-source.model';
import type { ILinkSource } from '@/features/models/domain/model.source.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { ISafeFetch } from '@/features/models/domain/safe-fetch.service.interface';

const LINK_TIMEOUT_MS = 60_000;

/** "From a link": any public https address of a .glb, .gltf or zip, credited by the owner. Same import pipeline as every library. */
@injectable()
export class LinkSource implements ILinkSource {
  readonly id = 'url' as const;
  readonly label = 'From a link';
  readonly needsKey = false;
  readonly licenses: readonly LicenseSlug[] = ['cc0', 'by', 'by-sa', 'pd', 'other'];

  constructor(
    @inject(MODELS_TYPES.SafeFetch) private readonly safe: ISafeFetch,
    @inject(MODELS_TYPES.SourceEnv) private readonly env: IModelSourceEnv,
  ) {}

  isReady(): boolean {
    return this.env.linksAllowed();
  }

  /** A link has nothing to search. */
  async search(): Promise<SourcePage> {
    return { hits: [], next: null, hidden: 0 };
  }

  async download(): Promise<ImportOk | Failure> {
    return fail('bad_request', 'A link needs its credit too: use the link form.');
  }

  async downloadLink(url: string, credit: LinkCredit, signal: AbortSignal): Promise<ImportOk | Failure> {
    if (!this.env.linksAllowed()) return fail('not_allowed', 'Links are turned off on this server.');
    const meta = linkMeta(url, credit);
    if ('error' in meta) return fail('bad_request', meta.error);
    const got = await this.safe.get(url, {
      maxBytes: MAX_SOURCE_DOWNLOAD,
      timeoutMs: LINK_TIMEOUT_MS,
      maxRedirects: 3,
      signal,
    });
    if ('error' in got) return got;
    try {
      return buildImport(got.bytes, meta);
    } catch (e) {
      if (e instanceof ModelError) return fail(e.code, e.message, e.steps);
      return fail('invalid_model', 'This file could not be read as a 3D model.');
    }
  }
}
