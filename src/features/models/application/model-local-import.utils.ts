import type { PickedFile } from '@/core/utils/picked-files.utils';
import { ModelFinderError } from '@/features/models/domain/model-finder.errors';
import type {
  IModelFinderClient,
  ImportDetail,
  PickedModel,
} from '@/features/models/domain/model-finder.model';
import { finishImport } from '@/features/models/application/model-finder-import.utils';
import {
  headProblem,
  gltfUris,
  planGltfFiles,
  planModelFiles,
  type ChosenFile,
} from '@/features/models/domain/model-file.utils';
import { storedZip, type ZipEntry } from '@/features/models/domain/model-file-zip.utils';
import type { FileCredit } from '@/features/models/domain/model-source.model';

const HEAD_BYTES = 64;
const refused = (message: string) => new ModelFinderError('invalid_model', message);

/** What goes to the server for a set of local files: the .glb or .zip as it is, a self-contained .gltf as it is, a .gltf with its files as one zip. Refusals are plain sentences. */
export async function localUpload(
  files: readonly PickedFile[],
  signal?: AbortSignal,
): Promise<{ blob: Blob; name: string }> {
  const owners = new Map<ChosenFile, File>();
  const chosen = files.map(({ file, path }) => {
    const c: ChosenFile = { name: file.name, path, size: file.size };
    owners.set(c, file);
    return c;
  });
  const plan = planModelFiles(chosen);
  if ('error' in plan)
    throw new ModelFinderError(plan.big ? 'too_big' : 'invalid_model', plan.error);
  const main = owners.get(plan.main);
  if (!main) throw refused('That file could not be read.');
  const head = new Uint8Array(await main.slice(0, HEAD_BYTES).arrayBuffer());
  const problem = headProblem(main.name, head);
  if (problem) throw refused(problem);
  if (!/\.gltf$/i.test(main.name)) return { blob: main, name: main.name };
  let json: unknown;
  try {
    json = JSON.parse(await main.text());
  } catch {
    throw refused(`"${main.name}" is not a valid .gltf file: its text is damaged.`);
  }
  if (gltfUris(json).length === 0) return { blob: main, name: main.name };
  const pairs = planGltfFiles(json, plan.extras);
  if ('error' in pairs)
    throw new ModelFinderError(pairs.big ? 'too_big' : 'invalid_model', pairs.error);
  const entries: ZipEntry[] = [{ name: 'model.gltf', data: main }];
  for (const e of pairs.entries) {
    const file = owners.get(e.file);
    if (file) entries.push({ name: e.name, data: file });
  }
  return { blob: await storedZip(entries, signal), name: main.name };
}

/** The share of the bar taken by reading, packing and sending the files; the rest is the same preparing step as for a download. */
const SEND_SHARE = 0.3;

/**
 * One import from this computer: pack the chosen files, send them to the server for the same checks and cleaning as a download, then optimise at the chosen
 * detail. The result is the same `PickedModel` as any library's. A cancelled import rejects with the browser's `AbortError`.
 */
export async function importPickedFiles(
  client: IModelFinderClient,
  files: readonly PickedFile[],
  credit: FileCredit,
  detail: ImportDetail,
  onStep: (fraction: number, label: string) => void,
  signal?: AbortSignal,
): Promise<PickedModel> {
  onStep(0.02, 'Reading the files');
  const { blob } = await localUpload(files, signal);
  signal?.throwIfAborted();
  onStep(0.1, 'Sending the file to your Doshy server to check it');
  const got = await client.upload(blob, credit, signal);
  return finishImport(
    got,
    detail,
    (f, label) => onStep(SEND_SHARE + f * (1 - SEND_SHARE), label),
    signal,
  );
}
