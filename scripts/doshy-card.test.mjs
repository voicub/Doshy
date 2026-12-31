import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildEmbedUrl,
  ingressProblem,
  mixedContent,
  normalizeHeight,
  waitsForTap,
} from '../custom_components/doshy/www/doshy-card-url.js';

const base = { defaultUrl: 'http://doshy.local:3000', pageProtocol: 'http:' };
const params = (url) => Object.fromEntries(new URL(url).searchParams);

test("an empty card shows the integration's address as an embedded, view-only scene", () => {
  const r = buildEmbedUrl({}, base);
  assert.equal(r.ok, true);
  const u = new URL(r.url);
  assert.equal(u.origin, 'http://doshy.local:3000');
  assert.deepEqual(params(r.url), { embed: '1' });
});

test("the card's own url wins over the integration's, and its path is kept", () => {
  const r = buildEmbedUrl({ url: 'https://doshy.example.com/home/' }, base);
  assert.equal(r.ok, true);
  assert.equal(new URL(r.url).origin + new URL(r.url).pathname, 'https://doshy.example.com/home/');
});

test('no address anywhere is an error, not a broken frame', () => {
  assert.equal(buildEmbedUrl({}, { pageProtocol: 'http:' }).ok, false);
  assert.equal(buildEmbedUrl({ url: '' }, { defaultUrl: null }).ok, false);
});

test('only http and https addresses without a login are accepted', () => {
  for (const url of [
    'javascript:alert(1)',
    'data:text/html,x',
    'file:///etc/passwd',
    'ftp://doshy',
    'doshy.local:3000',
    '//doshy',
    'http://user:pw@doshy.local',
    42,
    {},
  ]) {
    assert.equal(buildEmbedUrl({ url }, base).ok, false, String(url));
  }
});

test('plan ids are letters, digits, - and _', () => {
  assert.equal(params(buildEmbedUrl({ plan: 2 }, base).url).plan, '2');
  assert.equal(params(buildEmbedUrl({ plan: 'up-stairs_1' }, base).url).plan, 'up-stairs_1');
  for (const plan of ['a b', '1&embed=0', '../x', '1;2', 'é'])
    assert.equal(buildEmbedUrl({ plan }, base).ok, false, plan);
});

test('view: 3d and overview show the whole plan, room:<name> one room, anything else is refused', () => {
  assert.equal(params(buildEmbedUrl({ view: '3d' }, base).url).view, undefined);
  assert.equal(params(buildEmbedUrl({ view: 'overview' }, base).url).view, 'overview');
  assert.equal(
    params(buildEmbedUrl({ view: 'room:Living Room' }, base).url).view,
    'room:Living Room',
  );
  assert.equal(params(buildEmbedUrl({ view: ' room: Kitchen ' }, base).url).view, 'room:Kitchen');
  for (const view of ['room:', 'rooms:Kitchen', '2d', 'room:' + 'x'.repeat(81), 'room:a\nb', 3])
    assert.equal(buildEmbedUrl({ view }, base).ok, false, String(view));
});

test('a room name cannot add parameters of its own', () => {
  const r = buildEmbedUrl({ view: 'room:Kitchen&interactive=1#x', plan: 1 }, base);
  assert.equal(r.ok, true);
  assert.equal(params(r.url).interactive, undefined);
  assert.equal(params(r.url).view, 'room:Kitchen&interactive=1#x');
  assert.equal(new URL(r.url).hash, '');
});

