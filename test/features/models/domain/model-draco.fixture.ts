import { glb } from './model-files.fixture';

// A tiny model with the characteristics of the owner's IKEA product files (glTF-Transform output): Draco compressed geometry, WebP pictures, both listed as
// required. The Draco buffer is one quad (4 points, 2 triangles, positions, normals and uvs), encoded ONCE by a throwaway script with the Draco encoder and kept
// here as base64 (181 bytes); the picture is a 1 x 1 lossless WebP. Nothing here is a real product model or any of its bytes.

const DRACO_QUAD =
  'RFJBQ08CAgEBAAAABAICAgAAAR//ARH/ARH/ARED/wAAAAAAAQAAAQAJAwAAAgEBCQMAAQABAwkCAAIAAQEBAAMDATABEAMAKIKYAAAAAAD/PwAAAAAAAAAAAAAAAAAAAACAPw4AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAAAAAAAAAAAAgD8AAIA/AAAAAAAAgD8AAIA/AAAAAA==';
const WEBP_1X1 = 'UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';

const bytes = (b64: string) => new Uint8Array(Buffer.from(b64, 'base64'));
const pad4 = (n: number) => (n + 3) & ~3;

/** The extensions an IKEA product model (glTF-Transform 4) lists as used and required. */
export const IKEA_EXTENSIONS = ['EXT_texture_webp', 'KHR_draco_mesh_compression'];

/** Patches that leave the WebP picture out of the model: three's image loading needs a browser, so the tests that run in Node read the geometry only (the picture is proven in a browser). */
export const NO_PICTURE = {
  materials: [{ name: 'paint' }],
  textures: undefined,
  images: undefined,
};

/** A binary glTF with a Draco compressed quad (attribute ids 0, 1, 2) and one WebP picture, both required. `over` patches the JSON. */
export function dracoWebpGlb(over: Record<string, unknown> = {}): Uint8Array {
  const draco = bytes(DRACO_QUAD);
  const webp = bytes(WEBP_1X1);
  const webpAt = pad4(draco.length);
  const bin = new Uint8Array(webpAt + pad4(webp.length));
  bin.set(draco, 0);
  bin.set(webp, webpAt);
  return glb(
    {
      meshes: [
        {
          name: 'quad',
          primitives: [
            {
              attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
              indices: 3,
              material: 0,
              extensions: {
                KHR_draco_mesh_compression: {
                  bufferView: 0,
                  attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
                },
              },
            },
          ],
        },
      ],
      materials: [{ name: 'paint', pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
      textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }],
      images: [{ bufferView: 1, mimeType: 'image/webp' }],
      accessors: [
        { componentType: 5126, count: 4, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
        { componentType: 5126, count: 4, type: 'VEC3' },
        { componentType: 5126, count: 4, type: 'VEC2' },
        { componentType: 5125, count: 6, type: 'SCALAR' },
      ],
      bufferViews: [
        { buffer: 0, byteOffset: 0, byteLength: draco.length },
        { buffer: 0, byteOffset: webpAt, byteLength: webp.length },
      ],
      buffers: [{ byteLength: bin.length }],
      extensionsUsed: IKEA_EXTENSIONS,
      extensionsRequired: IKEA_EXTENSIONS,
      ...over,
    },
    bin,
  );
}
