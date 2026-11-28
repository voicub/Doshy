import { beforeEach, describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { MobileDashboardsUseCase } from '@/features/mobile/data/mobile-dashboards.usecase';
import { makeMobileDashboard } from '@test/features/mobile/domain/mobile-dashboard.fixture';
import { FakeMobileDashboardsRepository } from '@test/features/mobile/domain/mobile-dashboards.repository.fake';

const scope = SHARED_SCOPE;
const refused = (status: number) => expect.objectContaining({ status });

describe('MobileDashboardsUseCase', () => {
  let repo: FakeMobileDashboardsRepository;
  let dashboards: MobileDashboardsUseCase;

  beforeEach(() => {
    repo = new FakeMobileDashboardsRepository([makeMobileDashboard({ id: 1, name: 'Home' })]);
    dashboards = new MobileDashboardsUseCase(repo);
  });

  describe('create', () => {
    it('makes a dashboard from the parsed body', () => {
      const made = dashboards.create(scope, { name: ' Phone ', template: 'overview' });
      expect(made.name).toBe('Phone');
      expect(dashboards.list(scope).map((d) => d.name)).toEqual(['Home', 'Phone']);
    });

    it('refuses a bad body before the repository is asked', () => {
      expect(() => dashboards.create(scope, { template: 'nope' })).toThrow(refused(400));
      expect(repo.callsTo('create')).toHaveLength(0);
    });
  });

  describe('save', () => {
    it('writes the cleaned patch on the revision the caller saw', () => {
      const r = dashboards.save(scope, 1, { baseRev: 1, name: 'Phone', columns: 3, accent: 'pink' });
      expect(r).toMatchObject({ ok: true, changed: true, dashboard: { name: 'Phone', columns: 3, accent: 'pink', rev: 2 } });
    });

    it('answers with the server copy and writes nothing for a stale revision', () => {
      dashboards.save(scope, 1, { baseRev: 1, name: 'First' });
      const r = dashboards.save(scope, 1, { baseRev: 1, name: 'Second' });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.server).toMatchObject({ rev: 2, name: 'First' });
      expect(dashboards.get(scope, 1).name).toBe('First');
    });

    it('refuses a body without a revision', () => {
      expect(() => dashboards.save(scope, 1, { name: 'x' })).toThrow(refused(400));
      expect(repo.callsTo('put')).toHaveLength(0);
    });

    it('answers 404 for a dashboard that is gone', () => {
      expect(() => dashboards.save(scope, 99, { baseRev: 1, name: 'x' })).toThrow(refused(404));
    });
  });

  describe('remove and undelete', () => {
    it('deletes only when the delete is confirmed, and returns the id to undo with', () => {
      expect(() => dashboards.remove(scope, 1, {})).toThrow(refused(400));
      expect(dashboards.list(scope)).toHaveLength(1);

      expect(dashboards.remove(scope, 1, { confirm: true })).toBe(1);
      expect(dashboards.list(scope)).toHaveLength(0);
      expect(dashboards.undelete(scope, 1).name).toBe('Home');
    });
  });

  describe('reorder', () => {
    it('puts the listed ids first', () => {
      dashboards.create(scope, { name: 'B' });
      dashboards.create(scope, { name: 'C' });
      dashboards.reorder(scope, { ids: [3, 2] });
      expect(dashboards.list(scope).map((d) => d.name)).toEqual(['C', 'B', 'Home']);
    });

    it.each([[null], [{}], [{ ids: 'x' }], [{ ids: [1, -2] }]])('refuses %j', (body) => {
      expect(() => dashboards.reorder(scope, body)).toThrow(refused(400));
    });
  });

  it('finds a dashboard or null, and duplicates one', () => {
    expect(dashboards.find(scope, 1)?.name).toBe('Home');
    expect(dashboards.find(scope, 9)).toBeNull();
    expect(dashboards.duplicate(scope, 1).name).toBe('Home copy');
  });

  it('gives the site index its version', () => {
    expect(dashboards.siteIndex(scope, '2.0')).toMatchObject({ app: 'doshy', version: '2.0', mobile: [{ id: 1, name: 'Home' }] });
  });
});
