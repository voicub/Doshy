import assert from 'node:assert/strict';
import { test } from 'vitest';
import { gltfZipToGlb, readZip, stripGlb, validateGlb } from '@/features/models/domain/glb.utils';
import { enc, glb, gltfDoc, gltfZip, parts, PNG, TRIANGLE, zip } from './model-files.fixture';

test('readZip reads stored and deflated entries', () => {
  const files = readZip(
    zip([
      { name: 'a.txt', data: new TextEncoder().encode('hello hello hello') },
      { name: 'dir/b.bin', data: PNG, stored: true },
      { name: 'empty', data: new Uint8Array(0) },
    ]),
  );
  assert.equal(new TextDecoder().decode(files.get('a.txt')), 'hello hello hello');
  assert.deepEqual([...files.get('dir/b.bin')!], [...PNG]);
  assert.equal(files.get('empty')!.length, 0);
});

test('readZip refuses garbage, zip bombs, too many entries and lying sizes', () => {
  assert.throws(() => readZip(new Uint8Array(100)), { code: 'invalid_model' });
  const bomb = zip([{ name: 'big', data: new Uint8Array(100_000) }]);
  assert.ok(bomb.length < 1000);
  assert.throws(() => readZip(bomb, { maxTotal: 1000, maxEntries: 10 }), { code: 'too_big' });
  assert.throws(
    () =>
      readZip(
        zip([
          { name: 'a', data: PNG },
          { name: 'b', data: PNG },
        ]),
        { maxTotal: 1e6, maxEntries: 1 },
      ),
    { code: 'too_big' },
  );
  // declared size smaller than the real data: must not inflate past the declaration
  const lie = zip([{ name: 'big', data: new Uint8Array(5000) }]);
  const v = new DataView(lie.buffer);
  const cd = v.getUint32(lie.length - 6, true);
  v.setUint32(cd + 24, 10, true);
  assert.throws(() => readZip(lie), { code: 'invalid_model' });
});

test('gltfZipToGlb packs buffers and pictures into one valid GLB', () => {
  const out = gltfZipToGlb(readZip(gltfZip()));
  const { json: j, length, declared } = parts(out);
  assert.equal(length, declared);
  const { bin } = validateGlb(out);
  assert.equal(j.buffers.length, 1);
  assert.equal(j.buffers[0].uri, undefined);
  assert.equal(j.images[0].uri, undefined);
  assert.equal(j.images[0].mimeType, 'image/png');
  const view = j.bufferViews[j.images[0].bufferView];
  assert.equal(view.byteOffset % 4, 0);
  assert.deepEqual(
    [...bin!.subarray(view.byteOffset, view.byteOffset + view.byteLength)],
    [...PNG],
  );
  assert.deepEqual([...bin!.subarray(0, 36)], [...TRIANGLE]);
});

test('gltfZipToGlb decodes data: uris and finds scene.gltf in a sub folder', () => {
  const b64 = Buffer.from(TRIANGLE).toString('base64');
  const doc = gltfDoc({
    buffers: [{ uri: `data:application/octet-stream;base64,${b64}`, byteLength: 36 }],
    images: [],
    textures: [],
  });
  const files = readZip(zip([{ name: 'model/scene.gltf', data: enc(doc) }]));
  assert.ok(validateGlb(gltfZipToGlb(files)).json.meshes.length > 0);
});

test('gltfZipToGlb refuses uris that leave the zip', () => {
  for (const uri of [
    '../scene.bin',
    'http://evil.example/a.bin',
    'https://evil.example/a.bin',
    '/etc/passwd',
    'file:///etc/passwd',
    'textures/../../x.bin',
    'missing.bin',
  ]) {
    const doc = gltfDoc({ buffers: [{ uri, byteLength: 36 }] });
    assert.throws(() => gltfZipToGlb(readZip(gltfZip(doc))), { code: 'invalid_model' }, uri);
  }
  assert.throws(
    () =>
      gltfZipToGlb(readZip(gltfZip(gltfDoc({ images: [{ uri: 'https://evil.example/a.png' }] })))),
    { code: 'invalid_model' },
  );
  assert.throws(() => gltfZipToGlb(new Map()), { code: 'invalid_model' });
});

