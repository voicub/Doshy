import assert from 'node:assert/strict';
import vm from 'node:vm';
import { test } from 'node:test';
import { ingressShim, shimSource } from './ingress-shim.mjs';

const BASE = '/api/hassio_ingress/Xs3V-abc_123';
const ORIGIN = 'http://ha.test:8123';

/** The parts of a browser window the shim touches, each recording what it was finally called with. */
function fakeWindow() {
  const calls = [];
  class Request {
    constructor(url, init) {
      this.url = new URL(url, ORIGIN).href;
      this.init = init;
    }
  }
  const record = (kind) =>
    class {
      constructor(...args) {
        calls.push([kind, ...args]);
      }
    };
  class Element {
    setAttribute(name, value) {
      calls.push(['attr', name, value]);
    }
  }
  const property = (kind) =>
    class {
      get src() {
        return 'got';
      }
      set src(value) {
        calls.push([kind, value]);
      }
    };
  const win = {
    location: { origin: ORIGIN, host: 'ha.test:8123' },
    URL,
    Request,
    fetch: (input, init) => {
      calls.push(['fetch', input, init]);
      return Promise.resolve('response');
    },
    XMLHttpRequest: class {
      open(...args) {
        calls.push(['xhr', ...args]);
      }
    },
    EventSource: record('eventsource'),
    WebSocket: record('websocket'),
    Worker: record('worker'),
    SharedWorker: record('sharedworker'),
    Audio: record('audio'),
    navigator: { sendBeacon: (...args) => calls.push(['beacon', ...args]) },
    history: {
      pushState: (...args) => calls.push(['push', ...args]),
      replaceState: (...args) => calls.push(['replace', ...args]),
    },
    open: (...args) => calls.push(['open', ...args]),
    Element,
    HTMLImageElement: property('img.src'),
    HTMLScriptElement: property('script.src'),
  };
  return { win, calls, last: () => calls[calls.length - 1] };
}

test('prefix adds the base to root-relative and same-origin absolute URLs only', () => {
  const { win } = fakeWindow();
  const { prefix } = ingressShim(BASE, win);
  const cases = [
    ['/api/db/plans', `${BASE}/api/db/plans`],
    ['/', `${BASE}/`],
    ['/m/3?embed=1#x', `${BASE}/m/3?embed=1#x`],
    [`${ORIGIN}/api/x?y=1`, `${ORIGIN}${BASE}/api/x?y=1`],
    [ORIGIN, `${ORIGIN}${BASE}/`],
    // left alone
    ['//cdn.example/x.js', '//cdn.example/x.js'],
    ['/\\cdn.example/x.js', '/\\cdn.example/x.js'],
    ['https://other.example/x', 'https://other.example/x'],
    [`${ORIGIN}0/x`, `${ORIGIN}0/x`],
    ['http://ha.test:81234/x', 'http://ha.test:81234/x'],
    ['data:image/png;base64,AAAA', 'data:image/png;base64,AAAA'],
    ['blob:http://ha.test:8123/1-2-3', 'blob:http://ha.test:8123/1-2-3'],
    ['mailto:a@b.c', 'mailto:a@b.c'],
    ['#hash', '#hash'],
    ['?q=1', '?q=1'],
    ['./x', './x'],
    ['../x', '../x'],
    ['x/y', 'x/y'],
    ['', ''],
    // already prefixed
    [`${BASE}/x`, `${BASE}/x`],
    [BASE, BASE],
    [`${BASE}?a=1`, `${BASE}?a=1`],
    [`${ORIGIN}${BASE}/x`, `${ORIGIN}${BASE}/x`],
    // the base's characters but another segment: not prefixed
    [`${BASE}suffix/x`, `${BASE}${BASE}suffix/x`],
  ];
  for (const [input, want] of cases) assert.equal(prefix(input), want, input);
});

test('prefix takes URL objects and passes other values through', () => {
  const { win } = fakeWindow();
  const { prefix } = ingressShim(BASE, win);
  assert.equal(prefix(new URL('/api/x', ORIGIN)), `${ORIGIN}${BASE}/api/x`);
  assert.equal(prefix(new URL('https://other.example/x')), 'https://other.example/x');
  assert.equal(prefix(undefined), undefined);
  assert.equal(prefix(null), null);
});

test('prefixWs maps ws and wss addresses of this host and leaves other sockets alone', () => {
  const { win } = fakeWindow();
  const { prefixWs } = ingressShim(BASE, win);
  assert.equal(prefixWs('ws://ha.test:8123/socket'), `ws://ha.test:8123${BASE}/socket`);
  assert.equal(prefixWs('wss://ha.test:8123/socket?a=1'), `wss://ha.test:8123${BASE}/socket?a=1`);
  assert.equal(prefixWs('ws://ha.test:8123'), `ws://ha.test:8123${BASE}/`);
  assert.equal(prefixWs(`ws://ha.test:8123${BASE}/socket`), `ws://ha.test:8123${BASE}/socket`);
  assert.equal(prefixWs('ws://other.example/socket'), 'ws://other.example/socket');
  assert.equal(prefixWs('/socket'), `${BASE}/socket`);
});

test('publishes the base and points Turbopack at it', () => {
  const { win } = fakeWindow();
  ingressShim(BASE, win);
  assert.equal(win.__DOSHY_BASE__, BASE);
  assert.equal(win.TURBOPACK_CHUNK_BASE_PATH, `${BASE}/_next/`);
});

