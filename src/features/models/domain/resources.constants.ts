export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_RESOURCE_BYTES = 25 * 1024 * 1024;
/** Soft ceiling on everything stored (distinct file contents): past it, new files are refused with a clear message. */
export const MAX_TOTAL_BYTES = 500 * 1024 * 1024;
export const MAX_META_BYTES = 8 * 1024;

/** What each kind of resource may be (the stored type is also what the file is served back as). */
export const RESOURCE_MIMES: Record<string, readonly string[]> = {
  model: ['model/gltf-binary', 'model/gltf+json', 'application/octet-stream'],
  piece: ['application/json'],
  image: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
  // a Vectiler city model (Wavefront OBJ, gzip-compressed by the browser: a 3 x 3 tile export is tens of MB of text)
  city: ['application/octet-stream'],
  // a seamless floor texture made from the owner's photo (src/features/floor-photo/domain/floor-photo.utils.ts): PNG, or WebP where the browser can encode it
  'floor-photo': ['image/png', 'image/webp'],
  // Poly Haven (docs/polyhaven.md): a Radiance .hdr lighting picture, and a PBR texture as one file (colour, roughness, normal JPEGs behind a header)
  hdri: ['application/octet-stream'],
  material: ['application/octet-stream'],
};

/** The types a request may send a file as (the union of the kinds'): a first refusal before the body is read. */
export const UPLOAD_CONTENT_TYPES = [
  'model/gltf-binary',
  'model/gltf+json',
  'application/octet-stream',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
];
