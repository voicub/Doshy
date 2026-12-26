import { inject, injectable } from 'inversify';
import { fail, needsKey, ModelError } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import { buildImport, MAX_SOURCE_DOWNLOAD } from '@/features/models/domain/model-import-build.utils';
import { MODEL_SOURCES } from '@/features/models/domain/model-source-info.utils';
import { MAX_TERMS, sourceFilter } from '@/features/models/domain/model-source-filters.utils';
import type { ModelHit, SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import type { IModelSourceEnv } from '@/features/models/domain/model-source-env.service.interface';
import type { IModelSource } from '@/features/models/domain/model.source.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { ISafeFetch, SafeGetReply } from '@/features/models/domain/safe-fetch.service.interface';
import { list, num, obj, str } from '@/features/models/domain/untrusted-json.utils';

const API = 'https://api.poly.pizza/v1.1';
const FILES = 'https://static.poly.pizza/';
const SITE = 'https://poly.pizza';
const HOSTS = ['api.poly.pizza', 'static.poly.pizza'];
const PAGE = 32;
const JSON_MAX = 2 * 1024 * 1024;
const THUMB_MAX = 512 * 1024;
const TIMEOUT_MS = 10_000;
const ID_RE = /^[A-Za-z0-9_-]{6,16}$/;
const CC = 'https://creativecommons.org/';

type Licence = { slug: LicenseSlug; label: string; url: string };
// The licence strings Poly Pizza writes; anything else (it has none today) cannot be reused here and is dropped.
const LICENCES: Record<string, Licence> = {
  'CC0 1.0': { slug: 'cc0', label: 'CC0 1.0', url: `${CC}publicdomain/zero/1.0/` },
  'CC-BY 3.0': { slug: 'by', label: 'CC BY 3.0', url: `${CC}licenses/by/3.0/` },
  'CC-BY 4.0': { slug: 'by', label: 'CC BY 4.0', url: `${CC}licenses/by/4.0/` },
};

type Parsed = { hit: ModelHit; download: string; licence: Licence };

/** One record of the API as a hit, or null when its licence, id or file address cannot be used. */
function parse(raw: unknown): Parsed | null {
  const r = obj(raw);
  const id = typeof r.ID === 'string' && ID_RE.test(r.ID) ? r.ID : '';
  const licence = typeof r.Licence === 'string' ? LICENCES[r.Licence] : undefined;
  const download = typeof r.Download === 'string' && r.Download.startsWith(FILES) ? r.Download : '';
  if (!id || !licence || !download) return null;
  const user = str(obj(r.Creator).Username, 60);
  const thumb = typeof r.Thumbnail === 'string' && r.Thumbnail.startsWith(FILES) ? r.Thumbnail : '';
  const tris = num(r['Tri Count']);
  return {
    download,
    licence,
    hit: {
      source: 'polypizza',
      uid: id,
      name: str(r.Title, 80) || id,
      author: user || 'Unknown',
      authorUrl: user ? `${SITE}/u/${encodeURIComponent(user)}` : '',
      license: { slug: licence.slug, label: licence.label },
      faces: tris > 0 ? Math.round(tris) : null,
      glbBytes: null,
      thumb: thumb ? `/api/models/thumb?source=polypizza&u=${encodeURIComponent(thumb)}` : '',
      url: `${SITE}/m/${id}`,
      tags: list(r.Tags)
        .map((t) => str(t, 40))
        .filter(Boolean)
        .slice(0, 25),
      likes: null,
      views: null,
      published: '',
      textures: null,
      textureMax: null,
    },
  };
}

const isReply = (r: SafeGetReply | Failure): r is SafeGetReply => 'bytes' in r;
const isFailure = (r: { body: unknown } | Failure): r is Failure => 'status' in r;

/** Poly Pizza (CC0 and CC BY, needs the owner's free key, sent only to its own two hosts and never anywhere else). */
@injectable()
export class PolyPizzaSource implements IModelSource {
  readonly id = 'polypizza';
  readonly label = 'Poly Pizza';
  readonly needsKey = true;
  readonly licenses: readonly LicenseSlug[] = ['cc0', 'by'];

  constructor(
    @inject(MODELS_TYPES.SafeFetch) private readonly safe: ISafeFetch,
    @inject(MODELS_TYPES.SourceEnv) private readonly env: IModelSourceEnv,
  ) {}

  isReady(): boolean {
    return !!this.env.key('POLY_PIZZA_KEY');
  }

  private noKey(): Failure {
    return needsKey(this.label, MODEL_SOURCES.find((s) => s.id === 'polypizza')?.key?.steps ?? []);
  }

  private get(url: string, key: string, signal: AbortSignal, max: number, types?: string[]) {
    return this.safe.get(url, {
      hosts: url.startsWith(FILES) ? ['static.poly.pizza'] : HOSTS,
      maxBytes: max,
      timeoutMs: TIMEOUT_MS,
      headers: { 'x-auth-token': key, accept: types ? 'image/*' : 'application/json' },
      ...(types ? { types } : {}),
      signal,
    });
  }

  private async json(url: string, key: string, signal: AbortSignal): Promise<{ body: unknown } | Failure> {
    const r = await this.get(url, key, signal, JSON_MAX);
    if (!isReply(r)) return r;
    try {
      return { body: JSON.parse(new TextDecoder().decode(r.bytes)) as unknown };
    } catch {
      return fail('upstream', 'Poly Pizza sent a reply that could not be read.');
    }
  }

  async search(q: SourceQuery, signal: AbortSignal): Promise<SourcePage | Failure> {
    const key = this.env.key('POLY_PIZZA_KEY');
    if (!key) return this.noKey();
    const text = q.text.trim();
    const chip = sourceFilter('polypizza', q.filter);
    const terms = text ? [text] : (chip?.terms ?? []).slice(0, MAX_TERMS);
    if (!terms.length) return { hits: [], next: null, hidden: 0 };
    const asked = Number(q.cursor);
    const page = Number.isInteger(asked) && asked > 0 ? asked : 0;
    const replies = await Promise.all(
      terms.map(async (term) => {
        const p = new URLSearchParams({ Limit: String(PAGE), Page: String(page) });
        if (chip?.category !== undefined) p.set('Category', String(chip.category));
        if (q.license === 'cc0') p.set('License', '1');
        return this.json(`${API}/search/${encodeURIComponent(term)}?${p}`, key, signal);
      }),
    );
    const ok = replies.filter((r): r is { body: unknown } => !isFailure(r));
    if (!ok.length) return replies.find(isFailure) as Failure;
    const merged = new Map<string, ModelHit>();
    for (const reply of ok)
      for (const raw of list(obj(reply.body).results)) {
        const p = parse(raw);
        if (p && !merged.has(p.hit.uid)) merged.set(p.hit.uid, p.hit);
      }
    const first = obj(ok[0].body);
    const more = page * PAGE + list(first.results).length < num(first.total);
    return { hits: [...merged.values()], next: more ? String(page + 1) : null, hidden: 0 };
  }

  async download(uid: string, signal: AbortSignal): Promise<ImportOk | Failure> {
    const key = this.env.key('POLY_PIZZA_KEY');
    if (!key) return this.noKey();
    if (!ID_RE.test(uid)) return fail('bad_request', 'That is not a Poly Pizza model id.');
    const meta = await this.json(`${API}/model/${uid}`, key, signal);
    if (isFailure(meta)) return meta;
    const p = parse(meta.body);
    if (!p) return fail('not_allowed', 'This model cannot be used here: its licence or its file is not allowed.');
    const file = await this.get(p.download, key, signal, MAX_SOURCE_DOWNLOAD);
    if (!isReply(file)) return file;
    try {
      return buildImport(file.bytes, {
        source: 'polypizza',
        uid,
        name: p.hit.name,
        author: p.hit.author,
        authorUrl: p.hit.authorUrl,
        license: p.licence.slug,
        licenseLabel: p.licence.label,
        licenseUrl: p.licence.url,
        sourceUrl: p.hit.url,
        via: 'Poly Pizza',
      });
    } catch (e) {
      if (e instanceof ModelError) return fail(e.code, e.message, e.steps);
      throw e;
    }
  }

  async thumb(url: string, signal: AbortSignal) {
    const key = this.env.key('POLY_PIZZA_KEY');
    if (!key) return this.noKey();
    if (!url.startsWith(FILES)) return fail('not_allowed', 'That picture is not on Poly Pizza.');
    const r = await this.get(url, key, signal, THUMB_MAX, ['image/']);
    return isReply(r) ? { bytes: r.bytes, mime: r.contentType } : r;
  }
}