test('view: rack is the first rack, rack:<name> one by name, with the same name rules as a room', () => {
  assert.equal(params(buildEmbedUrl({ view: 'rack' }, base).url).view, 'rack');
  assert.equal(params(buildEmbedUrl({ view: ' RACK ' }, base).url).view, 'rack');
  assert.equal(params(buildEmbedUrl({ view: 'rack:' }, base).url).view, 'rack');
  assert.equal(
    params(buildEmbedUrl({ view: 'rack: Wall rack ' }, base).url).view,
    'rack:Wall rack',
  );
  assert.equal(params(buildEmbedUrl({ view: 'Rack:Home rack' }, base).url).view, 'rack:Home rack');
  for (const view of ['rack:' + 'x'.repeat(81), 'rack:a\nb', 'racks', 'rackety:x'])
    assert.equal(buildEmbedUrl({ view }, base).ok, false, String(view));
  const bad = buildEmbedUrl({ view: 'nope' }, base);
  assert.match(bad.reason, /rack/);
});

test('a rack name cannot add parameters of its own', () => {
  const r = buildEmbedUrl({ view: 'rack:A&interactive=1#x' }, base);
  assert.equal(r.ok, true);
  assert.equal(params(r.url).interactive, undefined);
  assert.equal(params(r.url).view, 'rack:A&interactive=1#x');
});

test('panel: true asks for the rack elevation, only on a rack view, and must be a boolean', () => {
  assert.equal(params(buildEmbedUrl({ view: 'rack', panel: true }, base).url).panel, '1');
  assert.equal(
    params(buildEmbedUrl({ view: 'rack:Wall', panel: false }, base).url).panel,
    undefined,
  );
  assert.equal(
    params(buildEmbedUrl({ view: 'room:Hall', panel: true }, base).url).panel,
    undefined,
  );
  assert.equal(params(buildEmbedUrl({ panel: true }, base).url).panel, undefined);
  const bad = buildEmbedUrl({ view: 'rack', panel: 'yes' }, base);
  assert.equal(bad.ok, false);
  assert.equal(bad.field, 'panel');
});

test('a rack view keeps interactive, lazy and the plan like any 3D view', () => {
  const r = buildEmbedUrl(
    { view: 'rack:Wall rack', interactive: true, lazy: 'phone', plan: 2 },
    base,
  );
  assert.equal(r.ok, true);
  assert.equal(r.interactive, true);
  assert.deepEqual(params(r.url), {
    embed: '1',
    interactive: '1',
    view: 'rack:Wall rack',
    plan: '2',
  });
  assert.equal(waitsForTap({ lazy: 'phone', view: 'rack' }, true), true);
  assert.equal(waitsForTap({ lazy: 'phone', view: 'rack' }, false), false);
});

test('taps are off unless interactive is true; without kiosk the whole app opens', () => {
  assert.equal(params(buildEmbedUrl({}, base).url).interactive, undefined);
  assert.equal(params(buildEmbedUrl({ interactive: 'yes' }, base).url).interactive, undefined);
  assert.equal(params(buildEmbedUrl({ interactive: true }, base).url).interactive, '1');
  const full = buildEmbedUrl(
    { kiosk: false, interactive: true, view: 'room:Kitchen', plan: 3 },
    base,
  );
  assert.deepEqual(params(full.url), { plan: '3' });
});

test('the theme follows Home Assistant unless the card says dark or light', () => {
  assert.equal(params(buildEmbedUrl({}, { ...base, dark: true }).url).theme, 'dark');
  assert.equal(params(buildEmbedUrl({}, { ...base, dark: false }).url).theme, 'light');
  assert.equal(params(buildEmbedUrl({}, base).url).theme, undefined);
  assert.equal(
    params(buildEmbedUrl({ theme: 'light' }, { ...base, dark: true }).url).theme,
    'light',
  );
  assert.equal(params(buildEmbedUrl({ theme: 'auto' }, { ...base, dark: true }).url).theme, 'dark');
  assert.equal(buildEmbedUrl({ theme: 'pink' }, base).ok, false);
});

test('lazy: true always waits for a tap, "phone" only on a narrow screen, nothing never; other values are refused', () => {
  assert.equal(waitsForTap({ lazy: true }, false), true);
  assert.equal(waitsForTap({ lazy: 'phone' }, true), true);
  assert.equal(waitsForTap({ lazy: 'phone' }, false), false);
  for (const config of [{}, { lazy: false }, undefined])
    assert.equal(waitsForTap(config, true), false);
  for (const lazy of [true, false, 'phone']) assert.equal(buildEmbedUrl({ lazy }, base).ok, true);
  for (const lazy of ['yes', 1, 'always', null])
    assert.equal(buildEmbedUrl({ lazy }, base).field, 'lazy');
});

