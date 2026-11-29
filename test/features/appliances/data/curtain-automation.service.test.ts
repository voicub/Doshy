process.env.TZ = 'Europe/Bucharest';
import assert from 'node:assert/strict';
import { afterEach, test, vi } from 'vitest';
import { createHome, parseNewHome } from '@/core/services/home-assistant/ha-connections.utils';
import { MAX_TRIES } from '@/features/appliances/domain/curtain-auto.utils';
import { CURTAIN_AUTOMATION_KEY } from '@/features/appliances/domain/curtain-automation.constants';
import {
  emptyCurtainCache,
  lastActionsOf,
} from '@/features/appliances/domain/curtain-automation.model';
import type { IDashboardsRepository } from '@/features/plans/domain/dashboards.repository.interface';
import { parseCreateBody } from '@/features/plans/domain/dashboard-input.utils';
import { FakeDashboardsRepository } from '@test/features/plans/domain/dashboards.repository.fake';
import { curtainItem, planWith, CurtainRig, HOME } from './curtain-automation.harness';

const open: CurtainRig[] = [];
const rigOf = (items?: unknown[] | null, covers?: Record<string, string>, dashboards?: IDashboardsRepository): CurtainRig => {
  const r = new CurtainRig(items, covers, dashboards);
  open.push(r);
  return r;
};
afterEach(() => {
  for (const r of open.splice(0)) {
    r.service.stop();
    r.cleanup();
  }
  vi.unstubAllEnvs();
});

const lastOf = (r: CurtainRig) => lastActionsOf(r.memory.load(r.scope));

test('a full day: night, dawn closes once, the owner opens it by hand, no re-close, open at 20:00, the next day closes again', async () => {
  const r = rigOf([curtainItem('c1', { params: { blackoutEntity: 'cover.blind', blackoutOpenAt: '20:00' } })]);
  const e = (m: number) => -9 + m * 0.1; // minutes since 03:30: crosses -6 at 04:00
  assert.equal(await r.look(10, 3, 0, -30, true), 'ok');
  assert.deepEqual(r.h.services(), []);
  for (let m = 0; m < 60; m++) await r.look(10, 3, 30 + m, e(m), true);
  assert.deepEqual(r.h.services(), ['services/cover/close_cover cover.blind'], 'closed exactly once, at dawn');
  assert.equal(r.h.covers['cover.blind'], 'closed');
  assert.equal(lastOf(r).c1.action, 'close');
  assert.match(lastOf(r).c1.why, /Closed at dawn/);

  r.h.covers['cover.blind'] = 'open'; // the owner opens it at 08:00
  for (let h = 8; h < 20; h++) for (const m of [0, 20, 40]) await r.look(10, h, m, 20 + h, true);
  assert.equal(r.h.services().length, 1, 'never fights the owner');

  await r.look(10, 19, 59, 5, false);
  assert.equal(r.h.services().length, 1);
  r.h.covers['cover.blind'] = 'closed'; // closed again by hand in the evening
  await r.look(10, 20, 0, 4, false);
  assert.deepEqual(r.h.services().slice(1), ['services/cover/open_cover cover.blind'], 'open at 20:00 because the rule closed it today');
  await r.look(10, 20, 5, 3, false);
  assert.equal(r.h.services().length, 2, 'once');

  // the next day closes again, nothing carried over
  for (let m = 0; m < 60; m++) await r.look(11, 3, 30 + m, e(m), true);
  assert.deepEqual(r.h.services().slice(2), ['services/cover/close_cover cover.blind']);
});

test('a curtain that was already closed is left alone, noted, and never opened at the set time', async () => {
  const r = rigOf([curtainItem('c1', { params: { blackoutEntity: 'cover.blind', blackoutOpenAt: '18:00' } })], { 'cover.blind': 'closed' });
  await r.look(10, 3, 59, -7, true);
  await r.look(10, 4, 1, -5, true);
  await r.look(10, 18, 30, 5, false);
  assert.deepEqual(r.h.services(), []);
  assert.match(lastOf(r).c1.why, /already closed/);
  assert.equal(lastOf(r).c1.action, 'skip');
});

