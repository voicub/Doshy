import { inject, injectable } from 'inversify';
import { fail, ModelError } from '@/features/models/domain/model-library.errors';
import type { ErrorCode, Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import { buildImport } from '@/features/models/domain/model-import-build.utils';
import { sourceFilter } from '@/features/models/domain/model-source-filters.utils';
import type { ModelHit, SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import type { IModelSource } from '@/features/models/domain/model.source.interface';
import { PhError } from '@/features/polyhaven/domain/polyhaven.errors';
import type { IPolyHavenGateway } from '@/features/polyhaven/domain/polyhaven.gateway.interface';
import { POLYHAVEN_TYPES } from '@/features/polyhaven/domain/polyhaven.types';
import { isAssetId, PH_SITE, queryItems, type PhItem } from '@/features/polyhaven/domain/polyhaven.utils';

const PAGE = 24;
const MAX_TAGS = 25;
const LICENSE = { slug: 'cc0', label: 'CC0 1.0' } as const;

const CODES: Record<number, ErrorCode> = {
  429: 'rate_limited',
  404: 'no_match',
  413: 'too_big',
  503: 'offline',
};

/** A thrown `PhError` (or anything else) as the refusal value a source returns. */
function refusal(e: unknown): Failure {
  if (e instanceof ModelError) return fail(e.code, e.message, e.steps);
  if (e instanceof PhError) return fail(CODES[e.status] ?? 'upstream', e.message);
  return fail('upstream', 'Poly Haven did not answer. Try again in a moment.');
}

function toHit(it: PhItem): ModelHit {
  const [w, d, h] = it.dims ?? [];
  return {
    source: 'polyhaven',
    uid: it.id,
    name: it.name,
    author: it.authors.join(', ') || 'Poly Haven',
    authorUrl: '',
    license: LICENSE,
    faces: it.polycount ?? null,
    glbBytes: null,
    thumb: `/api/polyhaven/thumb?id=${it.id}&w=256${it.v ? `&v=${it.v}` : ''}`,
    url: `${PH_SITE}/a/${it.id}`,
    tags: [...it.cats, ...it.tags].slice(0, MAX_TAGS),
    likes: it.downloads,
    views: null,
    published: '',
    textures: null,
    textureMax: null,
    ...(w && d && h ? { sizeM: [w, d, h] as [number, number, number] } : {}),
  };
}

/** Poly Haven models (CC0, no key): the cached listing filtered in memory, one 1k glb per download through the existing gateway. */
@injectable()
export class PolyHavenSource implements IModelSource {
  readonly id = 'polyhaven';
  readonly label = 'Poly Haven';
  readonly needsKey = false;
  readonly licenses: readonly LicenseSlug[] = ['cc0'];

  constructor(@inject(POLYHAVEN_TYPES.Gateway) private readonly gateway: IPolyHavenGateway) {}

  isReady(): boolean {
    return true;
  }

  async search(q: SourceQuery, _signal?: AbortSignal): Promise<SourcePage | Failure> {
    const chip = sourceFilter('polyhaven', q.filter);
    const text = q.text.trim();
    const none: SourcePage = { hits: [], next: null, hidden: 0 };
    if (q.filter && !text && !chip) return none;
    let all: PhItem[];
    try {
      all = await this.gateway.list('models');
    } catch (e) {
      return refusal(e);
    }
    const pool = all.filter((it) => {
      if (it.type !== 'models') return false;
      if (!chip) return true;
      if (chip.category !== undefined && !it.cats.includes(String(chip.category))) return false;
      if (!chip.terms.length) return true;
      const hay = [it.name.toLowerCase(), ...it.tags, ...it.cats];
      return chip.terms.some((t) => hay.some((h) => h.includes(t)));
    });
    const asked = Number(q.cursor);
    const r = queryItems(pool, 'models', {
      q: text,
      page: Number.isInteger(asked) && asked > 0 ? asked : 0,
      limit: PAGE,
    });
    const more = (r.page + 1) * PAGE < r.total;
    return { hits: r.items.map(toHit), next: more ? String(r.page + 1) : null, hidden: 0 };
  }

  async download(uid: string, _signal?: AbortSignal): Promise<ImportOk | Failure> {
    if (!isAssetId(uid)) return fail('bad_request', 'That is not a Poly Haven model id.');
    try {
      const item = await this.gateway.item('models', uid);
      if (!item) return fail('no_match', 'Poly Haven has no model with that id.');
      const { bytes } = await this.gateway.download('model', uid, '1k');
      return buildImport(bytes, {
        source: 'polyhaven',
        uid,
        name: item.name,
        author: item.authors.join(', ') || 'Poly Haven',
        authorUrl: '',
        license: 'cc0',
        sourceUrl: `${PH_SITE}/a/${uid}`,
        via: 'Poly Haven',
      });
    } catch (e) {
      return refusal(e);
    }
  }
}
