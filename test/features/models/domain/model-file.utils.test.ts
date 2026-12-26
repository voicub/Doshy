import { describe, expect, it } from 'vitest';
import {
  MAX_LOCAL_BYTES,
  gltfUris,
  headProblem,
  nameKind,
  planGltfFiles,
  planModelFiles,
  sniffModel,
  tooBig,
  type ChosenFile,
} from '@/features/models/domain/model-file.utils';

const bytes = (...n: number[]) => new Uint8Array(n);
const ascii = (s: string) => new TextEncoder().encode(s);
const GLB_HEAD = new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0, 0, 0, 0, 0]);
const file = (name: string, size = 10, path = name): ChosenFile => ({ name, path, size });
const MB = 1024 * 1024;

describe('sniffModel', () => {
  it('reads a glb from the glTF magic when at least 12 bytes are given', () => {
    expect(sniffModel(GLB_HEAD)).toBe('glb');
  });

  it('does not call a glb a header shorter than 12 bytes', () => {
    expect(sniffModel(GLB_HEAD.slice(0, 11))).toBeNull();
  });

  it('reads a zip from its local header', () => {
    expect(sniffModel(bytes(0x50, 0x4b, 0x03, 0x04, 0, 0))).toBe('zip');
  });

  it('reads a gltf from the first byte that is not a space or a byte order mark', () => {
    expect(sniffModel(ascii('{"asset":{}}'))).toBe('gltf');
    expect(sniffModel(ascii('  \n\t{"a":1}'))).toBe('gltf');
    expect(sniffModel(bytes(0xef, 0xbb, 0xbf, 0x7b))).toBe('gltf');
  });

  it('returns null for pages, pictures and empty input', () => {
    expect(sniffModel(ascii('<html></html>'))).toBeNull();
    expect(sniffModel(bytes(0x89, 0x50, 0x4e, 0x47))).toBeNull();
    expect(sniffModel(new Uint8Array(0))).toBeNull();
    expect(sniffModel(ascii('   '))).toBeNull();
  });
});

describe('nameKind', () => {
  it('reads the kind of a model name in any letter case', () => {
    expect(nameKind('a.glb')).toBe('glb');
    expect(nameKind('A.GLTF')).toBe('gltf');
    expect(nameKind('pack.Zip')).toBe('zip');
  });

  it('returns null for other names', () => {
    expect(nameKind('a.fbx')).toBeNull();
    expect(nameKind('glb')).toBeNull();
    expect(nameKind('a.glb.txt')).toBeNull();
  });
});

describe('headProblem', () => {
  it('accepts bytes that match the kind of the name', () => {
    expect(headProblem('a.glb', GLB_HEAD)).toBeNull();
    expect(headProblem('a.gltf', ascii('{}'))).toBeNull();
    expect(headProblem('a.zip', bytes(0x50, 0x4b, 0x03, 0x04))).toBeNull();
  });

  it('says a glb name over other bytes is not a real .glb', () => {
    expect(headProblem('a.glb', ascii('<html>'))).toContain('"a.glb" is not a real .glb file');
  });

  it('says a zip name over other bytes is not a real zip', () => {
    expect(headProblem('a.zip', GLB_HEAD)).toContain('not a real zip file');
  });

  it('says a name of no known kind over non model bytes is not a 3D model', () => {
    expect(headProblem('a.fbx', ascii('Kaydara'))).toBe(
      '"a.fbx" is not a 3D model Doshy can read.',
    );
  });

  it('lets a name of no known kind through when the bytes are JSON text', () => {
    expect(headProblem('model', ascii('{}'))).toBeNull();
  });
});

describe('planModelFiles', () => {
  it('picks the single model and lists the companions as extras', () => {
    const plan = planModelFiles([file('a.gltf'), file('a.bin'), file('t.PNG'), file('n.jpeg')]);

    expect(plan).toMatchObject({ main: { name: 'a.gltf' } });
    expect('extras' in plan && plan.extras.map((f) => f.name)).toEqual([
      'a.bin',
      't.PNG',
      'n.jpeg',
    ]);
  });

  it('keeps only bin and picture files as extras', () => {
    const plan = planModelFiles([file('a.glb'), file('notes.txt'), file('w.webp')]);

    expect('extras' in plan && plan.extras.map((f) => f.name)).toEqual(['w.webp']);
  });

  it('ignores .DS_Store, __MACOSX and hidden files', () => {
    const plan = planModelFiles([
      file('a.glb'),
      file('.DS_Store'),
      file('b.glb', 10, '__MACOSX/b.glb'),
      file('c.glb', 10, 'folder/.hidden/c.glb'),
    ]);

    expect(plan).toMatchObject({ main: { name: 'a.glb' } });
  });

  it('asks for a model when only junk was chosen', () => {
    expect(planModelFiles([file('.DS_Store')])).toEqual({
      error: expect.stringContaining('Choose a .glb, .gltf or .zip file'),
    });
    expect(planModelFiles([])).toHaveProperty('error');
  });

  it('refuses two models and names them', () => {
    const plan = planModelFiles([file('a.glb'), file('b.zip')]);

    expect(plan).toEqual({ error: expect.stringContaining('2 models (a.glb, b.zip)') });
  });

  it('shortens the list of many models with dots', () => {
    const plan = planModelFiles(['a', 'b', 'c', 'd'].map((n) => file(`${n}.glb`)));

    expect(plan).toEqual({ error: expect.stringContaining('4 models (a.glb, b.glb, c.glb, ...)') });
  });

  it('names the extension of a single other file and says to export a .glb', () => {
    const plan = planModelFiles([file('chair.fbx')]);

    expect(plan).toEqual({ error: expect.stringContaining('is a .fbx file') });
    expect(plan).toEqual({ error: expect.stringContaining('Export or convert it to .glb') });
  });

  it('says there is no model when only companions were chosen', () => {
    const plan = planModelFiles([file('a.bin'), file('t.png')]);

    expect(plan).toEqual({ error: expect.stringContaining('no .glb, .gltf or .zip model') });
  });

  it('refuses an empty model file', () => {
    expect(planModelFiles([file('a.glb', 0)])).toEqual({ error: '"a.glb" is empty.' });
  });

  it('marks a model over the cap as big', () => {
    const plan = planModelFiles([file('a.glb', MAX_LOCAL_BYTES + 1)]);

    expect(plan).toEqual({ error: tooBig('a.glb', MAX_LOCAL_BYTES + 1), big: true });
  });

  it('accepts a model of exactly the cap', () => {
    expect(planModelFiles([file('a.glb', MAX_LOCAL_BYTES)])).toHaveProperty('main');
  });
});

