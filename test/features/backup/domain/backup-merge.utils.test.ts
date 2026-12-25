import { describe, expect, it } from 'vitest';
import type { Bundle } from '@/features/backup/domain/backup.model';
import {
  piecesUsedBy,
  planImport,
  previewOf,
  type Existing,
} from '@/features/backup/domain/backup-merge.utils';
import { bundlePlan, dash, plan } from './backup-zip.harness';

const H1 = '1'.repeat(64);
const H2 = '2'.repeat(64);
const H3 = '3'.repeat(64);

const res = (id: string, kind: string, hash: string, size = 10) => ({
  id,
  kind,
  name: id,
  mime: kind === 'piece' ? 'application/json' : 'model/gltf-binary',
  hash,
  size,
  meta: {},
  createdAt: 1,
});

const bundle = (over: Partial<Bundle> = {}): Bundle => ({
  manifest: {
    app: 'doshy',
    format: 1,
    appVersion: '1',
    createdAt: 'then',
    include: ['plans', 'pieces', 'models'],
    counts: {},
  },
  dashboards: [],
  plans: [],
  mobile: [],
  settings: {},
  resources: [],
  notes: [],
  ...over,
});

const here = (over: Partial<Existing> = {}): Existing => ({
  plans: [{ id: 1, name: 'Home' }],
  mobile: [],
  resources: new Map(),
  hashes: new Set(),
  settingKeys: new Set(),
  freeBytes: 1000,
  ...over,
});

describe('planning an import', () => {
  it('"add" never overwrites: a taken plan name gets a number, a present file is kept, a different file under the same id is kept', () => {
    const b = bundle({
      dashboards: [dash(7, 'Home', { home: true }), dash(8, 'Garage')],
      plans: [bundlePlan(7), bundlePlan(8)],
      resources: [res('my_a', 'piece', H1), res('my_b', 'piece', H2), res('m_c', 'model', H3)],
    });
    const ex = here({
      plans: [
        { id: 1, name: 'home' },
        { id: 2, name: 'Home 2' },
      ],
      resources: new Map([
        ['my_a', { kind: 'piece', hash: H1 }],
        ['my_b', { kind: 'piece', hash: 'f'.repeat(64) }],
      ]),
      hashes: new Set([H1, 'f'.repeat(64)]),
    });
    const p = planImport(b, ex, 'add');
    expect(p.plans.map((x) => [x.name, x.action])).toEqual([
      ['Home 3', 'add'],
      ['Garage', 'add'],
    ]);
    expect(p.resources.map((x) => [x.resource.id, x.action, x.differs])).toEqual([
      ['my_a', 'keep', false],
      ['my_b', 'keep', true],
      ['m_c', 'add', false],
    ]);
    expect(p.newBytes).toBe(10);
  });

  it('"replace" overwrites the plan with the same name and the resources with the same id, and adds the rest', () => {
    const b = bundle({
      dashboards: [dash(7, 'HOME'), dash(8, 'Garage')],
      plans: [bundlePlan(7), bundlePlan(8)],
      resources: [res('my_b', 'piece', H2), res('my_n', 'piece', H3)],
    });
    const ex = here({
      resources: new Map([['my_b', { kind: 'piece', hash: H1 }]]),
      hashes: new Set([H1]),
    });
    const p = planImport(b, ex, 'replace');
    expect(p.plans.map((x) => [x.name, x.action, x.existingId])).toEqual([
      ['HOME', 'replace', 1],
      ['Garage', 'add', null],
    ]);
    expect(p.resources.map((x) => x.action)).toEqual(['replace', 'add']);
  });

  it('numbers two bundle plans that would take the same free name and keeps the bundle order', () => {
    const b = bundle({
      dashboards: [dash(2, 'Plan', { sort: 2 }), dash(1, 'Plan 2', { sort: 1 })],
    });
    const p = planImport(b, here({ plans: [{ id: 1, name: 'Plan' }] }), 'add');
    expect(p.plans.map((x) => x.name)).toEqual(['Plan 2', 'Plan 3']);
  });

  it('settings: "add" fills only unset keys, "replace" overwrites; anything off the whitelist is ignored', () => {
    const b = bundle({
      settings: {
        'housey-sky': { a: 1 },
        'housey-walk': { b: 2 },
        'housey-anomaly': { c: 3 },
        'ha-token': 'x',
      },
    });
    const ex = here({ settingKeys: new Set(['housey-sky']) });
    const add = planImport(b, ex, 'add');
    expect(Object.keys(add.preferences)).toEqual(['housey-walk']);
    expect(add.preferencesKept).toBe(1);
    expect(Object.keys(planImport(b, ex, 'replace').preferences).sort()).toEqual([
      'housey-sky',
      'housey-walk',
    ]);
    expect(add.ignored.join(' ')).toMatch(/housey-anomaly/);
    expect(add.ignored.join(' ')).toMatch(/ha-token/);
  });

  it('skips what the file checks refused and counts the bytes of files not held yet once per distinct file', () => {
    const b = bundle({
      resources: [
        res('a', 'model', H1, 7),
        res('b', 'model', H1, 7),
        res('c', 'model', H2, 5),
        res('d', 'model', H3, 99),
      ],
    });
    const p = planImport(
      b,
      here({ hashes: new Set([H3]) }),
      'add',
      new Map([['c', 'not a 3D model file']]),
    );
    expect(p.resources.find((x) => x.resource.id === 'c')).toMatchObject({ action: 'skip' });
    expect(p.newBytes).toBe(7);
  });

  it('blocks when there is no room for the plans, the mobile dashboards or the files', () => {
    const many = Array.from({ length: 23 }, (_, i) => ({ id: i + 1, name: `P${i}` }));
    const b = bundle({
      dashboards: [dash(1, 'A'), dash(2, 'B')],
      resources: [res('a', 'model', H1, 5000)],
    });
    const p = planImport(b, here({ plans: many }), 'add');
    expect(p.blockers.join(' ')).toMatch(/room for 24 plans/);
    expect(p.blockers.join(' ')).toMatch(/not enough room for the files/);
    expect(planImport(b, here({ plans: [] }), 'add').blockers.length).toBe(1);
  });
});

