import { describe, expect, it } from 'vitest';
import type { ModelPart } from '@/features/models/domain/model-parts.model';
import {
  groupParts,
  invert,
  piecesFor,
  selectOnly,
  selectSimilar,
} from '@/features/models/domain/model-parts-select.utils';

const part = (id: string, group: string): ModelPart => ({
  id,
  name: id,
  triangles: 12,
  size: { x: 1, y: 1, z: 1 },
  min: [0, 0, 0],
  max: [1, 1, 1],
  group,
  pieces: [],
});
// six identical cubes, one door, one shelf
const six = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map((id) => part(id, 'g1'));
const parts = [...six, part('p7', 'g2'), part('p8', 'g3')];

describe('model parts selection', () => {
  it('selects only one part, and nothing for an unknown id', () => {
    expect([...selectOnly(parts, 'p3')]).toEqual(['p3']);
    expect(selectOnly(parts, 'nope').size).toBe(0);
  });

  it('inverts a selection and leaves its input alone', () => {
    const chosen = new Set(['p1', 'p8']);

    expect([...invert(parts, chosen)]).toEqual(['p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    expect([...chosen]).toEqual(['p1', 'p8']);
    expect(
      invert(
        parts,
        parts.map((p) => p.id),
      ).size,
    ).toBe(0);
  });

  it('selects the parts of the same group', () => {
    expect([...selectSimilar(parts, 'p2')]).toEqual(six.map((p) => p.id));
    expect([...selectSimilar(parts, 'p7')]).toEqual(['p7']);
    expect(selectSimilar(parts, 'nope').size).toBe(0);
  });

  it('groups identical parts in order of first appearance', () => {
    expect(groupParts(parts).map((g) => [g.group, g.count, g.parts[0].id])).toEqual([
      ['g1', 6, 'p1'],
      ['g2', 1, 'p7'],
      ['g3', 1, 'p8'],
    ]);
  });

  it('turns a selection into the lists of parts of each new piece', () => {
    const chosen = new Set(['p5', 'p2', 'p7']);

    expect(piecesFor(parts, chosen, 'together')).toEqual([['p2', 'p5', 'p7']]);
    expect(piecesFor(parts, chosen, 'each')).toEqual([['p2'], ['p5'], ['p7']]);
    expect(piecesFor(parts, chosen, 'groups')).toEqual([['p2'], ['p7']]);
  });

  it('six identical cubes selected make ONE piece in groups mode', () => {
    expect(
      piecesFor(
        parts,
        six.map((p) => p.id),
        'groups',
      ),
    ).toEqual([['p1']]);
  });

  it('an empty selection makes no pieces', () => {
    for (const mode of ['together', 'each', 'groups'] as const) {
      expect(piecesFor(parts, [], mode)).toEqual([]);
    }
  });
});