describe('tooBig', () => {
  it('names the file, its size and the cap in megabytes', () => {
    expect(tooBig('s.glb', 140 * MB)).toContain('"s.glb" is 140 MB');
    expect(tooBig('s.glb', 140 * MB)).toContain('up to 100 MB');
  });
});

describe('gltfUris', () => {
  it('lists buffer then image addresses and skips data addresses', () => {
    const json = {
      buffers: [{ uri: 'a.bin' }, { uri: 'data:application/octet-stream;base64,AAAA' }],
      images: [{ uri: 'tex/a.png' }, { bufferView: 1 }],
    };

    expect(gltfUris(json)).toEqual(['a.bin', 'tex/a.png']);
  });

  it('returns nothing for something that is not a gltf object', () => {
    expect(gltfUris(null)).toEqual([]);
    expect(gltfUris('x')).toEqual([]);
  });
});

describe('planGltfFiles', () => {
  const json = { buffers: [{ uri: 'scene.bin' }], images: [{ uri: 'textures/a.png' }] };

  it('matches a name to a chosen file with the same file name', () => {
    const bin = file('scene.bin');
    const png = file('a.png');

    const plan = planGltfFiles(json, [bin, png]);

    expect(plan).toEqual({
      entries: [
        { name: 'scene.bin', file: bin },
        { name: 'textures/a.png', file: png },
      ],
    });
  });

  it('prefers the file whose folder path ends with the whole address', () => {
    const wrong = file('a.png', 5, 'other/a.png');
    const right = file('a.png', 5, 'model/textures/a.png');

    const plan = planGltfFiles({ images: [{ uri: 'textures/a.png' }] }, [wrong, right]);

    expect(plan).toEqual({ entries: [{ name: 'textures/a.png', file: right }] });
  });

  it('matches case-insensitively and decodes the address for the entry name', () => {
    const png = file('My Tex.PNG');

    const plan = planGltfFiles({ images: [{ uri: 'My%20tex.png' }] }, [png]);

    expect(plan).toEqual({ entries: [{ name: 'My tex.png', file: png }] });
  });

  it('adds a file named twice once', () => {
    const plan = planGltfFiles({ buffers: [{ uri: 'a.bin' }, { uri: 'a.bin' }] }, [file('a.bin')]);

    expect('entries' in plan && plan.entries).toHaveLength(1);
  });

  it('lists the missing files by name', () => {
    const plan = planGltfFiles(json, [file('scene.bin')]);

    expect(plan).toEqual({ error: expect.stringContaining('a file that was not chosen: a.png') });
  });

  it('says files when several are missing', () => {
    const plan = planGltfFiles(json, []);

    expect(plan).toEqual({
      error: expect.stringContaining('files that were not chosen: scene.bin, a.png'),
    });
  });

  it.each(['../secret.bin', '/etc/passwd', 'https://x.test/a.bin', 'file:a.bin', 'a/../../b.bin'])(
    'refuses %s as outside itself',
    (uri) => {
      const plan = planGltfFiles({ buffers: [{ uri }] }, [file('a.bin'), file('b.bin')]);

      expect(plan).toEqual({ error: expect.stringContaining('outside itself') });
    },
  );

  it('refuses an address that does not decode', () => {
    const plan = planGltfFiles({ buffers: [{ uri: '%E0%A4%A' }] }, []);

    expect(plan).toEqual({ error: expect.stringContaining('outside itself') });
  });

  it('marks files over the budget together as big', () => {
    const plan = planGltfFiles(json, [file('scene.bin', 60), file('a.png', 60)], 100);

    expect(plan).toEqual({ error: expect.stringContaining('together'), big: true });
  });

  it('accepts files that fit the budget exactly', () => {
    expect(planGltfFiles(json, [file('scene.bin', 50), file('a.png', 50)], 100)).toHaveProperty(
      'entries',
    );
  });
});
