import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  PAUSES_MS,
  bridgeTarget,
  browserLines,
  detailLine,
  failedAnswer,
  findAddress,
  needsMore,
  parseAnswer,
  sessionProblem,
  staleHint,
} from '../custom_components/doshy/www/doshy-address.js';

const TOKEN = 'abcdef0123456789abcdef';
const INGRESS = `/api/hassio_ingress/${TOKEN}`;
const DIRECT = 'http://homeassistant.local:3000';

/** The reply of `doshy/config` for an add-on whose ingress address is not known yet (what the integration answers just after Home Assistant started). */
const waiting = (extra = {}) => ({
  url: DIRECT,
  ingress: false,
  direct: DIRECT,
  slug: null,
  use_ingress: true,
  reason: 'not_asked',
  transient: true,
  index: 'not_asked',
  doshy_version: '',
  integration: '0.4.2',
  problem: { head: 'Home Assistant has not heard from Doshy yet', text: 'Wait a moment.' },
  detail: 'doshy: ingress=missing reason=not_asked index=not_asked integration=0.4.2',
  ...extra,
});
const found = () =>
  waiting({
    url: INGRESS,
    ingress: true,
    slug: 'a0b1c2d3_doshy',
    reason: 'ok',
    transient: false,
    index: 'ok',
    problem: null,
    detail: 'doshy: ingress=present reason=ok index=ok addon=0.4.2 integration=0.4.2',
  });

test('parseAnswer reads the integration reply, and a reply of an older integration as a plain one that may change', () => {
  const a = parseAnswer(found());
  assert.equal(a.ok, true);
  assert.deepEqual(
    [a.url, a.ingress, a.direct, a.slug, a.useIngress, a.reason, a.transient, a.integration],
    [INGRESS, true, DIRECT, 'a0b1c2d3_doshy', true, 'ok', false, '0.4.2'],
  );
  const old = parseAnswer({ url: DIRECT, ingress: false, direct: DIRECT, slug: null });
  assert.equal(old.ok, true);
  assert.equal(old.transient, true, 'asking again is cheap when the integration cannot say');
  assert.equal(old.problem, null);
  assert.equal(old.detail, 'doshy: integration=unknown');
  assert.equal(old.direct, DIRECT);
});

test('parseAnswer keeps only plain short text, and calls a reply that is not one a failed answer', () => {
  const a = parseAnswer({
    ...waiting(),
    problem: { head: 'x'.repeat(500), text: 'a\n\n  b' },
    detail: 'y'.repeat(900),
  });
  assert.equal(a.problem.head.length, 200);
  assert.equal(a.problem.text, 'a b');
  assert.equal(a.detail.length, 300);
  for (const bad of [null, undefined, 'x', 7, {}, { url: 5 }]) {
    const f = parseAnswer(bad);
    assert.equal(f.ok, false, String(bad));
    assert.equal(f.code, 'bad_answer');
  }
});

test('a failed question has a word for the codes Home Assistant gives, and always asks again', () => {
  assert.match(
    failedAnswer({ code: 'unknown_command' }).problem.head,
    /integration is not running/,
  );
  assert.match(failedAnswer({ code: 'not_found' }).problem.head, /not set up/);
  const other = failedAnswer({ code: 3 });
  assert.equal(other.code, 'no_answer');
  assert.match(other.problem.text, /no_answer/);
  assert.equal(failedAnswer(new Error('x')).code, 'no_answer');
  assert.equal(failedAnswer({ code: 'Weird Code!' }).code, 'no_answer');
  assert.equal(failedAnswer({ code: 'unknown_command' }).transient, true);
  assert.equal(failedAnswer({ code: 'unknown_command' }).detail, 'doshy: config=unknown_command');
});

test('needsMore: only a page that cannot show Doshy own address keeps asking, and only for a reason that may pass', () => {
  const a = (extra) => parseAnswer(waiting(extra));
  assert.equal(needsMore(a(), 'https:'), true);
  assert.equal(needsMore(a(), 'http:'), false, 'an http page can show the direct address');
  assert.equal(needsMore(a({ direct: 'https://doshy.example' }), 'https:'), false);
  assert.equal(
    needsMore(a({ direct: 'http://127.0.0.1:3000' }), 'https:'),
    false,
    'loopback is not blocked',
  );
  assert.equal(needsMore(a({ transient: false, reason: 'not_addon' }), 'https:'), false);
  assert.equal(needsMore(parseAnswer(found()), 'https:'), false);
  assert.equal(needsMore(failedAnswer({ code: 'unknown_command' }), 'http:'), true);
});

/** `findAddress` on fake time: `replies` are what the next questions answer (an Error rejects), `calls` the questions asked. */
function finder(replies, { pageProtocol = 'https:', first = false, cancelAfter = Infinity } = {}) {
  const state = { calls: [], sleeps: [], answers: [] };
  const run = findAddress({
    ask: async (refresh) => {
      state.calls.push(refresh);
      const next = replies.length > 1 ? replies.shift() : replies[0];
      if (next instanceof Error) throw next;
      return next;
    },
    pageProtocol,
    first,
    sleep: async (ms) => state.sleeps.push(ms),
    cancelled: () => state.calls.length >= cancelAfter,
    onAnswer: (answer, more, tries) =>
      state.answers.push({ reason: answer.reason ?? answer.code, more, tries }),
  });
  return { run, state };
}