test('the sun missing from Home Assistant, or the cover missing: no action, no error', async () => {
  const r = rigOf();
  r.h.sun = undefined;
  r.h.covers = {};
  const cache = emptyCurtainCache();
  for (const m of [0, 1, 2]) {
    r.at(new Date(2026, 5, 10, 4, m));
    assert.equal(await r.service.tick(cache), 'ok');
  }
  assert.deepEqual(r.h.services(), []);
});

test('only cover.close_cover / cover.open_cover on the linked cover are ever sent; the rest is reads', async () => {
  const r = rigOf([curtainItem('a'), curtainItem('b', { params: { blackoutEntity: 'cover.other' } })], { 'cover.blind': 'open', 'cover.other': 'open', 'cover.sheer': 'open' });
  await r.look(10, 3, 59, -7, true);
  await r.look(10, 4, 1, -5, true);
  assert.deepEqual(r.h.services().sort(), ['services/cover/close_cover cover.blind', 'services/cover/close_cover cover.other']);
  assert.equal(r.h.covers['cover.sheer'], 'open', 'the sheer layer is never touched');
  for (const c of r.h.calls.filter((c) => c.method === 'POST')) assert.deepEqual(Object.keys(c.body as object), ['entity_id']);
  assert.ok(r.h.calls.filter((c) => c.method !== 'POST').every((c) => /^states\/(sun\.sun|cover\.\w+)$/.test(c.path)), 'only the sun and the covers are asked for, never the whole list');
});

test('with many covers the dawn rule reads the entity list once instead of one request each', async () => {
  const covers = Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`cover.c${i}`, 'open']));
  const r = rigOf(Array.from({ length: 10 }, (_, i) => curtainItem(`i${i}`, { params: { blackoutEntity: `cover.c${i}` } })), covers);
  await r.look(10, 4, 1, -5, true);
  assert.deepEqual(r.h.calls.filter((c) => c.method !== 'POST').map((c) => c.path), ['states']);
  assert.equal(r.h.services().length, 10);
});

test('no such curtains in the plan: the automation is idle and never asks Home Assistant anything', async () => {
  for (const items of [[], [curtainItem('x', { params: {} })], [curtainItem('y', { params: { blackoutEntity: 'cover.blind', blackoutDawn: false } })], [curtainItem('z', { kind: 'lv_sofa' })]]) {
    const r = rigOf(items);
    assert.equal(await r.look(10, 4, 1, -5, true), 'idle');
    assert.equal(r.h.calls.length, 0);
  }
});

test('no plan at all, or Home Assistant not set up: idle, no calls', async () => {
  const r = rigOf(null);
  assert.equal(await r.service.tick(), 'idle');
  r.repo.putPlan(r.scope, HOME, { json: planWith([curtainItem('a')]), baseRev: 0, format: 1 });
  vi.stubEnv('HA_URL', '');
  vi.stubEnv('HA_TOKEN', '');
  assert.equal(await r.service.tick(), 'idle');
  assert.equal(r.h.calls.length, 0);
});

test('a change to the plan (curtain added, rule switched off) is picked up on the next look', async () => {
  const r = rigOf([curtainItem('a', { params: {} })]);
  const cache = emptyCurtainCache();
  assert.equal(await r.service.tick(cache), 'idle');
  r.repo.putPlan(r.scope, HOME, { json: planWith([curtainItem('a')]), baseRev: 1, format: 1 });
  r.h.sun = { state: 'below_horizon', attributes: { elevation: -30, rising: true } };
  assert.equal(await r.service.tick(cache), 'ok');
  assert.ok(r.h.calls.length > 0);
  r.repo.putPlan(r.scope, HOME, { json: planWith([curtainItem('a', { params: { blackoutEntity: 'cover.blind', blackoutDawn: false } })]), baseRev: 2, format: 1 });
  const n = r.h.calls.length;
  assert.equal(await r.service.tick(cache), 'idle');
  assert.equal(r.h.calls.length, n);
});

