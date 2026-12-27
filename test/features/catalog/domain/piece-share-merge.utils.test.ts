import { describe, expect, it } from 'vitest';
import { makeCustomPiece, makeModelPiece } from './custom-piece.fixture';
import {
  findConflicts,
  packGroups,
  packTag,
  planImport,
} from '@/features/catalog/domain/piece-share-merge.utils';

const tag = packTag({ name: 'Nordic set', author: 'Ada' }, 100, () => 'abcd1234');
const seq = () => {
  let n = 0;
  return () => `r${++n}`;
};

describe('findConflicts', () => {
  it('finds a clash by kind first and by name (any case) otherwise', () => {
    const mine = [makeCustomPiece('my_a_1111', { name: 'Desk' })];
    const sameKind = makeCustomPiece('my_a_1111', { name: 'Other' });
    const sameName = makeCustomPiece('my_b_2222', { name: 'DESK' });
    const free = makeCustomPiece('my_c_3333', { name: 'Chair' });
    expect(
      findConflicts(mine, [sameKind, sameName, free]).map((c) => [c.piece.kind, c.by]),
    ).toEqual([
      ['my_a_1111', 'kind'],
      ['my_b_2222', 'name'],
    ]);
  });
});

describe('planImport', () => {
  it('adds pieces that clash with nothing, tagged with the pack', () => {
    const plan = planImport([], [makeCustomPiece('my_a_1111', { name: 'Desk' })], 'both', {
      tag,
      models: [],
      rand: seq(),
    });
    expect(plan.add).toHaveLength(1);
    expect(plan.add[0]).toMatchObject({ kind: 'my_a_1111', name: 'Desk', pack: tag, at: 100 });
    expect(plan).toMatchObject({ replace: [], skipped: 0, models: [] });
  });

  it('keeps both on a clash: the new piece gets a free name and, when its kind is taken, a new kind', () => {
    const mine = [makeCustomPiece('my_a_1111', { name: 'Desk' })];
    const plan = planImport(mine, [makeCustomPiece('my_a_1111', { name: 'Desk' })], 'both', {
      tag,
      models: [],
      rand: seq(),
    });
    expect(plan.add).toHaveLength(1);
    expect(plan.add[0].kind).not.toBe('my_a_1111');
    expect(plan.add[0].name).not.toBe('Desk');
  });

  it('replaces yours keeping its kind so what is placed follows, and only once per piece of yours', () => {
    const mine = [makeCustomPiece('my_a_1111', { name: 'Desk' })];
    const incoming = [
      makeCustomPiece('my_a_1111', { name: 'Desk' }),
      makeCustomPiece('my_z_9999', { name: 'desk' }),
    ];
    const plan = planImport(mine, incoming, 'replace', { tag, models: [], rand: seq() });
    expect(plan.replace.map((p) => p.kind)).toEqual(['my_a_1111']);
    expect(plan.add).toHaveLength(1);
  });

  it('skips on request and counts them, with a per piece answer map', () => {
    const mine = [makeCustomPiece('my_a_1111', { name: 'Desk' })];
    const incoming = [
      makeCustomPiece('my_a_1111', { name: 'Desk' }),
      makeCustomPiece('my_b_2222', { name: 'Chair' }),
    ];
    const plan = planImport(mine, incoming, new Map([['my_a_1111', 'skip' as const]]), {
      tag,
      models: [],
      rand: seq(),
    });
    expect(plan.skipped).toBe(1);
    expect(plan.add.map((p) => p.kind)).toEqual(['my_b_2222']);
  });

  it('stores a model file once, and gives it a new id when this device has a different file under that id', () => {
    const piece = makeModelPiece('my_m_1111', 'm1');
    const file = { id: 'm1', ext: 'glb' as const, b64: 'AAAA' };
    const fresh = planImport([], [piece], 'both', { tag, models: [file], rand: seq() });
    expect(fresh.models).toEqual([file]);
    const same = planImport([], [piece], 'both', {
      tag,
      models: [file],
      stored: new Map([['m1', 'same' as const]]),
      rand: seq(),
    });
    expect(same.models).toEqual([]);
    const other = planImport([], [piece], 'both', {
      tag,
      models: [file],
      stored: new Map([['m1', 'other' as const]]),
      rand: seq(),
    });
    expect(other.add[0].model?.id).toBe('m_r1');
    expect(other.models).toEqual([{ ...file, id: 'm_r1' }]);
  });
});

describe('packGroups and packTag', () => {
  it('groups pieces by pack in the order the packs were added and ignores pieces without a pack', () => {
    const later = { id: 'pk_b', name: 'B', at: 20 };
    const earlier = { id: 'pk_a', name: 'A', at: 10 };
    const pieces = [
      makeCustomPiece('my_1_aaaa', { pack: later }),
      makeCustomPiece('my_2_bbbb', { pack: earlier }),
      makeCustomPiece('my_3_cccc'),
      makeCustomPiece('my_4_dddd', { pack: later }),
    ];
    expect(packGroups(pieces).map((g) => [g.pack.id, g.kinds])).toEqual([
      ['pk_a', ['my_2_bbbb']],
      ['pk_b', ['my_1_aaaa', 'my_4_dddd']],
    ]);
  });

  it('builds a tag with a default name and without empty author or licence', () => {
    expect(packTag({ name: '   ' }, 5, () => 'x')).toEqual({
      id: 'pk_x',
      name: 'Furniture pack',
      at: 5,
    });
    expect(packTag({ name: 'N', author: 'A', licence: 'L' }, 5, () => 'x')).toEqual({
      id: 'pk_x',
      name: 'N',
      author: 'A',
      licence: 'L',
      at: 5,
    });
  });
});

describe('planImport with an optimised piece', () => {
  const optimised = {
    ...makeModelPiece('my_alex_ab12', 'm_new'),
    optimise: { preset: 'light' as const, from: 'm_orig' },
  };
  const files = [
    { id: 'm_new', ext: 'glb' as const, b64: 'Z2xUR' },
    { id: 'm_orig', ext: 'glb' as const, b64: 'Z2xUR' },
  ];

  it('stores both files and keeps the note when both ids are free', () => {
    const plan = planImport([], [optimised], 'both', { tag, models: files, rand: seq() });
    expect(plan.add[0].optimise).toEqual({ preset: 'light', from: 'm_orig' });
    expect(plan.models.map((m) => m.id).sort()).toEqual(['m_new', 'm_orig']);
  });

  it('gives the original a fresh id when this device has another file under it, and the piece follows', () => {
    const mine = [makeModelPiece('my_other_cccc', 'm_orig')];
    const plan = planImport(mine, [optimised], 'both', { tag, models: files, rand: seq() });
    const from = plan.add[0].optimise?.from;
    expect(from).toMatch(/^m_r\d+$/);
    expect(plan.models.map((m) => m.id)).toContain(from);
    expect(plan.models.map((m) => m.id)).toContain('m_new');
  });

  it('drops the note when the original file is not in the pack', () => {
    const plan = planImport([], [optimised], 'both', {
      tag,
      models: files.slice(0, 1),
      rand: seq(),
    });
    expect(plan.add[0].optimise).toBeUndefined();
    expect(plan.add[0].model?.id).toBe('m_new');
  });

  it('does not store an original this device already has (the same file)', () => {
    const plan = planImport([], [optimised], 'both', {
      tag,
      models: files,
      stored: new Map([['m_orig', 'same' as const]]),
      rand: seq(),
    });
    expect(plan.models.map((m) => m.id)).toEqual(['m_new']);
    expect(plan.add[0].optimise?.from).toBe('m_orig');
  });
});
