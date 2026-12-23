import type {
  IModelFinderClient,
  ImportDetail,
  PickedModel,
} from '@/features/models/domain/model-finder.model';
import { optimiseModelFile } from '@/features/models/domain/model-optimise.utils';

/** The download is the first part of the bar, preparing the file (simplify, shrink pictures) the rest. */
const DOWNLOAD_SHARE = 0.3;

/**
 * One finder import: download the validated .glb of a Sketchfab model, then optimise it at the chosen detail. Reports `(fraction 0..1, label)`; a
 * cancelled import rejects with the browser's `AbortError` (also when it was cancelled while the file was being prepared).
 */
export async function importModel(
  client: IModelFinderClient,
  uid: string,
  detail: ImportDetail,
  onStep: (fraction: number, label: string) => void,
  signal?: AbortSignal,
): Promise<PickedModel> {
  onStep(0.05, 'Downloading from Sketchfab');
  const { buf, attribution } = await client.download(uid, signal);
  signal?.throwIfAborted();
  const { glb, before, after } = await optimiseModelFile(buf, detail, (f, label) =>
    onStep(DOWNLOAD_SHARE + f * (1 - DOWNLOAD_SHARE), label),
  );
  signal?.throwIfAborted();
  return { glb, attribution, before, after };
}
