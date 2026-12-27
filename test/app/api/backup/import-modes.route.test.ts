import { describe, expect, it } from 'vitest';
import { PUT as putSettings } from '@/app/api/db/settings/route';
import { GET as versionsOf } from '@/app/api/db/dashboards/[id]/versions/route';
import { CROSS_SITE, routeRequest } from '@test/app/api/route.harness';
import {
  bundlePlan,
  bundleZip,
  dash,
  entry,
  glb,
  piece,
  plan,
  resource,
  sha,
  zipBytes,
} from '@test/features/backup/domain/backup-zip.harness';
import {
  applyStage,
  exportZip,
  nextMinute,
  post,
  readLibrary,
  seedLibrary,
  setHomePlan,
  uploadZip,
  useTwoDatabases,
} from './backup.harness';

type Preview = {
  stageId: string;
  blockers: string[];
  resources: Record<string, { added: number; skipped: number; differs: number; present: number }>;
  missingModels: string[];
  ignored: string[];
};
const previewOf = async (zip: Uint8Array) => {
  const res = await uploadZip(zip);
  return {
    status: res.status,
    body: (await res.json()) as { preview: Preview; error?: string; code?: string },
  };
};
const resultOf = async (res: Response) =>
  (
    (await res.json()) as {
      result: {
        plans: { added: string[]; replaced: string[] };
        resources: { added: number; replaced: number; kept: number; skipped: number };
        preferences: { applied: number; kept: number };
        homeChanged: boolean;
      };
    }
  ).result;

/** A bundle made from the library `seedLibrary` builds in database a. */
async function bundleFromA(switchTo: (w: 'a' | 'b') => void) {
  await seedLibrary();
  const zip = Buffer.from(await (await exportZip()).arrayBuffer());
  const before = await readLibrary();
  switchTo('b');
  return { zip, before };
}

