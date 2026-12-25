import { describe, expect, it } from 'vitest';
import { readBundle } from '@/features/backup/domain/backup-bundle.utils';
import { bundleEntries } from '@/features/backup/domain/backup-build.utils';
import { BUNDLE_FORMAT } from '@/features/backup/domain/backup.constants';
import { readZipEntry } from '@/features/backup/domain/zip-reader.utils';
import {
  bundleZip,
  bundlePlan,
  dash,
  emptySnapshot,
  entry,
  glb,
  memorySource,
  NOW,
  piece,
  plan,
  resource,
  zipBytes,
} from './backup-zip.harness';

const model = resource('m_a', 'model', 'Chair model', glb('a'), 'model/gltf-binary');
const twin = resource('m_b', 'model', 'Same file', glb('a'), 'model/gltf-binary');

describe('export then read', () => {
  it('round trips every document and file, and stores a shared file once', async () => {
    const zip = await bundleZip({
      dashboards: [dash(1, 'Home', { home: true, thumb: 'AAAA' })],
      plans: [
        bundlePlan(1, {
          plan: plan('x', ['my_p']),
          view: { state: { time: 'day' } },
          versions: [{ label: 'v1', format: 3, savedAt: 5, plan: plan('old') }],
        }),
      ],
      mobile: [],
      settings: { 'housey-sky': { a: 1 } },
      resources: [piece('my_p', 'm_a'), model, twin],
    });
    const src = memorySource(zip);
    const { bundle, files } = readBundle(src);
    expect(bundle.manifest).toMatchObject({ format: BUNDLE_FORMAT, appVersion: '9.9.9' });
    expect(bundle.manifest.counts).toMatchObject({
      plans: 1,
      savedVersions: 1,
      pieces: 1,
      models: 2,
      preferences: 1,
      files: 2,
    });
    expect(bundle.dashboards[0]).toMatchObject({ name: 'Home', home: true });
    expect(bundle.plans[0].versions[0].label).toBe('v1');
    expect(bundle.plans[0].view).toEqual({ state: { time: 'day' } });
    expect(bundle.settings).toEqual({ 'housey-sky': { a: 1 } });
    expect(bundle.resources.map((r) => r.id)).toEqual(['my_p', 'm_a', 'm_b']);
    expect(files.size).toBe(2); // m_a and m_b are one file
    expect(Buffer.from(readZipEntry(src, files.get(model.info.hash)!)).equals(glb('a'))).toBe(true);
    expect(bundle.notes).toEqual([]);
  });

  it('writes only the chosen parts', async () => {
    const snap = {
      ...emptySnapshot(),
      settings: { 'housey-sky': 1 },
      resources: [piece('my_p'), model],
    };
    const names = bundleEntries(snap, ['pieces'], { appVersion: '1', createdAt: NOW }).map(
      (e) => e.name,
    );
    expect(names).toEqual([
      'README.txt',
      'manifest.json',
      'resources/index.json',
      'resources.csv',
      `resources/${piece('my_p').info.hash}`,
    ]);
    const prefs = bundleEntries(snap, ['preferences'], { appVersion: '1', createdAt: NOW }).map(
      (e) => e.name,
    );
    expect(prefs).toEqual(['README.txt', 'manifest.json', 'settings.json']);
  });
});

describe('reading a bundle someone else made', () => {
  const manifest = (over = {}) =>
    JSON.stringify({
      app: 'doshy',
      format: 1,
      appVersion: '1',
      createdAt: 'x',
      include: ['preferences'],
      counts: {},
      ...over,
    });

  it('refuses a zip with no manifest, a newer format, or a missing document', async () => {
    await expect(
      zipBytes([entry('a.txt', 'x')]).then((z) => readBundle(memorySource(z))),
    ).rejects.toThrow(/manifest.json is missing/);
    await expect(
      zipBytes([entry('manifest.json', manifest({ format: 2 }))]).then((z) =>
        readBundle(memorySource(z)),
      ),
    ).rejects.toThrow(/newer version/);
    await expect(
      zipBytes([entry('manifest.json', manifest())]).then((z) => readBundle(memorySource(z))),
    ).rejects.toThrow(/settings.json is missing/);
  });

  it('never reads files that are not part of the format and says so, including connections and guest links', async () => {
    const z = await zipBytes([
      entry('manifest.json', manifest()),
      entry('settings.json', JSON.stringify({ settings: {} })),
      entry('ha_connections.json', JSON.stringify([{ token: 'secret' }])),
      entry('guest-links.json', '[]'),
      entry('run.sh', 'echo hi'),
    ]);
    const { bundle } = readBundle(memorySource(z));
    expect(bundle.notes).toEqual(
      expect.arrayContaining([
        expect.stringContaining('ha_connections.json'),
        expect.stringContaining('guest-links.json'),
        expect.stringContaining('run.sh'),
      ]),
    );
    expect(JSON.stringify(bundle)).not.toContain('secret');
  });

  it('drops a resource whose file is missing and notes a file the index does not list', async () => {
    const ok = piece('my_p');
    const lost = piece('my_q');
    const extra = 'e'.repeat(64);
    const z = await zipBytes([
      entry('manifest.json', manifest({ include: ['pieces'] })),
      entry('resources/index.json', JSON.stringify({ resources: [ok.info, lost.info] })),
      entry(`resources/${ok.info.hash}`, ok.read()),
      entry(`resources/${extra}`, 'stray'),
    ]);
    const { bundle } = readBundle(memorySource(z));
    expect(bundle.resources.map((r) => r.id)).toEqual(['my_p']);
    expect(bundle.notes.join('|')).toMatch(/my_q.*missing/);
    expect(bundle.notes.join('|')).toContain(extra);
  });

  it('trusts the size in the zip over the size in the index', async () => {
    const ok = piece('my_p');
    const z = await zipBytes([
      entry('manifest.json', manifest({ include: ['pieces'] })),
      entry('resources/index.json', JSON.stringify({ resources: [{ ...ok.info, size: 999999 }] })),
      entry(`resources/${ok.info.hash}`, ok.read()),
    ]);
    expect(readBundle(memorySource(z)).bundle.resources[0].size).toBe(ok.read().length);
  });
});
