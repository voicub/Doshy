import { describe, expect, it } from 'vitest';
import {
  MAX_DROPPED_FILES,
  dragHasFiles,
  filesOfDrop,
  pickedFilesOf,
} from '@/core/utils/picked-files.utils';

type Dt = Parameters<typeof filesOfDrop>[0];

const fileEntry = (path: string, file: File): FileSystemEntry =>
  ({
    isFile: true,
    isDirectory: false,
    fullPath: path,
    file: (ok: (f: File) => void) => ok(file),
  }) as unknown as FileSystemEntry;

/** A folder whose reader hands its children over in the given batches, then an empty one. */
const dirEntry = (path: string, batches: FileSystemEntry[][]): FileSystemEntry =>
  ({
    isFile: false,
    isDirectory: true,
    fullPath: path,
    createReader: () => {
      const left = [...batches];
      return { readEntries: (ok: (e: FileSystemEntry[]) => void) => ok(left.shift() ?? []) };
    },
  }) as unknown as FileSystemEntry;

const item = (entry: FileSystemEntry | null, file: File | null = null, kind = 'file') =>
  ({ kind, webkitGetAsEntry: () => entry, getAsFile: () => file }) as unknown as DataTransferItem;

const drop = (items: DataTransferItem[], files: File[] = []): Dt => ({
  items: items as unknown as DataTransferItemList,
  files: files as unknown as FileList,
});

const f = (name: string) => new File(['x'], name);

describe('pickedFilesOf', () => {
  it('uses the folder path of a file when the browser gives one', () => {
    const inFolder = f('a.png');
    Object.defineProperty(inFolder, 'webkitRelativePath', { value: 'house/textures/a.png' });

    expect(pickedFilesOf([inFolder, f('b.glb')]).map((p) => p.path)).toEqual([
      'house/textures/a.png',
      'b.glb',
    ]);
  });
});

describe('dragHasFiles', () => {
  it('is true when the drag carries files', () => {
    expect(dragHasFiles({ types: ['text/plain', 'Files'] })).toBe(true);
  });

  it('is false for text, a link or no data at all', () => {
    expect(dragHasFiles({ types: ['text/uri-list'] })).toBe(false);
    expect(dragHasFiles(null)).toBe(false);
  });
});

describe('filesOfDrop', () => {
  it('walks a dropped folder recursively with paths without the leading slash', async () => {
    const a = f('a.gltf');
    const png = f('a.png');
    const textures = dirEntry('/house/textures', [[fileEntry('/house/textures/a.png', png)]]);
    const house = dirEntry('/house', [[fileEntry('/house/a.gltf', a), textures]]);

    const out = await filesOfDrop(drop([item(house)]));

    expect(out).toEqual([
      { file: a, path: 'house/a.gltf' },
      { file: png, path: 'house/textures/a.png' },
    ]);
  });

  it('reads every batch of a reader until it answers an empty one', async () => {
    const [a, b] = [f('a.png'), f('b.png')];
    const dir = dirEntry('/d', [[fileEntry('/d/a.png', a)], [fileEntry('/d/b.png', b)]]);

    const out = await filesOfDrop(drop([item(dir)]));

    expect(out.map((p) => p.path)).toEqual(['d/a.png', 'd/b.png']);
  });

  it('takes plain files by their name', async () => {
    const a = f('a.glb');

    const out = await filesOfDrop(drop([item(null, a)]));

    expect(out).toEqual([{ file: a, path: 'a.glb' }]);
  });

  it('skips items that are not files', async () => {
    const out = await filesOfDrop(drop([item(null, null, 'string')], [f('x.glb')]));

    expect(out.map((p) => p.path)).toEqual(['x.glb']);
  });

  it('takes every item before the first await', async () => {
    const calls: string[] = [];
    const first = {
      kind: 'file',
      webkitGetAsEntry: () => {
        calls.push('entry1');
        return fileEntry('/a.glb', f('a.glb'));
      },
      getAsFile: () => null,
    } as unknown as DataTransferItem;
    const second = {
      kind: 'file',
      webkitGetAsEntry: () => {
        calls.push('entry2');
        return fileEntry('/b.glb', f('b.glb'));
      },
      getAsFile: () => null,
    } as unknown as DataTransferItem;

    const pending = filesOfDrop(drop([first, second]));

    expect(calls).toEqual(['entry1', 'entry2']);
    await pending;
  });

  it('falls back to the files of the drop when there are no items', async () => {
    const a = f('a.glb');

    const out = await filesOfDrop(drop([], [a]));

    expect(out).toEqual([{ file: a, path: 'a.glb' }]);
  });

  it('stops after the most files a drop may hold', async () => {
    const many = Array.from({ length: MAX_DROPPED_FILES + 50 }, (_, i) =>
      fileEntry(`/d/${i}.png`, f(`${i}.png`)),
    );

    const out = await filesOfDrop(drop([item(dirEntry('/d', [many]))]));

    expect(out).toHaveLength(MAX_DROPPED_FILES);
  });
});
