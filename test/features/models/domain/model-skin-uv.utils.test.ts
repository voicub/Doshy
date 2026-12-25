import { describe, expect, it } from 'vitest';
import {
  BufferAttribute,
  BufferGeometry,
  Mesh,
  MeshStandardMaterial,
  Texture,
  Vector3,
} from 'three';
import {
  BOX_UV_SLOTS,
  BOX_UV_VERTEX,
  applyUvTransform,
  boxAxis,
  boxMetres,
  boxUv,
  patchBoxUv,
  skinTransform,
  uvHealth,
  type Vec3,
} from '@/features/models/domain/model-skin-uv.utils';

const close = (a: readonly number[], b: readonly number[]) =>
  a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));

describe('boxMetres and boxUv', () => {
  it('gives the same grain scale on a 1 m and a 2 m cube: a 10 cm step is the same distance in the picture', () => {
    const step = (side: number) => {
      const s = side; // the mesh's scale: a 1 m or a 2 m cube
      const a = boxUv([0.5, 0, 0], [1, 0, 0], [s, s, s]);
      const b = boxUv([0.5, 0, 0.1 / s], [1, 0, 0], [s, s, s]); // 10 cm along z in the world
      return Math.hypot(b[0] - a[0], b[1] - a[1]);
    };
    expect(step(1)).toBeCloseTo(0.1, 9);
    expect(step(2)).toBeCloseTo(0.1, 9);
  });

  it('keeps a 30 cm cabinet and a 2 m wardrobe at the same wood scale (rep = tiles per metre)', () => {
    const cabinet = boxUv([0, 0, 0.5], [0, 0, 1], [0.3, 0.3, 0.3], [4, 4]);
    const next = boxUv([0.5, 0, 0.5], [0, 0, 1], [0.3, 0.3, 0.3], [4, 4]);
    const wardrobe = boxUv([0, 0, 0.5], [0, 0, 1], [2, 2, 2], [4, 4]);
    const wnext = boxUv([0.075, 0, 0.5], [0, 0, 1], [2, 2, 2], [4, 4]);
    // 0.15 m of cabinet and 0.15 m of wardrobe: the same 0.6 tiles
    expect(next[0] - cabinet[0]).toBeCloseTo(0.6, 9);
    expect(wnext[0] - wardrobe[0]).toBeCloseTo(0.6, 9);
  });

  it('drops the dominant normal axis: x face uses (z, y), y face (x, z), z face (x, y); the sign of the normal does not matter', () => {
    const p: Vec3 = [1, 2, 3];
    const s: Vec3 = [1, 1, 1];
    expect(boxMetres(p, [1, 0.2, 0.1], s)).toEqual([3, 2]);
    expect(boxMetres(p, [-1, 0.2, 0.1], s)).toEqual([3, 2]);
    expect(boxMetres(p, [0.1, -1, 0.2], s)).toEqual([1, 3]);
    expect(boxMetres(p, [0.1, 0.2, -1], s)).toEqual([1, 2]);
  });

  it('breaks ties to x first, then y', () => {
    expect(boxAxis([1, 1, 1])).toBe(0);
    expect(boxAxis([0.5, 1, 1])).toBe(1);
    expect(boxAxis([0.5, 0.5, 1])).toBe(2);
    expect(boxAxis([0, 1, 1])).toBe(1);
  });

  it('scales the position by the mesh scale per axis before dropping the axis', () => {
    expect(boxMetres([1, 1, 1], [0, 0, 1], [2, 3, 4])).toEqual([2, 3]);
    expect(boxMetres([1, 1, 1], [1, 0, 0], [2, 3, 4])).toEqual([4, 3]);
  });

  it('repeats: rep tiles per metre multiplies the distance from the centre', () => {
    const one = boxUv([0.9, 0.5, 0], [0, 0, 1], [1, 1, 1], [1, 1]);
    const two = boxUv([0.9, 0.5, 0], [0, 0, 1], [1, 1, 1], [2, 1]);
    close(one, [0.9, 0.5]);
    close(two, [0.5 + 2 * 0.4, 0.5]);
  });

  it('turns by `rot` degrees about the centre and offsets in picture widths', () => {
    close(boxUv([1.5, 0.5, 0], [0, 0, 1], [1, 1, 1], [1, 1], 90), [0.5, -0.5]);
    close(boxUv([0.5, 0.5, 0], [0, 0, 1], [1, 1, 1], [1, 1], 33, [0.25, -0.5]), [0.75, 0]);
  });
});