test("a url that already has a query keeps it, and the card's parameters win", () => {
  const r = buildEmbedUrl({ url: 'http://doshy.local:3000/?a=1&embed=0', plan: 2 }, base);
  assert.deepEqual(params(r.url), { a: '1', embed: '1', plan: '2' });
});

test('a bad height is refused', () => {
  assert.equal(buildEmbedUrl({ height: 'tall' }, base).ok, false);
  assert.equal(buildEmbedUrl({ height: 5 }, base).ok, false);
  assert.equal(buildEmbedUrl({ height: 400 }, base).ok, true);
});

test('height: pixels or an aspect ratio, 16 / 9 when unset', () => {
  assert.deepEqual(normalizeHeight(undefined), { kind: 'ratio', ratio: '16 / 9' });
  assert.deepEqual(normalizeHeight(400), { kind: 'px', px: 400 });
  assert.deepEqual(normalizeHeight('400'), { kind: 'px', px: 400 });
  assert.deepEqual(normalizeHeight(' 400PX '), { kind: 'px', px: 400 });
  assert.deepEqual(normalizeHeight('4/3'), { kind: 'ratio', ratio: '4 / 3' });
  assert.deepEqual(normalizeHeight('1.5 / 1'), { kind: 'ratio', ratio: '1.5 / 1' });
  for (const bad of [
    0,
    -300,
    99,
    3001,
    NaN,
    Infinity,
    '0/1',
    '1/0',
    '16:9',
    '16/',
    'abc',
    '400em',
    '1001/1',
    true,
    {},
    [],
  ])
    assert.equal(normalizeHeight(bad), null, String(bad));
});

test('mixed content: a plain http Doshy on an https page is flagged, except on this very computer', () => {
  assert.equal(mixedContent('https:', 'http://doshy.local:3000/'), true);
  assert.equal(mixedContent('https:', 'https://doshy.local/'), false);
  assert.equal(mixedContent('http:', 'http://doshy.local:3000/'), false);
  assert.equal(mixedContent('https:', 'http://localhost:3000/'), false);
  assert.equal(mixedContent('https:', 'http://127.0.0.1:3000/'), false);
  assert.equal(mixedContent('https:', 'not a url'), false);
});

test('the result says whether the finished address is mixed content', () => {
  assert.equal(
    buildEmbedUrl({}, { defaultUrl: 'http://doshy.local:3000', pageProtocol: 'https:' }).mixed,
    true,
  );
  assert.equal(
    buildEmbedUrl(
      { url: 'https://doshy.example.com' },
      { defaultUrl: 'http://doshy.local:3000', pageProtocol: 'https:' },
    ).mixed,
    false,
  );
});

test("dashboard: mobile:<id> opens Doshy's /m/<id> page, header-less, and ignores the 3D settings", () => {
  const r = buildEmbedUrl(
    { dashboard: 'mobile:3', plan: 'a b', view: 'nonsense' },
    { ...base, dark: true },
  );
  assert.equal(r.ok, true);
  const u = new URL(r.url);
  assert.equal(u.origin + u.pathname, 'http://doshy.local:3000/m/3');
  assert.deepEqual(params(r.url), { embed: '1', theme: 'dark' });
  assert.equal(r.mobile, true);
});

test("a mobile dashboard keeps the address's path and query, and drops a trailing slash and the fragment", () => {
  const r = buildEmbedUrl(
    { url: 'https://doshy.example.com/home/?a=1#x', dashboard: ' mobile:12 ' },
    base,
  );
  const u = new URL(r.url);
  assert.equal(u.pathname, '/home/m/12');
  assert.deepEqual(params(r.url), { a: '1', embed: '1' });
  assert.equal(u.hash, '');
});

