import { describe, expect, it } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, SkinnedMesh } from 'three';
import {
  countTriangles,
  keysSurvive,
  partPieceName,
  pieceScale,
  planPartPiece,
  replacePatch,
  sameParts,
  splitLimits,
  splitSummary,
} from '@/features/catalog/domain/split-piece.utils';
import { makeModelPiece } from '@test/features/catalog/domain/custom-piece.fixture';
import type { CustomPiece } from '@/features/catalog/domain/custom-catalog.utils';

const MODEL = { id: 'm_new', ext: 'glb' as const, bytes: 1234 };
const UID = '0123456789abcdef0123456789abcdef';
const SOURCE = {
  type: 'sketchfab',
  id: UID,
  name: 'Eket',
  license: 'by',
  authors: 'Jane',
} as const;

function source(over: Partial<CustomPiece> = {}): CustomPiece {
  return {
    ...makeModelPiece('my_eket_ab12', 'm_old'),
    name: 'Eket',
    w: 2,
    d: 0.35,
    h: 0.35,
    source: SOURCE,
    tags: 'eket cube',
    pack: { id: 'pack-1', name: 'Pack', at: 5 },
    light: { y: 0.2, color: '#ffffff', role: 'floor' },
    glow: ['Glass'],
    wall: true,
    ...over,
  };
}

describe('partPieceName', () => {
  it('adds (part) for one piece and (part N) for several', () => {
    expect(partPieceName('Eket', 1)).toBe('Eket (part)');
    expect(partPieceName('Eket', 3, 1)).toBe('Eket (part 2)');
    expect(partPieceName('Eket', 3)).toBe('Eket (part 1)');
  });

  it('keeps the suffix when the name is long, within 40 characters', () => {
    const name = partPieceName('A'.repeat(60), 3, 11);
    expect(name).toHaveLength(40);
    expect(name.endsWith('(part 12)')).toBe(true);
  });

  it('does not stack suffixes and cleans markup', () => {
    expect(partPieceName('Eket (part)', 1)).toBe('Eket (part)');
    expect(partPieceName('Eket (part 3)', 2, 0)).toBe('Eket (part 1)');
    expect(partPieceName('<b>Eket</b>', 1)).toBe('b Eket /b (part)');
    expect(partPieceName('   ', 1)).toBe('My piece (part)');
  });
});

describe('planPartPiece', () => {
  const base = {
    name: 'Eket (part)',
    nativeSize: { x: 0.35, y: 0.35, z: 0.35 },
    templateSize: { x: 2, y: 0.35, z: 0.35 },
    model: MODEL,
    kind: 'my_eket-part_zz99',
    now: 7,
  };

  it('copies source, tags and pack, and nothing else of the original', () => {
    const piece = planPartPiece({ ...base, source: source(), thumb: 'data:image/png;base64,AAAA' });
    expect(piece).toMatchObject({
      kind: 'my_eket-part_zz99',
      name: 'Eket (part)',
      model: MODEL,
      source: SOURCE,
      tags: 'eket cube',
      pack: { id: 'pack-1', name: 'Pack', at: 5 },
      thumb: 'data:image/png;base64,AAAA',
      at: 7,
    });
    expect(piece?.light).toBeUndefined();
    expect(piece?.glow).toBeUndefined();
    expect(piece?.wall).toBeUndefined();
    expect(piece?.cloth).toBeUndefined();
  });

  it('leaves out the pack and the source a piece does not have', () => {
    const plain = source();
    delete plain.pack;
    delete plain.source;
    delete plain.tags;
    const piece = planPartPiece({ ...base, source: plain });
    expect(piece).not.toHaveProperty('pack');
    expect(piece).not.toHaveProperty('source');
    expect(piece).not.toHaveProperty('tags');
  });

  it('keeps the scale of the original per axis: 1:1 stays 1:1', () => {
    const oneToOne = planPartPiece({
      ...base,
      source: source({ w: 2, d: 0.35, h: 0.35 }),
      nativeSize: { x: 0.35, y: 0.3, z: 0.4 },
    });
    expect([oneToOne?.w, oneToOne?.h, oneToOne?.d]).toEqual([0.35, 0.3, 0.4]);
  });

  it('scales by what the owner resized the original to', () => {
    const piece = planPartPiece({
      ...base,
      source: source({ w: 4, d: 0.35, h: 0.7 }), // twice as wide and twice as tall as the model
      nativeSize: { x: 0.5, y: 0.25, z: 0.5 },
    });
    expect([piece?.w, piece?.h, piece?.d]).toEqual([1, 0.5, 0.5]);
  });

  it('clamps a tiny part to the smallest size and refuses an empty one', () => {
    const tiny = planPartPiece({
      ...base,
      source: source(),
      nativeSize: { x: 0.0001, y: 0.35, z: 0.35 },
    });
    expect(tiny?.w).toBe(0.01);
    expect(
      planPartPiece({ ...base, source: source(), nativeSize: { x: 0, y: 1, z: 1 } }),
    ).toBeNull();
  });

  it('treats an unusable source template size as no scaling', () => {
    const piece = planPartPiece({
      ...base,
      source: source(),
      templateSize: { x: 0, y: 0, z: NaN },
    });
    expect([piece?.w, piece?.h, piece?.d]).toEqual([0.35, 0.35, 0.35]);
  });
});