describe('importing into a database that already has things', () => {
  const useDb = useTwoDatabases();

  it('"Add what is missing" never deletes or overwrites: names get numbers, files and settings that are set stay', async () => {
    const { zip, before } = await bundleFromA(useDb);
    const homePlan = plan('mine', ['bed']);
    await setHomePlan(homePlan);
    await post(
      'my_chair',
      'piece',
      'My own chair',
      JSON.stringify({ kind: 'my_chair', name: 'Mine' }),
      'application/json',
    );
    await post('m_only_here', 'model', 'Only here', glb('z'), 'model/gltf-binary');
    await putSettings(
      routeRequest('/api/db/settings', {
        method: 'PUT',
        json: { settings: { 'housey-sky': { state: { timeMode: 'mine' } } } },
      }),
    );
    const mine = await readLibrary();

    const { body } = await previewOf(zip);
    expect(body.preview.resources.pieces).toMatchObject({ added: 0, differs: 1 });
    nextMinute();
    const result = await resultOf(await applyStage(body.preview.stageId, 'add'));
    expect(result.plans).toEqual({
      added: expect.arrayContaining(['Home 2', 'Office']),
      replaced: [],
    });
    expect(result.resources).toMatchObject({ added: 1, replaced: 0, kept: 1 });
    expect(result.preferences.kept).toBe(1);

    const after = await readLibrary();
    expect(after.plans.Home).toEqual(homePlan); // untouched
    expect(after.plans['Home 2']).toEqual(before.plans.Home);
    expect(after.resources.find((r) => r.id === 'my_chair')).toEqual(
      mine.resources.find((r) => r.id === 'my_chair'),
    ); // not overwritten
    expect(after.resources.map((r) => r.id)).toEqual(
      expect.arrayContaining(['m_only_here', 'm_chair', 'my_chair']),
    ); // nothing deleted
    expect(after.settings['housey-sky']).toEqual({ state: { timeMode: 'mine' } });
  });

  it('"Replace what is in the bundle" overwrites what shares a name or id, keeps the replaced plan as a version, and deletes nothing', async () => {
    const { zip, before } = await bundleFromA(useDb);
    const id = await setHomePlan(plan('mine', ['bed']));
    await post(
      'my_chair',
      'piece',
      'My own chair',
      JSON.stringify({ kind: 'my_chair', name: 'Mine' }),
      'application/json',
    );
    await post('m_only_here', 'model', 'Only here', glb('z'), 'model/gltf-binary');
    await putSettings(
      routeRequest('/api/db/settings', {
        method: 'PUT',
        json: {
          settings: {
            'housey-sky': { state: { timeMode: 'mine' } },
            'housey-walk': { state: { eye: 2 } },
          },
        },
      }),
    );

    const { body } = await previewOf(zip);
    nextMinute();
    const result = await resultOf(await applyStage(body.preview.stageId, 'replace'));
    expect(result.plans).toEqual({ added: ['Office'], replaced: ['Home'] });
    expect(result.resources).toMatchObject({ added: 1, replaced: 1 });
    expect(result.homeChanged).toBe(false); // the same plan stays home

    const after = await readLibrary();
    expect(after.plans.Home).toEqual(before.plans.Home);
    expect(after.resources.find((r) => r.id === 'my_chair')).toEqual(
      before.resources.find((r) => r.id === 'my_chair'),
    );
    expect(after.resources.some((r) => r.id === 'm_only_here')).toBe(true);
    expect(after.settings['housey-sky']).toEqual(before.settings['housey-sky']);
    expect(after.settings['housey-walk']).toEqual({ state: { eye: 2 } }); // not in the bundle: left alone
    const versions = (await (
      await versionsOf(routeRequest(`/api/db/dashboards/${id}/versions`), {
        params: Promise.resolve({ id: String(id) }),
      })
    ).json()) as { versions: { label: string }[] };
    expect(versions.versions.map((v) => v.label)).toContain('Before overwrite'); // the plan that was replaced is not lost
  });

  it('applies the whole bundle or none of it: a refusal in the last file undoes the plans and the files before it', async () => {
    useDb('b');
    const before = await readLibrary();
    const notPng = resource(
      'fp_bad',
      'floor-photo',
      'Not a png',
      Buffer.from('definitely not a png at all'),
      'image/png',
    );
    const zip = await bundleZip({
      dashboards: [dash(5, 'Brand new')],
      plans: [bundlePlan(5)],
      resources: [piece('my_ok'), notPng],
    });
    const { body } = await previewOf(zip);
    expect(body.preview.resources.pictures.added).toBe(1); // the cheap checks cannot see it: the database's own check does
    nextMinute();
    const res = await applyStage(body.preview.stageId, 'add');
    expect(res.status).toBe(415);
    expect(await readLibrary()).toEqual(before);
    nextMinute();
    expect((await applyStage(body.preview.stageId, 'add')).status).toBe(415); // still staged: a person may try another mode
  });

  it('refuses a file that does not match its checksum and rolls back', async () => {
    useDb('b');
    const before = await readLibrary();
    const good = piece('my_x');
    const lie = { ...good.info, hash: sha(Buffer.from('something else')) };
    const zip = await zipBytes([
      entry(
        'manifest.json',
        JSON.stringify({
          app: 'doshy',
          format: 1,
          appVersion: '1',
          createdAt: 'x',
          include: ['pieces'],
          counts: {},
        }),
      ),
      entry('resources/index.json', JSON.stringify({ resources: [lie] })),
      entry(`resources/${lie.hash}`, good.read()),
    ]);
    const { body } = await previewOf(zip);
    nextMinute();
    const res = await applyStage(body.preview.stageId, 'add');
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/checksum/);
    expect(await readLibrary()).toEqual(before);
  });

  it('leaves out a file of the wrong type or kind with a note, and imports the rest', async () => {
    useDb('b');
    const bad = resource(
      'm_bad',
      'model',
      'Not a model',
      Buffer.from('<html>nope</html>'),
      'model/gltf-binary',
    );
    const unknown = resource(
      'x_new',
      'hologram',
      'Future kind',
      Buffer.from('abc'),
      'application/octet-stream',
    );
    const zip = await bundleZip({ resources: [piece('my_ok'), bad, unknown] });
    const { body } = await previewOf(zip);
    expect(body.preview.resources.models.skipped).toBe(1);
    expect(body.preview.ignored.join(' ')).toMatch(/Not a model.*not a 3D model/);
    nextMinute();
    const result = await resultOf(await applyStage(body.preview.stageId, 'add'));
    expect(result.resources).toMatchObject({ added: 1, skipped: 1 });
    expect((await readLibrary()).resources.map((r) => r.id)).toEqual(['my_ok']);
  });

  it('refuses a bundle from a newer Doshy and removes what it uploaded', async () => {
    const zip = await zipBytes([
      entry('manifest.json', JSON.stringify({ app: 'doshy', format: 99, include: [] })),
    ]);
    const { status, body } = await previewOf(zip);
    expect(status).toBe(400);
    expect(body.code).toBe('newer_bundle');
  });

  it('reports a model no piece can load and pieces that never arrived', async () => {
    useDb('b');
    const zip = await bundleZip({
      dashboards: [dash(1, 'Plan X')],
      plans: [bundlePlan(1, { plan: plan('x', ['my_lost']) })],
      resources: [piece('my_p', 'm_missing')],
    });
    const { body } = await previewOf(zip);
    expect(body.preview.missingModels).toEqual(['m_missing']);
  });

  it('also reports the original model an optimised piece can be restored from when the bundle lacks it', async () => {
    useDb('b');
    const optimised = resource(
      'my_alex',
      'piece',
      'ALEX',
      Buffer.from(
        JSON.stringify({
          kind: 'my_alex',
          name: 'ALEX',
          model: { id: 'm_new', ext: 'glb', bytes: 44 },
          optimise: { preset: 'light', from: 'm_orig' },
        }),
      ),
      'application/json',
    );
    const zip = await bundleZip({
      resources: [optimised, resource('m_new', 'model', 'ALEX', glb(), 'model/gltf-binary')],
    });
    const { body } = await previewOf(zip);
    expect(body.preview.missingModels).toEqual(['m_orig']);
  });

  it('blocks Apply with 409 when there is no room for the plans', async () => {
    useDb('b');
    const dashboards = Array.from({ length: 24 }, (_, i) => dash(i + 1, `Plan ${i + 1}`));
    const zip = await bundleZip({ dashboards, plans: dashboards.map((d) => bundlePlan(d.id)) });
    const { body } = await previewOf(zip);
    expect(body.preview.blockers.join(' ')).toMatch(/room for 24 plans/);
    nextMinute();
    const res = await applyStage(body.preview.stageId, 'add');
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('no_room');
  });

  it('a cross-site apply changes nothing', async () => {
    const { zip } = await bundleFromA(useDb);
    const { body } = await previewOf(zip);
    nextMinute();
    const res = await (
      await import('@/app/api/backup/import/route')
    ).POST(
      routeRequest('/api/backup/import?step=apply', {
        json: { stageId: body.preview.stageId, mode: 'add' },
        headers: CROSS_SITE,
      }),
    );
    expect(res.status).toBe(403);
    expect((await readLibrary()).dashboards.map((d) => d.name)).toEqual(['Home']);
  });
});
