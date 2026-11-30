import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import { Readable } from 'node:stream';
import { after, before, test } from 'node:test';
import { createIngressServer, SUPERVISOR_IP } from './ingress-server.mjs';

const BASE = '/api/hassio_ingress/Xs3V-abc_123';
const INGRESS = { 'x-ingress-path': BASE, host: 'ha.example:8123' };
const MB = 1024 * 1024;

const PAGE = `<!DOCTYPE html><html><head><meta charSet="utf-8"/><script src="/_next/static/a.js" async=""></script></head><body><a href="/m/1">x</a></body></html>`;
const MANIFEST = JSON.stringify({ start_url: '/m/1', scope: '/', icons: [{ src: '/icon.svg' }] });

const sha = (buffer) => createHash('sha256').update(buffer).digest('hex');
const listen = (server) =>
  new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

let seen; // what the Doshy server last received
let upstream;
let front;
let frontPort;
let strictPort;
let deadPort;
let aborted;

before(async () => {
  upstream = http.createServer((req, res) => {
    seen = { method: req.method, url: req.url, headers: req.headers };
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/page') {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        etag: '"abc"',
        link: '</_next/static/f.woff2>; rel=preload',
        'set-cookie': ['a=1; Path=/api/guest/t; HttpOnly', 'b=2; Path=/'],
        'content-length': Buffer.byteLength(PAGE),
      });
      return void res.end(PAGE);
    }
    if (url.pathname === '/redirect') return void res.writeHead(307, { location: '/m/1' }).end();
    if (url.pathname === '/manifest.webmanifest')
      return void res.writeHead(200, { 'content-type': 'application/manifest+json' }).end(MANIFEST);
    if (url.pathname === '/headers')
      return void res
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify(req.headers));
    if (url.pathname === '/upload') {
      const hash = createHash('sha256');
      let bytes = 0;
      req.on('data', (chunk) => {
        bytes += chunk.length;
        hash.update(chunk);
      });
      req.on('end', () =>
        res
          .writeHead(201, { 'content-type': 'application/json' })
          .end(JSON.stringify({ bytes, sha: hash.digest('hex') })),
      );
      return;
    }
    if (url.pathname === '/download') {
      const body = Buffer.alloc(30 * MB, 7);
      return void res
        .writeHead(200, {
          'content-type': 'application/octet-stream',
          'content-length': body.length,
        })
        .end(body);
    }
    if (url.pathname === '/sse') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write('data: first\n\n');
      setTimeout(() => res.end('data: last\n\n'), 400);
      return;
    }
    if (url.pathname === '/endless') {
      res.writeHead(200, { 'content-type': 'text/plain' });
      const timer = setInterval(() => res.write('x'.repeat(1024)), 5);
      res.on('close', () => {
        clearInterval(timer);
        aborted = true;
      });
      return;
    }
    res.writeHead(404).end('nope');
  });
  upstream.on('upgrade', (req, socket) => {
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n',
    );
    socket.on('data', (data) => socket.write(data.toString().toUpperCase()));
    socket.on('end', () => socket.end());
    socket.on('error', () => undefined);
  });
  const upstreamPort = await listen(upstream);
  front = createIngressServer({ upstreamPort, allowAny: true, log: { error: () => undefined } });
  frontPort = await listen(front);
  const strict = createIngressServer({ upstreamPort, log: { error: () => undefined } });
  strictPort = await listen(strict);
  strict.unref();
  const dead = http.createServer();
  deadPort = await listen(dead);
  dead.close();
});

after(() => {
  front.close();
  upstream.close();
  front.closeAllConnections();
  upstream.closeAllConnections();
});

function request(port, { method = 'GET', path = '/', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path, headers, agent: false },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () =>
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }),
        );
      },
    );
    req.on('error', reject);
    if (body === undefined) req.end();
    else if (body instanceof Readable) body.pipe(req);
    else req.end(body);
  });
}

