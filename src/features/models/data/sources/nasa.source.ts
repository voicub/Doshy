import { inject, injectable } from 'inversify';
import { fail, ModelError } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import { buildImport, MAX_SOURCE_DOWNLOAD } from '@/features/models/domain/model-import-build.utils';
import type { ModelHit, SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import type { IModelSource } from '@/features/models/domain/model.source.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { ISafeFetch } from '@/features/models/domain/safe-fetch.service.interface';
import { list, num, obj } from '@/features/models/domain/untrusted-json.utils';

const REPO = 'nasa/NASA-3D-Resources';
const TREE = `https://api.github.com/repos/${REPO}/git/trees/master?recursive=1`;
const RAW = `https://raw.githubusercontent.com/${REPO}/master`;
const PAGE_URL = `https://github.com/${REPO}/tree/master`;
const USAGE_URL = 'https://www.nasa.gov/nasa-brand-center/images-and-media/';
const HOSTS = ['api.github.com', 'raw.githubusercontent.com'];
const MAX_COMPRESSED = 300;
const PAGE = 24;
const MAX_FILE = 60 * 1024 * 1024;
const MAX_PICTURE = 1024 * 1024;
const MAX_PATH = 200;
/** GitHub allows 60 unauthenticated requests an hour per address, so the list is kept a day. */
const INDEX_TTL_MS = 24 * 60 * 60 * 1000;
// eslint-disable-next-line no-control-regex -- control characters are refused on purpose
const GLB_PATH = /^3D Models\/[^\u0000-\u001f]{1,190}\.glb$/;
const PICTURE = /\.(png|jpe?g|webp)$/i;
const LICENSE = { slug: 'pd', label: 'Public domain (NASA)' } as const;

type Entry = {
  path: string;
  name: string;
  folder: string;
  bytes: number;
  /** Lower case path, what typed words are looked for in. */
  haystack: string;
  thumb: string;
};

const rawUrl = (path: string) => `${RAW}/${path.split('/').map(encodeURIComponent).join('/')}`;
const safePath = (p: string) => p.length <= MAX_PATH && !p.split('/').includes('..');

/** The `.glb` files (60 MB or less) of the repository's tree, with the first small picture of each folder as its preview, sorted by name. */
function toIndex(body: unknown): Entry[] {
  const blobs = list(obj(body).tree)
    .map(obj)
    .filter((t) => t.type === 'blob' && typeof t.path === 'string' && t.path.startsWith('3D Models/'))
    .map((t) => ({ path: String(t.path), bytes: num(t.size) }));
  const pictures = new Map<string, string>();
  for (const b of blobs.filter((b) => PICTURE.test(b.path) && b.bytes <= MAX_PICTURE && safePath(b.path)).sort((a, b) => a.path.localeCompare(b.path))) {
    const folder = b.path.slice(0, b.path.lastIndexOf('/'));
    if (!pictures.has(folder)) pictures.set(folder, b.path);
  }
  return blobs
    .filter((b) => GLB_PATH.test(b.path) && safePath(b.path) && b.bytes > 0 && b.bytes <= MAX_FILE)
    .map((b): Entry => {
      const cut = b.path.lastIndexOf('/');
      const folder = b.path.slice(0, cut);
      const picture = pictures.get(folder);
      return {
        path: b.path,
        name: b.path.slice(cut + 1, -'.glb'.length).replace(/_/g, ' ').trim(),
        folder,
        bytes: b.bytes,
        haystack: b.path.toLowerCase(),
        thumb: picture ? `/api/models/thumb?source=nasa&u=${encodeURIComponent(rawUrl(picture))}` : '',
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.path.localeCompare(b.path));
}

function toHit(e: Entry): ModelHit {
  const words = e.folder.slice('3D Models/'.length).toLowerCase().match(/[a-z0-9]{3,}/g) ?? [];
  return {
    source: 'nasa',
    uid: e.path,
    name: e.name,
    author: 'NASA',
    authorUrl: 'https://www.nasa.gov',
    license: LICENSE,
    faces: null,
    glbBytes: e.bytes,
    thumb: e.thumb,
    url: `${PAGE_URL}/${e.folder.split('/').map(encodeURIComponent).join('/')}`,
    tags: [...new Set(words)].slice(0, 8),
    likes: null,
    views: null,
    published: '',
    textures: null,
    textureMax: null,
  };
}

/** NASA 3D Resources (public domain in the US, no key): the repository's file list is read once a day and searched in memory. */
@injectable()
export class NasaSource implements IModelSource {
  readonly id = 'nasa';
  readonly label = 'NASA';
  readonly needsKey = false;
  readonly licenses: readonly LicenseSlug[] = ['pd'];

  private cached: { at: number; entries: Entry[] } | null = null;
  private loading: Promise<Entry[] | Failure> | null = null;
  private readonly compressed = new Set<string>();

  constructor(@inject(MODELS_TYPES.SafeFetch) private readonly safe: ISafeFetch) {}

  isReady(): boolean {
    return true;
  }

  private async load(signal: AbortSignal): Promise<Entry[] | Failure> {
    const r = await this.safe.get(TREE, {
      hosts: HOSTS,
      maxBytes: 8 * 1024 * 1024,
      timeoutMs: 20_000,
      headers: { accept: 'application/vnd.github+json' },
      signal,
    });
    if ('status' in r) {
      // GitHub answers 403 when the hour's requests are used up.
      return r.error.code === 'not_allowed'
        ? fail('rate_limited', 'The NASA list could not be loaded right now (GitHub limits how often it is asked). Try again later.')
        : r;
    }
    try {
      return toIndex(JSON.parse(new TextDecoder().decode(r.bytes)) as unknown);
    } catch {
      return fail('upstream', 'The NASA list could not be read. Try again in a moment.');
    }
  }

  /** The cached list, or a fresh one; a failed load is not kept, and requests that arrive meanwhile share one load. */
  private async index(signal: AbortSignal): Promise<Entry[] | Failure> {
    if (this.cached && Date.now() - this.cached.at < INDEX_TTL_MS) return this.cached.entries;
    this.loading ??= this.load(signal).then((r) => {
      if (!('status' in r)) this.cached = { at: Date.now(), entries: r };
      return r;
    }).finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  async search(query: SourceQuery, signal: AbortSignal): Promise<SourcePage | Failure> {
    const words = query.text.toLowerCase().split(/\s+/).filter(Boolean);
    // NASA has no home categories: a chip alone finds nothing here.
    if (!words.length && query.filter) return { hits: [], next: null, hidden: 0 };
    const all = await this.index(signal);
    if ('status' in all) return all;
    const found = all.filter((e) => words.every((w) => e.haystack.includes(w)));
    const matches = found.filter((e) => !this.compressed.has(e.path));
    const offset = /^\d{1,5}$/.test(query.cursor ?? '') ? Number(query.cursor) : 0;
    const end = offset + PAGE;
    return {
      hits: matches.slice(offset, end).map(toHit),
      next: end < matches.length ? String(end) : null,
      // Counted on the first page only, so paging does not count them twice.
      hidden: offset === 0 ? found.length - matches.length : 0,
    };
  }

  /** A file that turned out to need mesh compression is left out of later searches (oldest forgotten past 300). */
  private remember(path: string): void {
    this.compressed.add(path);
    if (this.compressed.size > MAX_COMPRESSED) this.compressed.delete(this.compressed.values().next().value as string);
  }

  async download(uid: string, signal: AbortSignal): Promise<ImportOk | Failure> {
    if (!GLB_PATH.test(uid) || !safePath(uid)) return fail('bad_request', 'That is not a NASA model id.');
    const all = await this.index(signal);
    if ('status' in all) return all;
    const entry = all.find((e) => e.path === uid);
    if (!entry) return fail('no_match', 'That model is not in the NASA list.');
    const raw = await this.safe.get(rawUrl(entry.path), {
      hosts: HOSTS,
      maxBytes: MAX_SOURCE_DOWNLOAD,
      timeoutMs: 60_000,
      signal,
    });
    if ('status' in raw) return raw;
    try {
      return buildImport(raw.bytes, {
        source: 'nasa',
        uid,
        name: entry.name,
        author: 'NASA',
        authorUrl: 'https://www.nasa.gov',
        license: 'pd',
        licenseLabel: LICENSE.label,
        licenseUrl: USAGE_URL,
        sourceUrl: toHit(entry).url,
        via: 'NASA 3D Resources',
      });
    } catch (e) {
      if (e instanceof ModelError) {
        if (e.code === 'invalid_model' && /compression/i.test(e.message)) this.remember(uid);
        return fail(e.code, e.message, e.steps);
      }
      throw e;
    }
  }

  async thumb(url: string, signal: AbortSignal) {
    const ok = url.startsWith(`${RAW}/3D%20Models/`) && PICTURE.test(url) && !/(^|\/)(\.\.|%2e%2e)(\/|$)/i.test(url) && !/[?#\s]/.test(url);
    if (!ok) return fail('bad_request', 'That is not a picture of this library.');
    const r = await this.safe.get(url, { hosts: HOSTS, maxBytes: MAX_PICTURE, timeoutMs: 15_000, types: ['image/'], signal });
    return 'status' in r ? r : { bytes: r.bytes, mime: r.contentType };
  }
}
