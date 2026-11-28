// How the current Overture Maps release is found and trusted: pure checks of what the STAC catalogue (and the file remembered on disk) say.
// SSRF: only three fixed hosts are ever contacted; the archive URL comes from the catalogue only after its host, path shape and release name were checked.
import { isRecord } from '@/core/utils/guards.utils';
import { OvertureError } from '@/features/site/domain/site-overture.errors';
import type { OvertureRelease, SavedRelease } from '@/features/site/domain/site-overture.model';

export const STAC_ROOT = 'https://stac.overturemaps.org/catalog.json';
const STAC_HOST = 'stac.overturemaps.org';
/** The hosts Overture publishes its PMTiles on (the STAC link names the first; the second is the same bucket under its S3 name). */
export const PMTILES_HOSTS = [
  'tiles.overturemaps.org',
  'overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com',
];

/** The release names look like 2026-11-18.0; anything else never reaches a URL. */
export const RELEASE_RE = /^\d{4}-\d{2}-\d{2}\.\d{1,2}$/;

/** The catalogue of the buildings theme of a release. */
export const themeCatalogUrl = (release: string): string =>
  `https://${STAC_HOST}/${release}/buildings/catalog.json`;

/** `<host>/<release>/buildings.pmtiles` on an allowed host, https, nothing else in it; undefined for any other link. */
export function checkedArchiveUrl(href: unknown, release: string): string | undefined {
  if (typeof href !== 'string') return undefined;
  try {
    const u = new URL(href);
    const ok =
      u.protocol === 'https:' &&
      PMTILES_HOSTS.includes(u.hostname) &&
      !u.port &&
      !u.username &&
      !u.password &&
      !u.search &&
      !u.hash;
    return ok &&
      (u.pathname === `/${release}/buildings.pmtiles` ||
        u.pathname === `/tiles/${release}/buildings.pmtiles`)
      ? u.href
      : undefined;
  } catch {
    return undefined;
  }
}

/** The release the STAC root names as the latest; anything that is not a release name is a 502. */
export function latestReleaseName(root: unknown): string {
  const release = isRecord(root) ? root.latest : undefined;
  if (typeof release !== 'string' || !RELEASE_RE.test(release))
    throw new OvertureError(502, 'Overture Maps did not name a current release.');
  return release;
}

/** The release's buildings archive, from the links of its theme catalogue; a 502 when none is a checked archive link. */
export function releaseFromTheme(theme: unknown, release: string): OvertureRelease {
  const links = isRecord(theme) && Array.isArray(theme.links) ? theme.links : [];
  for (const l of links) {
    const url = isRecord(l) && l.rel === 'pmtiles' ? checkedArchiveUrl(l.href, release) : undefined;
    if (url) return { release, url };
  }
  throw new OvertureError(502, 'Overture Maps did not link its building tiles.');
}

/** The remembered release out of the parsed `latest.json`, or undefined when it is not exactly what was written. */
export function savedReleaseOf(raw: unknown): SavedRelease | undefined {
  if (!isRecord(raw) || typeof raw.at !== 'number' || typeof raw.release !== 'string')
    return undefined;
  if (!RELEASE_RE.test(raw.release)) return undefined;
  const url = checkedArchiveUrl(raw.url, raw.release);
  return url ? { at: raw.at, release: { release: raw.release, url } } : undefined;
}
