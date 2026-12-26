import { inject, injectable } from 'inversify';
import { fail, ModelError } from '@/features/models/domain/model-library.errors';
import type { Failure, ImportOk, LicenseSlug } from '@/features/models/domain/model-library.model';
import { buildImport, MAX_SOURCE_DOWNLOAD } from '@/features/models/domain/model-import-build.utils';
import { MAX_TERMS, sourceFilter } from '@/features/models/domain/model-source-filters.utils';
import type { ModelHit, SourcePage, SourceQuery } from '@/features/models/domain/model-source.model';
import type { IModelSource } from '@/features/models/domain/model.source.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import type { ISafeFetch } from '@/features/models/domain/safe-fetch.service.interface';
import { list, num, obj, str } from '@/features/models/domain/untrusted-json.utils';

const HOST = '3d-api.si.edu';
const API = `https://${HOST}/api/v1.0/content/file/search`;
const SITE = 'https://3d.si.edu/';
const AUTHOR = { name: 'Smithsonian Institution', url: 'https://www.si.edu/openaccess' };
const LICENSE = { slug: 'cc0', label: 'CC0 1.0' } as const;
/** Rows asked per request; the API's own cap is higher. A page of hits never splits a model, so it holds a little less. */
const ROWS = 400;
const MAX_FILE = 60 * 1024 * 1024;
const MAX_THUMB = 512 * 1024;
const MODEL_ID = /^3d_package:[0-9a-f-]{36}$/;
/** The addresses of the API's files: https, its own host, under a package folder; names carry parentheses and commas, never spaces or queries. */
const FILE_URI = /^https:\/\/3d-api\.si\.edu\/content\/document\/3d_package:[0-9a-f-]{36}\/[^\s?#]+$/;

/** One file of a model, as the API lists it (a model has a row per file). */
type SiFile = {
  uri: string;
  name: string;
  usage: string;
  quality: string;
  fileType: string;
  modelType: string;
  draco: boolean;
  size: number | null;
};

/** The adjacent rows of one model; `start` is the row where the group began in its reply. */
type Group = { uid: string; title: string; start: number; files: SiFile[] };

/** The rows of a reply as groups. A row that is not a well-formed file of a package is skipped, but still counts for `start`. */
function toGroups(rows: unknown[]): Group[] {
  const groups: Group[] = [];
  rows.forEach((raw, i) => {
    const row = obj(raw);
    const c = obj(row.content);
    const uid = str(c.model_url, 60);
    if (!MODEL_ID.test(uid)) return;
    let g = groups.at(-1);
    if (!g || g.uid !== uid) {
      g = { uid, title: str(row.title, 120), start: i, files: [] };
      groups.push(g);
    }
    const uri = typeof c.uri === 'string' && FILE_URI.test(c.uri) ? c.uri : '';
    if (!uri) return;
    g.files.push({
      uri,
      name: uri.slice(uri.lastIndexOf('/') + 1),
      usage: str(c.usage, 30),
      quality: str(c.quality, 30),
      fileType: str(c.file_type, 10).toLowerCase(),
      modelType: str(c.model_type, 10).toLowerCase(),
      draco: c.draco_compressed === true,
      size: num(c.file_size) || null,
    });
  });
  return groups;
}

/** The one file an import takes: the smallest plain `Download3D` glb, else the smallest glTF zip, else the smallest Draco compressed glb (the browser decodes it). Undefined when there is none. */
function chooseFile(g: Group): SiFile | undefined {
  const usable = g.files.filter(
    (f) => f.usage === 'Download3D' && (f.size === null || f.size <= MAX_FILE),
  );
  const bySize = (a: SiFile, b: SiFile) => (a.size ?? MAX_FILE) - (b.size ?? MAX_FILE);
  const isDraco = (f: SiFile) => f.draco || /draco/i.test(f.name);
  const glbs = usable.filter((f) => f.fileType === 'glb');
  const plain = glbs.filter((f) => !isDraco(f)).sort(bySize);
  const zips = usable.filter((f) => f.fileType === 'zip' && f.modelType === 'gltf').sort(bySize);
  return plain[0] ?? zips[0] ?? glbs.filter(isDraco).sort(bySize)[0];
}

/** Triangles from a file name such as `chair-150k-4096.glb` (the API's "150k" is the model's face budget), else null. */
function facesOf(name: string): number | null {
  const m = /(?:^|[-_ ])(\d{1,4})k(?=[-_.])/i.exec(name);
  return m ? Number(m[1]) * 1000 : null;
}

function toHit(g: Group, file: SiFile): ModelHit {
  const pic = g.files.find((f) => f.usage === 'Image2D' && f.quality === 'Thumb' && /\.jpe?g$/i.test(f.name));
  const words = g.title.toLowerCase().match(/[a-z]{3,}/g) ?? [];
  return {
    source: 'smithsonian',
    uid: g.uid,
    name: g.title || 'Smithsonian model',
    author: AUTHOR.name,
    authorUrl: AUTHOR.url,
    license: LICENSE,
    faces: facesOf(file.name),
    glbBytes: file.size,
    thumb: pic ? `/api/models/thumb?source=smithsonian&u=${encodeURIComponent(pic.uri)}` : '',
    url: SITE,
    tags: [...new Set(words)].slice(0, 8),
    likes: null,
    views: null,
    published: '',
    textures: null,
    textureMax: null,
  };
}

const isFailure = (r: { body: unknown } | Failure): r is Failure => 'status' in r;

/** The cursor holds one row offset per search word, `x` for a word that has no more pages. */
function startsOf(cursor: string | undefined, count: number): (number | null)[] {
  if (!cursor) return Array.from({ length: count }, () => 0);
  const parts = cursor.split(',');
  return Array.from({ length: count }, (_, i) => (/^\d{1,7}$/.test(parts[i] ?? '') ? Number(parts[i]) : null));
}

type TermPage = { groups: Group[]; next: number | null };

/**
 * Smithsonian Open Access 3D models (CC0, no key). The API lists one row per file, so a model is rebuilt from its adjacent rows. A page ends at
 * a model boundary: when more rows remain, the last (maybe cut) model is left for the next page, which starts at its first row.
 */
@injectable()
export class SmithsonianSource implements IModelSource {
  readonly id = 'smithsonian';
  readonly label = 'Smithsonian';
  readonly needsKey = false;
  readonly licenses: readonly LicenseSlug[] = ['cc0'];

  constructor(@inject(MODELS_TYPES.SafeFetch) private readonly safe: ISafeFetch) {}

  isReady(): boolean {
    return true;
  }

  private async json(url: string, signal: AbortSignal): Promise<{ body: unknown } | Failure> {
    const r = await this.safe.get(url, {
      hosts: [HOST],
      maxBytes: 4 * 1024 * 1024,
      timeoutMs: 20_000,
      headers: { accept: 'application/json' },
      signal,
    });
    if ('status' in r) return r;
    try {
      return { body: JSON.parse(new TextDecoder().decode(r.bytes)) as unknown };
    } catch {
      return fail('upstream', 'The Smithsonian 3D library sent an answer that could not be read.');
    }
  }

  /** One request: the groups of its rows, how many rows came back and how many the search has in all. */
  private async rows(
    term: string,
    start: number,
    signal: AbortSignal,
  ): Promise<{ groups: Group[]; count: number; total: number } | Failure> {
    const url = `${API}?q=${encodeURIComponent(term)}&rows=${ROWS}&start=${start}`;
    const r = await this.json(url, signal);
    if (isFailure(r)) return r;
    const body = obj(r.body);
    const rows = list(body.rows);
    return { groups: toGroups(rows), count: rows.length, total: num(body.rowCount) };
  }

  /** One page of one search word: no model is ever split, see the class comment. */
  private async page(term: string, start: number, signal: AbortSignal): Promise<TermPage | Failure> {
    const r = await this.rows(term, start, signal);
    if ('status' in r) return r;
    const more = r.count > 0 && start + r.count < r.total;
    if (!more) return { groups: r.groups, next: null };
    // A single model that fills the page is taken whole; otherwise the last one may be cut, so it waits for the next page.
    if (r.groups.length <= 1) return { groups: r.groups, next: start + r.count };
    const last = r.groups[r.groups.length - 1];
    return { groups: r.groups.slice(0, -1), next: start + last.start };
  }

  async search(query: SourceQuery, signal: AbortSignal): Promise<SourcePage | Failure> {
    const typed = query.text.trim();
    const terms = typed ? [typed] : [...(sourceFilter('smithsonian', query.filter)?.terms ?? [])].slice(0, MAX_TERMS);
    if (!terms.length) return { hits: [], next: null, hidden: 0 };
    const starts = startsOf(query.cursor, terms.length);
    const replies = await Promise.all(
      terms.map((t, i): Promise<TermPage | Failure | null> => {
        const s = starts[i];
        return s === null ? Promise.resolve(null) : this.page(t, s, signal);
      }),
    );
    const live = replies.filter((r): r is TermPage | Failure => r !== null);
    const pages = live.filter((r): r is TermPage => !('status' in r));
    if (live.length && !pages.length) return live[0] as Failure;

    const seen = new Set<string>();
    const hits: ModelHit[] = [];
    let hidden = 0;
    for (const g of pages.flatMap((p) => p.groups)) {
      if (seen.has(g.uid)) continue;
      seen.add(g.uid);
      const file = chooseFile(g);
      if (!file) hidden += 1;
      else {
        hits.push(toHit(g, file)); // the triangle ceiling is applied (and counted) once for every library by the use case
      }
    }
    const next = replies.map((r) => (r && !('status' in r) && r.next !== null ? r.next : null));
    // A word whose request failed is not retried through the cursor (the others go on).
    return { hits, next: next.every((n) => n === null) ? null : next.map((n) => n ?? 'x').join(','), hidden };
  }

  async download(uid: string, signal: AbortSignal): Promise<ImportOk | Failure> {
    if (!MODEL_ID.test(uid)) return fail('bad_request', 'That is not a Smithsonian model id.');
    // There is no lookup by package: the search finds a package when asked for its bare id.
    const found = await this.rows(uid.slice('3d_package:'.length), 0, signal);
    if ('status' in found) return found;
    const group = found.groups.find((g) => g.uid === uid);
    const file = group && chooseFile(group);
    if (!group || !file) return fail('no_match', 'Search for this model again, then import it.');
    const raw = await this.safe.get(file.uri, {
      hosts: [HOST],
      maxBytes: MAX_SOURCE_DOWNLOAD,
      timeoutMs: 60_000,
      signal,
    });
    if ('status' in raw) return raw;
    try {
      return buildImport(raw.bytes, {
        source: 'smithsonian',
        uid,
        name: group.title || 'Smithsonian model',
        author: AUTHOR.name,
        authorUrl: AUTHOR.url,
        license: 'cc0',
        sourceUrl: SITE,
        via: 'the Smithsonian Institution',
      });
    } catch (e) {
      if (e instanceof ModelError) return fail(e.code, e.message, e.steps);
      throw e;
    }
  }

  async thumb(url: string, signal: AbortSignal) {
    if (!FILE_URI.test(url) || !/\.(jpe?g|png)$/i.test(url)) return fail('bad_request', 'That is not a picture of this library.');
    const r = await this.safe.get(url, {
      hosts: [HOST],
      maxBytes: MAX_THUMB,
      timeoutMs: 15_000,
      types: ['image/'],
      signal,
    });
    return 'status' in r ? r : { bytes: r.bytes, mime: r.contentType };
  }
}
