/** A file the owner chose or dropped, with the folder path it had inside a chosen folder (the file's own name for a single file). */
export type PickedFile = { file: File; path: string };

/** The files of a picker (`<input type=file>`): a chosen folder keeps its relative paths. */
export const pickedFilesOf = (list: FileList | readonly File[]): PickedFile[] =>
  [...list].map((file) => ({ file, path: file.webkitRelativePath || file.name }));

/** A folder dropped with thousands of files is not a model: stop looking after this many files. */
export const MAX_DROPPED_FILES = 2000;

/** Whether a drag carries files from the computer (not text, a link, or one of the app's own card drags). Readable during `dragenter` and `dragover`. */
export const dragHasFiles = (dt: Pick<DataTransfer, 'types'> | null): boolean =>
  !!dt && [...dt.types].includes('Files');

const readEntries = (reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> =>
  new Promise((resolve, reject) => reader.readEntries(resolve, reject));

const fileOf = (entry: FileSystemFileEntry): Promise<File> =>
  new Promise((resolve, reject) => entry.file(resolve, reject));

async function walk(entry: FileSystemEntry, out: PickedFile[]): Promise<void> {
  if (out.length >= MAX_DROPPED_FILES) return;
  if (entry.isFile) {
    out.push({
      file: await fileOf(entry as FileSystemFileEntry),
      path: entry.fullPath.replace(/^\//, ''),
    });
    return;
  }
  if (!entry.isDirectory) return;
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  for (;;) {
    const batch = await readEntries(reader); // a reader hands over its entries in batches until it answers an empty one
    if (!batch.length) return;
    for (const child of batch) await walk(child, out);
  }
}

/**
 * The files of a drop, a dropped folder opened (its files keep their folder paths). Call it inside the drop event: the browser empties the data once the
 * event is over, so every item is taken before the first `await`.
 */
export async function filesOfDrop(
  dt: Pick<DataTransfer, 'items' | 'files'>,
): Promise<PickedFile[]> {
  const taken = [...dt.items]
    .filter((item) => item.kind === 'file')
    .map((item) => ({ entry: item.webkitGetAsEntry?.() ?? null, file: item.getAsFile() }));
  const out: PickedFile[] = [];
  if (!taken.length) return [...dt.files].map((file) => ({ file, path: file.name }));
  for (const { entry, file } of taken) {
    if (entry) await walk(entry, out);
    else if (file) out.push({ file, path: file.name });
  }
  return out;
}
