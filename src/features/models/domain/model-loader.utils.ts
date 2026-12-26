import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { LoadingManager } from 'three';
import { withBase } from '@/core/utils/base-path.utils';
import type { Compression } from './model-compression.utils';

// The ONE place a glTF is turned into a three.js scene (`parseModel`, the optimiser, Split parts, the thumbnails and every placed copy go through `parseModel`).
// Draco and meshopt compressed models are decoded with the decoders that ship inside the `three` package: Draco's WebAssembly files are served by this app from
// `public/draco/` (copied from three, with Draco's licence; `test/features/models/domain/model-loader.utils.test.ts` fails when the copy is out of date) and
// run in web workers; the meshopt decoder is a small module. Both are loaded only for a file that declares the extension, so an ordinary model costs nothing.

/** Where the Draco decoder files are served, under Home Assistant's ingress prefix when there is one. */
export const DRACO_PATH = '/draco/';

const KTX2 =
  'This model uses KTX2 texture compression, which this app cannot read. Export it again with PNG, JPEG or WebP pictures and try again.';

/** Whether an error message is one of the loader's own plain sentences (KTX2, a decoder that failed), fit to show as it is. */
export const isLoaderSentence = (message: string): boolean =>
  /KTX2 texture compression|compressed geometry could not be decoded/.test(message);

/** The sentence for a compressed model that could not be decoded: what failed, then what to do. */
export const decodeProblem = (why: string): string =>
  `This model's compressed geometry could not be decoded${why ? `: ${why}` : ''}. Export it again without compression (in Blender, untick Compression in the glTF export) and try again.`;

/** Parses glTF text or a binary glTF with the decoders its declared compression needs. Rejects with a plain sentence for KTX2 and for a decoder that cannot load or decode. */
export async function parseGltf(
  data: ArrayBuffer | string,
  manager: LoadingManager,
  compression: Compression,
): Promise<GLTF> {
  if (compression.ktx2) throw new Error(KTX2);
  const loader = new GLTFLoader(manager);
  let draco: { dispose: () => unknown } | null = null;
  try {
    if (compression.draco) {
      const { DRACOLoader } = await import('three/examples/jsm/loaders/DRACOLoader.js');
      const decoder = new DRACOLoader(manager);
      decoder
        .setDecoderPath({
          js: withBase(`${DRACO_PATH}draco_wasm_wrapper.js`),
          wasm: withBase(`${DRACO_PATH}draco_decoder.wasm`),
        })
        .setWorkerLimit(2);
      draco = decoder;
      loader.setDRACOLoader(decoder);
    }
    if (compression.meshopt) {
      const { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
      loader.setMeshoptDecoder(MeshoptDecoder);
    }
    return await loader.parseAsync(data, '');
  } catch (e) {
    if (!compression.draco && !compression.meshopt) throw e;
    throw new Error(
      decodeProblem(e instanceof Error ? e.message.replace(/^THREE\.\w+:\s*/, '') : ''),
    );
  } finally {
    draco?.dispose(); // ends the decoder workers: a stored model is already uncompressed, so nothing keeps them
  }
}