describe('pieceScale', () => {
  it('is the piece size over the model size per axis, 1 where unusable', () => {
    expect(pieceScale({ w: 4, d: 1, h: 0.5 }, { x: 2, y: 1, z: 0 })).toEqual({
      x: 2,
      y: 0.5,
      z: 1,
    });
  });
});

describe('keysSurvive and replacePatch', () => {
  const piece = { kind: 'my_x_1', w: 0.4, d: 0.5, h: 0.6 };
  const all = { tint: new Set(['Wood', 'Metal']), skin: new Set(['Wood']) };

  it('keeps the keys the new model still has, in order', () => {
    expect(keysSurvive(['a', 'b', 'c'], new Set(['c', 'a']))).toEqual(['a', 'c']);
    expect(keysSurvive(['a'], [])).toEqual([]);
  });

  it('writes only the kind and size for an item with no colours', () => {
    expect(replacePatch({}, piece, all)).toEqual({ kind: 'my_x_1', w: 0.4, d: 0.5, h: 0.6 });
  });

  it('cuts the tint and skin down to the materials the new model has, and keeps the whole-model colour', () => {
    const patch = replacePatch(
      {
        tint: { all: '#112233', materials: { Wood: '#ff0000', Gone: '#00ff00' } },
        skin: { materials: { Wood: { tex: 'look:oak' }, Gone: { tex: 'look:oak' } } },
      },
      piece,
      all,
    );
    expect(Object.keys(patch).sort()).toEqual(['d', 'h', 'kind', 'skin', 'tint', 'w']);
    expect(patch.tint).toEqual({ all: '#112233', materials: { Wood: '#ff0000' } });
    expect(patch.skin).toEqual({ materials: { Wood: { tex: 'look:oak' } } });
  });

  it('removes a tint or skin that nothing survives from', () => {
    const patch = replacePatch(
      {
        tint: { materials: { Gone: '#00ff00' } },
        skin: { materials: { Gone: { tex: 'look:oak' } } },
      },
      piece,
      all,
    );
    expect(patch).toHaveProperty('tint', undefined);
    expect(patch).toHaveProperty('skin', undefined);
  });

  it('cuts the surface of single materials down to the tint keys and keeps the whole-model finish', () => {
    const patch = replacePatch(
      {
        surface: { rough: 0.3, materials: { Wood: { metal: 1 }, Gone: { metal: 0.5 } } },
      },
      piece,
      all,
    );
    expect(patch.surface).toEqual({ rough: 0.3, materials: { Wood: { metal: 1 } } });
  });

  it('removes a surface that nothing survives from', () => {
    const patch = replacePatch({ surface: { materials: { Gone: { metal: 0.5 } } } }, piece, all);
    expect(patch).toHaveProperty('surface', undefined);
  });
});

describe('splitSummary', () => {
  it('says how many parts and triangles are chosen', () => {
    expect(splitSummary(6, 1, 4100)).toBe('1 of 6 parts, 4,100 triangles');
    expect(splitSummary(1, 1, 1)).toBe('1 of 1 part, 1 triangle');
  });
});

describe('countTriangles and splitLimits', () => {
  const box = () => new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());

  it('counts the triangles of every mesh', () => {
    const root = new Group().add(box(), new Group().add(box()));
    expect(countTriangles(root)).toBe(24); // a box is 12 triangles
  });

  it('says nothing for an ordinary model and names rigged and painted ones', () => {
    expect(splitLimits(new Group().add(box()))).toEqual([]);
    const painted = box();
    painted.geometry.setAttribute('color', painted.geometry.getAttribute('position').clone());
    expect(splitLimits(new Group().add(painted))).toEqual([
      expect.stringMatching(/inside its shapes/),
    ]);
    const rigged = new SkinnedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
    expect(splitLimits(new Group().add(rigged))).toEqual([expect.stringMatching(/rigged/)]);
  });
});

describe('sameParts', () => {
  const det = (source: 'nodes' | 'loose', parts: [string, number][]) => ({
    source,
    triangles: 0,
    coarse: false,
    parts: parts.map(([id, triangles]) => ({
      id,
      name: id,
      triangles,
      size: { x: 1, y: 1, z: 1 },
      min: [0, 0, 0] as [number, number, number],
      max: [1, 1, 1] as [number, number, number],
      group: 'g',
      pieces: [],
    })),
  });

  it('agrees on the same method, ids and triangle counts, so ids of one find the parts of the other', () => {
    expect(
      sameParts(
        det('loose', [
          ['p1', 12],
          ['p2', 12],
        ]),
        det('loose', [
          ['p1', 12],
          ['p2', 12],
        ]),
      ),
    ).toBe(true);
  });

  it('disagrees when a part, a count or the method differs', () => {
    const base = det('loose', [
      ['p1', 12],
      ['p2', 12],
    ]);
    expect(sameParts(base, det('loose', [['p1', 12]]))).toBe(false);
    expect(
      sameParts(
        base,
        det('loose', [
          ['p1', 12],
          ['p2', 14],
        ]),
      ),
    ).toBe(false);
    expect(
      sameParts(
        base,
        det('nodes', [
          ['p1', 12],
          ['p2', 12],
        ]),
      ),
    ).toBe(false);
  });
});
