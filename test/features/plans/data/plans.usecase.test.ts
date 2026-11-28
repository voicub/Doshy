import { beforeEach, describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { PlansUseCase } from '@/features/plans/data/plans.usecase';
import { MAX_PLAN_BYTES } from '@/features/plans/domain/plan-doc.utils';
import { FakeDashboardsRepository } from '@test/features/plans/domain/dashboards.repository.fake';
import { FakePlansRepository } from '@test/features/plans/domain/plans.repository.fake';
import { makeDashboard } from '@test/features/plans/domain/dashboard.fixture';

const scope = SHARED_SCOPE;
const refused = (status: number, code?: string) =>
  expect.objectContaining({ status, ...(code ? { code } : {}) });
const plan = (marker: string | number = 0) => ({
  walls: [],
  openings: [],
  rooms: [],
  items: [],
  marker,
});

describe('PlansUseCase', () => {
  let dashboards: FakeDashboardsRepository;
  let plans: FakePlansRepository;
  let useCase: PlansUseCase;

  beforeEach(() => {
    dashboards = new FakeDashboardsRepository([
      makeDashboard({ id: 1, name: 'Home' }),
      makeDashboard({ id: 2, name: 'Garden', sort: 2 }),
    ]);
    plans = new FakePlansRepository(dashboards);
    useCase = new PlansUseCase(dashboards, plans);
  });

  describe('dashboards', () => {
    it('lists the plans with the home plan', () => {
      expect(useCase.list(scope)).toMatchObject({ defaultId: 1 });
      expect(useCase.list(scope).dashboards.map((d) => d.name)).toEqual(['Home', 'Garden']);
    });

    it('creates a plan from the parsed body', () => {
      const made = useCase.create(scope, { name: ' Loft ', color: '#ABCDEF' });
      expect([made.name, made.color]).toEqual(['Loft', '#abcdef']);
    });

    it('refuses a bad body before the repository is asked', () => {
      expect(() => useCase.create(scope, { icon: 'x' })).toThrow(refused(400));
      expect(() => useCase.patch(scope, 1, {})).toThrow(refused(400));
      expect(() => useCase.setDefault(scope, { id: 'x' })).toThrow(refused(400));
      expect(() => useCase.reorder(scope, { ids: 'x' })).toThrow(refused(400));
      expect(dashboards.callsTo('create')).toHaveLength(0);
      expect(dashboards.callsTo('patch')).toHaveLength(0);
      expect(dashboards.callsTo('setDefault')).toHaveLength(0);
      expect(dashboards.callsTo('setOrder')).toHaveLength(0);
    });

    it('refuses a name that another plan has', () => {
      expect(() => useCase.create(scope, { name: 'garden' })).toThrow(refused(409, 'name_taken'));
      expect(() => useCase.patch(scope, 1, { name: 'Garden' })).toThrow(refused(409, 'name_taken'));
    });

    it('copies a plan under a free name', () => {
      expect(useCase.create(scope, { fromId: 2 }).name).toBe('Garden copy');
    });

    it('will not delete the home plan, then deletes another and brings it back', () => {
      expect(() => useCase.remove(scope, 1)).toThrow(refused(409, 'is_default'));
      useCase.remove(scope, 2);
      expect(useCase.list(scope).dashboards.map((d) => d.id)).toEqual([1]);
      expect(useCase.undelete(scope, 2).name).toBe('Garden');
    });

    it('makes another plan the home plan, and reorders', () => {
      useCase.setDefault(scope, { id: 2 });
      useCase.reorder(scope, { ids: [2, 1] });
      const list = useCase.list(scope);
      expect([list.defaultId, list.dashboards.map((d) => d.id)]).toEqual([2, [2, 1]]);
    });
  });

  describe('readPlan', () => {
    it('answers empty for a plan that has none yet', () => {
      expect(useCase.readPlan(scope, 1, null)).toEqual({ kind: 'empty' });
    });

    it('answers the plan, or unchanged when since is the current revision', () => {
      useCase.savePlan(scope, 1, { plan: plan('a'), baseRev: 0, format: 15 });
      expect(useCase.readPlan(scope, 1, null)).toMatchObject({ kind: 'plan', plan: { rev: 1, format: 15 } });
      expect(useCase.readPlan(scope, 1, '1')).toEqual({ kind: 'unchanged', rev: 1 });
      expect(useCase.readPlan(scope, 1, '0')).toMatchObject({ kind: 'plan' });
      expect(useCase.readPlan(scope, 1, 'junk')).toMatchObject({ kind: 'plan' });
    });

    it('answers a plan, not a poll, when since is given but there is no plan', () => {
      expect(useCase.readPlan(scope, 1, '0')).toEqual({ kind: 'empty' });
    });

    it('answers 404 for a plan that is not there', () => {
      expect(() => useCase.readPlan(scope, 99, null)).toThrow(refused(404));
    });
  });

  describe('savePlan', () => {
    it('writes the first plan and then moves the revision only on a change', () => {
      expect(useCase.savePlan(scope, 1, { plan: plan('a'), baseRev: 0, format: 15 })).toMatchObject({
        ok: true,
        rev: 1,
        changed: true,
      });
      expect(useCase.savePlan(scope, 1, { plan: plan('a'), baseRev: 1, format: 15 })).toMatchObject({
        ok: true,
        rev: 1,
        changed: false,
      });
      expect(useCase.savePlan(scope, 1, { plan: plan('b'), baseRev: 1, format: 15 })).toMatchObject({
        ok: true,
        rev: 2,
        changed: true,
      });
    });

    it('hands back the server copy and writes nothing for a stale revision', () => {
      useCase.savePlan(scope, 1, { plan: plan('a'), baseRev: 0, format: 15 });
      const r = useCase.savePlan(scope, 1, { plan: plan('mine'), baseRev: 0, format: 15 });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.server).toMatchObject({ rev: 1, json: JSON.stringify(plan('a')) });
      expect(useCase.readPlan(scope, 1, null)).toMatchObject({ plan: { rev: 1 } });
    });

    it('keeps the replaced plan as a version on an overwrite', () => {
      useCase.savePlan(scope, 1, { plan: plan('a'), baseRev: 0, format: 15 });
      useCase.savePlan(scope, 1, { plan: plan('b'), baseRev: 1, format: 15, overwrite: true }, 
      );
      expect(useCase.versions(scope, 1).map((v) => v.label)).toEqual(['Before overwrite']);
    });

    it('refuses a plan over the size limit with 413 and writes nothing', () => {
      const big = { ...plan(), marker: 'x'.repeat(MAX_PLAN_BYTES) };
      expect(() => useCase.savePlan(scope, 1, { plan: big, baseRev: 0, format: 15 })).toThrow(
        refused(413, 'too_big'),
      );
      expect(useCase.readPlan(scope, 1, null)).toEqual({ kind: 'empty' });
    });

    it('refuses a body that is not a plan, and a plan that is gone', () => {
      expect(() => useCase.savePlan(scope, 1, { plan: {}, baseRev: 0, format: 1 })).toThrow(refused(400));
      expect(plans.callsTo('putPlan')).toHaveLength(0);
      expect(() => useCase.savePlan(scope, 99, { plan: plan(), baseRev: 0, format: 1 })).toThrow(refused(404));
    });
  });

  describe('versions', () => {
    beforeEach(() => {
      useCase.savePlan(scope, 1, { plan: plan('a'), baseRev: 0, format: 15 });
    });

    it('saves the working plan as a labelled version, newest first', () => {
      useCase.saveVersion(scope, 1, { label: 'first' });
      useCase.saveVersion(scope, 1, { label: 'second' });
      expect(useCase.versions(scope, 1).map((v) => [v.label, v.manual])).toEqual([
        ['second', true],
        ['first', true],
      ]);
    });

    it('keeps the plan it is given, not the working one, and leaves the working plan alone', () => {
      useCase.saveVersion(scope, 1, { label: 'other', plan: plan('lost'), format: 3 });
      expect(useCase.versions(scope, 1)).toHaveLength(1);
      expect(useCase.readPlan(scope, 1, null)).toMatchObject({ plan: { rev: 1 } });
    });

    it('refuses to save a version of a dashboard with no plan', () => {
      expect(() => useCase.saveVersion(scope, 2, {})).toThrow(refused(409, 'empty'));
    });

    it('restores a version as the working plan, keeping the replaced one', () => {
      const saved = useCase.saveVersion(scope, 1, { label: 'keep' });
      useCase.savePlan(scope, 1, { plan: plan('b'), baseRev: 1, format: 15 });
      const restored = useCase.restore(scope, 1, { id: saved.id });
      expect(restored).toMatchObject({ rev: 3, json: JSON.stringify(plan('a')) });
      expect(useCase.versions(scope, 1).map((v) => v.label)).toContain('Before restore');
    });

    it('refuses a restore without an id and a version that does not exist', () => {
      expect(() => useCase.restore(scope, 1, {})).toThrow(refused(400));
      expect(() => useCase.restore(scope, 1, { id: 999 })).toThrow(refused(404));
    });

    it('answers 404 for the versions of a plan that is gone', () => {
      expect(() => useCase.versions(scope, 99)).toThrow(refused(404));
    });
  });

  describe('thumbnails', () => {
    const webp = (extra = 0) =>
      Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(extra)]);

    it('keeps a WebP and reads it back with its revision', () => {
      expect(useCase.setThumb(scope, 1, webp())).toBe(1);
      expect(useCase.thumb(scope, 1)).toEqual({ data: webp(), rev: 1 });
    });

    it('answers 404 when the plan has no thumbnail yet', () => {
      expect(() => useCase.thumb(scope, 1)).toThrow(refused(404));
    });

    it('refuses what is not a WebP (400) or is over 64 KB (413)', () => {
      expect(() => useCase.setThumb(scope, 1, Buffer.from('PNG'))).toThrow(refused(400));
      expect(() => useCase.setThumb(scope, 1, webp(64 * 1024))).toThrow(refused(413));
    });
  });
});