// ---------- glb ----------

test('validateGlb accepts a good model', () => {
  const { json: j, bin } = validateGlb(glb());
  assert.equal(j.meshes.length, 1);
  assert.equal(bin!.length, 36);
});

test('validateGlb rejects broken, external-uri and compressed files', () => {
  const good = glb();
  const badMagic = good.slice();
  badMagic[0] = 0x58;
  const badLength = good.slice(0, good.length - 4);
  const badVersion = good.slice();
  new DataView(badVersion.buffer).setUint32(4, 1, true);
  const cases: [string, Uint8Array][] = [
    ['magic', badMagic],
    ['length', badLength],
    ['version', badVersion],
    ['tiny', new Uint8Array(5)],
    ['json', glb({}, TRIANGLE, '{not json')],
    ['buffer uri', glb({ buffers: [{ byteLength: 36, uri: 'scene.bin' }] })],
    ['image uri', glb({ images: [{ uri: 'a.png' }] })],
    ['no meshes', glb({ meshes: [] })],
    ['missing bin', glb({}, null)],
    ['odd extension', glb({ extensionsRequired: ['KHR_something_new'] })],
  ];
  for (const [label, buf] of cases)
    assert.throws(() => validateGlb(buf), { code: 'invalid_model' }, label);
  for (const ext of ['KHR_texture_basisu', 'KHR_texture_ktx2']) {
    assert.throws(
      () => validateGlb(glb({ extensionsRequired: [ext] })),
      { code: 'invalid_model' },
      ext,
    );
  }
  assert.ok(
    validateGlb(
      glb({
        extensionsRequired: [
          'KHR_materials_clearcoat',
          'KHR_texture_transform',
          'KHR_materials_emissive_strength',
          'KHR_mesh_quantization',
        ],
      }),
    ).json.meshes.length > 0,
  );
});

test('stripGlb removes cameras, lights, animations and extras and still validates', () => {
  const out = stripGlb(glb());
  const { json: j, length, declared, jl } = parts(out);
  assert.equal(length, declared);
  assert.equal(jl % 4, 0);
  assert.equal(j.cameras, undefined);
  assert.equal(j.animations, undefined);
  assert.equal(j.nodes[0].camera, undefined);
  assert.equal(j.nodes[0].extras, undefined);
  assert.equal(j.nodes[0].extensions, undefined);
  assert.equal(j.extensions, undefined);
  assert.equal(j.extensionsUsed, undefined);
  assert.equal(j.meshes[0].extras, undefined);
  assert.equal(j.materials[0].extras, undefined);
  assert.equal(j.nodes[0].name, 'tri');
  assert.equal(j.materials[0].name, 'paint');
  assert.deepEqual([...validateGlb(out).bin!.subarray(0, 36)], [...TRIANGLE]);
});

test('validateGlb refuses KTX2 pictures and says how to export them again', () => {
  for (const ext of ['KHR_texture_basisu', 'KHR_texture_ktx2']) {
    assert.throws(
      () => validateGlb(glb({ extensionsRequired: [ext] })),
      (e: Error) =>
        /KTX2 texture compression/.test(e.message) && /PNG, JPEG or WebP/.test(e.message),
      ext,
    );
  }
});

test('validateGlb passes Draco, meshopt and WebP models on: the browser decodes them, the server never does', () => {
  for (const ext of [
    'KHR_draco_mesh_compression',
    'EXT_meshopt_compression',
    'KHR_meshopt_compression',
    'EXT_texture_webp',
  ]) {
    const { json } = validateGlb(glb({ extensionsUsed: [ext], extensionsRequired: [ext] }));
    assert.deepEqual(json.extensionsRequired, [ext], ext);
  }
  const both = glb({
    extensionsUsed: ['EXT_texture_webp', 'KHR_draco_mesh_compression'],
    extensionsRequired: ['EXT_texture_webp', 'KHR_draco_mesh_compression'],
  });
  const out = stripGlb(both);
  assert.deepEqual(validateGlb(out).json.extensionsRequired, [
    'EXT_texture_webp',
    'KHR_draco_mesh_compression',
  ]);
});
