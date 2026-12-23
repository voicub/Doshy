import { inject, injectable } from 'inversify';
import { readCapped } from '@/core/utils/read-capped.utils';
import { glbReport, gltfZipToGlb, readZip, stripGlb, validateGlb } from '@/features/models/domain/glb.utils';
import { ModelError, TOKEN_STEPS, fail, needsToken } from '@/features/models/domain/model-library.errors';
import type {
  Failure,
  ImportOk,
  LicenseSlug,
  ModelAttribution,
  SearchHit,
  SearchPage,
  SearchParams,
} from '@/features/models/domain/model-library.model';
import {
  LICENSE_LABELS,
  LICENSE_URLS,
  SLUGS,
  attributionLine,
  isUid,
  licenseSlug,
} from '@/features/models/domain/model-license.utils';
import { DEFAULT_TRIANGLES, quickFilter, rankByQuality } from '@/features/models/domain/home-model-filters.utils';
import {
  allowedSlugs,
  decodeCursor,
  type Cursor,
  interleave,
  nextCursor,
  searchQuery,
  shapeSearch,
} from '@/features/models/domain/sketchfab-search.utils';
import {
  DOWNLOAD_HOSTS,
  DOWNLOAD_TIMEOUT_MS,
  MAX_ARCHIVE,
  SEARCH_TIMEOUT_MS,
  SKETCHFAB_API,
} from '@/features/models/domain/sketchfab.constants';
import type { ISketchfabEnv } from '@/features/models/domain/sketchfab-env.service.interface';
import type { ISketchfabGateway } from '@/features/models/domain/sketchfab.gateway.interface';
import { MODELS_TYPES } from '@/features/models/domain/models.types';
import { clean, num, obj, sketchfabUrl, str, type Json } from '@/features/models/domain/untrusted-json.utils';

type LicensePage = { slug: LicenseSlug; status: number } & Partial<{ hits: SearchHit[]; next: string | null }>;

const headersFor = (token?: string): Record<string, string> =>
  token
    ? { Accept: 'application/json', Authorization: `Token ${token}` }
    : { Accept: 'application/json' };

/** Searches and downloads from Sketchfab over the injected network (the tests give it a fake one). */
@injectable()
export class SketchfabGateway implements ISketchfabGateway {
  constructor(@inject(MODELS_TYPES.SketchfabEnv) private readonly env: ISketchfabEnv) {}

  hasToken(): boolean {
    return !!this.env.token;
  }

  async search(p: SearchParams): Promise<SearchPage | Failure> {
    const home = p.scope === 'home';
    const typed = clean(String(p.q ?? '')).slice(0, 100);
    const q = home && p.filter ? typed || quickFilter(p.filter).terms : typed;
    if (q.length < 2) return fail('bad_request', 'Type at least 2 letters to search.');
    let cur: Cursor | null = null;
    if (p.cursor) {
      cur = decodeCursor(p.cursor);
      if (!cur) return fail('bad_request', 'That page link is no longer valid. Search again.');
    }
    const cursors = cur;
    const allowed = home ? allowedSlugs(p.license) : SLUGS;
    const active = cursors ? allowed.filter((s) => cursors[s]) : allowed;
    const results = await Promise.all(active.map((slug) => this.searchOne(q, slug, p, cursors?.[slug])));
    const good = results.filter((r): r is Required<LicensePage> => 'hits' in r);
    if (active.length && !good.length) {
      if (results.some((r) => r.status === 429))
        return fail('rate_limited', 'Sketchfab is busy. Try again in a minute.');
      if (results.every((r) => r.status === 0))
        return fail('offline', 'Could not reach Sketchfab. Check your internet connection.');
      return fail('upstream', 'Sketchfab did not answer. Try again in a minute.');
    }
    const hits = interleave(good);
    return { hits: home ? rankByQuality(hits) : hits, next: nextCursor(good), canDownload: this.hasToken() };
  }

  private async searchOne(
    q: string,
    slug: LicenseSlug,
    p: SearchParams,
    cursor: string | undefined,
  ): Promise<LicensePage> {
    const home =
      p.scope === 'home'
        ? {
            category: p.filter ? quickFilter(p.filter).category : undefined,
            maxTriangles: p.maxTriangles ?? DEFAULT_TRIANGLES,
            pbr: p.pbr === true,
          }
        : undefined;
    const url = `${SKETCHFAB_API}/search?${searchQuery(q, slug, { heavy: p.heavy, anyCategory: p.anyCategory, cursor, home })}`;
    try {
      const res = await this.env.fetch(url, {
        headers: headersFor(this.env.token),
        signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      });
      if (!res.ok) return { slug, status: res.status };
      return { slug, status: 200, ...shapeSearch(await res.json(), slug) };
    } catch {
      return { slug, status: 0 };
    }
  }

