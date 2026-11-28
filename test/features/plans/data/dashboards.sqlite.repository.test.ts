import { afterEach, describe, expect, it } from 'vitest';
import { parseCreateBody } from '@/features/plans/domain/dashboard-input.utils';
import { MAX_DASHBOARDS, UNDO_WINDOW_MS } from '@/features/plans/domain/plans.constants';
import { openPlansRepositories } from './plans.sqlite.repository.harness';

const refused = (status: number, code?: string) =>
  expect.objectContaining({ status, ...(code ? { code } : {}) });
const webp = (extra = 0) =>
  Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(extra)]);

describe('DashboardsSqliteRepository', () => {
  const opened: { cleanup: () => void }[] = [];
  const open = () => {
    const t = openPlansRepositories();
    opened.push(t);
    const make = (name: string, now = 1000) =>
      t.dashboards.create(t.scope, parseCreateBody({ name }), now);
    return { ...t, make };
  };
  afterEach(() => opened.splice(0).forEach((t) => t.cleanup()));

  it('starts with the plan Home as the home plan', () => {
    const { dashboards, scope } = open();
    const list = dashboards.list(scope);
    expect(list.defaultId).toBe(1);
    expect(list.dashboards.map((d) => [d.id, d.name, d.rev])).toEqual([[1, 'Home', 0]]);
    expect(dashboards.defaultId(scope)).toBe(1);
  });

  it('creates plans at the end of the list and reads them back', () => {
    const { dashboards, scope, make } = open();
    const garden = make('Garden');
    expect(dashboards.get(scope, garden.id)).toEqual(garden);
    expect(dashboards.list(scope).dashboards.map((d) => d.name)).toEqual(['Home', 'Garden']);
  });

  it('copies a plan with its working plan under a free name', () => {
    const { dashboards, plans, scope } = open();
    plans.putPlan(scope, 1, { json: '{"walls":[],"openings":[],"rooms":[],"items":[]}', baseRev: 0, format: 15 }, 1000);
    const copy = dashboards.create(scope, parseCreateBody({ fromId: 1 }), 2000);
    expect(copy).toMatchObject({ name: 'Home copy', rev: 1, format: 15 });
  });

  it('refuses a taken name (any case), a missing plan and the 25th plan', () => {
    const { dashboards, scope, make } = open();
    expect(() => make('home')).toThrow(refused(409, 'name_taken'));
    expect(() => dashboards.require(scope, 99)).toThrow(refused(404));
    expect(() => dashboards.get(scope, 99)).toThrow(refused(404));
    for (let i = 1; i < MAX_DASHBOARDS; i++) make(`Plan ${i}`);
    expect(() => make('One too many')).toThrow(refused(409, 'too_many'));
  });

  it('patches the identity and keeps the rest', () => {
    const { dashboards, scope, make } = open();
    const a = make('A');
    const patched = dashboards.patch(scope, a.id, { name: 'B', color: '#112233' }, 5000);
    expect(patched).toMatchObject({ name: 'B', color: '#112233', icon: a.icon, updatedAt: 5000 });
    expect(() => dashboards.patch(scope, a.id, { name: 'Home' })).toThrow(refused(409, 'name_taken'));
  });

  it('deletes softly, refusing the home plan, and undoes within a week', () => {
    const { dashboards, scope, make } = open();
    const b = make('B');
    expect(() => dashboards.softDelete(scope, 1)).toThrow(refused(409, 'is_default'));
    dashboards.softDelete(scope, b.id, 10_000);
    expect(dashboards.list(scope).dashboards.map((d) => d.id)).toEqual([1]);
    expect(() => dashboards.undelete(scope, b.id, 10_000 + UNDO_WINDOW_MS + 1)).toThrow(refused(410, 'gone'));
    expect(dashboards.undelete(scope, b.id, 10_000 + UNDO_WINDOW_MS).name).toBe('B');
  });

  it('purges only plans deleted more than a week ago', () => {
    const { dashboards, scope, make } = open();
    const old = make('Old');
    const recent = make('Recent');
    dashboards.softDelete(scope, old.id, 1000);
    dashboards.softDelete(scope, recent.id, 1000 + UNDO_WINDOW_MS);
    expect(dashboards.purgeExpired(scope, 2000 + UNDO_WINDOW_MS)).toBe(1);
    expect(() => dashboards.undelete(scope, old.id)).toThrow(refused(404));
    expect(dashboards.undelete(scope, recent.id, 2000 + UNDO_WINDOW_MS).name).toBe('Recent');
  });

  it('changes the home plan to a plan that exists', () => {
    const { dashboards, scope, make } = open();
    const b = make('B');
    dashboards.setDefault(scope, b.id);
    expect(dashboards.list(scope).defaultId).toBe(b.id);
    expect(() => dashboards.setDefault(scope, 99)).toThrow(refused(404));
  });

  it('puts the listed plans first and ignores ids that are not plans', () => {
    const { dashboards, scope, make } = open();
    const b = make('B');
    const c = make('C');
    dashboards.setOrder(scope, [c.id, 99, b.id]);
    expect(dashboards.list(scope).dashboards.map((d) => d.id)).toEqual([c.id, b.id, 1]);
  });

  it('keeps a thumbnail and bumps its revision each time', () => {
    const { dashboards, scope } = open();
    expect(dashboards.getThumb(scope, 1)).toBeNull();
    expect(dashboards.setThumb(scope, 1, webp(4))).toBe(1);
    expect(dashboards.setThumb(scope, 1, webp(8))).toBe(2);
    const thumb = dashboards.getThumb(scope, 1);
    expect(thumb?.rev).toBe(2);
    expect(thumb?.data.equals(webp(8))).toBe(true);
    expect(() => dashboards.setThumb(scope, 1, Buffer.from('nope'))).toThrow(refused(400));
    expect(() => dashboards.setThumb(scope, 1, webp(64 * 1024))).toThrow(refused(413));
  });
});
