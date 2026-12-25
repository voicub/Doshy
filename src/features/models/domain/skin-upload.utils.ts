import { sniffImage } from '@/core/utils/image-sniff.utils';
import { SKIN_IMAGE } from './model-skin.utils';

// Choosing a picture to wear on a model: what is accepted, how big it gets, what it is called when stored. Pure: the browser does the decoding and the upload
// (src/features/models/data/skin-library.http.repository.ts).

export const SKIN_WRONG_TYPE_MESSAGE =
  'That is not a JPG, PNG or WebP picture. Choose one of those.';
export const SKIN_TOO_BIG_MESSAGE = 'That picture is over 12 MB. Choose a smaller one.';
export const SKIN_UNREADABLE_MESSAGE = 'This picture could not be opened. Try another one.';
export const SKIN_NOT_SAVED_MESSAGE = 'The picture could not be saved. Your model is unchanged.';

/** How many bytes at the start of a file the type check needs. */
export const SKIN_SNIFF_BYTES = 16;

/** What to tell the person when the file cannot be used (by its size and its first bytes, never by its name or the type the browser claims), or null when it can be tried. */
export function skinSourceProblem(size: number, head: Uint8Array): string | null {
  if (size > SKIN_IMAGE.maxSourceBytes) return SKIN_TOO_BIG_MESSAGE;
  return sniffImage(head) ? null : SKIN_WRONG_TYPE_MESSAGE;
}

/** The size to draw a w x h picture at so its longest side is at most `SKIN_IMAGE.maxPx` (a small picture is never enlarged). At least 1 px each way. */
export function skinTargetSize(w: number, h: number): { w: number; h: number } {
  const k = Math.max(w, h) > SKIN_IMAGE.maxPx ? SKIN_IMAGE.maxPx / Math.max(w, h) : 1;
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

/** The resource id of a stored upload: "skin-" and the first 24 hex digits of the SHA-256 of its stored bytes, so the same picture is stored once. */
export const skinIdOf = (sha256Hex: string): string =>
  `${SKIN_IMAGE.idPrefix}${sha256Hex.slice(0, 24)}`;

const NAME_MAX = 60;

/** The file's name as the library shows it: no folder, no extension, no control or markup characters, short; "Picture" when nothing is left. */
export function skinNameOf(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? '';
  const clean = base
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .replace(/[\u0000-\u001f\u007f<>`"\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
  return clean || 'Picture';
}
