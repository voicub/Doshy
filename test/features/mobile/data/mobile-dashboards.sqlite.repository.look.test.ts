import { afterEach, describe, expect, it } from 'vitest';
import {
  parseMobileCreate,
  parseMobilePatch,
} from '@/features/mobile/domain/mobile-dashboard-input.utils';
import { resolveLook } from '@/features/mobile/domain/mobile-look-resolve.utils';
import { openMobileRepository } from './mobile-dashboards.sqlite.repository.harness';

describe('MobileDashboardsSqliteRepository: look', () => {
  const opened: { cleanup: () => void }[] = [];
  const open = () => {
    const t = openMobileRepository();
    opened.push(t);
    const make = (body: unknown = {}) => t.repo.create(t.scope, parseMobileCreate(body), 1000);
    const save = (id: number, baseRev: number, body: object) => {
      const p = parseMobilePatch({ baseRev, ...body });
      return t.repo.put(t.scope, id, p.baseRev, p.patch, 2000);
    };
    return { ...t, make, save };
  };
  afterEach(() => opened.splice(0).forEach((t) => t.cleanup()));

  it('a new dashboard starts with its template look and a blank one with Aurora', () => {
    const { make } = open();
    expect(make({ template: 'command-center' }).look).toEqual({ preset: 'cyber-neon' });
    expect(make({}).look).toEqual({ preset: 'aurora' });
  });

  it('saves a cleaned look, keeps it through duplicate, and null removes it', () => {
    const { repo, scope, make, save } = open();
    const d = make();
    const r = save(d.id, d.rev, { look: { preset: 'synthwave', fx: { glow: 900 }, evil: 1 } });
    expect(r.ok && r.dashboard.look).toEqual({ preset: 'synthwave', fx: { glow: 100 } });
    const after = r.ok ? r.dashboard : d;
    expect(repo.duplicate(scope, d.id, 3000).look).toEqual(after.look);

    const gone = save(d.id, after.rev, { look: null });
    expect(gone.ok && 'look' in gone.dashboard).toBe(false);
    expect(gone.ok && gone.changed).toBe(true);
  });

  it('saving the same look again changes nothing', () => {
    const { make, save } = open();
    const d = make();
    const r = save(d.id, d.rev, { look: d.look });
    expect(r.ok && r.changed).toBe(false);
  });

  it('a dashboard saved before looks opens with no look and resolves to Aurora', () => {
    const { db, repo, scope, make } = open();
    const d = make();
    const row = db.prepare('SELECT config FROM mobile_dashboards WHERE id = ?').get(d.id) as { config: string };
    const old = JSON.parse(row.config) as Record<string, unknown>;
    delete old.look;
    db.prepare('UPDATE mobile_dashboards SET config = ? WHERE id = ?').run(JSON.stringify(old), d.id);
    const loaded = repo.get(scope, d.id);
    expect(loaded.look).toBeUndefined();
    expect(resolveLook(loaded.look).preset).toBe('aurora');
  });
});