test('a late ingress answer is picked up: the card asks again until the integration knows the address', async () => {
  const f = finder([waiting(), waiting({ reason: 'supervisor_timeout' }), found()]);
  const answer = await f.run;
  assert.equal(answer.ingress, true);
  assert.equal(answer.url, INGRESS);
  assert.deepEqual(f.state.sleeps, [1500, 3000]);
  assert.deepEqual(
    f.state.calls,
    [false, true, true],
    'the first ask lets the integration decide, later ones make it ask Doshy',
  );
  assert.deepEqual(f.state.answers, [
    { reason: 'not_asked', more: true, tries: 1 },
    { reason: 'supervisor_timeout', more: true, tries: 2 },
    { reason: 'ok', more: false, tries: 3 },
  ]);
});

test('an integration that is not there yet (unknown_command) and then is, is waited for', async () => {
  const f = finder([Object.assign(new Error('x'), { code: 'unknown_command' }), found()]);
  assert.equal((await f.run).ingress, true);
  assert.equal(f.state.calls.length, 2);
});

test('the asking is bounded: after the last pause the answer is final and says why', async () => {
  const f = finder([waiting()]);
  const answer = await f.run;
  assert.equal(answer.reason, 'not_asked');
  assert.equal(f.state.calls.length, PAUSES_MS.length + 1);
  assert.deepEqual(f.state.sleeps, PAUSES_MS);
  assert.deepEqual(f.state.answers.at(-1), {
    reason: 'not_asked',
    more: false,
    tries: PAUSES_MS.length + 1,
  });
  assert.ok(PAUSES_MS.reduce((a, b) => a + b, 0) < 120000, 'about a minute and a half');
});

test('one question is enough when the page can show the direct address, or the reason is a settled one', async () => {
  const http = finder([waiting()], { pageProtocol: 'http:' });
  await http.run;
  assert.equal(http.state.calls.length, 1);
  const settled = finder([waiting({ transient: false, reason: 'not_addon' })]);
  await settled.run;
  assert.equal(settled.state.calls.length, 1);
  assert.deepEqual(settled.state.sleeps, []);
});

test('first asks with refresh from the start (the try again button), and a cancelled loop stops asking', async () => {
  const f = finder([waiting()], { first: true, cancelAfter: 2 });
  await f.run;
  assert.deepEqual(f.state.calls, [true, true]);
  assert.equal(f.state.sleeps.length, 1);
});

test('bridgeTarget: the ingress path of the answer or Doshy own address, plus the path; nothing else', () => {
  assert.deepEqual(bridgeTarget(parseAnswer(found()), '/m/3?embed=1'), {
    url: `${INGRESS}/m/3?embed=1`,
    ingress: true,
  });
  assert.deepEqual(bridgeTarget(parseAnswer(waiting()), '/'), {
    url: `${DIRECT}/`,
    ingress: false,
  });
  assert.equal(
    bridgeTarget(parseAnswer({ ...waiting(), direct: 'https://doshy.example/base/' }), '/?plan=2')
      .url,
    'https://doshy.example/base/?plan=2',
  );
  assert.equal(bridgeTarget(parseAnswer(found()), null), null);
  assert.equal(bridgeTarget(failedAnswer({}), '/'), null);
  assert.equal(
    bridgeTarget(parseAnswer({ ...found(), url: '/api/hassio_ingress/' }), '/'),
    null,
    'not an ingress path',
  );
  assert.equal(
    bridgeTarget(
      parseAnswer({ ...found(), url: 'https://evil.example/api/hassio_ingress/abc' }),
      '/',
    ),
    null,
  );
  assert.equal(
    bridgeTarget(parseAnswer({ ...waiting(), direct: 'http://user:pw@host:3000' }), '/'),
    null,
    'no login inside an address',
  );
  assert.equal(
    bridgeTarget(parseAnswer({ ...waiting(), direct: 'javascript:alert(1)' }), '/'),
    null,
  );
});

test('detailLine adds what the browser knows to the integration line; staleHint notices an old card file; sessionProblem names the refusal', () => {
  const a = parseAnswer(waiting());
  assert.equal(
    detailLine(a, { session: 'failed:unauthorized', page: 'https', card: '0.4.1' }),
    'doshy: ingress=missing reason=not_asked index=not_asked integration=0.4.2 session=failed:unauthorized page=https card=0.4.1',
  );
  assert.equal(
    detailLine(a),
    'doshy: ingress=missing reason=not_asked index=not_asked integration=0.4.2 session=skipped',
  );
  assert.match(staleHint(a, '0.4.1'), /card file 0\.4\.1 but the integration is 0\.4\.2/);
  assert.equal(staleHint(a, '0.4.2'), '');
  assert.equal(staleHint(a, ''), '');
  assert.equal(staleHint(failedAnswer({}), '0.4.1'), '');
  assert.match(sessionProblem('unauthorized').text, /\(unauthorized\)/);
  assert.doesNotMatch(sessionProblem(null).text, /\(null\)/);
  assert.deepEqual(
    browserLines({
      page: 'https',
      origin: 'https://ha.example',
      card: 'loaded',
      session: 'ok',
      probe: 'HTTP 200',
    }),
    [
      'browser: page=https origin=https://ha.example card=loaded session=ok',
      'ingress page: HTTP 200',
    ],
  );
});