test('a mobile dashboard takes taps unless the card says interactive: false; kiosk: false keeps its header', () => {
  assert.equal(buildEmbedUrl({ dashboard: 'mobile:1' }, base).interactive, true);
  assert.equal(
    buildEmbedUrl({ dashboard: 'mobile:1', interactive: false }, base).interactive,
    false,
  );
  assert.equal(buildEmbedUrl({}, base).interactive, false);
  assert.equal(buildEmbedUrl({ interactive: true }, base).interactive, true);
  assert.equal(
    params(buildEmbedUrl({ dashboard: 'mobile:1', kiosk: false }, base).url).embed,
    undefined,
  );
});

test('dashboard: 3d (or nothing) is the 3D home; anything else is refused with a reason', () => {
  assert.equal(new URL(buildEmbedUrl({ dashboard: '3d' }, base).url).pathname, '/');
  assert.equal(buildEmbedUrl({ dashboard: '3d' }, base).mobile, false);
  for (const dashboard of [
    'mobile:',
    'mobile:0',
    'mobile:01',
    'mobile:1x',
    'mobile:-1',
    'mobile:1234567890',
    'plan:2',
    '../m/1',
    'mobile:1/../2',
    3,
    {},
  ]) {
    const r = buildEmbedUrl({ dashboard }, base);
    assert.equal(r.ok, false, String(dashboard));
    assert.equal(r.field, 'dashboard');
  }
});

test('a mobile dashboard is 560 pixels tall unless the card says otherwise', () => {
  assert.deepEqual(normalizeHeight(undefined, true), { kind: 'px', px: 560 });
  assert.deepEqual(normalizeHeight(undefined, false), { kind: 'ratio', ratio: '16 / 9' });
  assert.deepEqual(normalizeHeight('4/3', true), { kind: 'ratio', ratio: '4 / 3' });
  assert.equal(buildEmbedUrl({ dashboard: 'mobile:1', height: 'tall' }, base).ok, false);
});

const TOKEN = 'abcdef0123456789abcdef0123456789';
const ingress = {
  defaultUrl: `/api/hassio_ingress/${TOKEN}`,
  origin: 'https://ha.example.com',
  pageProtocol: 'https:',
};

test('an ingress path is resolved against the page origin and is never mixed content, over https or http', () => {
  const r = buildEmbedUrl({}, ingress);
  assert.equal(r.ok, true);
  assert.equal(r.ingress, true);
  assert.equal(r.mixed, false);
  const u = new URL(r.url);
  assert.equal(u.origin, 'https://ha.example.com');
  assert.equal(u.pathname, `/api/hassio_ingress/${TOKEN}/`); // HA answers 404 for the path without the slash
  assert.deepEqual(params(r.url), { embed: '1' });
  const plain = buildEmbedUrl(
    {},
    { ...ingress, origin: 'http://ha.local:8123', pageProtocol: 'http:' },
  );
  assert.equal(new URL(plain.url).origin, 'http://ha.local:8123');
  assert.equal(plain.mixed, false);
});

test('every kind of card works under the ingress path: mobile, room, plan, theme', () => {
  const mobile = buildEmbedUrl({ dashboard: 'mobile:3' }, { ...ingress, dark: true });
  const m = new URL(mobile.url);
  assert.equal(m.pathname, `/api/hassio_ingress/${TOKEN}/m/3`);
  assert.deepEqual(params(mobile.url), { embed: '1', theme: 'dark' });
  assert.equal(mobile.interactive, true);
  const room = buildEmbedUrl({ view: 'room:Kitchen', plan: 2 }, ingress);
  assert.deepEqual(params(room.url), { embed: '1', view: 'room:Kitchen', plan: '2' });
  assert.equal(room.ingress, true);
});

