import { describe, expect, it } from 'vitest';
import { GET as estimate } from '@/app/api/backup/estimate/route';
import { GET as getMobile } from '@/app/api/db/mobile/[id]/route';
import { GET as listMobile } from '@/app/api/db/mobile/route';
import { POST as importBundle } from '@/app/api/backup/import/route';
import { getDb } from '@/core/services/db/connection.utils';
import { readBundle } from '@/features/backup/domain/backup-bundle.utils';
import { CROSS_SITE, routeRequest, TEST_SCOPE } from '@test/app/api/route.harness';
import { memorySource, zipBytes, entry } from '@test/features/backup/domain/backup-zip.harness';
import {
  applyStage,
  exportZip,
  nextMinute,
  readLibrary,
  seedLibrary,
  uploadZip,
  useTwoDatabases,
} from './backup.harness';

describe('/api/backup/estimate and /api/backup/export', () => {
  useTwoDatabases();

  it('estimates each part from sizes, no-store', async () => {
    await seedLibrary();
    const res = await estimate(routeRequest('/api/backup/estimate'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const { estimate: e } = (await res.json()) as {
      estimate: { parts: Record<string, { count: number; bytes: number }>; limit: number };
    };
    expect(e.parts.plans.count).toBe(2);
    expect(e.parts.pieces.count).toBe(1);
    expect(e.parts.models).toMatchObject({ count: 1 });
    expect(e.parts.mobile.count).toBe(1);
    expect(e.parts.preferences.count).toBe(1); // housey-sky only: the anomaly and curtain rows are not preferences
    expect(e.limit).toBe(1536 * 1024 * 1024);
  });

  it('downloads a zip with its exact length, a dated name, and the documents of the chosen parts', async () => {
    await seedLibrary();
    const res = await exportZip();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="doshy-backup-\d{8}-\d{4}\.zip"$/,
    );
    const zip = Buffer.from(await res.arrayBuffer());
    expect(Number(res.headers.get('content-length'))).toBe(zip.length);
    const { bundle } = readBundle(memorySource(zip));
    expect(bundle.dashboards.map((d) => d.name).sort()).toEqual(['Home', 'Office']);
    expect(
      bundle.plans
        .find((p) => p.dashboardId === bundle.dashboards.find((d) => d.name === 'Office')!.id)
        ?.versions.map((v) => v.label),
    ).toEqual(['Before desk']);
    expect(bundle.resources.map((r) => r.id).sort()).toEqual(['m_chair', 'my_chair']);
    expect(bundle.mobile.map((m) => m.name)).toEqual(['Rooms']);
  });

  it('never exports connections, guest links, secrets or runtime settings, even when the database holds them', async () => {
    await seedLibrary();
    const db = getDb();
    db.exec(
      "INSERT INTO ha_connections (id, name, base_url, token_enc, token_hint, created_at) VALUES ('h1', 'Cabin', 'http://secret-host.local', 'SECRETCIPHERTEXT', 'abcd', 1)",
    );
    const zip = Buffer.from(await (await exportZip()).arrayBuffer());
    const text = zip.toString('latin1');
    for (const leak of [
      'SECRETCIPHERTEXT',
      'secret-host.local',
      'Cabin',
      'token_enc',
      'curtain-automation',
      'housey-anomaly',
    ])
      expect(text).not.toContain(leak);
    const { bundle } = readBundle(memorySource(zip));
    expect(Object.keys(bundle.settings)).toEqual(['housey-sky']);
  });

  it('leaves out what was not chosen', async () => {
    await seedLibrary();
    const zip = Buffer.from(await (await exportZip('pieces')).arrayBuffer());
    const { bundle } = readBundle(memorySource(zip));
    expect(bundle.dashboards).toEqual([]);
    expect(bundle.resources.map((r) => r.id)).toEqual(['my_chair']);
  });

  it('refuses another site (403), an empty or unknown include (400) and a bad scope header (400), and serves a scope', async () => {
    expect((await exportZip(undefined, CROSS_SITE)).status).toBe(403);
    expect((await exportZip('')).status).toBe(400);
    expect((await exportZip('plans,keys')).status).toBe(400);
    expect(
      (
        await estimate(
          routeRequest('/api/backup/estimate', { headers: { 'x-housey-test': 'BAD!' } }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await estimate(routeRequest('/api/backup/estimate', { headers: CROSS_SITE }))).status,
    ).toBe(403);
    const scoped = await exportZip('preferences', TEST_SCOPE);
    expect(scoped.status).toBe(200);
  });

  it('answers 429 after three heavy requests in a minute', async () => {
    for (let i = 0; i < 3; i++) expect((await exportZip('preferences')).status).toBe(200);
    expect((await exportZip('preferences')).status).toBe(429);
  });
});

describe('/api/backup/import', () => {
  const useDb = useTwoDatabases();

  it('refuses another site (403), another content type (415), a body that is not a zip (400) and an empty one (400)', async () => {
    const zip = new Uint8Array([1, 2, 3]);
    expect((await uploadZip(zip, CROSS_SITE)).status).toBe(403);
    const text = await importBundle(
      routeRequest('/api/backup/import?step=preview', {
        method: 'POST',
        body: 'x',
        headers: { 'content-type': 'text/plain' },
      }),
    );
    expect(text.status).toBe(415);
    expect((await uploadZip(zip)).status).toBe(400);
    expect((await uploadZip(new Uint8Array(0))).status).toBe(400);
  });

  it('refuses an unknown step, a small body that is too big (413), a wrong content type (415) and an unknown stage (404)', async () => {
    expect(
      (await importBundle(routeRequest('/api/backup/import?step=wipe', { json: {} }))).status,
    ).toBe(400);
    const stageId = 'a'.repeat(32);
    expect(
      (
        await importBundle(
          routeRequest('/api/backup/import?step=apply', {
            json: { stageId, mode: 'add', pad: 'x'.repeat(2000) },
          }),
        )
      ).status,
    ).toBe(413);
    expect(
      (
        await importBundle(
          routeRequest('/api/backup/import?step=apply', {
            method: 'POST',
            body: '{}',
            headers: { 'content-type': 'text/plain' },
          }),
        )
      ).status,
    ).toBe(415);
    nextMinute();
    expect((await applyStage(stageId, 'add')).status).toBe(404);
    expect(
      (
        await importBundle(
          routeRequest('/api/backup/import?step=apply', { json: { stageId: '../x', mode: 'add' } }),
        )
      ).status,
    ).toBe(400);
  });

  it('refuses a cross-site apply and a bundle that is not a Doshy bundle', async () => {
    const other = await zipBytes([entry('hello.txt', 'hi')]);
    const res = await uploadZip(other);
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe('bad_bundle');
    const applyCross = await importBundle(
      routeRequest('/api/backup/import?step=apply', {
        json: { stageId: 'a'.repeat(32), mode: 'add' },
        headers: CROSS_SITE,
      }),
    );
    expect(applyCross.status).toBe(403);
  });

  it('round trip: everything exported from one database arrives in an empty one, ids and bytes preserved', async () => {
    const { id } = await seedLibrary();
    const before = await readLibrary();
    const zip = Buffer.from(await (await exportZip()).arrayBuffer());

    useDb('b');
    const empty = await readLibrary();
    expect(empty.resources).toEqual([]);
    const preview = (await (await uploadZip(zip)).json()) as { preview: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const p = preview.preview;
    expect(
      p.plans
        .map((x: { name: string; exists: boolean; addedAs: string }) => [
          x.name,
          x.exists,
          x.addedAs,
        ])
        .sort(),
    ).toEqual([
      ['Home', true, 'Home 2'],
      ['Office', false, 'Office'],
    ]);
    expect(p.plans.find((x: { name: string }) => x.name === 'Office').missingPieces).toEqual([
      'my_gone',
    ]);
    expect(p.resources.models).toMatchObject({ total: 1, added: 1 });
    expect(p.resources.pieces).toMatchObject({ total: 1, added: 1 });
    expect(p.missingModels).toEqual([]);
    expect(p.preferences.fresh).toEqual(['housey-sky']);
    expect(p.blockers).toEqual([]);

    const done = await applyStage(p.stageId, 'add');
    expect(done.status).toBe(200);
    const result = ((await done.json()) as { result: Record<string, any> }).result; // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(result.plans.added.sort()).toEqual(['Home 2', 'Office']);
    expect(result.resources).toMatchObject({ added: 2, replaced: 0 });

    const after = await readLibrary();
    expect(after.resources).toEqual(before.resources); // same ids, kinds, hashes (so the same bytes), names
    expect(after.plans.Office).toEqual(before.plans.Office);
    expect(after.plans['Home 2']).toEqual(before.plans.Home);
    expect(after.dashboards.find((d) => d.name === 'Office')).toEqual({
      name: 'Office',
      icon: 'desk',
      color: '#112233',
    });
    expect(after.mobile.map((m) => m.name)).toEqual(before.mobile.map((m) => m.name));
    const rooms = (
      (await (await listMobile(routeRequest('/api/db/mobile'))).json()) as {
        dashboards: { id: number; name: string }[];
      }
    ).dashboards[0];
    const linked = (
      (await (
        await getMobile(routeRequest(`/api/db/mobile/${rooms.id}`), {
          params: Promise.resolve({ id: String(rooms.id) }),
        })
      ).json()) as { dashboard: { planId: number } }
    ).dashboard.planId;
    expect((await readLibrary()).dashboards.length).toBe(3);
    expect(linked).toBeGreaterThan(1); // the mobile dashboard follows its plan (Office) to the plan's new id
    expect(after.settings['housey-sky']).toEqual(before.settings['housey-sky']);
    expect(after.settings['housey-anomaly']).toBeUndefined();
    expect(after.settings['curtain-automation']).toBeUndefined();
    const newId = Object.keys(after.settings).find(
      (k) => k.startsWith('housey-plan.') && k !== 'housey-plan.1',
    );
    expect(after.settings[newId!]).toEqual(before.settings[`housey-plan.${id}`]); // the plan's view followed the plan to its new id
    expect(after.homeName).toBe(empty.homeName); // "Add" never moves the home plan
    nextMinute();
    expect((await applyStage(p.stageId, 'add')).status).toBe(404); // an applied bundle is gone
  });
});
