import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
  type Object3D,
} from 'three';
import {
  disposeTemplate,
  instanceOf,
  parseModel,
  shrinkTemplateTextures,
  textureCap,
} from '@/features/models/domain/model-load.utils';
import type { Template } from '@/features/models/domain/model-template.model';
import { glb } from './model-files.fixture';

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

const named = <T extends Object3D>(o: T, name: string): T => Object.assign(o, { name });
const picture = (w: number, h: number) => new Texture({ width: w, height: h });
const meshWith = (...maps: Texture[]) => {
  const mat = new MeshStandardMaterial();
  [mat.map, mat.normalMap] = [maps[0] ?? null, maps[1] ?? null];
  return new Mesh(new BoxGeometry(1, 1, 1), mat);
};
const templateOf = (...children: Object3D[]): Template => {
  const root = new Group();
  root.add(...children);
  return { root, size: new Vector3(1, 1, 1) };
};

describe('instanceOf with levels of detail', () => {
  const levels = () =>
    templateOf(
      named(new Group().add(named(new Mesh(), 'full')), 'near'),
      named(new Group().add(named(new Mesh(), 'cheap')), 'far'),
    );
  const names = (o: Object3D) => {
    const found: string[] = [];
    o.traverse((c) => c.name && found.push(c.name));
    return found;
  };

  it('keeps only the level the caller wants, and leaves the template alone', () => {
    const tpl = levels();

    expect(names(instanceOf(tpl, 'near'))).toEqual(['near', 'full']);
    expect(names(instanceOf(tpl, 'far'))).toEqual(['far', 'cheap']);
    expect(names(instanceOf(tpl))).toEqual(['near', 'full', 'far', 'cheap']); // no level: both stay (the car viewer switches them)
    expect(names(tpl.root)).toEqual(['near', 'full', 'far', 'cheap']);
  });

  it('does not touch a model without both groups', () => {
    const plain = templateOf(named(new Mesh(), 'sofa'));
    const onlyNear = templateOf(named(new Group(), 'near'));

    expect(names(instanceOf(plain, 'far'))).toEqual(['sofa']);
    expect(names(instanceOf(onlyNear, 'far'))).toEqual(['near']);
  });
});

describe('textureCap', () => {
  it('is the smaller size for a picture over the cap, keeping its shape', () => {
    expect(textureCap(picture(2048, 1024), 512)).toEqual([512, 256]);
    expect(textureCap(picture(1000, 1000), 512)).toEqual([512, 512]);
  });

  it('is null when the picture fits, has no size, or is not a picture', () => {
    expect(textureCap(picture(512, 512), 512)).toBeNull();
    expect(textureCap(picture(0, 0), 512)).toBeNull();
    expect(textureCap(new Texture(), 512)).toBeNull();
  });
});

describe('shrinkTemplateTextures', () => {
  afterEach(() => vi.unstubAllGlobals());

  const smaller = (w: number, h: number) => ({ width: w, height: h });
  const stubBitmaps = (fail = false) => {
    const make = vi.fn(async (_src: unknown, o: { resizeWidth: number; resizeHeight: number }) => {
      if (fail) throw new Error('cannot read');
      return smaller(o.resizeWidth, o.resizeHeight);
    });
    vi.stubGlobal('createImageBitmap', make);
    return make;
  };

  it('redraws only the pictures over the cap, once per shared picture, and marks them for upload', async () => {
    const make = stubBitmaps();
    const big = picture(2048, 2048);
    const alias = big.clone(); // a glTF sampler variant: same picture, another texture
    const fits = picture(256, 256);
    const tpl = templateOf(meshWith(big, fits), meshWith(alias));
    const versions = [big.version, alias.version];

    await shrinkTemplateTextures(tpl, 512);

    expect(make).toHaveBeenCalledTimes(1);
    expect(make.mock.calls[0][1]).toMatchObject({
      resizeWidth: 512,
      resizeHeight: 512,
      resizeQuality: 'high',
    });
    expect(big.image).toEqual(smaller(512, 512));
    expect(alias.image).toBe(big.image);
    expect(fits.image).toEqual({ width: 256, height: 256 });
    expect([big.version, alias.version]).toEqual([versions[0] + 1, versions[1] + 1]);
  });

  it('closes the full size bitmap it replaces', async () => {
    stubBitmaps();
    const close = vi.fn();
    class FakeBitmap {
      width = 1024;
      height = 1024;
      close = close;
    }
    vi.stubGlobal('ImageBitmap', FakeBitmap);
    const tex = new Texture(new FakeBitmap());

    await shrinkTemplateTextures(templateOf(meshWith(tex)), 256);

    expect(close).toHaveBeenCalledTimes(1);
    expect(tex.image).toEqual(smaller(256, 256));
  });

  it('leaves the pictures as they are when the browser cannot resize them', async () => {
    const tex = picture(2048, 2048);
    vi.stubGlobal('createImageBitmap', undefined);
    await shrinkTemplateTextures(templateOf(meshWith(tex)), 512);
    expect(tex.image).toEqual({ width: 2048, height: 2048 });

    stubBitmaps(true);
    await expect(shrinkTemplateTextures(templateOf(meshWith(tex)), 512)).resolves.toBeUndefined();
    expect(tex.image).toEqual({ width: 2048, height: 2048 });
  });
});

describe('disposeTemplate', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('closes the decoded pictures of the textures it frees', () => {
    const close = vi.fn();
    class FakeBitmap {
      close = close;
    }
    vi.stubGlobal('ImageBitmap', FakeBitmap);

    disposeTemplate(templateOf(meshWith(new Texture(new FakeBitmap()))));

    expect(close).toHaveBeenCalledTimes(1);
  });
});
