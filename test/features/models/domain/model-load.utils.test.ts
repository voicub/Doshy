import { describe, expect, it } from 'vitest';
import { disposeTemplate, instanceOf, parseModel } from '@/features/models/domain/model-load.utils';
import { glb } from '@test/features/models/domain/model-files.fixture';

// the file fixture is a one triangle GLB (points (0,0,0), (1,0,0), (0,1,0)) that also carries a camera, a light, an animation and extras
const bufferOf = (u8: Uint8Array): ArrayBuffer => u8.slice().buffer;
const text = (s: string) => new TextEncoder().encode(s).buffer;

describe('parseModel', () => {
  it('stands the model on the floor and centres it on x and z, in the file units', async () => {
    const tpl = await parseModel(bufferOf(glb()), 'glb');

    expect(tpl.size.toArray()).toEqual([1, 1, 0]);
    expect(tpl.root.children[0].position.toArray()).toEqual([-0.5, -0, -0]);
  });

  it('drops the cameras and lights the file carries', async () => {
    const tpl = await parseModel(bufferOf(glb()), 'glb');

    const found: string[] = [];
    tpl.root.traverse((o) => {
      if ('isCamera' in o || 'isLight' in o) found.push(o.type);
    });
    expect(found).toEqual([]);
  });

  it('refuses a .gltf that points at other files, and text that is not a model', async () => {
    const external = JSON.stringify({
      asset: { version: '2.0' },
      buffers: [{ byteLength: 3, uri: 'model.bin' }],
    });
    await expect(parseModel(text(external), 'gltf')).rejects.toThrow('points to other files');
    await expect(parseModel(text('hello'), 'glb')).rejects.toThrow(
      'does not look like a 3D model file',
    );
  });

  it('refuses a file the loader cannot read', async () => {
    await expect(parseModel(text('{"asset":{"version":"1.0"}}'), 'gltf')).rejects.toThrow(
      'Could not read this 3D model',
    );
  });

  it('hands out cheap copies that share the geometry, and frees the template', async () => {
    const tpl = await parseModel(bufferOf(glb()), 'glb');

    const copy = instanceOf(tpl);

    expect(copy).not.toBe(tpl.root);
    expect(copy.children).toHaveLength(1);
    expect(() => disposeTemplate(tpl)).not.toThrow();
  });
});