describe('texture transform', () => {
  const sample = (
    rep: [number, number],
    rot: number,
    off: [number, number],
    proj: 'uv' | 'box',
  ) => {
    const t = skinTransform(proj, rep, rot, off);
    const tex = new Texture();
    tex.repeat.set(...t.repeat);
    tex.rotation = t.rotation;
    tex.offset.set(...t.offset);
    tex.center.set(...t.centre);
    tex.updateMatrix();
    return { t, tex };
  };

  it('is what three does with a texture (the CPU transform and Texture.updateMatrix agree)', () => {
    for (const proj of ['uv', 'box'] as const) {
      const { t, tex } = sample([2.5, 0.75], 37, [0.1, -0.3], proj);
      for (const uv of [
        [0, 0],
        [0.3, 0.9],
        [-1.5, 4],
      ] as const) {
        const v = new Vector3(uv[0], uv[1], 1).applyMatrix3(tex.matrix);
        close(applyUvTransform(t, uv), [v.x, v.y]);
      }
    }
  });

  it('uv projection flips v once: the shared pictures have their top row at v = 1, glTF UVs at v = 0', () => {
    close(applyUvTransform(skinTransform('uv', [1, 1], 0, [0, 0]), [0.2, 0.9]), [0.2, 0.1]);
  });

  it('turns the same way in both projections', () => {
    const uv = applyUvTransform(skinTransform('uv', [2, 3], 40, [0.1, 0.2]), [0.3, 0.8]);
    const box = applyUvTransform(skinTransform('box', [2, 3], 40, [0.1, 0.2]), [0.3, 1 - 0.8]);
    close(uv, box);
  });
});

describe('GLSL box mapping', () => {
  /** A tiny reader of the three branches in BOX_UV_VERTEX: the rule is taken from the GLSL text itself, not copied here. */
  const glslQ = (position: Vec3, normal: Vec3, scale: Vec3): [number, number] => {
    const swz = (s: string, p: number[]) =>
      [...s].map((c) => p['xyz'.indexOf(c)]) as [number, number];
    const p = position.map((v, i) => v * scale[i]);
    const a = normal.map(Math.abs);
    const first = /if \(skAn\.x >= skAn\.y && skAn\.x >= skAn\.z\) skQ = skP\.(\w\w);/.exec(
      BOX_UV_VERTEX,
    );
    const second = /else if \(skAn\.y >= skAn\.z\) skQ = skP\.(\w\w);/.exec(BOX_UV_VERTEX);
    const base = /vec2 skQ = skP\.(\w\w);/.exec(BOX_UV_VERTEX);
    if (!first || !second || !base) throw new Error('the GLSL box rule changed shape');
    if (a[0] >= a[1] && a[0] >= a[2]) return swz(first[1], p);
    if (a[1] >= a[2]) return swz(second[1], p);
    return swz(base[1], p);
  };

  it('uses the same axis rule as boxMetres on a table of normals, ties included', () => {
    const normals: Vec3[] = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
      [1, 1, 1],
      [0, 1, 1],
      [0.5, 0.5, 1],
      [0.7, 0.7, 0.1],
      [0.2, 0.9, 0.9],
      [-0.3, 0.1, -0.2],
    ];
    for (const n of normals) {
      expect(glslQ([1, 2, 3], n, [1.5, 2, 0.25])).toEqual(boxMetres([1, 2, 3], n, [1.5, 2, 0.25]));
    }
  });

  it('scales by the model matrix columns and keeps each picture its own transform', () => {
    expect(BOX_UV_VERTEX).toContain('length(modelMatrix[0].xyz)');
    for (const [, use, varying, transform] of BOX_UV_SLOTS) {
      expect(BOX_UV_VERTEX).toContain(`${varying} = (${transform} * vec3(skQ, 1.0)).xy;`);
      expect(BOX_UV_VERTEX).toContain(`#ifdef ${use}`);
    }
  });

  it('patches the vertex shader after uv_vertex and gives every clone one program key', () => {
    const [a, b] = [new MeshStandardMaterial(), new MeshStandardMaterial()];
    patchBoxUv(a);
    patchBoxUv(b);
    const shader = { vertexShader: '#include <uv_vertex>\nvoid main() {}' };
    a.onBeforeCompile(shader as never, null as never);
    expect(shader.vertexShader.indexOf('skQ')).toBeGreaterThan(
      shader.vertexShader.indexOf('#include <uv_vertex>'),
    );
    expect(a.customProgramCacheKey()).toBe(b.customProgramCacheKey());
  });
});