  async download(uid: string): Promise<ImportOk | Failure> {
    if (!isUid(uid)) return fail('bad_request', 'That model id does not look right.');
    if (!this.env.token) return needsToken();
    try {
      const notDownloadable =
        'This model cannot be downloaded (it may be private, paid or password protected).';
      const meta = await this.getJson(`${SKETCHFAB_API}/models/${uid}`, notDownloadable);
      const slug = licenseSlug(obj(meta.license).slug) ?? licenseSlug(obj(meta.license).label);
      if (!slug)
        return fail(
          'not_allowed',
          "This model's licence does not allow use here. Only CC0, CC BY and CC BY-SA models can be used.",
        );
      if (meta.isDownloadable === false || meta.isAgeRestricted === true)
        return fail('not_allowed', notDownloadable);
      const dl = await this.getJson(`${SKETCHFAB_API}/models/${uid}/download`, notDownloadable);
      const pick = obj(dl.glb).url ? 'glb' : obj(dl.gltf).url ? 'gltf' : null;
      if (!pick) return fail('not_allowed', notDownloadable);
      if (num(obj(dl[pick]).size) > MAX_ARCHIVE)
        return fail('too_big', 'This model is too big to download (the limit is 60 MB).');
      const raw = await this.fetchCapped(obj(dl[pick]).url, MAX_ARCHIVE);
      const whole = pick === 'glb' ? raw : gltfZipToGlb(readZip(raw));
      const { json } = validateGlb(whole);
      const glb = stripGlb(whole);
      const user = obj(meta.user);
      const base = {
        source: 'sketchfab' as const,
        uid,
        name: str(meta.name, 80) || 'Untitled',
        author: str(user.displayName || user.username, 80) || 'Unknown',
        authorUrl: sketchfabUrl(user.profileUrl),
        license: slug,
        licenseLabel: LICENSE_LABELS[slug],
        licenseUrl: LICENSE_URLS[slug],
        sourceUrl: sketchfabUrl(meta.viewerUrl) || `https://sketchfab.com/3d-models/x-${uid}`,
      };
      const attribution: ModelAttribution = { ...base, line: attributionLine(base) };
      const report = glbReport(json, glb.length);
      return {
        glb,
        attribution,
        report,
        header: Buffer.from(JSON.stringify({ attribution, report }), 'utf8').toString('base64'),
      };
    } catch (e) {
      if (e instanceof ModelError) return fail(e.code, e.message, e.steps);
      if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError'))
        return fail('upstream', 'Sketchfab took too long. Try again in a minute.');
      return fail('offline', 'Could not reach Sketchfab. Check your internet connection.');
    }
  }

  private async getJson(url: string, gone: string): Promise<Json> {
    const res = await this.env.fetch(url, {
      headers: headersFor(this.env.token),
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
    if (res.status === 429)
      throw new ModelError('rate_limited', 'Sketchfab is busy. Try again in a minute.');
    if (res.status === 401)
      throw new ModelError('needs_token', 'Sketchfab did not accept your API token.', TOKEN_STEPS);
    if (res.status === 403 || res.status === 404) throw new ModelError('not_allowed', gone);
    if (!res.ok) throw new ModelError('upstream', 'Sketchfab did not answer. Try again in a minute.');
    return obj(await res.json());
  }

  private async fetchCapped(url: unknown, cap: number): Promise<Uint8Array> {
    let u: URL;
    try {
      u = new URL(String(url));
    } catch {
      throw new ModelError('upstream', 'Sketchfab sent a download link we could not use.');
    }
    if (u.protocol !== 'https:' || u.port || u.username || !DOWNLOAD_HOSTS.test(u.hostname))
      throw new ModelError('upstream', 'The download came from an unexpected place, so it was blocked.');
    const tooBig = () =>
      new ModelError('too_big', 'This model is too big to download (the limit is 60 MB).');
    // no Authorization header here: the signed link needs none and must never see the token
    const res = await this.env.fetch(u.toString(), {
      redirect: 'error',
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });
    if (!res.ok)
      throw new ModelError('upstream', 'Sketchfab could not send the file. Try again in a minute.');
    const declared = num(Number(res.headers.get('content-length')));
    if (declared > cap) throw tooBig();
    if (!res.body) {
      const all = new Uint8Array(await res.arrayBuffer());
      if (all.length > cap) throw tooBig();
      return all;
    }
    const bytes = await readCapped(res.body, cap, declared);
    if (!bytes) throw tooBig();
    return bytes;
  }
}
