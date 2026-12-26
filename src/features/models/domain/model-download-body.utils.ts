import { isRecord } from '@/core/utils/guards.utils';
import type { LicenseSlug } from './model-library.model';
import { LICENSE_LABELS, isUid } from './model-license.utils';
import type { LinkCredit, ModelSourceId } from './model-source.model';
import { isSearchChoice } from './model-source-info.utils';

export const MAX_UID = 200;
export const MAX_LINK_URL = 2000;
const MAX_NAME = 200;
const MAX_AUTHOR_URL = 500;

/** What a download request asks for, as the body says it. A link that carries no valid credit has `credit` as the sentence of what is wrong (a link to a library's page needs none). */
export type ParsedDownload =
  | { kind: 'library'; source: Exclude<ModelSourceId, 'url'>; uid: string }
  | { kind: 'link'; url: string; credit: LinkCredit | string };

const text = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.length <= max ? v : null;

/** The credit fields of a link import, or the sentence of the first thing that is wrong. */
export function parseLinkCredit(raw: unknown): LinkCredit | string {
  if (!isRecord(raw)) return 'Add who made the model and its licence before importing a link.';
  const name = text(raw.name, MAX_NAME);
  const author = text(raw.author, MAX_NAME);
  const authorUrl = text(raw.authorUrl, MAX_AUTHOR_URL);
  const licenseLabel = text(raw.licenseLabel, MAX_NAME);
  if (name === null || author === null || authorUrl === null || licenseLabel === null)
    return 'The name, author, author link and licence text must be short plain text.';
  const license = (Object.keys(LICENSE_LABELS) as LicenseSlug[]).find((s) => s === raw.license);
  if (!license) return 'That licence is not one this app can use.';
  if (typeof raw.confirmed !== 'boolean') return 'Tick the box to confirm you may use this file.';
  return { name, author, authorUrl, license, licenseLabel, confirmed: raw.confirmed };
}

/** `{ uid }` (Sketchfab), `{ source, uid }` or `{ source: 'url', url, credit }`; `{ error }` (a plain sentence) for anything else. */
export function parseDownloadBody(body: unknown): ParsedDownload | { error: string } {
  if (!isRecord(body))
    return { error: 'Send the model to download as { uid } or { source, uid }.' };
  const { source, uid, url, credit } = body;
  if (source === 'url') {
    if (typeof url !== 'string' || !url || url.length > MAX_LINK_URL)
      return { error: 'That link is empty or too long.' };
    return { kind: 'link', url, credit: parseLinkCredit(credit) };
  }
  const id = source === undefined ? 'sketchfab' : source;
  if (!isSearchChoice(id) || id === 'all')
    return { error: 'That library is not one models can be downloaded from.' };
  if (id === 'sketchfab') {
    if (!isUid(uid)) return { error: 'That Sketchfab model id does not look right.' };
  } else if (typeof uid !== 'string' || !uid || uid.length > MAX_UID) {
    return { error: 'That model id does not look right.' };
  }
  return { kind: 'library', source: id, uid: uid as string };
}