describe('uvHealth', () => {
  const quad = (uvs: number[] | null) => {
    const g = new BufferGeometry();
    g.setAttribute(
      'position',
      new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    if (uvs) g.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    return g;
  };
  const health = (uvs: number[] | null) => {
    const m = new MeshStandardMaterial();
    return uvHealth(new Mesh(quad(uvs), m)).get(m);
  };

  it('is ok for a normal unwrap, also one outside the unit square', () => {
    expect(health([0, 0, 1, 0, 1, 1, 0, 1])).toBe('ok');
    expect(health([2, 2, 3, 2, 3, 3, 2, 3])).toBe('ok');
  });

  it('is missing without a uv attribute', () => {
    expect(health(null)).toBe('missing');
  });

  it('is degenerate when every uv is the same, a point', () => {
    expect(health([0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5])).toBe('degenerate');
  });

  it('is degenerate when the uvs cover under a millionth of the square', () => {
    expect(health([0, 0, 0.0005, 0, 0.0005, 0.0005, 0, 0.0005])).toBe('degenerate');
  });

  it('is degenerate when every triangle collapsed onto a line (a diagonal too)', () => {
    expect(health([0, 0, 0.5, 0.5, 1, 1, 0.25, 0.25])).toBe('degenerate');
    expect(health([0, 0, 1, 0, 0.5, 0, 0.2, 0])).toBe('degenerate');
  });

  it('judges each material of a multi material mesh by its own triangles, and a shared material by its worst mesh', () => {
    const g = quad([0, 0, 1, 0, 1, 1, 0, 1]);
    g.clearGroups();
    g.addGroup(0, 3, 0);
    g.addGroup(3, 3, 1);
    const [a, b] = [new MeshStandardMaterial(), new MeshStandardMaterial()];
    expect(uvHealth(new Mesh(g, [a, b]))).toEqual(
      new Map([
        [a, 'ok'],
        [b, 'ok'],
      ]),
    );

    const shared = new MeshStandardMaterial();
    const root = new Mesh(quad([0, 0, 1, 0, 1, 1, 0, 1]), shared);
    root.add(new Mesh(quad(null), shared));
    expect(uvHealth(root).get(shared)).toBe('missing');
  });

  it('samples a big mesh cheaply and still reads it', () => {
    const n = 90_000;
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i++)
      [uv[i * 2], uv[i * 2 + 1]] = [(i % 300) / 300, (i % 7) / 7 + (i % 3) / 21];
    g.setAttribute('uv', new BufferAttribute(uv, 2));
    const m = new MeshStandardMaterial();
    expect(uvHealth(new Mesh(g, m)).get(m)).toBe('ok');
  });
});