test('a page for ingress is rewritten, carries the shim, and loses its validators', async () => {
  const r = await request(frontPort, { path: '/page', headers: INGRESS });
  const html = r.body.toString();
  assert.equal(r.status, 200);
  assert.ok(html.includes(`<head><script>(function ingressShim(`));
  assert.ok(html.includes(`src="${BASE}/_next/static/a.js"`));
  assert.ok(html.includes(`<a href="${BASE}/m/1">`));
  assert.equal(Number(r.headers['content-length']), r.body.length);
  assert.equal(r.headers.etag, undefined);
  assert.equal(r.headers.link, `<${BASE}/_next/static/f.woff2>; rel=preload`);
  assert.deepEqual(r.headers['set-cookie'], [
    `a=1; Path=${BASE}/api/guest/t; HttpOnly`,
    `b=2; Path=${BASE}/`,
  ]);
});

test('without X-Ingress-Path nothing is changed: the same bytes and headers as the Doshy server', async () => {
  const r = await request(frontPort, { path: '/page' });
  assert.equal(r.body.toString(), PAGE);
  assert.equal(r.headers.etag, '"abc"');
  assert.equal(r.headers.link, '</_next/static/f.woff2>; rel=preload');
  assert.deepEqual(r.headers['set-cookie'], ['a=1; Path=/api/guest/t; HttpOnly', 'b=2; Path=/']);
});

test('redirects and manifests get the base', async () => {
  const redirect = await request(frontPort, { path: '/redirect', headers: INGRESS });
  assert.equal(redirect.status, 307);
  assert.equal(redirect.headers.location, `${BASE}/m/1`);
  const manifest = JSON.parse(
    (await request(frontPort, { path: '/manifest.webmanifest', headers: INGRESS })).body.toString(),
  );
  assert.equal(manifest.start_url, `${BASE}/m/1`);
  assert.equal(manifest.scope, `${BASE}/`);
  assert.equal(manifest.icons[0].src, `${BASE}/icon.svg`);
});

test('the Doshy server gets the request as sent, with identity encoding and no hop-by-hop headers', async () => {
  const r = await request(frontPort, {
    path: '/headers?x=1',
    headers: {
      ...INGRESS,
      'accept-encoding': 'gzip, br',
      connection: 'keep-alive',
      'x-forwarded-proto': 'https',
      cookie: 'k=v',
    },
  });
  assert.equal(
    seen.url,
    '/headers?x=1',
    'the path is forwarded as it came: the Supervisor already removed the prefix',
  );
  const got = JSON.parse(r.body.toString());
  assert.equal(got.host, 'ha.example:8123');
  assert.equal(got['accept-encoding'], 'identity');
  assert.equal(got['x-forwarded-proto'], 'https');
  assert.equal(got['x-ingress-path'], BASE);
  assert.equal(got.cookie, 'k=v');
});

test('a path that starts with two slashes (the Supervisor opens an add-on with ingress_entry "/" at <token>//) reaches the Doshy server as one', async () => {
  const r = await request(frontPort, { path: '//headers?x=1', headers: INGRESS });
  assert.equal(r.status, 200);
  assert.equal(seen.url, '/headers?x=1');
  await request(frontPort, { path: '//', headers: INGRESS });
  assert.equal(seen.url, '/');
  await request(frontPort, { path: '/a//b', headers: INGRESS });
  assert.equal(seen.url, '/a//b', 'only the start is changed');
});

