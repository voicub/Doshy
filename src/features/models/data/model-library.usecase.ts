import { createHash } from 'node:crypto';
import { inject, injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { tokenBucket } from '@/core/utils/token-bucket.utils';
import { CARS } from '@/features/catalog/domain/catalog-cars.utils';
import type { FinderQuery } from '@/features/models/domain/model-finder.model';
import { parseDownloadBody } from '@/features/models/domain/model-download-body.utils';
import { buildImport } from '@/features/models/domain/model-import-build.utils';
import { fileMeta } from '@/features/models/domain/model-file-credit.utils';
import { MAX_LOCAL_BYTES } from '@/features/models/domain/model-file.utils';
import { fail, ModelError, needsToken } from '@/features/models/domain/model-library.errors';
import { resolveModelPage } from '@/features/models/domain/model-link.utils';
import type { ILinkSource, IModelSource } from '@/features/models/domain/model.source.interface';
import type { IModelSourceRegistry } from '@/features/models/domain/model-source.registry.interface';
import { isModelSourceId } from '@/features/models/domain/model-source-info.utils';
import { packCursors, unpackCursors } from '@/features/models/domain/model-source-cursor.utils';
import {
  askSource,
  mergeAnswers,
  sourceQueryOf,
  type SourceAnswer,
} from '@/features/models/domain/model-source-find.utils';
import type {
  FileCredit,
  LinkCredit,
  ModelSearchPage,
  SearchSourceId,
  SourceStatus,
} from '@/features/models/domain/model-source.model';
import type {
  AutoMeta,
  AutoOk,
  AutoOptions,
  ErrorCode,
  Failure,
  ImportOk,
  SearchHit,
  SearchPage,
  SearchParams,
} from '@/features/models/domain/model-library.model';
import type { IModelLibraryUseCase } from '@/features/models/domain/model-library.usecase.interface';
import { isUid } from '@/features/models/domain/model-license.utils';
import {
  CURATED,
  MIN_HEAVY,
  bestFirst,
  pickAuto,
  queriesFor,
  rankCandidates,
  type Ranked,
} from '@/features/models/domain/model-rank.utils';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { ISketchfabGateway } from '@/features/models/domain/sketchfab.gateway.interface';

// Sketchfab asks politely: how many calls of each kind one server lets through per minute.
const SEARCHES_PER_MINUTE = 60;
const DOWNLOADS_PER_MINUTE = 6;
const LINKS_PER_MINUTE = 6;
const FILES_PER_MINUTE = 12;
const THUMBS_PER_MINUTE = 600;
const AUTO_PER_MINUTE = 12;
const DOWNLOAD_TIMEOUT_MS = 90_000;
const THUMB_TIMEOUT_MS = 10_000;
const MIN_THUMB_URL = 12;
const MAX_THUMB_URL = 2000;
const AUTO_TRIES = 3;
const ENOUGH_GOOD_HITS = 6;
const MAX_SKIP = 20;
/** The `x-housey-model` header must stay small: past this many base64 characters the thumbnails go first. */
const MAX_META_HEADER = 6000;

const isLinkSource = (s: IModelSource): s is ILinkSource => 'downloadLink' in s;

/** A model that cannot be used is replaced by the next best one; anything else ends the attempt. */
const RETRY = new Set<ErrorCode>(['invalid_model', 'not_allowed', 'too_big', 'upstream']);
const noMatch = () => fail('no_match', 'No good match found for this car. Try the manual search.');

@injectable()
export class ModelLibraryUseCase implements IModelLibraryUseCase {
  private readonly takeSearch = tokenBucket(SEARCHES_PER_MINUTE);
  private readonly takeDownload = tokenBucket(DOWNLOADS_PER_MINUTE);
  private readonly takeLink = tokenBucket(LINKS_PER_MINUTE);
  private readonly takeFile = tokenBucket(FILES_PER_MINUTE);
  private readonly takeThumb = tokenBucket(THUMBS_PER_MINUTE);
  private readonly takeAuto = tokenBucket(AUTO_PER_MINUTE);

  constructor(
    @inject(MODELS_TYPES.SketchfabGateway) private readonly sketchfab: ISketchfabGateway,
    @inject(MODELS_TYPES.SourceRegistry) private readonly registry: IModelSourceRegistry,
  ) {}

  status(): { tokenConfigured: boolean; sources: SourceStatus[] } {
    return {
      tokenConfigured: this.registry.get('sketchfab')?.isReady() ?? false,
      sources: this.registry.all().map((s) => ({ id: s.id, ready: s.isReady() })),
    };
  }

  async find(query: FinderQuery): Promise<ModelSearchPage | Failure> {
    if (!this.takeSearch()) return fail('rate_limited', 'Too many searches. Try again in a minute.');
    const sources = this.registry.searchable(query.source);
    if (query.source !== 'all') {
      const [source] = sources;
      return source ? this.findOne(source, query) : fail('bad_request', 'That library is not available.');
    }
    return this.findAll(sources, query);
  }

  /** One library: its own page link passes through and its failure is the reply. */
  private async findOne(source: IModelSource, query: FinderQuery): Promise<ModelSearchPage | Failure> {
    const result = await askSource(source, sourceQueryOf(query, query.cursor));
    if ('error' in result) return result;
    const { hits, reports } = mergeAnswers([{ source, result }], query);
    return { hits, next: result.next, canDownload: source.isReady(), sources: reports };
  }

  /** Every library at once: a slow or failing one is reported next to the others' hits, never instead of them. */
  private async findAll(sources: IModelSource[], query: FinderQuery): Promise<ModelSearchPage | Failure> {
    const cursors = query.cursor ? unpackCursors(query.cursor) : undefined;
    if (cursors === null) return fail('bad_request', 'That page link is no longer valid. Search again.');
    const asked = cursors ? sources.filter((s) => s.id in cursors) : sources;
    if (!asked.length) return fail('bad_request', 'That page link is no longer valid. Search again.');
    const answers: SourceAnswer[] = await Promise.all(
      asked.map(async (source) => ({
        source,
        result: await askSource(source, sourceQueryOf(query, cursors?.[source.id])),
      })),
    );
    const failures = answers.flatMap((a) => ('error' in a.result ? [a.result] : []));
    if (failures.length === answers.length) {
      return failures.every((f) => f.error.code === 'needs_key')
        ? failures[0]
        : fail('upstream', 'None of the libraries answered. Try again in a minute.');
    }
    const { hits, reports, cursors: next } = mergeAnswers(answers, query);
    return {
      hits,
      next: packCursors(next) || null,
      canDownload: asked.some((s) => s.isReady()),
      sources: reports,
    };
  }

  async thumb(source: string, url: string): Promise<{ bytes: Uint8Array; mime: string } | Failure> {
    const found = isModelSourceId(source) ? this.registry.get(source) : undefined;
    if (!found?.thumb || url.length < MIN_THUMB_URL || url.length > MAX_THUMB_URL)
      return fail('bad_request', 'There is no preview picture for that.');
    if (!this.takeThumb()) return fail('rate_limited', 'Too many pictures. Try again in a minute.');
    return found.thumb(url, AbortSignal.timeout(THUMB_TIMEOUT_MS));
  }

  async search(query: SearchParams): Promise<SearchPage | Failure> {
    if (!this.takeSearch()) return fail('rate_limited', 'Too many searches. Try again in a minute.');
    return this.sketchfab.search(query);
  }

  async download(body: unknown): Promise<ImportOk | Failure> {
    const req = parseDownloadBody(body);
    if ('error' in req) return fail('bad_request', req.error);
    if (req.kind === 'library') return this.downloadFrom(req.source, req.uid);
    // a page of Poly Haven, Poly Pizza or the Smithsonian is that library's own model: its own credit, nothing typed by the owner
    const page = resolveModelPage(req.url);
    return page ? this.downloadFrom(page.source, page.uid) : this.downloadLink(req.url, req.credit);
  }

  private async downloadFrom(id: SearchSourceId, uid: string): Promise<ImportOk | Failure> {
    if (!this.takeDownload()) return fail('rate_limited', 'Too many downloads. Try again in a minute.');
    if (id === 'sketchfab') return this.sketchfab.download(uid);
    const source = this.registry.get(id);
    if (!source) return fail('bad_request', 'That library is not available.');
    return source.download(uid, AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS));
  }

  private async downloadLink(url: string, credit: LinkCredit | string): Promise<ImportOk | Failure> {
    const source = this.registry.get('url');
    if (!source || !isLinkSource(source) || !source.isReady())
      return fail('not_allowed', 'Importing from a link is switched off on this server.');
    if (typeof credit === 'string') return fail('bad_request', credit);
    if (!this.takeLink()) return fail('rate_limited', 'Too many links. Try again in a minute.');
    return source.downloadLink(url, credit, AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS));
  }

  async upload(bytes: Uint8Array, credit: FileCredit): Promise<ImportOk | Failure> {
    // the uid is the file's own hash, so the same file added twice is one credit
    const meta = fileMeta(credit, createHash('sha256').update(bytes).digest('hex').slice(0, 16));
    if ('error' in meta) return fail('bad_request', meta.error);
    if (bytes.byteLength > MAX_LOCAL_BYTES) return fail('too_big', 'That file is too big to read here.');
    if (!this.takeFile()) return fail('rate_limited', 'Too many files. Try again in a minute.');
    try {
      return buildImport(bytes, meta);
    } catch (e) {
      if (e instanceof ModelError) return fail(e.code, e.message, e.steps);
      return fail('invalid_model', 'This file could not be read as a 3D model.');
    }
  }

  async auto(body: unknown): Promise<AutoOk | Failure> {
    if (!this.sketchfab.hasToken()) return needsToken();
    if (!this.takeAuto())
      return fail('rate_limited', 'Too many automatic searches. Try again in a minute.');
    const { carId, skip, heavy }: Record<string, unknown> = isRecord(body) ? body : {};
    if (typeof carId !== 'string' || !/^car_[a-z0-9_]+$/.test(carId))
      return fail('bad_request', 'That car is not in the catalogue.');
    if (skip !== undefined && (!Array.isArray(skip) || skip.length > MAX_SKIP || !skip.every(isUid)))
      return fail('bad_request', 'That list of models to skip does not look right.');
    return this.autoImport(carId, { heavy: heavy === true, skip });
  }

  async candidates(carId: string, opts: AutoOptions = {}): Promise<Ranked[] | Failure> {
    const car = CARS[carId]?.car;
    if (!car) return fail('bad_request', 'That car is not in the catalogue.');
    const queries = queriesFor(car);
    const pool = new Map<string, SearchHit>();
    let failure: Failure | null = null;
    const run = async (q: string, anyCategory?: boolean) => {
      const page = await this.sketchfab.search({ q, heavy: opts.heavy, anyCategory });
      if ('error' in page) failure ??= page;
      else for (const h of page.hits) pool.set(h.uid, h);
    };
    const enough = () =>
      rankCandidates(car, [...pool.values()]).filter((r) => r.score >= MIN_HEAVY).length >=
      ENOUGH_GOOD_HITS;
    // some good models have no Sketchfab category at all, so the plain name (no year) is also searched without the filter
    await Promise.all([
      ...queries.slice(0, 2).map((q) => run(q)),
      run(queries[1] ?? queries[0], true),
    ]);
    for (const q of queries.slice(2)) {
      if (enough()) break;
      await run(q);
    }
    if (!pool.size && failure) return failure;
    return bestFirst(rankCandidates(car, [...pool.values()]), { skip: opts.skip });
  }

  /** Finds, downloads and cleans the best model for a catalogue car. A model that cannot be used is replaced by the next best (3 tries). */
  private async autoImport(carId: string, opts: AutoOptions): Promise<AutoOk | Failure> {
    let ranked = await this.candidates(carId, { heavy: opts.heavy, skip: opts.skip });
    if ('error' in ranked) return ranked;
    let sel = pickAuto(ranked);
    if ((!sel || sel.pick.scan || CURATED[carId]) && !opts.heavy) {
      // nothing light is good enough, only a scan (cannot be recoloured), or a hand-picked model that is big: look at big models too
      const again = await this.candidates(carId, { heavy: true, skip: opts.skip });
      const sel2 = 'error' in again ? null : pickAuto(again);
      if (sel2 && !('error' in again)) {
        ranked = again;
        sel = sel2;
      }
    }
    if (!sel) return noMatch();
    const queue = [sel.pick, ...ranked.filter((r) => r !== sel.pick)];
    let last: Failure = noMatch();
    for (const [i, cand] of queue.slice(0, AUTO_TRIES).entries()) {
      if (i > 0 && cand.score < MIN_HEAVY) break;
      const r = await this.sketchfab.download(cand.hit.uid);
      if (!('error' in r)) {
        const rest = queue.filter((q) => q !== cand && !queue.slice(0, i).includes(q)).slice(0, 5);
        const meta = autoMeta(r, cand, rest);
        return { glb: r.glb, meta, header: Buffer.from(JSON.stringify(meta), 'utf8').toString('base64') };
      }
      last = r;
      if (!RETRY.has(r.error.code)) return r;
    }
    return last;
  }
}

/** The header payload, kept small enough for an HTTP header (thumbnails go first when it is too long). */
function autoMeta(r: ImportOk, pick: Ranked, rest: Ranked[]): AutoMeta {
  const alternatives = rest.map(({ hit, score }) => ({
    uid: hit.uid,
    name: hit.name.slice(0, 60),
    author: hit.author.slice(0, 40),
    license: hit.license,
    faces: hit.faces,
    thumb: hit.thumb,
    url: hit.url,
    score,
  }));
  const meta: AutoMeta = {
    attribution: r.attribution,
    report: r.report,
    pick: { uid: pick.hit.uid, score: pick.score, heavy: pick.heavy },
    alternatives,
  };
  if (JSON.stringify(meta).length * 1.34 > MAX_META_HEADER)
    for (const a of meta.alternatives) delete a.thumb;
  return meta;
}
