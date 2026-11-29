import { HttpError } from '@/core/services/http/http.errors';
import { badRequest } from '@/core/services/db/validate.utils';
import { sniffImage } from '@/core/utils/image-sniff.utils';
import { MAX_FLOOR_PHOTO_BYTES } from '@/features/floor-photo/domain/floor-photo.model';
import { readMaterial } from '@/features/polyhaven/domain/polyhaven-material.utils';
import { PH_LIMITS, isRadiance } from '@/features/polyhaven/domain/polyhaven.utils';
import { cleanText } from '@/core/services/db/text.utils';
import type { NewResource, ResourceHead } from './resource.model';
import { ID_RE, MAX_META_BYTES, MAX_RESOURCE_BYTES, RESOURCE_MIMES } from './resources.constants';

const isKind = (kind: string) => Object.hasOwn(RESOURCE_MIMES, kind);

/** How many bytes of body a request for this kind of resource may carry (a floor texture is small: stop reading a bigger body early). */
export const maxBytesOf = (kind: string): number =>
  kind === 'floor-photo' ? MAX_FLOOR_PHOTO_BYTES : MAX_RESOURCE_BYTES;

/** The head of an upload from its query (`id`, `kind`, `name?`, `meta?`). A `meta` that is too long is ignored like an absent one; one that is not JSON is refused. */
export function parseResourceHead(q: URLSearchParams): ResourceHead {
  const id = q.get('id');
  const kind = q.get('kind');
  if (!id || !kind) throw badRequest('Say which resource this is (id and kind).');
  const rawMeta = q.get('meta');
  let meta: unknown;
  try {
    meta = rawMeta && rawMeta.length <= MAX_META_BYTES ? JSON.parse(rawMeta) : undefined;
  } catch {
    throw badRequest('The details sent with the file are not valid.');
  }
  return { id, kind, name: q.get('name'), meta };
}

/**
 * Whether a resource may be stored: its id, type, size and what is inside must be right for its kind. Returns what is written (the type without
 * parameters, the clean name, the details as JSON text); refuses with a plain-language `HttpError` otherwise, and nothing is written then.
 */
export function checkNewResource(r: NewResource): { mime: string; name: string; meta: string } {
  if (!ID_RE.test(r.id))
    throw new HttpError(
      400,
      'bad_id',
      'A resource id may only use a-z, 0-9, dash and underscore (up to 64 characters).',
    );
  if (!isKind(r.kind)) throw new HttpError(400, 'bad_kind', 'Unknown kind of resource.');
  const mime = r.mime.split(';')[0].trim().toLowerCase();
  if (!RESOURCE_MIMES[r.kind].includes(mime))
    throw new HttpError(
      415,
      'bad_type',
      'That file type is not accepted for this kind of resource.',
    );
  const size = r.data.byteLength;
  if (size === 0) throw new HttpError(400, 'empty', 'The file is empty.');
  if (size > MAX_RESOURCE_BYTES)
    throw new HttpError(
      413,
      'too_big',
      `That file is too large to keep (${MAX_RESOURCE_BYTES / 1024 / 1024} MB at most).`,
    );
  if (r.kind === 'floor-photo') {
    if (size > MAX_FLOOR_PHOTO_BYTES)
      throw new HttpError(
        413,
        'too_big',
        `That floor picture is too large to keep (${MAX_FLOOR_PHOTO_BYTES / 1024 / 1024} MB at most).`,
      );
    if (sniffImage(r.data) !== mime)
      throw new HttpError(415, 'bad_type', 'That file is not the picture it says it is.'); // by its first bytes, never by what the sender claims
  }
  if (r.kind === 'hdri') {
    if (size > PH_LIMITS.hdriBytes)
      throw new HttpError(
        413,
        'too_big',
        `That lighting picture is too large to keep (${PH_LIMITS.hdriBytes / 1024 / 1024} MB at most).`,
      );
    if (!isRadiance(r.data))
      throw new HttpError(415, 'bad_type', 'That file is not a Radiance (.hdr) lighting picture.');
  }
  if (r.kind === 'material') {
    if (size > PH_LIMITS.materialBytes)
      throw new HttpError(
        413,
        'too_big',
        `That texture is too large to keep (${PH_LIMITS.materialBytes / 1024 / 1024} MB at most).`,
      );
    if (!readMaterial(r.data))
      throw new HttpError(415, 'bad_type', 'That file is not a texture this app can read.');
  }
  const meta = JSON.stringify(r.meta ?? {});
  if (meta[0] !== '{' || Buffer.byteLength(meta) > MAX_META_BYTES)
    throw new HttpError(400, 'bad_meta', 'The details sent with the file are not valid.');
  return { mime, name: cleanText(r.name, 120, r.id), meta };
}
