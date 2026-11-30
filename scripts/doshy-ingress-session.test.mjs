import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  REFRESH_MS,
  bridgePath,
  cookieText,
  createSessionKeeper,
} from '../custom_components/doshy/www/doshy-ingress-session.js';

const SESSION = 'f'.repeat(128);
const SLUG = 'a0b1c2d3_doshy';

/** A keeper on a fake clock, a fake Home Assistant (`calls`, scripted `replies`) and fake timers: nothing waits for real. */
function harness({ replies = {}, hass = true } = {}) {
  const state = {
    calls: [],
    cookies: [],
    clock: 0,
    sleeps: [],
    timers: [],
    stopped: 0,
    sessions: 0,
  };
  const fakeHass = {
    callWS: async (msg) => {
      state.calls.push(msg);
      const scripted = replies[msg.type === 'supervisor/api' ? `legacy:${msg.endpoint}` : msg.type];
      const value = typeof scripted === 'function' ? scripted(msg, state) : scripted;
      if (value instanceof Error) throw value;
      if (value !== undefined) return value;
      if (msg.type.endsWith('/session') || msg.endpoint === '/ingress/session')
        return { session: `${SESSION}${state.sessions++}` };
      return {};
    },
  };
  const keeper = createSessionKeeper({
    getHass: () => (hass ? fakeHass : undefined),
    writeCookie: (session) => {
      const text = cookieText(session, true);
      if (!text) return false;
      state.cookies.push(text);
      return true;
    },
    now: () => state.clock,
    sleep: async (ms) => {
      state.sleeps.push(ms);
      state.clock += ms;
    },
    every: (fn, ms) => {
      state.timers.push({ fn, ms });
      return () => state.stopped++;
    },
  });
  return { keeper, state, fakeHass };
}

const wsError = (code) => Object.assign(new Error(code), { code });

test('the cookie is what the frontend writes for an add-on panel: path, SameSite=Strict, Secure on https only', () => {
  assert.equal(
    cookieText(SESSION, true),
    `ingress_session=${SESSION};path=/api/hassio_ingress/;SameSite=Strict;Secure`,
  );
  assert.equal(
    cookieText(SESSION, false),
    `ingress_session=${SESSION};path=/api/hassio_ingress/;SameSite=Strict`,
  );
});

test('a value that does not look like a session is never written into a cookie', () => {
  for (const bad of [
    undefined,
    null,
    7,
    '',
    'short',
    `${SESSION};path=/`,
    `${SESSION}\n`,
    'a b'.repeat(10),
  ])
    assert.equal(cookieText(bad, true), null, String(bad));
});

test('the bridge page takes a path of Doshy only: it is put after an address the integration chose, so it can never name another host', () => {
  const path = (value) => bridgePath(`?path=${encodeURIComponent(value)}`);
  assert.equal(path('/'), '/');
  assert.equal(path('/m/3?embed=1'), '/m/3?embed=1');
  assert.equal(path('/?plan=2'), '/?plan=2');
  assert.equal(path('/a..b/c'), '/a..b/c');
  for (const bad of [
    'https://evil.example/',
    '//evil.example/x',
    '/\\evil.example',
    'evil.example/x',
    '@evil.example',
    '/m/../../x',
    '/..',
    '/x/..?y',
    '/x\\y',
    '/x\ny',
    'javascript:alert(1)',
    '',
  ])
    assert.equal(path(bad), null, bad);
  assert.equal(bridgePath(''), null);
  assert.equal(bridgePath('?x=1'), null);
  assert.equal(bridgePath('?to=/api/hassio_ingress/abc/'), null, 'the old parameter is gone');
});

test('ensure creates a session with the add-on slug, writes the cookie, and starts the minute timer once', async () => {
  const h = harness();
  assert.equal(await h.keeper.ensure(SLUG), true);
  assert.deepEqual(h.state.calls, [{ type: 'supervisor/ingress/session', slug: SLUG }]);
  assert.equal(h.state.cookies.length, 1);
  assert.match(
    h.state.cookies[0],
    /^ingress_session=f{128}0;path=\/api\/hassio_ingress\/;SameSite=Strict;Secure$/,
  );
  await h.keeper.ensure(SLUG);
  assert.equal(h.state.timers.length, 1);
  assert.equal(h.state.timers[0].ms, REFRESH_MS);
});

test('a session that was just confirmed is not asked for again, and callers that arrive together share one call', async () => {
  const h = harness();
  const [a, b] = await Promise.all([h.keeper.ensure(SLUG), h.keeper.ensure(SLUG)]);
  assert.deepEqual([a, b], [true, true]);
  await h.keeper.ensure(SLUG);
  assert.equal(h.state.calls.length, 1);
});

test('a stale session is extended with validate_session, and replaced when Home Assistant says it expired', async () => {
  let valid = true;
  const h = harness({
    replies: {
      'supervisor/ingress/validate_session': () => (valid ? {} : wsError('unknown_error')),
    },
  });
  await h.keeper.ensure(SLUG);
  h.state.clock += 10 * 60 * 1000;
  await h.keeper.ensure(SLUG);
  assert.deepEqual(h.state.calls.at(-1), {
    type: 'supervisor/ingress/validate_session',
    session: `${SESSION}0`,
  });
  assert.equal(h.state.cookies.length, 1);
  valid = false;
  h.state.clock += 10 * 60 * 1000;
  assert.equal(await h.keeper.ensure(SLUG), true);
  assert.equal(h.state.cookies.length, 2);
  assert.match(h.state.cookies[1], /f{128}1;/);
});