test('a trailing slash on the ingress path does not double up', () => {
  const r = buildEmbedUrl(
    { dashboard: 'mobile:3' },
    { ...ingress, defaultUrl: `/api/hassio_ingress/${TOKEN}/` },
  );
  assert.equal(new URL(r.url).pathname, `/api/hassio_ingress/${TOKEN}/m/3`);
});

test("the card's own url still overrides the ingress path, and is not an ingress address", () => {
  const r = buildEmbedUrl({ url: 'https://doshy.example.com' }, ingress);
  assert.equal(new URL(r.url).origin, 'https://doshy.example.com');
  assert.equal(r.ingress, false);
});

test('a direct http address on an https page is still mixed content (the fallback the card shows a note for)', () => {
  const r = buildEmbedUrl(
    {},
    {
      defaultUrl: 'http://doshy.local:3000',
      origin: 'https://ha.example.com',
      pageProtocol: 'https:',
    },
  );
  assert.equal(r.mixed, true);
  assert.equal(r.ingress, false);
});

test('only the exact ingress shape is a relative base: nothing else relative, no host, no traversal', () => {
  for (const defaultUrl of [
    '/',
    '/other',
    '/api/hassio_ingress/',
    '/api/hassio_ingress/a/b',
    '/api/hassio_ingress/a b',
    '/api/hassio_ingress/..',
    '/api/hassio_ingress/a/../b',
    '//evil.example/api/hassio_ingress/abc',
    '/api/hassio_ingress/abc?x=1',
    `/api/hassio_ingress/${'a'.repeat(129)}`,
  ])
    assert.equal(buildEmbedUrl({}, { ...ingress, defaultUrl }).ok, false, defaultUrl);
});

test('an ingress path needs a page origin to resolve against', () => {
  assert.equal(buildEmbedUrl({}, { ...ingress, origin: undefined }).ok, false);
  assert.equal(buildEmbedUrl({}, { ...ingress, origin: 'null' }).ok, false);
  assert.equal(buildEmbedUrl({}, { ...ingress, origin: '/api/hassio_ingress/x' }).ok, false);
});

test("what Home Assistant answers when it cannot serve an ingress page is explained, anything else is Doshy's own page", () => {
  assert.match(ingressProblem('401: Unauthorized').head, /session/);
  assert.match(ingressProblem(' 403: Forbidden\n').head, /administrators/);
  assert.match(ingressProblem('502: Bad Gateway').head, /not running/);
  assert.match(ingressProblem('503: Service Unavailable').text, /Start the Doshy add-on/);
  for (const text of [
    '',
    null,
    undefined,
    'Doshy',
    '404: Not Found',
    'Error 401: x',
    '<h1>401: x</h1>',
  ])
    assert.equal(ingressProblem(text), null, String(text));
});

test('exploded: true asks for the remembered amount, a number for that amount, only in embed mode', () => {
  assert.equal(params(buildEmbedUrl({ exploded: true }, base).url).exploded, '1');
  assert.equal(params(buildEmbedUrl({ exploded: 0.8 }, base).url).exploded, '0.80');
  assert.equal(
    params(buildEmbedUrl({ exploded: 1 }, base).url).exploded,
    '1.00',
    'a full explosion is not "on"',
  );
  assert.equal(params(buildEmbedUrl({ exploded: false }, base).url).exploded, undefined);
  assert.equal(params(buildEmbedUrl({ exploded: 0 }, base).url).exploded, undefined);
  assert.equal(
    params(buildEmbedUrl({ exploded: true, kiosk: false }, base).url).exploded,
    undefined,
  );
  assert.equal(
    params(buildEmbedUrl({ exploded: true, view: 'room:Hall' }, base).url).exploded,
    '1',
  );
});

test('exploded: anything but true, false or a number from 0 to 1 names the setting to fix', () => {
  for (const exploded of ['yes', 2, -0.1, {}]) {
    const r = buildEmbedUrl({ exploded }, base);
    assert.equal(r.ok, false, String(exploded));
    assert.equal(r.field, 'exploded');
  }
});
