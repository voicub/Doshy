import { describe, expect, it } from 'vitest';
import {
  parseDashboards,
  parseManifest,
  parseMobile,
  parsePlans,
  parseResourcesIndex,
  parseSettings,
} from '@/features/backup/domain/backup-docs.utils';
import { plan } from './backup-zip.harness';

const hash = 'a'.repeat(64);
const j = JSON.stringify;

describe('manifest', () => {
  const ok = {
    app: 'doshy',
    format: 1,
    appVersion: '0.9.0',
    createdAt: '2026-01-01T00:00:00.000Z',
    include: ['plans', 'nope'],
    counts: { plans: 2, bad: 'x' },
  };

  it('reads a known format and keeps only known parts and numeric counts', () => {
    const m = parseManifest('manifest.json', j(ok));
    expect(m.include).toEqual(['plans']);
    expect(m.counts).toEqual({ plans: 2 });
  });

  it('refuses a newer format with its own code, and files that are not Doshy bundles', () => {
    expect(() => parseManifest('m', j({ ...ok, format: 2 }))).toThrow(/newer version/);
    expect(() => parseManifest('m', j({ ...ok, app: 'other' }))).toThrow(/not a Doshy bundle/);
    expect(() => parseManifest('m', j({ ...ok, format: 'x' }))).toThrow(/format version/);
    expect(() => parseManifest('m', 'not json')).toThrow(/not JSON/);
    expect(() => parseManifest('m', '[]')).toThrow(/not an object/);
  });
});

describe('plans documents', () => {
  it('cleans a plan identity and refuses a missing id or name and duplicates', () => {
    const [d] = parseDashboards(
      'd',
      j({
        dashboards: [
          {
            id: 3,
            name: '  <b>Home</b> ',
            icon: 'Bad Icon',
            color: '#ABCDEF',
            home: true,
            thumb: 'xx',
          },
        ],
      }),
    );
    expect(d).toMatchObject({ id: 3, name: 'b Home /b', icon: '', color: '#abcdef', home: true });
    expect(() => parseDashboards('d', j({ dashboards: [{ name: 'x' }] }))).toThrow(/no id/);
    expect(() => parseDashboards('d', j({ dashboards: [{ id: 1, name: '' }] }))).toThrow(/no name/);
    expect(() =>
      parseDashboards(
        'd',
        j({
          dashboards: [
            { id: 1, name: 'a' },
            { id: 1, name: 'b' },
          ],
        }),
      ),
    ).toThrow(/twice/);
    expect(() => parseDashboards('d', j({}))).toThrow(/must be a list/);
  });

  it('accepts a plan with the four lists and refuses anything else', () => {
    const [p] = parsePlans(
      'p',
      j({
        plans: [
          {
            dashboardId: 1,
            format: 3,
            rev: 9,
            plan: plan('x'),
            versions: [{ label: 'v', format: 3, savedAt: 5, plan: plan('y') }],
          },
        ],
      }),
    );
    expect(p.versions[0].label).toBe('v');
    expect(() => parsePlans('p', j({ plans: [{ dashboardId: 1, plan: { walls: [] } }] }))).toThrow(
      /not a plan/,
    );
    expect(() =>
      parsePlans(
        'p',
        j({ plans: [{ dashboardId: 1, plan: plan('x'), versions: [{ label: 'v', plan: 5 }] }] }),
      ),
    ).toThrow(/not a plan/);
  });

  it('refuses a plan over 5 MB', () => {
    const huge = { ...plan('x'), pad: 'z'.repeat(5 * 1024 * 1024) };
    expect(() => parsePlans('p', j({ plans: [{ dashboardId: 1, plan: huge }] }))).toThrow(/5 MB/);
  });
});

describe('other documents', () => {
  it('cleans a mobile dashboard through the mobile rules', () => {
    const [m] = parseMobile(
      'm',
      j({
        mobileDashboards: [
          { id: 2, name: 'Rooms', icon: 'nope!', columns: 9, planId: 1, config: { tabs: [] } },
        ],
      }),
    );
    expect(m).toMatchObject({ id: 2, name: 'Rooms', icon: 'house', columns: 2, planId: 1 });
    expect(m.config.tabs.length).toBe(1);
  });

  it('keeps setting keys of a valid name only', () => {
    expect(
      parseSettings('s', j({ settings: { 'housey-sky': 1, 'Bad Key': 2, ok_key: 3 } })),
    ).toEqual({ 'housey-sky': 1, ok_key: 3 });
    expect(() => parseSettings('s', j({ settings: [] }))).toThrow(/object/);
  });

  it('validates the resource index: ids, kind, hash and duplicates', () => {
    const row = {
      id: 'my_chair',
      kind: 'piece',
      name: 'Chair',
      mime: 'Application/JSON; x=1',
      hash,
      size: 9,
      meta: { a: 1 },
      createdAt: 5,
    };
    expect(parseResourcesIndex('i', j({ resources: [row] }))[0]).toMatchObject({
      id: 'my_chair',
      mime: 'application/json',
      size: 9,
    });
    expect(() => parseResourcesIndex('i', j({ resources: [{ ...row, id: '../x' }] }))).toThrow(
      /bad id/,
    );
    expect(() => parseResourcesIndex('i', j({ resources: [{ ...row, hash: 'zz' }] }))).toThrow(
      /bad hash/,
    );
    expect(() => parseResourcesIndex('i', j({ resources: [{ ...row, kind: 'A B' }] }))).toThrow(
      /bad kind/,
    );
    expect(() => parseResourcesIndex('i', j({ resources: [row, row] }))).toThrow(/twice/);
  });
});