test('refresh does nothing until someone asked for a session, then extends it', async () => {
  const h = harness();
  assert.equal(await h.keeper.refresh(), false);
  assert.deepEqual(h.state.calls, []);
  await h.keeper.ensure(SLUG);
  h.state.timers[0].fn();
  await h.keeper.refresh();
  assert.ok(h.state.calls.some((c) => c.type === 'supervisor/ingress/validate_session'));
});

test('an older Home Assistant without the dedicated commands is served through supervisor/api, and remembered', async () => {
  const h = harness({ replies: { 'supervisor/ingress/session': wsError('unknown_command') } });
  assert.equal(await h.keeper.ensure(SLUG), true);
  assert.deepEqual(h.state.calls, [
    { type: 'supervisor/ingress/session', slug: SLUG },
    { type: 'supervisor/api', endpoint: '/ingress/session', method: 'post' },
  ]);
  h.state.clock += 10 * 60 * 1000;
  await h.keeper.ensure(SLUG);
  assert.deepEqual(h.state.calls.at(-1), {
    type: 'supervisor/api',
    endpoint: '/ingress/validate_session',
    method: 'post',
    data: { session: `${SESSION}0` },
  });
  assert.equal(h.state.calls.filter((c) => c.type === 'supervisor/ingress/session').length, 1);
});

test('without a slug (a Doshy that did not tell it) only the generic route is possible', async () => {
  const h = harness();
  assert.equal(await h.keeper.ensure(undefined), true);
  assert.deepEqual(h.state.calls, [
    { type: 'supervisor/api', endpoint: '/ingress/session', method: 'post' },
  ]);
});

test('when both routes refuse, ensure retries with a growing pause, gives up with false and never throws', async () => {
  const h = harness({
    replies: {
      'supervisor/ingress/session': wsError('unauthorized'),
      'legacy:/ingress/session': wsError('unauthorized'),
    },
  });
  assert.equal(await h.keeper.ensure(SLUG), false);
  assert.deepEqual(h.state.sleeps, [500, 1500, 2500, 3500]);
  assert.equal(h.state.cookies.length, 0);
  assert.equal(h.state.calls.filter((c) => c.type === 'supervisor/ingress/session').length, 5);
});

test('ensure succeeds when a later try works (the connection was not ready at first)', async () => {
  let tries = 0;
  const h = harness({
    replies: {
      'supervisor/ingress/session': () => (++tries < 3 ? wsError('not_ready') : undefined),
      'legacy:/ingress/session': () => wsError('unauthorized'),
    },
  });
  assert.equal(await h.keeper.ensure(SLUG), true);
  assert.equal(h.state.sleeps.length, 2);
});

test('no Home Assistant object yet is a failed try, not an exception', async () => {
  const h = harness({ hass: false });
  assert.equal(await h.keeper.ensure(SLUG), false);
  assert.deepEqual(h.state.calls, []);
});

test('the hass given by the caller is used when the page cannot be searched for it', async () => {
  const h = harness({ hass: false });
  assert.equal(await h.keeper.ensure(SLUG, h.fakeHass), true);
});

test('an answer without a usable session is a failure and writes nothing', async () => {
  const h = harness({ replies: { 'supervisor/ingress/session': { session: 'x; path=/' } } });
  assert.equal(await h.keeper.ensure(SLUG), false);
  assert.deepEqual(h.state.cookies, []);
});

test('stop clears the timer', async () => {
  const h = harness();
  await h.keeper.ensure(SLUG);
  h.keeper.stop();
  assert.equal(h.state.stopped, 1);
  h.keeper.stop();
  assert.equal(h.state.stopped, 1);
});

test('failure says what Home Assistant refused with, and is cleared by a success', async () => {
  let refuse = true;
  const h = harness({
    replies: {
      'supervisor/ingress/session': () =>
        refuse ? Object.assign(new Error('Unauthorized'), { code: 'unauthorized' }) : undefined,
      'legacy:/ingress/session': () => wsError('unknown_error'),
    },
  });
  assert.equal(h.keeper.failure(), null);
  assert.equal(await h.keeper.ensure(SLUG), false);
  assert.equal(
    h.keeper.failure(),
    'unauthorized: Unauthorized',
    'the dedicated route says more than the old one',
  );
  refuse = false;
  assert.equal(await h.keeper.ensure(SLUG), true);
  assert.equal(h.keeper.failure(), null);
});

test('failure names the other ways a session is not made: no Home Assistant object, a session that is not a session, an error nobody coded', async () => {
  const none = harness({ hass: false });
  await none.keeper.ensure(SLUG);
  assert.equal(none.keeper.failure(), 'no_hass');
  const bad = harness({ replies: { 'supervisor/ingress/session': { session: 'x; path=/' } } });
  await bad.keeper.ensure(SLUG);
  assert.equal(bad.keeper.failure(), 'bad_session');
  const odd = harness({
    replies: {
      'supervisor/ingress/session': new Error('x'),
      'legacy:/ingress/session': new Error('boom <b>'),
    },
  });
  await odd.keeper.ensure(SLUG);
  assert.equal(
    odd.keeper.failure(),
    'error: x',
    'the characters of a message are cut down to plain ones',
  );
});
