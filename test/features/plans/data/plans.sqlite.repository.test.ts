import { afterEach, describe, expect, it } from 'vitest';
import { KEEP_VERSIONS, SNAPSHOT_EVERY_MS } from '@/features/plans/domain/plans.constants';
import { openPlansRepositories } from './plans.sqlite.repository.harness';

const refused = (status: number, code?: string) =>
  expect.objectContaining({ status, ...(code ? { code } : {}) });
const json = (marker: string | number) =>
  JSON.stringify({ walls: [], openings: [], rooms: [], items: [], marker });

describe('PlansSqliteRepository', () => {
  const opened: { cleanup: () => void }[] = [];
  const open = () => {
    const t = openPlansRepositories();
    opened.push(t);
    return t;
  };
  afterEach(() => opened.splice(0).forEach((t) => t.cleanup()));

  it('has no working plan until the first save, which is revision 1', () => {
    const { plans, scope } = open();
    expect([plans.getPlan(scope, 1), plans.getPlanRev(scope, 1)]).toEqual([null, null]);
    expect(plans.putPlan(scope, 1, { json: json('a'), baseRev: 0, format: 15 }, 1000)).toEqual({
      ok: true,
      rev: 1,
      updatedAt: 1000,
      changed: true,
    });
    expect(plans.getPlan(scope, 1)).toEqual({ rev: 1, updatedAt: 1000, format: 15, json: json('a') });
    expect(plans.getPlanRev(scope, 1)).toBe(1);
  });

  it('moves the revision only when the plan changed', () => {
    const { plans, scope } = open();
    plans.putPlan(scope, 1, { json: json('a'), baseRev: 0, format: 15 }, 1000);
    expect(plans.putPlan(scope, 1, { json: json('a'), baseRev: 1, format: 15 }, 2000)).toMatchObject({
      ok: true,
      rev: 1,
      updatedAt: 1000,
      changed: false,
    });
    expect(plans.putPlan(scope, 1, { json: json('b'), baseRev: 1, format: 15 }, 3000)).toMatchObject({
      rev: 2,
      changed: true,
    });
  });

  it('refuses a stale revision with the server copy and writes nothing', () => {
    const { plans, scope } = open();
    plans.putPlan(scope, 1, { json: json('a'), baseRev: 0, format: 15 }, 1000);
    const r = plans.putPlan(scope, 1, { json: json('mine'), baseRev: 0, format: 15 }, 2000);
    expect(r).toEqual({ ok: false, server: { rev: 1, updatedAt: 1000, format: 15, json: json('a') } });
    expect(plans.getPlan(scope, 1)?.json).toBe(json('a'));
  });

  it('answers 404 for a dashboard that does not exist', () => {
    const { plans, scope } = open();
    expect(() => plans.putPlan(scope, 99, { json: json('a'), baseRev: 0, format: 15 })).toThrow(refused(404));
    expect(() => plans.saveVersion(scope, 99, 'x')).toThrow(refused(404));
  });

  it('keeps an automatic version at most once per snapshot window, and the replaced plan on an overwrite', () => {
    const { plans, scope } = open();
    plans.putPlan(scope, 1, { json: json(1), baseRev: 0, format: 15 }, 1000);
    plans.putPlan(scope, 1, { json: json(2), baseRev: 1, format: 15 }, 2000);
    plans.putPlan(scope, 1, { json: json(3), baseRev: 2, format: 15 }, 3000);
    expect(plans.listVersions(scope, 1).map((v) => [v.label, v.manual])).toEqual([['', false]]);
    plans.putPlan(scope, 1, { json: json(4), baseRev: 3, format: 15 }, 3000 + SNAPSHOT_EVERY_MS);
    plans.putPlan(scope, 1, { json: json(5), baseRev: 4, format: 15, overwrite: true }, 4000 + SNAPSHOT_EVERY_MS);
    expect(plans.listVersions(scope, 1).map((v) => v.label)).toEqual(['Before overwrite', '', '']);
  });

  it('saves the working plan as a labelled version, newest first, and refuses when there is none', () => {
    const { plans, scope } = open();
    expect(() => plans.saveVersion(scope, 1, 'x')).toThrow(refused(409, 'empty'));
    plans.putPlan(scope, 1, { json: json('a'), baseRev: 0, format: 15 }, 1000);
    plans.saveVersion(scope, 1, '  first  ', 2000);
    const second = plans.saveVersion(scope, 1, undefined, 3000);
    expect(second).toMatchObject({ label: 'Saved version', manual: true, rev: 1 });
    expect(plans.listVersions(scope, 1).map((v) => v.label)).toEqual(['Saved version', 'first']);
  });

  it('keeps a plan that is not the working one as a version without touching the working plan', () => {
    const { plans, scope } = open();
    const plan = { json: json('lost'), summary: '{"items":0,"walls":0,"rooms":0}', format: 7 };
    const v = plans.saveVersionOf(scope, 1, plan, 'from a device', 5000);
    expect(v).toMatchObject({ label: 'from a device', manual: true, rev: 0, summary: { items: 0, walls: 0, rooms: 0 } });
    expect(plans.getPlan(scope, 1)).toBeNull();
  });

  it('keeps the newest versions of each kind only', () => {
    const { plans, scope } = open();
    plans.putPlan(scope, 1, { json: json(0), baseRev: 0, format: 15 }, 1000);
    for (let i = 0; i < KEEP_VERSIONS + 5; i++) plans.saveVersion(scope, 1, `v${i}`, 2000 + i);
    const labels = plans.listVersions(scope, 1).map((v) => v.label);
    expect(labels).toHaveLength(KEEP_VERSIONS);
    expect(labels[0]).toBe(`v${KEEP_VERSIONS + 4}`);
  });

  it('restores a version as the working plan and keeps the replaced one', () => {
    const { plans, scope } = open();
    plans.putPlan(scope, 1, { json: json('a'), baseRev: 0, format: 15 }, 1000);
    const saved = plans.saveVersion(scope, 1, 'keep', 2000);
    plans.putPlan(scope, 1, { json: json('b'), baseRev: 1, format: 15 }, 3000);
    const restored = plans.restoreVersion(scope, 1, saved.id, 4000);
    expect(restored).toMatchObject({ rev: 3, json: json('a'), updatedAt: 4000 });
    expect(plans.listVersions(scope, 1).map((v) => v.label)).toContain('Before restore');
  });

  it('answers 404 for a version that does not exist', () => {
    const { plans, scope } = open();
    expect(() => plans.restoreVersion(scope, 1, 999)).toThrow(refused(404));
  });
});
