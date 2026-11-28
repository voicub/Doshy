import { inject, injectable } from 'inversify';
import { isRecord } from '@/core/utils/guards.utils';
import { tokenBucket } from '@/core/utils/token-bucket.utils';
import { CARS } from '@/features/catalog/domain/catalog-cars.utils';
import { fail, needsToken } from '@/features/models/domain/model-library.errors';
import type {
  AutoMeta,
  AutoOk,
  AutoOptions,
  ErrorCode,
  Failure,
  ImportOk,
  SearchHit,
  SearchPage,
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
const AUTO_PER_MINUTE = 12;
const AUTO_TRIES = 3;
const ENOUGH_GOOD_HITS = 6;
const MAX_SKIP = 20;
/** The `x-housey-model` header must stay small: past this many base64 characters the thumbnails go first. */
const MAX_META_HEADER = 6000;

/** A model that cannot be used is replaced by the next best one; anything else ends the attempt. */
const RETRY = new Set<ErrorCode>(['invalid_model', 'not_allowed', 'too_big', 'upstream']);
const noMatch = () => fail('no_match', 'No good match found for this car. Try the manual search.');

@injectable()
export class ModelLibraryUseCase implements IModelLibraryUseCase {
  private readonly takeSearch = tokenBucket(SEARCHES_PER_MINUTE);
  private readonly takeDownload = tokenBucket(DOWNLOADS_PER_MINUTE);
  private readonly takeAuto = tokenBucket(AUTO_PER_MINUTE);

  constructor(
    @inject(MODELS_TYPES.SketchfabGateway) private readonly sketchfab: ISketchfabGateway,
  ) {}

  status(): { tokenConfigured: boolean } {
    return { tokenConfigured: this.sketchfab.hasToken() };
  }

  async search(query: {
    q: string;
    cursor?: string;
    heavy?: boolean;
  }): Promise<SearchPage | Failure> {
    if (!this.takeSearch()) return fail('rate_limited', 'Too many searches. Try again in a minute.');
    return this.sketchfab.search(query);
  }

  async download(body: unknown): Promise<ImportOk | Failure> {
    if (!this.takeDownload()) return fail('rate_limited', 'Too many downloads. Try again in a minute.');
    const uid = isRecord(body) ? body.uid : undefined;
    return this.sketchfab.download(typeof uid === 'string' ? uid : '');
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
