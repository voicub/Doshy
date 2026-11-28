import { afterEach, describe, expect, it } from 'vitest';
import { MAX_MOBILE, allCards } from '@/features/mobile/domain/mobile-dashboard.model';
import {
  parseMobileCreate,
  parseMobilePatch,
  type MobilePatch,
} from '@/features/mobile/domain/mobile-dashboard-input.utils';
import { MOBILE_UNDO_WINDOW_MS } from '@/features/mobile/domain/mobile-dashboards.constants';
import { purgeMobile } from '@/features/mobile/data/mobile-dashboards.sqlite.repository';
import { createDashboard, softDeleteDashboard } from '@/features/plans/data/dashboards.datasource';
import { parseCreateBody } from '@/features/plans/domain/dashboard-input.utils';
import { putPlan } from '@/features/plans/data/plans.datasource';
import { openMobileRepository } from './mobile-dashboards.sqlite.repository.harness';

const refused = (status: number, code?: string) =>
  expect.objectContaining({ status, ...(code ? { code } : {}) });

describe('MobileDashboardsSqliteRepository', () => {
  const opened: { cleanup: () => void }[] = [];
  const open = () => {
    const t = openMobileRepository();
    opened.push(t);
    const make = (body: unknown = {}, now = 1000) =>
      t.repo.create(t.scope, parseMobileCreate(body), now);
    const save = (id: number, baseRev: number, body: object, now = 2000) => {
      const parsed = parseMobilePatch({ baseRev, ...body });
      return t.repo.put(t.scope, id, parsed.baseRev, parsed.patch, now);
    };
    return { ...t, make, save };
  };
  afterEach(() => opened.splice(0).forEach((t) => t.cleanup()));

  it('starts a new dashboard at revision 1 from a template with a unique name', () => {
    const { repo, scope, make } = open();
    const a = make({ template: 'overview' });
    const b = make({ template: 'overview' });

    expect([a.name, b.name, a.rev, a.columns, a.icon, a.planId]).toEqual([
      'Overview',
      'Overview 2',
      1,
      2,
      'house',
      null,
    ]);
    expect(a.tabs).toHaveLength(1);
    expect(a.tabs[0].name).toBe('Overview');
    expect(allCards(a).length).toBeGreaterThan(3);
    expect(repo.list(scope).map((d) => [d.id, d.cards])).toEqual([
      [a.id, allCards(a).length],
      [b.id, allCards(b).length],
    ]);
  });

  it('refuses a plan that does not exist and a home that is not set up', () => {
    const { make } = open();
    expect(() => make({ planId: 99 })).toThrow(expect.objectContaining({ status: 404 }));
    expect(() => make({ haConnection: 'abcdef123456' })).toThrow(refused(400));
  });

  it("fills the Rooms card from a linked plan's rooms and unlinks a deleted plan", () => {
    const { db, repo, scope, make } = open();
    const plan = createDashboard(db, parseCreateBody({ name: 'Flat' }), 1000);
    putPlan(
      db,
      plan.id,
      {
        json: JSON.stringify({
          walls: [],
          openings: [],
          rooms: [{ id: 'k', name: 'Kitchen' }, { nope: 1 }],
          items: [],
        }),
        baseRev: 0,
        format: 1,
      },
      1000,
    );

    const d = make({ template: 'rooms', planId: plan.id });
    expect(allCards(d)[0].roomIds).toEqual(['k']);
    expect(d.planId).toBe(plan.id);

    softDeleteDashboard(db, plan.id, 2000);
    expect(repo.get(scope, d.id).planId).toBeNull();
  });

  it('saves on the latest revision, cleans what it stores and refuses a stale one without writing', () => {
    const { repo, scope, make, save } = open();
    const d = make({ template: 'blank' });
    const tabs = [
      {
        id: 'main',
        name: 'Main',
        icon: 'house',
        cards: [{ kind: 'lights', entities: ['light.a'] }, { kind: 'bogus' }],
      },
      { id: 'e', name: 'Energy', icon: 'lightning', cards: [{ kind: 'energyflow' }] },
    ];

    const r = save(d.id, 1, {
      name: '  Phone <i>  ',
      columns: 3,
      tabs,
      layout: 'split',
      motion: 'calm',
      style: { padding: 20, glass: true, glow: 2 },
      accent: 'pink',
      density: 'compact',
      view: 'both',
    });

    expect(r).toMatchObject({ ok: true, changed: true });
    if (!r.ok) return;
    expect(r.dashboard.rev).toBe(2);
    expect([r.dashboard.name, r.dashboard.columns, r.dashboard.accent, r.dashboard.density, r.dashboard.view]).toEqual(['Phone i', 3, 'pink', 'compact', 'both']);
    expect(r.dashboard.tabs.map((t) => t.cards.map((c) => c.kind))).toEqual([['lights'], ['energyflow']]);
    expect([r.dashboard.layout, r.dashboard.motion, r.dashboard.style.padding, r.dashboard.style.glow, r.dashboard.style.gap]).toEqual(['split', 'calm', 20, 2, 10]);
    expect(repo.get(scope, d.id).tabs).toEqual(r.dashboard.tabs);

    const stale = save(d.id, 1, { name: 'Mine' });
    expect(stale.ok).toBe(false);
    if (!stale.ok) expect(stale.server).toMatchObject({ rev: 2, name: 'Phone i' });
    expect(repo.get(scope, d.id).name).toBe('Phone i');
  });

  it('keeps the revision and the stamp when a save changes nothing', () => {
    const { make, save } = open();
    const d = make({ name: 'Phone' });
    save(d.id, 1, { columns: 3 }, 2000);

    const same = save(d.id, 2, { name: 'Phone', columns: 3 }, 9999);
    expect(same).toMatchObject({ ok: true, changed: false });
    if (same.ok) expect([same.dashboard.rev, same.dashboard.updatedAt]).toEqual([2, 2000]);
  });

  it('refuses a save for a dashboard that is gone', () => {
    const { repo, scope, make, save } = open();
    const d = make();
    repo.softDelete(scope, d.id, 5000);
    expect(() => save(d.id, 1, { name: 'x' })).toThrow(refused(404));
  });

  it('keeps a deleted dashboard for a week, brings it back at the end of the list, and purges it for good', () => {
    const { repo, scope, make } = open();
    const a = make({ name: 'A' });
    const b = make({ name: 'B' });

    repo.softDelete(scope, a.id, 5000);
    expect(repo.list(scope).map((d) => d.name)).toEqual(['B']);
    expect(() => repo.get(scope, a.id)).toThrow(refused(404));
    expect(repo.find(scope, a.id)).toBeNull();

    expect(repo.undelete(scope, a.id, 6000).name).toBe('A');
    expect(repo.list(scope).map((d) => d.name)).toEqual(['B', 'A']);
    expect(repo.undelete(scope, a.id, 6000).name).toBe('A'); // already back is fine

    const late = 7000 + MOBILE_UNDO_WINDOW_MS + 1;
    repo.softDelete(scope, b.id, 7000);
    expect(() => repo.undelete(scope, b.id, late)).toThrow(refused(410, 'gone'));
    expect(repo.purgeExpired(scope, 7000 + MOBILE_UNDO_WINDOW_MS - 1)).toBe(0);
    expect(repo.purgeExpired(scope, late)).toBe(1);
    expect(() => repo.undelete(scope, b.id)).toThrow(refused(404));
  });

  it('purges on a connection handed to the daily task', () => {
    const { db, repo, scope, make } = open();
    const d = make();
    repo.softDelete(scope, d.id, 1000);
    expect(purgeMobile(db, 1000 + MOBILE_UNDO_WINDOW_MS)).toBe(0);
    expect(purgeMobile(db, 1001 + MOBILE_UNDO_WINDOW_MS)).toBe(1);
  });

  it('puts the listed dashboards first and ignores ids that are not dashboards', () => {
    const { repo, scope, make } = open();
    const [a, , c] = ['A', 'B', 'C'].map((name) => make({ name }));
    repo.setOrder(scope, [c.id, 999, a.id]);
    expect(repo.list(scope).map((d) => d.name)).toEqual(['C', 'A', 'B']);
  });

  it('duplicates with the same look under a unique name at the end of the list', () => {
    const { repo, scope, make, save } = open();
    const full = make({ template: 'overview', name: 'Full' });
    save(full.id, 1, { accent: 'cyan' });

    const copy = repo.duplicate(scope, full.id, 3000);
    expect([copy.name, copy.rev, copy.accent, allCards(copy).length, copy.layout, copy.style]).toEqual(['Full copy', 1, 'cyan', allCards(full).length, full.layout, full.style]);
    expect(repo.duplicate(scope, full.id).name).toBe('Full copy 2');
    expect(repo.list(scope).at(-1)?.name).toBe('Full copy 2');
  });

  it('refuses a new, duplicated or restored dashboard past the limit', () => {
    const { repo, scope, make } = open();
    const first = make({ name: 'First' });
    repo.softDelete(scope, first.id, 1000);
    while (repo.list(scope).length < MAX_MOBILE) make();

    expect(() => make()).toThrow(refused(409, 'too_many'));
    expect(() => repo.duplicate(scope, repo.list(scope)[0].id)).toThrow(refused(409, 'too_many'));
    expect(() => repo.undelete(scope, first.id, 2000)).toThrow(refused(409, 'too_many'));
  });

  it('opens a damaged config as one empty tab', () => {
    const { db, repo, scope, make } = open();
    const d = make({ template: 'overview' });
    db.prepare("UPDATE mobile_dashboards SET config = '{oops' WHERE id = ?").run(d.id);

    const got = repo.get(scope, d.id);
    expect([got.tabs.length, allCards(got).length]).toEqual([1, 0]);
  });

  it('reads a row saved before tabs as one tab named after it, and writes tabs on the next save', () => {
    const { db, repo, scope, make, save } = open();
    const d = make({ name: 'Rooms' });
    const legacy = JSON.stringify({
      cards: [
        { id: 'a1', kind: 'lights', size: 2, entities: ['light.a'] },
        { id: 'b2', kind: 'rooms', size: 2 },
      ],
      accent: 'cyan',
      density: 'compact',
      view: 'both',
    });
    db.prepare('UPDATE mobile_dashboards SET config = ? WHERE id = ?').run(legacy, d.id);

    const old = repo.get(scope, d.id);
    expect([old.tabs.length, old.tabs[0].name, old.tabs[0].cards.map((c) => c.id), old.accent, old.density, old.layout, old.motion]).toEqual([1, 'Rooms', ['a1', 'b2'], 'cyan', 'compact', 'tabs', 'full']);
    expect(repo.list(scope)[0].cards).toBe(2);

    expect(save(d.id, old.rev, { name: 'Rooms 2' }).ok).toBe(true);
    const stored: { cards?: unknown; tabs: { cards: { id: string }[] }[] } = JSON.parse(
      String(db.prepare('SELECT config FROM mobile_dashboards WHERE id = ?').get(d.id)?.config),
    );
    expect(stored.cards).toBeUndefined();
    expect(stored.tabs[0].cards.map((c) => c.id)).toEqual(['a1', 'b2']);
  });

  it('never lets a dashboard embed itself, but keeps an embed of another one', () => {
    const { make, save } = open();
    const a = make({ name: 'A' });
    const b = make({ name: 'B' });
    const embed = (dashboard: number): MobilePatch['tabs'] =>
      parseMobilePatch({
        baseRev: 1,
        tabs: [{ id: 'm', name: 'M', icon: 'house', cards: [{ id: 'e', kind: 'embed', size: 4, options: { dashboard } }] }],
      }).patch.tabs;

    const own = save(a.id, 1, { tabs: embed(a.id) });
    expect(own.ok && own.dashboard.tabs[0].cards[0].options).toBeUndefined();
    const other = save(a.id, 2, { tabs: embed(b.id) });
    expect(other.ok && other.dashboard.tabs[0].cards[0].options?.dashboard).toBe(b.id);
  });

  it('lists names and icons only in the site index', () => {
    const { repo, scope, make } = open();
    const d = make({ name: 'Phone', template: 'overview' });
    expect(repo.siteIndex(scope, '1.2.3')).toEqual({
      app: 'doshy',
      version: '1.2.3',
      mobile: [{ id: d.id, name: 'Phone', icon: 'house' }],
      plans: [{ id: 1, name: 'Home', icon: 'house' }],
      defaultPlanId: 1,
    });
  });
});
