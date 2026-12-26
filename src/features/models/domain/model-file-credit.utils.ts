import type { ImportMeta } from './model-import-build.utils';
import type { LicenseSlug } from './model-library.model';
import { LICENSE_LABELS, LICENSE_URLS, OWN_FILE_LABEL } from './model-license.utils';
import type { FileCredit } from './model-source.model';
import { clean, httpsUrl } from './untrusted-json.utils';

// The credit of a model file taken from the owner's computer ("From my computer"). Like "From a link" the owner confirms they may use the file; unlike a link
// everything but the confirmation has a default, so adding your own model is one tick: the licence is "My own file", the name is the file's. Pure.

const LICENSE_SLUGS = Object.keys(LICENSE_LABELS) as LicenseSlug[];
const MAX_TEXT = 80;
const MAX_PIECE_NAME = 40;
const MAX_LABEL = 60;
const MAX_URL = 500;

/** The credit a new file starts with: its own file, named after the file, nothing confirmed yet. */
export const emptyFileCredit = (name = ''): FileCredit => ({
  name,
  author: '',
  authorUrl: '',
  sourceUrl: '',
  license: 'other',
  licenseLabel: OWN_FILE_LABEL,
  confirmed: false,
});

/** A model name from a file name: no extension, dashes and underscores as spaces ("oak-table_v2.glb" gives "oak table v2"; a spaced dash as in "EKET corp - alb" stays). */
export const nameFromFile = (fileName: string): string => {
  const name = clean(
    fileName.replace(/\.(glb|gltf|zip)$/i, '').replace(/(?<=\S)[-_]+(?=\S)/g, ' '),
  );
  // a piece name is at most 40 characters: when the shop's article number "(20333951)" would be cut in half, it goes
  return (name.length > MAX_PIECE_NAME ? name.replace(/\s*\(\d{4,}\)$/, '') : name).slice(
    0,
    MAX_TEXT,
  );
};

/** Whether the credit says the file is the owner's own (so no author or source is needed and no licence link exists). */
export const isOwnFile = (c: Pick<FileCredit, 'license' | 'licenseLabel'>): boolean =>
  c.license === 'other' && c.licenseLabel === OWN_FILE_LABEL;

/** The import facts of a file from the owner's credit, or the sentence that says what is missing. `uid` is the content hash the server computes. */
export function fileMeta(credit: FileCredit, uid: string): ImportMeta | { error: string } {
  if (credit.confirmed !== true) return { error: 'Tick the box to say you may use this file.' };
  const name = clean(String(credit.name ?? '')).slice(0, MAX_TEXT);
  if (!name) return { error: 'Give the model a name.' };
  const license = LICENSE_SLUGS.find((s) => s === credit.license);
  if (!license) return { error: 'Pick the licence the file comes with.' };
  const author = clean(String(credit.author ?? '')).slice(0, MAX_TEXT);
  if (!author && (license === 'by' || license === 'by-sa'))
    return { error: 'This licence asks for the maker to be named: say who made it.' };
  const label = clean(String(credit.licenseLabel ?? '')).slice(0, MAX_LABEL);
  if (license === 'other' && label.length < 3)
    return { error: 'Write the licence in a few words (3 letters or more).' };
  const typedAuthorUrl = String(credit.authorUrl ?? '').trim();
  const authorUrl = typedAuthorUrl ? httpsUrl(typedAuthorUrl) : '';
  if (typedAuthorUrl && !authorUrl) return { error: 'The author link must start with https://.' };
  const typedSource = String(credit.sourceUrl ?? '').trim();
  const sourceUrl = typedSource ? httpsUrl(typedSource) : '';
  if (typedSource && !sourceUrl)
    return { error: 'The link to where the file came from must start with https://.' };
  return {
    source: 'file',
    uid,
    name,
    author,
    authorUrl,
    license,
    licenseLabel: license === 'other' ? label : LICENSE_LABELS[license],
    licenseUrl: LICENSE_URLS[license],
    sourceUrl,
    via: '',
  };
}

/** The sentence that says what is missing before a file can be imported, or null when it can. The same rules as the server. */
export const fileProblem = (credit: FileCredit): string | null => {
  const meta = fileMeta(credit, 'x');
  return 'error' in meta ? meta.error : null;
};

const FIELDS = ['name', 'author', 'authorUrl', 'sourceUrl', 'license', 'licenseLabel'] as const;

/** The credit as the query string of `POST /api/models/file` (the body is the file itself). */
export function fileCreditParams(credit: FileCredit): URLSearchParams {
  const q = new URLSearchParams();
  for (const k of FIELDS) q.set(k, credit[k]);
  q.set('confirmed', credit.confirmed ? '1' : '0');
  return q;
}

/** The credit from the query string, or the sentence of what is wrong with it. Values are plain short text. */
export function parseFileCredit(q: URLSearchParams): FileCredit | string {
  const get = (k: (typeof FIELDS)[number], max: number): string | null => {
    const v = q.get(k) ?? '';
    return v.length <= max ? v : null;
  };
  const name = get('name', MAX_TEXT * 4);
  const author = get('author', MAX_TEXT * 4);
  const authorUrl = get('authorUrl', MAX_URL);
  const sourceUrl = get('sourceUrl', MAX_URL);
  const licenseLabel = get('licenseLabel', MAX_LABEL * 4);
  if (
    name === null ||
    author === null ||
    authorUrl === null ||
    sourceUrl === null ||
    licenseLabel === null
  )
    return 'The name, author, links and licence text must be short plain text.';
  const license = LICENSE_SLUGS.find((s) => s === q.get('license'));
  if (!license) return 'That licence is not one this app can use.';
  return {
    name,
    author,
    authorUrl,
    sourceUrl,
    license,
    licenseLabel,
    confirmed: q.get('confirmed') === '1',
  };
}