test("only the home plan's curtains are driven, and making another plan the home plan switches the rule to it even at the same revision", async () => {
  const r = rigOf([curtainItem('a')], { 'cover.blind': 'open', 'cover.other': 'open' });
  const second = r.dashboards.create(r.scope, parseCreateBody({ name: 'Second', plan: JSON.parse(planWith([curtainItem('b', { params: { blackoutEntity: 'cover.other' } })])), format: 1 })).id;
  assert.equal(await r.look(10, 4, 1, -5, true), 'ok');
  assert.deepEqual(r.h.services(), ['services/cover/close_cover cover.blind'], "the second plan's curtain is left alone");
  r.dashboards.setDefault(r.scope, second); // both plans are at revision 1
  r.h.covers['cover.blind'] = 'open';
  assert.equal(await r.look(11, 4, 1, -5, true), 'ok');
  assert.deepEqual(r.h.services().slice(1), ['services/cover/close_cover cover.other'], "now it drives the new home plan's curtain only");
});

test('Home Assistant unreachable: never throws, no action, one error line, and the next look still works', async () => {
  const r = rigOf();
  r.h.down = true;
  assert.equal(await r.look(10, 4, 1, -5, true), 'error');
  assert.equal(r.errors().length, 1);
  assert.match(r.errors()[0], /fetch failed/);
  assert.ok(!r.errors().join('\n').includes('HA_TOKEN'));
  assert.deepEqual(r.h.services(), []);
  r.h.down = false;
  // it came back 10 minutes after the crossing: the rising window catches dawn, once
  assert.equal(await r.look(10, 4, 11, -3, true), 'ok');
  assert.deepEqual(r.h.services(), ['services/cover/close_cover cover.blind']);
});

test('Home Assistant answering 500 to the states read is an error, not an exception', async () => {
  const r = rigOf();
  r.h.override = async () => new Response('boom', { status: 500 });
  assert.equal(await r.service.tick(), 'error');
  assert.match(r.errors()[0], /Home Assistant HTTP 500/);
  r.h.override = async () => Response.json({ not: 'a list' });
  assert.equal(await r.service.tick(), 'error');
});

test('a refused service call is retried a few times, then given up for the day; no action repeats after that', async () => {
  const r = rigOf();
  r.h.refuse = true;
  await r.look(10, 3, 59, -7, true);
  assert.equal(await r.look(10, 4, 1, -5, true), 'error');
  for (let m = 2; m < 30; m++) await r.look(10, 4, m, -5 + m / 20, true);
  assert.equal(r.h.services().length, MAX_TRIES, 'bounded');
  assert.equal(r.errors().length, MAX_TRIES);
  assert.ok(r.errors().every((l) => /could not close cover\.blind: Home Assistant HTTP 500/.test(l)));
  assert.equal(lastOf(r).c1.action, 'skip');
  r.h.refuse = false;
  await r.look(10, 4, 40, -1, true);
  assert.equal(r.h.services().length, MAX_TRIES, 'given up for today');
  await r.look(11, 3, 59, -7, true);
  await r.look(11, 4, 1, -5, true);
  assert.equal(r.h.services().length, MAX_TRIES + 1, 'tomorrow is a fresh start');
});

test('a database that cannot be written: the action is not sent (so it cannot be repeated either)', async () => {
  const r = rigOf();
  await r.look(10, 3, 59, -7, true); // the row exists after this look
  r.db.exec('DROP TABLE settings');
  r.db.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)');
  r.db.exec("CREATE TRIGGER nowrite BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'read only'); END");
  assert.equal(await r.look(10, 4, 1, -5, true), 'error');
  assert.deepEqual(r.h.services(), []);
});

test('memory survives a restart: a new loop does not close what the owner opened after dawn', async () => {
  const r = rigOf();
  await r.look(10, 3, 59, -7, true);
  await r.look(10, 4, 1, -5, true);
  assert.equal(r.h.services().length, 1);
  r.h.covers['cover.blind'] = 'open';
  // restart: a fresh cache, the same database; the sun is still in the dawn window
  const cache = emptyCurtainCache();
  r.h.sun = { state: 'below_horizon', attributes: { elevation: -4, rising: true } };
  r.at(new Date(2026, 5, 10, 4, 10));
  await r.service.tick(cache);
  r.at(new Date(2026, 5, 10, 9, 30));
  await r.service.tick(cache);
  assert.equal(r.h.services().length, 1);
});