describe('the preview', () => {
  it('lists what each plan lacks: pieces in neither the bundle nor this Doshy, models no piece can load', () => {
    const b = bundle({
      dashboards: [dash(1, 'Office')],
      plans: [
        bundlePlan(1, { plan: plan('x', ['my_chair', 'my_desk', 'my_gone', 'bed', 'my_chair']) }),
      ],
      resources: [res('my_chair', 'piece', H1), res('my_bad', 'piece', H2)],
    });
    const ex = here({
      plans: [],
      resources: new Map([['my_desk', { kind: 'piece', hash: H3 }]]),
      hashes: new Set([H3]),
    });
    const p = planImport(b, ex, 'add', new Map([['my_bad', 'x']]));
    const v = previewOf(b, ex, p, {
      referencedModels: ['m_one', 'm_two', 'm_one'],
      bytes: 5,
      free: 1000,
      stageId: 's',
    });
    expect(v.plans[0].missingPieces).toEqual(['my_gone']);
    expect(v.missingModels).toEqual(['m_one', 'm_two']);
    expect(v.resources.pieces).toMatchObject({ total: 2, added: 1, skipped: 1, present: 0 });
    expect(v.resources.pieces.names).toEqual(['my_chair']);
  });

  it('says what a taken plan name would become and which preferences are fresh or already set', () => {
    const b = bundle({
      dashboards: [dash(1, 'Home')],
      settings: { 'housey-sky': {}, 'housey-walk': {} },
    });
    const ex = here({ settingKeys: new Set(['housey-sky']) });
    const v = previewOf(b, ex, planImport(b, ex, 'add'), {
      referencedModels: [],
      bytes: 1,
      free: 5,
      stageId: 's',
    });
    expect(v.plans[0]).toMatchObject({ exists: true, addedAs: 'Home 2' });
    expect(v.preferences).toEqual({ fresh: ['housey-walk'], set: ['housey-sky'] });
  });

  it('finds the my_ pieces used by a plan', () => {
    expect(piecesUsedBy(plan('x', ['bed', 'my_b', 'my_a', 'my_a']))).toEqual(['my_a', 'my_b']);
    expect(piecesUsedBy(null)).toEqual([]);
  });
});
