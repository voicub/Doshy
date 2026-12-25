import { afterEach, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb } from '@/core/services/db/connection.utils';
import { GET as listDashboards, POST as createDashboard } from '@/app/api/db/dashboards/route';
import { GET as getPlan, PUT as putPlan } from '@/app/api/db/dashboards/[id]/plan/route';
import { POST as saveVersion } from '@/app/api/db/dashboards/[id]/versions/route';
import { GET as listMobile, POST as createMobile } from '@/app/api/db/mobile/route';
import { GET as listResources, POST as postResource } from '@/app/api/db/resources/route';
import { GET as getSettings, PUT as putSettings } from '@/app/api/db/settings/route';
import { GET as exportBundle } from '@/app/api/backup/export/route';
import { POST as importBundle } from '@/app/api/backup/import/route';
import { routeRequest } from '@test/app/api/route.harness';
import { glb, plan } from '@test/features/backup/domain/backup-zip.harness';

const ctx = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });
const json = async (res: Response) => (await res.json()) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Two throwaway databases, "a" and "b", and a way to switch the server between them (the connection follows HOUSEY_DB_PATH). Every test starts in a
 * new minute of a fake clock, so the heavy rate limit (3 a minute) never leaks from one test into the next.
 */
let minute = Date.now();
/** Moves the fake clock into a new minute (a fresh rate limit window). */
export function nextMinute() {
  minute += 61_000;
  vi.setSystemTime(minute);
}

export function useTwoDatabases() {
  const files = { a: '', b: '' };
  let dir = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'doshy-backup-route-'));
    files.a = join(dir, 'a.db');
    files.b = join(dir, 'b.db');
    vi.stubEnv('HOUSEY_DB_PATH', files.a);
    vi.stubEnv('TMPDIR', dir); // the staged uploads of the test go in its own folder, removed with it
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    minute += 61_000;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(minute);
  });
  afterEach(() => {
    vi.useRealTimers();
    closeDb();
    rmSync(dir, { recursive: true, force: true });
  });
  return (which: 'a' | 'b') => vi.stubEnv('HOUSEY_DB_PATH', files[which]);
}

export const post = (rid: string, kind: string, name: string, body: BodyInit, type: string) =>
  postResource(
    routeRequest(`/api/db/resources?id=${rid}&kind=${kind}&name=${encodeURIComponent(name)}`, {
      method: 'POST',
      body,
      headers: { 'content-type': type },
    }),
  );

/** Replaces the home plan's working plan with `doc` (reads the revision first, like the browser does). */
export async function setHomePlan(doc: unknown) {
  const { dashboards, defaultId } = (await json(
    await listDashboards(routeRequest('/api/db/dashboards')),
  )) as { dashboards: { id: number; rev: number }[]; defaultId: number };
  const rev = dashboards.find((d) => d.id === defaultId)!.rev;
  const res = await putPlan(
    routeRequest(`/api/db/dashboards/${defaultId}/plan`, {
      method: 'PUT',
      json: { plan: doc, baseRev: rev, format: 3 },
    }),
    ctx(defaultId),
  );
  if (res.status !== 200) throw new Error(`could not set the home plan: ${res.status}`);
  return defaultId;
}

export async function seedLibrary() {
  await setHomePlan(plan('home', ['my_chair', 'bed']));
  const create = await json(
    await createDashboard(
      routeRequest('/api/db/dashboards', {
        json: {
          name: 'Office',
          icon: 'desk',
          color: '#112233',
          plan: plan('office', ['my_chair', 'my_gone', 'bed']),
          format: 3,
        },
      }),
    ),
  );
  const id = create.dashboard.id as number;
  await saveVersion(
    routeRequest(`/api/db/dashboards/${id}/versions`, { json: { label: 'Before desk' } }),
    ctx(id),
  );
  await putSettings(
    routeRequest('/api/db/settings', {
      method: 'PUT',
      json: {
        settings: {
          [`housey-plan.${id}`]: { state: { time: 'night' } },
          'housey-sky': { state: { timeMode: 'manual' } },
          'housey-anomaly': { state: { at: 5 } },
          'curtain-automation': { last: 1 },
        },
      },
    }),
  );
  await post('m_chair', 'model', 'Chair model', glb('c'), 'model/gltf-binary');
  await post(
    'my_chair',
    'piece',
    'My chair',
    JSON.stringify({
      kind: 'my_chair',
      name: 'My chair',
      model: { id: 'm_chair', ext: 'glb', bytes: 44 },
    }),
    'application/json',
  );
  await createMobile(
    routeRequest('/api/db/mobile', { json: { name: 'Rooms', template: 'blank', planId: id } }),
  );
  return { id };
}

export const exportZip = async (
  include = 'plans,pieces,models,pictures,mobile,preferences',
  headers: Record<string, string> = {},
) => exportBundle(routeRequest(`/api/backup/export?include=${include}`, { headers }));
export const uploadZip = (zip: Uint8Array, headers: Record<string, string> = {}) =>
  importBundle(
    routeRequest('/api/backup/import?step=preview', {
      method: 'POST',
      body: zip as BodyInit,
      headers: { 'content-type': 'application/zip', ...headers },
    }),
  );
export const applyStage = async (stageId: string, mode: 'add' | 'replace') =>
  importBundle(routeRequest('/api/backup/import?step=apply', { json: { stageId, mode } }));

/** Everything the dashboard would show of the library of the current database, for comparing two databases. */
export async function readLibrary() {
  const list = (await json(await listDashboards(routeRequest('/api/db/dashboards')))) as {
    dashboards: { id: number; name: string; icon: string; color: string }[];
    defaultId: number;
  };
  const plans = await Promise.all(
    list.dashboards.map(async (d) => [
      d.name,
      (await json(await getPlan(routeRequest(`/api/db/dashboards/${d.id}/plan`), ctx(d.id)))).plan,
    ]),
  );
  const resources = (await json(await listResources(routeRequest('/api/db/resources'))))
    .resources as { id: string; kind: string; hash: string; name: string }[];
  const settings = (await json(await getSettings(routeRequest('/api/db/settings'))))
    .settings as Record<string, { value: unknown }>;
  const mobile = (await json(await listMobile(routeRequest('/api/db/mobile')))).dashboards as {
    name: string;
    icon: string;
  }[];
  return {
    dashboards: list.dashboards.map(({ name, icon, color }) => ({ name, icon, color })),
    homeName: list.dashboards.find((d) => d.id === list.defaultId)?.name,
    plans: Object.fromEntries(plans),
    resources: resources
      .map(({ id, kind, hash, name }) => ({ id, kind, hash, name }))
      .sort((x, y) => x.id.localeCompare(y.id)),
    settings: Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, v.value])),
    mobile: mobile.map(({ name, icon }) => ({ name, icon })),
  };
}