test('fetch, XHR, beacons, history and window.open get prefixed addresses', async () => {
  const { win, calls, last } = fakeWindow();
  ingressShim(BASE, win);

  assert.equal(await win.fetch('/api/db/plans', { method: 'PUT' }), 'response');
  assert.deepEqual(last(), ['fetch', `${BASE}/api/db/plans`, { method: 'PUT' }]);
  await win.fetch(new URL('/api/y', ORIGIN));
  assert.equal(last()[1], `${ORIGIN}${BASE}/api/y`);
  await win.fetch('https://api.open-meteo.com/v1/forecast');
  assert.equal(last()[1], 'https://api.open-meteo.com/v1/forecast');

  const right = new win.Request(`${BASE}/api/z`, { method: 'POST' });
  await win.fetch(right);
  assert.equal(last()[1], right, 'a Request that is already right is passed on as it is');
  // a browser resolves `new Request('/api/z')` against the page, so its url has no base yet
  const bare = new win.Request('/api/z', { method: 'POST' });
  await win.fetch(bare);
  assert.equal(last()[1].url, `${ORIGIN}${BASE}/api/z`);
  assert.equal(
    last()[1].init,
    bare,
    'the replacement Request is built from the original (method, headers, body)',
  );

  new win.XMLHttpRequest().open('GET', '/api/x', true);
  assert.deepEqual(last(), ['xhr', 'GET', `${BASE}/api/x`, true]);
  win.navigator.sendBeacon('/api/beacon', 'd');
  assert.deepEqual(last(), ['beacon', `${BASE}/api/beacon`, 'd']);
  win.history.replaceState({ a: 1 }, '', '/m/2?x=1');
  assert.deepEqual(last(), ['replace', { a: 1 }, '', `${BASE}/m/2?x=1`]);
  win.history.pushState(null, '', `${BASE}/m/2`);
  assert.deepEqual(last(), ['push', null, '', `${BASE}/m/2`]);
  win.history.pushState({ a: 2 }, '');
  assert.deepEqual(last(), ['push', { a: 2 }, '', undefined]);
  win.open('/m/3', '_blank');
  assert.deepEqual(last(), ['open', `${BASE}/m/3`, '_blank']);
  win.open();
  assert.deepEqual(last(), ['open']);
  assert.ok(calls.length > 10);
});

test('constructors that take an address keep their prototype and get a prefixed address', () => {
  const { win, last } = fakeWindow();
  const Native = win.EventSource;
  ingressShim(BASE, win);

  const source = new win.EventSource('/api/events', { withCredentials: true });
  assert.deepEqual(last(), ['eventsource', `${BASE}/api/events`, { withCredentials: true }]);
  assert.ok(source instanceof Native);
  assert.ok(source instanceof win.EventSource);
  new win.WebSocket(`ws://ha.test:8123/socket`, 'proto');
  assert.deepEqual(last(), ['websocket', `ws://ha.test:8123${BASE}/socket`, 'proto']);
  new win.Worker('/w.js');
  assert.deepEqual(last(), ['worker', `${BASE}/w.js`]);
  new win.SharedWorker('/w.js', 'name');
  assert.deepEqual(last(), ['sharedworker', `${BASE}/w.js`, 'name']);
  new win.Audio('/sound.mp3');
  assert.deepEqual(last(), ['audio', `${BASE}/sound.mp3`]);
  new win.Audio();
  assert.deepEqual(last(), ['audio']);
});

test('setAttribute and src properties prefix addresses, and only addresses', () => {
  const { win, last } = fakeWindow();
  ingressShim(BASE, win);
  const el = new win.Element();

  el.setAttribute('src', '/api/db/resources/9');
  assert.deepEqual(last(), ['attr', 'src', `${BASE}/api/db/resources/9`]);
  el.setAttribute('HREF', '/m/1');
  assert.deepEqual(last(), ['attr', 'HREF', `${BASE}/m/1`]);
  el.setAttribute('action', '/api/x');
  assert.deepEqual(last(), ['attr', 'action', `${BASE}/api/x`]);
  el.setAttribute('poster', '/p.png');
  assert.deepEqual(last(), ['attr', 'poster', `${BASE}/p.png`]);
  for (const [name, value] of [
    ['src', 'https://cdn.example/a.png'],
    ['src', 'data:image/png;base64,AA'],
    ['href', '#top'],
    ['href', '//cdn.example/x'],
    ['class', '/looks/like/a/path'],
    ['value', '/api/x'],
    ['data-src', '/api/x'],
    ['src', 5],
  ]) {
    el.setAttribute(name, value);
    assert.deepEqual(last(), ['attr', name, value], `${name}=${value}`);
  }

  const img = new win.HTMLImageElement();
  img.src = '/api/ha/camera?entity=camera.door';
  assert.deepEqual(last(), ['img.src', `${BASE}/api/ha/camera?entity=camera.door`]);
  assert.equal(img.src, 'got', 'reading is unchanged');
  img.src = 'blob:http://ha.test:8123/abc';
  assert.deepEqual(last(), ['img.src', 'blob:http://ha.test:8123/abc']);
  const script = new win.HTMLScriptElement();
  script.src = '/_next/static/chunks/x.js';
  assert.deepEqual(last(), ['script.src', `${BASE}/_next/static/chunks/x.js`]);
});

test('shimSource is the same function, self-contained, and runs in a page that has only a window', () => {
  const { win } = fakeWindow();
  const source = shimSource(BASE);
  assert.ok(!source.includes('</script'), 'it sits inside an inline script');
  vm.runInNewContext(source, { window: win });
  assert.equal(win.__DOSHY_BASE__, BASE);
  assert.equal(win.TURBOPACK_CHUNK_BASE_PATH, `${BASE}/_next/`);
  win.history.pushState(null, '', '/x');
});