test('Origin and Host of a same-origin browser request agree for the same-origin check, whatever the proxy did to Host', async () => {
  const proxied = {
    ...INGRESS,
    host: 'homeassistant.local:8123',
    'x-forwarded-host': 'proxy.internal',
  };
  const same = JSON.parse(
    (
      await request(frontPort, {
        path: '/headers',
        headers: { ...proxied, origin: 'https://ha.example', 'sec-fetch-site': 'same-origin' },
      })
    ).body.toString(),
  );
  assert.equal(same['x-forwarded-host'], 'ha.example');
  const cross = JSON.parse(
    (
      await request(frontPort, {
        path: '/headers',
        headers: { ...proxied, origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' },
      })
    ).body.toString(),
  );
  assert.equal(cross['x-forwarded-host'], 'proxy.internal');
  const direct = JSON.parse(
    (
      await request(frontPort, {
        path: '/headers',
        headers: { host: 'x:1', origin: 'https://ha.example', 'sec-fetch-site': 'same-origin' },
      })
    ).body.toString(),
  );
  assert.equal(
    direct['x-forwarded-host'],
    undefined,
    'a request that is not through ingress is not touched',
  );
});

test('a bad X-Ingress-Path is refused', async () => {
  const r = await request(frontPort, {
    path: '/page',
    headers: { 'x-ingress-path': '/evil"><script>' },
  });
  assert.equal(r.status, 400);
});

test('only the Supervisor may connect unless allowAny is set', () => {
  assert.equal(SUPERVISOR_IP, '172.30.32.2');
  return request(strictPort, { path: '/page', headers: INGRESS }).then((r) => {
    assert.equal(r.status, 403);
    assert.ok(!r.body.toString().includes('Doshy'), 'nothing of the app');
  });
});

test('an upload of 24 MB arrives complete, streamed', async () => {
  const data = randomBytes(24 * MB);
  const r = await request(frontPort, {
    method: 'POST',
    path: '/upload',
    headers: {
      ...INGRESS,
      'content-type': 'application/vnd.sqlite3',
      'content-length': data.length,
    },
    body: Readable.from([data.subarray(0, 5 * MB), data.subarray(5 * MB)]),
  });
  assert.equal(r.status, 201);
  assert.deepEqual(JSON.parse(r.body.toString()), { bytes: data.length, sha: sha(data) });
});

test('an upload without a length (chunked) arrives complete too', async () => {
  const data = randomBytes(12 * MB);
  const r = await request(frontPort, {
    method: 'POST',
    path: '/upload',
    headers: { ...INGRESS, 'transfer-encoding': 'chunked' },
    body: Readable.from([data]),
  });
  assert.deepEqual(JSON.parse(r.body.toString()), { bytes: data.length, sha: sha(data) });
});

test('a download of 30 MB keeps its length and bytes', async () => {
  const r = await request(frontPort, { path: '/download', headers: INGRESS });
  assert.equal(r.body.length, 30 * MB);
  assert.equal(Number(r.headers['content-length']), 30 * MB);
  assert.ok(r.body.every((byte) => byte === 7));
});

test('an event stream is passed on as it is written, not at its end', async () => {
  const started = Date.now();
  const timings = await new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port: frontPort, path: '/sse', headers: INGRESS, agent: false },
      (res) => {
        const seenAt = [];
        res.on('data', (chunk) => seenAt.push([chunk.toString(), Date.now() - started]));
        res.on('end', () => resolve({ seenAt, type: res.headers['content-type'] }));
      },
    );
    req.on('error', reject).end();
  });
  assert.equal(timings.type, 'text/event-stream');
  assert.equal(timings.seenAt[0][0], 'data: first\n\n');
  assert.ok(timings.seenAt[0][1] < 300, `first event after ${timings.seenAt[0][1]} ms`);
  assert.equal(timings.seenAt.at(-1)[0], 'data: last\n\n');
});

test('a browser that goes away stops the transfer upstream', async () => {
  aborted = false;
  await new Promise((resolve) => {
    const req = http.request(
      { host: '127.0.0.1', port: frontPort, path: '/endless', headers: INGRESS, agent: false },
      (res) => {
        res.once('data', () => {
          req.destroy();
          resolve();
        });
      },
    );
    req.on('error', () => undefined).end();
  });
  for (let i = 0; i < 50 && !aborted; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(aborted, true);
});

test('a WebSocket upgrade is piped both ways', async () => {
  const echoed = await new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1',
      port: frontPort,
      path: '/socket',
      headers: { ...INGRESS, connection: 'Upgrade', upgrade: 'websocket' },
      agent: false,
    });
    req.on('upgrade', (res, socket) => {
      assert.equal(res.statusCode, 101);
      socket.once('data', (data) => {
        socket.destroy();
        resolve(data.toString());
      });
      socket.write('ping from the browser');
    });
    req.on('error', reject).end();
  });
  assert.equal(echoed, 'PING FROM THE BROWSER');
});

test('a Doshy server that is not there answers 502, not a crash', async () => {
  const lonely = createIngressServer({
    upstreamPort: deadPort,
    allowAny: true,
    log: { error: () => undefined },
  });
  const port = await listen(lonely);
  const r = await request(port, { path: '/page', headers: INGRESS });
  assert.equal(r.status, 502);
  lonely.close();
});