test('the stored row stays small, drops curtains that left the plan, and keeps the last action readable', async () => {
  const r = rigOf([curtainItem('a'), curtainItem('b', { params: { blackoutEntity: 'cover.other' } })], { 'cover.blind': 'open', 'cover.other': 'closed' });
  await r.look(10, 3, 59, -7, true);
  await r.look(10, 4, 1, -5, true);
  assert.deepEqual(Object.keys(r.memory.load(r.scope).items).sort(), ['a', 'b']);
  assert.ok(JSON.stringify(r.memory.load(r.scope)).length < 1500);
  assert.equal(lastOf(r).a.action, 'close');
  assert.equal(lastOf(r).b.action, 'skip');
  r.repo.putPlan(r.scope, HOME, { json: planWith([curtainItem('b', { params: { blackoutEntity: 'cover.other' } })]), baseRev: 1, format: 1 });
  await r.service.tick(emptyCurtainCache());
  assert.deepEqual(Object.keys(r.memory.load(r.scope).items), ['b']);
  r.db.exec(`UPDATE settings SET value = 'garbage' WHERE key = '${CURTAIN_AUTOMATION_KEY}'`);
  assert.deepEqual(r.memory.load(r.scope), { items: {} }, 'a damaged row means a fresh start, never an action');
});

test('the loop starts once, never twice, and stops cleanly', () => {
  const r = rigOf();
  assert.equal(r.service.isRunning(), false);
  assert.equal(r.service.start(3_600_000), true);
  assert.equal(r.service.isRunning(), true);
  assert.equal(r.service.start(3_600_000), false, 'a hot reload cannot start a second loop');
  r.service.stop();
  assert.equal(r.service.isRunning(), false);
});

test('HOUSEY_AUTOMATION=off, or no Home Assistant: the loop does not start', () => {
  const r = rigOf();
  vi.stubEnv('HOUSEY_AUTOMATION', ' OFF ');
  assert.equal(r.service.start(3_600_000), false);
  assert.match(r.logger.of('info')[0].message, /off/);
  vi.stubEnv('HOUSEY_AUTOMATION', '');
  vi.stubEnv('HA_URL', '');
  assert.equal(r.service.start(3_600_000), false);
  assert.match(r.logger.of('info')[1].message, /not set up/);
  assert.equal(r.service.isRunning(), false);
});

test('the running loop looks on its own timer and survives a failing database', async () => {
  class DownDashboards extends FakeDashboardsRepository {
    override defaultId(): number {
      throw new Error('db down');
    }
  }
  const dashboards = new DownDashboards();
  const r = rigOf([curtainItem('c1')], undefined, dashboards);
  assert.equal(r.service.start(0), true);
  await vi.waitFor(() => assert.match(r.errors()[0] ?? '', /db down/)); // the loop's own first look
  assert.equal(r.service.isRunning(), true);
});

test("the loop asks the home that the home plan shows, and no other plan's home", async () => {
  const r = rigOf();
  const home = createHome(r.db, parseNewHome({ name: 'Holiday house', url: 'http://127.0.0.1:9', token: 'tok-aaaa-1111' }));
  const other = createHome(r.db, parseNewHome({ name: 'Parents', url: 'http://127.0.0.1:9', token: 'tok-bbbb-2222' }));
  r.dashboards.patch(r.scope, HOME, { haConnection: home.id });
  const second = r.dashboards.create(r.scope, parseCreateBody({ name: 'Annex', haConnection: other.id }));
  await r.service.tick();
  assert.deepEqual(r.ha.homes, [home.id], "the default plan's home, once");
  r.dashboards.setDefault(r.scope, second.id);
  await r.service.tick(emptyCurtainCache()); // the Annex has no curtains: nothing is asked
  assert.deepEqual(r.ha.homes, [home.id]);
  r.dashboards.setDefault(r.scope, HOME);
  r.dashboards.patch(r.scope, HOME, { haConnection: null });
  await r.service.tick(emptyCurtainCache());
  assert.deepEqual(r.ha.homes, [home.id, 'main'], 'no link = the main home');
});
