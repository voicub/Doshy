import type { LicenseChoice } from './model-finder.model';
import type { LicenseSlug, SearchHit } from './model-library.model';
import { LICENSE_LABELS, SLUGS, isUid, licenseSlug } from './model-license.utils';
import { MAX_ARCHIVE } from './sketchfab.constants';
import { httpsUrl, list, num, obj, sketchfabUrl, str, type Json } from './untrusted-json.utils';

function pickThumb(m: Json): string {
  const imgs = list(obj(m.thumbnails).images)
    .map(obj)
    .filter((i) => typeof i.width === 'number' && httpsUrl(i.url));
  const big = imgs
    .filter((i) => num(i.width) >= 256)
    .sort((a, b) => num(a.width) - num(b.width))[0];
  const best = big ?? imgs.sort((a, b) => num(b.width) - num(a.width))[0];
  return best ? httpsUrl(best.url) : '';
}

/** Turns one upstream search response into safe hits. Everything that is not clearly allowed is dropped. */
export function shapeSearch(
  upstream: unknown,
  slugHint?: LicenseSlug,
): { hits: SearchHit[]; next: string | null } {
  const u = obj(upstream);
  const hits: SearchHit[] = [];
  for (const raw of list(u.results)) {
    const m = obj(raw);
    const slug = licenseSlug(obj(m.license).label);
    if (
      !isUid(m.uid) ||
      !slug ||
      (slugHint && slug !== slugHint) ||
      m.isAgeRestricted === true ||
      m.isDownloadable === false
    )
      continue;
    const glb = obj(obj(m.archives).glb).size;
    const gltf = obj(obj(m.archives).gltf).size;
    const known = [glb, gltf].filter((s): s is number => typeof s === 'number');
    if (known.length && known.every((s) => s > MAX_ARCHIVE)) continue;
    const user = obj(m.user);
    const tex = obj(obj(m.archives).glb ?? obj(m.archives).gltf); // a single huge texture is the mark of a scan (see model-rank.utils.ts)
    hits.push({
      uid: m.uid,
      name: str(m.name, 80) || 'Untitled',
      author: str(user.displayName || user.username, 80) || 'Unknown',
      authorUrl: sketchfabUrl(user.profileUrl),
      license: { slug, label: LICENSE_LABELS[slug] },
      faces: num(m.faceCount),
      glbBytes: typeof glb === 'number' ? glb : null,
      thumb: pickThumb(m),
      url: sketchfabUrl(m.viewerUrl) || `https://sketchfab.com/3d-models/x-${m.uid}`,
      tags: list(m.tags)
        .map((t) => str(obj(t).slug, 40).toLowerCase())
        .filter(Boolean)
        .slice(0, 25),
      likes: num(m.likeCount),
      views: num(m.viewCount),
      published: /^\d{4}-\d{2}-\d{2}/.test(String(m.publishedAt))
        ? String(m.publishedAt).slice(0, 10)
        : '',
      textures: typeof tex.textureCount === 'number' ? tex.textureCount : null,
      textureMax: typeof tex.textureMaxResolution === 'number' ? tex.textureMaxResolution : null,
    });
  }
  const next = obj(u.cursors).next;
  return { hits, next: typeof next === 'string' && next ? next : null };
}

export type Cursor = Partial<Record<LicenseSlug, string>>;

/** The page link the browser carries back: one upstream cursor per licence still having pages. */
export const encodeCursor = (nexts: Cursor): string =>
  Buffer.from(JSON.stringify(nexts), 'utf8').toString('base64url');

/** The upstream cursors inside a page link, or null when it is not one of ours. */
export function decodeCursor(c: string): Cursor | null {
  try {
    const o = obj(JSON.parse(Buffer.from(c, 'base64url').toString('utf8')));
    const out: Cursor = {};
    for (const s of SLUGS) {
      const v = o[s];
      if (typeof v === 'string' && v.length <= 500) out[s] = v;
    }
    return out;
  } catch {
    return null;
  }
}

/** The finder's extra search settings (`scope=home`): the Sketchfab category (none = any), the triangle limit and whether only metalness PBR models count. */
export type HomeSearch = { category?: string; maxTriangles: number; pbr: boolean };

/** Models with fewer faces than this are junk (a plane, a placeholder) in the finder. */
const HOME_MIN_FACES = 150;

/** The licence slugs a choice allows, in `SLUGS` order (no choice means all). */
export function allowedSlugs(choice: LicenseChoice = 'all'): LicenseSlug[] {
  const ok: LicenseSlug[] =
    choice === 'cc0' ? ['cc0'] : choice === 'cc0-by' ? ['cc0', 'by'] : SLUGS;
  return SLUGS.filter((s) => ok.includes(s));
}

/** The query string of one licence's search upstream. */
export function searchQuery(
  q: string,
  slug: LicenseSlug,
  opts: { heavy?: boolean; anyCategory?: boolean; cursor?: string; home?: HomeSearch },
): URLSearchParams {
  const params: Record<string, string> = {
    type: 'models',
    downloadable: 'true',
    q,
    count: '24',
    max_face_count: opts.heavy ? '1000000' : '200000',
    license: slug,
    sort_by: '-likeCount',
  };
  const home = opts.home;
  if (home) {
    params.max_face_count = String(home.maxTriangles);
    params.min_face_count = String(HOME_MIN_FACES);
    if (home.category) params.categories = home.category;
    if (home.pbr) params.pbr_type = 'metalness';
  } else if (!opts.anyCategory) params.categories = 'cars-vehicles';
  if (opts.cursor) params.cursor = opts.cursor;
  return new URLSearchParams(params);
}

type LicensePage = { slug: LicenseSlug; hits: SearchHit[]; next: string | null };

/** One list from the per-licence pages: rank within each own list first, then most liked; a model seen twice counts once. */
export function interleave(pages: LicensePage[]): SearchHit[] {
  const flat = pages.flatMap((r) => r.hits.map((h, rank) => ({ h, rank })));
  flat.sort((a, b) => a.rank - b.rank || b.h.likes - a.h.likes);
  const seen = new Set<string>();
  const hits: SearchHit[] = [];
  for (const { h } of flat) {
    if (seen.has(h.uid)) continue;
    seen.add(h.uid);
    hits.push(h);
  }
  return hits;
}

/** The page link of what is left to read, or null when every licence is exhausted. */
export function nextCursor(pages: LicensePage[]): string | null {
  const nexts = Object.fromEntries(pages.filter((r) => r.next).map((r) => [r.slug, r.next]));
  return Object.keys(nexts).length ? encodeCursor(nexts) : null;
}
