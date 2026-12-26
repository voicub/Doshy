import { inject, injectable } from 'inversify';
import { KHRONOS_INDEX, KHRONOS_PAGE, KHRONOS_RAW, type KhronosEntry } from '@/features/models/domain/khronos-index.constants';
import { fail, ModelError } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import { buildImport, MAX_SOURCE_DOWNLOAD } from '@/features/models/domain/model-import-build.utils';
import { LICENSE_LABELS } from '@/features/models/domain/model-license.utils';
import { MAX_TERMS, sourceFilter } from '@/features/models/domain/model-source-filters.utils';
import type { ModelHit, SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import type { IModelSource } from '@/features/models/domain/model.source.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { ISafeFetch } from '@/features/models/domain/safe-fetch.service.interface';

const HOST = 'raw.githubusercontent.com';
const PAGE = 24;
const MAX_THUMB = 512 * 1024;
const NAME = /^[A-Za-z0-9_-]{1,60}$/;
const SHOT = new RegExp(`^${KHRONOS_RAW.replace(/[.]/g, '\\.')}/[A-Za-z0-9_-]{1,60}/screenshot/screenshot\\.(jpg|png)$`);

const screenshot = (e: KhronosEntry) => `${KHRONOS_RAW}/${e.name}/screenshot/screenshot.${e.png ? 'png' : 'jpg'}`;
const haystack = (e: KhronosEntry) => [e.name, e.label, ...e.tags].join(' ').toLowerCase();

function toHit(e: KhronosEntry): ModelHit {
  return {
    source: 'khronos',
    uid: e.name,
    name: e.label,
    author: e.author,
    authorUrl: '',
    license: { slug: e.license, label: LICENSE_LABELS[e.license] },
    faces: null,
    glbBytes: null,
    thumb: `/api/models/thumb?source=khronos&u=${encodeURIComponent(screenshot(e))}`,
    url: `${KHRONOS_PAGE}/${e.name}`,
    tags: e.tags,
    likes: null,
    views: null,
    published: '',
    textures: null,
    textureMax: null,
  };
}

/** Khronos glTF-Sample-Assets (CC0 and CC BY, no key): a hand checked table (`khronos-index.constants.ts`) searched in memory, files from GitHub. */
@injectable()
export class KhronosSource implements IModelSource {
  readonly id = 'khronos';
  readonly label = 'Khronos samples';
  readonly needsKey = false;
  readonly licenses: readonly LicenseSlug[] = ['cc0', 'by'];

  constructor(@inject(MODELS_TYPES.SafeFetch) private readonly safe: ISafeFetch) {}

  isReady(): boolean {
    return true;
  }

  async search(query: SourceQuery): Promise<SourcePage | Failure> {
    const words = query.text.toLowerCase().split(/\s+/).filter(Boolean);
    const terms = [...(sourceFilter('khronos', query.filter)?.terms ?? [])].slice(0, MAX_TERMS);
    // A chip this library has no words for finds nothing here; no chip and no words lists everything.
    if (!words.length && query.filter && !terms.length) return { hits: [], next: null, hidden: 0 };
    const matches = KHRONOS_INDEX.filter((e) => {
      if (query.license === 'cc0' && e.license !== 'cc0') return false;
      const h = haystack(e);
      if (words.length) return words.every((w) => h.includes(w));
      return !terms.length || terms.some((t) => h.includes(t));
    });
    const offset = /^\d{1,5}$/.test(query.cursor ?? '') ? Number(query.cursor) : 0;
    const end = offset + PAGE;
    return {
      hits: matches.slice(offset, end).map(toHit),
      next: end < matches.length ? String(end) : null,
      hidden: 0,
    };
  }

  async download(uid: string, signal: AbortSignal): Promise<ImportOk | Failure> {
    const entry = NAME.test(uid) ? KHRONOS_INDEX.find((e) => e.name === uid) : undefined;
    if (!entry) return fail('no_match', 'That model is not in the Khronos list.');
    const ext = entry.file === 'glTF-Binary' ? 'glb' : 'gltf';
    const raw = await this.safe.get(`${KHRONOS_RAW}/${entry.name}/${entry.file}/${entry.name}.${ext}`, {
      hosts: [HOST],
      maxBytes: MAX_SOURCE_DOWNLOAD,
      timeoutMs: 60_000,
      signal,
    });
    if ('status' in raw) return raw;
    try {
      return buildImport(raw.bytes, {
        source: 'khronos',
        uid,
        name: entry.label,
        author: entry.author,
        authorUrl: '',
        license: entry.license,
        sourceUrl: `${KHRONOS_PAGE}/${entry.name}`,
        via: 'the Khronos Group',
      });
    } catch (e) {
      if (e instanceof ModelError) return fail(e.code, e.message, e.steps);
      throw e;
    }
  }

  async thumb(url: string, signal: AbortSignal) {
    if (!SHOT.test(url)) return fail('bad_request', 'That is not a picture of this library.');
    const r = await this.safe.get(url, { hosts: [HOST], maxBytes: MAX_THUMB, timeoutMs: 15_000, types: ['image/'], signal });
    return 'status' in r ? r : { bytes: r.bytes, mime: r.contentType };
  }
}
