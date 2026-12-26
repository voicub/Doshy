import { isAbort, ModelFinderError } from '@/features/models/domain/model-finder.errors';
import type {
  FinderDownload,
  IModelFinderClient,
  ImportDetail,
  PickedModel,
} from '@/features/models/domain/model-finder.model';
import { isLoaderSentence } from '@/features/models/domain/model-loader.utils';
import { MAX_RESOURCE_BYTES } from '@/features/models/domain/resources.constants';
import { optimiseModelFile } from '@/features/models/domain/model-optimise.utils';
import { resolveModelPage } from '@/features/models/domain/model-link.utils';
import { parseModelRef } from '@/features/models/domain/model-ref.utils';
import { sourceInfo } from '@/features/models/domain/model-source-info.utils';
import type { DownloadRequest, ModelHit } from '@/features/models/domain/model-source.model';

/** The download is the first part of the bar, preparing the file (simplify, shrink pictures) the rest. */
const DOWNLOAD_SHARE = 0.3;

/** "Downloading from Poly Haven", "Downloading from the link". */
export const downloadLabel = (request: DownloadRequest): string =>
  request.source === 'url'
    ? 'Downloading from the link'
    : `Downloading from ${sourceInfo(request.source).label}`;

/** What importing a result asks the server for (a "From a link" hit does not exist in a search, so it asks for nothing). */
export const hitRequest = (hit: Pick<ModelHit, 'source' | 'uid'>): DownloadRequest | null =>
  hit.source === 'url' || hit.source === 'file' ? null : { source: hit.source, uid: hit.uid };

/** What a pasted text means: a Sketchfab link or id, or a page of Poly Haven, Poly Pizza or Smithsonian; null for anything else (then it is search words). */
export function pastedRequest(text: string): DownloadRequest | null {
  const uid = parseModelRef(text);
  if (uid) return { source: 'sketchfab', uid };
  return resolveModelPage(text);
}

/** Memory the browser could not give: the picked file is too heavy for this device, which is not the same as a damaged one. */
const OUT_OF_MEMORY = /allocation|out of memory|invalid (typed )?array length|memory/i;

/**
 * The last part of every import: optimise a cleaned download at the chosen detail and check what is kept. A cancelled import rejects with the browser's
 * `AbortError`; the optimiser's own failure becomes a sentence (a memory failure is said as such, anything else keeps its raw text for "Details").
 */
export async function finishImport(
  got: FinderDownload,
  detail: ImportDetail,
  onStep: (fraction: number, label: string) => void,
  signal?: AbortSignal,
): Promise<PickedModel> {
  signal?.throwIfAborted();
  let optimised;
  try {
    optimised = await optimiseModelFile(got.buf, detail, onStep);
  } catch (e) {
    if (e instanceof ModelFinderError || isAbort(e)) throw e;
    const text = e instanceof Error ? e.message : '';
    if (isLoaderSentence(text)) throw new ModelFinderError('invalid_model', text);
    throw OUT_OF_MEMORY.test(text)
      ? new ModelFinderError(
          'too_big',
          'This model needs more memory than this browser can give it. Export it with smaller textures or fewer polygons, or choose Light detail.',
        )
      : new ModelFinderError(
          'invalid_model',
          'That model could not be prepared. It may be damaged.',
          undefined,
          text,
        );
  }
  signal?.throwIfAborted();
  const { glb, before, after } = optimised;
  if (glb.byteLength > MAX_RESOURCE_BYTES)
    throw new ModelFinderError(
      'too_big',
      `Even after shrinking, this model is ${Math.round(glb.byteLength / 1024 / 1024)} MB and Doshy keeps models up to ${MAX_RESOURCE_BYTES / 1024 / 1024} MB. Choose Light detail, or export it with smaller textures.`,
    );
  return { glb, attribution: got.attribution, before, after };
}

/**
 * One finder import: download the validated .glb of a model, then optimise it at the chosen detail. Reports `(fraction 0..1, label)`; a
 * cancelled import rejects with the browser's `AbortError` (also when it was cancelled while the file was being prepared).
 */
export async function importModel(
  client: IModelFinderClient,
  request: DownloadRequest,
  detail: ImportDetail,
  onStep: (fraction: number, label: string) => void,
  signal?: AbortSignal,
): Promise<PickedModel> {
  onStep(0.05, downloadLabel(request));
  const got = await client.download(request, signal);
  return finishImport(
    got,
    detail,
    (f, label) => onStep(DOWNLOAD_SHARE + f * (1 - DOWNLOAD_SHARE), label),
    signal,
  );
}
