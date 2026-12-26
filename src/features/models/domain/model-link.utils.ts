import { isAssetId } from '@/features/polyhaven/domain/polyhaven.utils';
import type { ImportMeta } from './model-import-build.utils';
import type { LicenseSlug } from './model-library.model';
import { LICENSE_LABELS, LICENSE_URLS } from './model-license.utils';
import type { LinkCredit } from './model-source.model';
import { clean, httpsUrl } from './untrusted-json.utils';

// What "From a link" does with an address the owner pastes: a page of one of the other libraries goes to that library, a direct file is
// downloaded with the credit the owner types. Pure.

const POLY_PIZZA_ID = /^[A-Za-z0-9_-]{6,16}$/;
const UUID = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const SMITHSONIAN_PAGE = new RegExp(`^/object/3d/[^/]+:(${UUID})/?$`);
const SMITHSONIAN_PACKAGE = new RegExp(`3d_package:(${UUID})`);
const SLUGS: readonly LicenseSlug[] = ['cc0', 'by', 'by-sa', 'pd', 'other'];

const parse = (text: string): URL | null => {
  try {
    const u = new URL(text.trim());
    return u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
};

/** An https page of Poly Haven, Poly Pizza or the Smithsonian 3D collection, as the library and the id its source takes; else null. */
export function resolveModelPage(
  url: string,
): { source: 'polyhaven' | 'polypizza' | 'smithsonian'; uid: string } | null {
  const u = parse(url);
  if (!u || u.username || u.password || u.port) return null;
  const host = u.hostname.replace(/^www\./, '');
  const path = u.pathname.replace(/\/$/, '').split('/');
  if (host === 'polyhaven.com' && path.length === 3 && path[1] === 'a' && isAssetId(path[2])) {
    return { source: 'polyhaven', uid: path[2] };
  }
  if (
    host === 'poly.pizza' &&
    path.length === 3 &&
    path[1] === 'm' &&
    POLY_PIZZA_ID.test(path[2])
  ) {
    return { source: 'polypizza', uid: path[2] };
  }
  if (host === '3d.si.edu') {
    let decoded = `${u.pathname}${u.search}${u.hash}`;
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      // keep the raw text: a broken escape just means the package id is not found there
    }
    const found = SMITHSONIAN_PAGE.exec(u.pathname) ?? SMITHSONIAN_PACKAGE.exec(decoded);
    if (found) return { source: 'smithsonian', uid: `3d_package:${found[1].toLowerCase()}` };
  }
  return null;
}

/** An https address whose path ends in .glb, .gltf or .zip (any case, a query is fine). */
export function isDirectModelUrl(url: string): boolean {
  const u = parse(url);
  return u !== null && /\.(glb|gltf|zip)$/i.test(u.pathname);
}

/** The import facts of a "From a link" model from the owner's credit, or the sentence that says what is missing. */
export function linkMeta(url: string, credit: LinkCredit): ImportMeta | { error: string } {
  if (credit.confirmed !== true) return { error: 'Tick the box to say you may use this file.' };
  const u = parse(url);
  if (!u) return { error: 'That is not a usable https link.' };
  const name = clean(String(credit.name ?? '')).slice(0, 80);
  if (!name) return { error: 'Give the model a name.' };
  const author = clean(String(credit.author ?? '')).slice(0, 80);
  if (!author) return { error: 'Say who made it.' };
  const license = SLUGS.find((s) => s === credit.license);
  if (!license) return { error: 'Pick the licence the file comes with.' };
  const label = clean(String(credit.licenseLabel ?? '')).slice(0, 60);
  if (license === 'other' && label.length < 3)
    return { error: 'Write the licence in a few words (3 letters or more).' };
  const typedAuthorUrl = String(credit.authorUrl ?? '').trim();
  const authorUrl = typedAuthorUrl ? httpsUrl(typedAuthorUrl) : '';
  if (typedAuthorUrl && !authorUrl) return { error: 'The author link must start with https://.' };
  return {
    source: 'url',
    uid: url,
    name,
    author,
    authorUrl,
    license,
    licenseLabel: license === 'other' ? label : LICENSE_LABELS[license],
    licenseUrl: LICENSE_URLS[license],
    sourceUrl: url,
    via: u.hostname,
  };
}
