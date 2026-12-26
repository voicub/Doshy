import type {
  IModelFinderClient,
  ImportDetail,
  PickedModel,
} from '@/features/models/domain/model-finder.model';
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
  hit.source === 'url' ? null : { source: hit.source, uid: hit.uid };

/** What a pasted text means: a Sketchfab link or id, or a page of Poly Haven, Poly Pizza or Smithsonian; null for anything else (then it is search words). */
export function pastedRequest(text: string): DownloadRequest | null {
  const uid = parseModelRef(text);
  if (uid) return { source: 'sketchfab', uid };
  return resolveModelPage(text);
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
  const { buf, attribution } = await client.download(request, signal);
  signal?.throwIfAborted();
  const { glb, before, after } = await optimiseModelFile(buf, detail, (f, label) =>
    onStep(DOWNLOAD_SHARE + f * (1 - DOWNLOAD_SHARE), label),
  );
  signal?.throwIfAborted();
  return { glb, attribution, before, after };
}
