import {
  ID_RE,
  MAX_RESOURCE_BYTES,
  RESOURCE_MIMES,
} from '@/features/models/domain/resources.constants';
import { PART_KINDS, type BundleResource, type ResourcePart } from './backup.model';

/** Which part of the bundle a resource kind belongs to, or null for a kind this Doshy does not know (it is left out, with a note). */
export function partOfKind(kind: string): ResourcePart | null {
  for (const part of Object.keys(PART_KINDS) as ResourcePart[])
    if ((PART_KINDS[part] as readonly string[]).includes(kind)) return part;
  return null;
}

/** A glTF binary starts with "glTF"; the JSON flavour with "{" (after any white space). */
export function looksLikeModel(head: Uint8Array, mime: string): boolean {
  if (head.length >= 4 && Buffer.from(head.subarray(0, 4)).toString('latin1') === 'glTF')
    return true;
  if (mime !== 'model/gltf+json') return false;
  const first = Buffer.from(head).toString('latin1').trimStart()[0];
  return first === '{';
}

/**
 * Why a listed resource is not imported, judged on what the index says plus the first bytes of its file; null when it may go on to the database
 * (which checks the rest: per kind sizes, the picture and texture formats). `head` is the start of the file, `size` its real size in the zip.
 */
export function resourceProblem(r: BundleResource, size: number, head: Uint8Array): string | null {
  if (!ID_RE.test(r.id)) return 'a bad id';
  const mimes = RESOURCE_MIMES[r.kind];
  if (!mimes) return `a kind this Doshy does not know (${r.kind})`;
  if (!mimes.includes(r.mime)) return `the type ${r.mime} is not accepted for ${r.kind}`;
  if (size === 0) return 'an empty file';
  if (size > MAX_RESOURCE_BYTES) return 'a file over 25 MB';
  if (r.kind === 'model' && !looksLikeModel(head, r.mime)) return 'not a 3D model file';
  return null;
}
