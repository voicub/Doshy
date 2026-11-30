#!/usr/bin/env node
// A stand-in for Home Assistant plus the Supervisor, to try the ingress front server without them (docs/home-assistant.md, "Trying ingress without Home Assistant").
//   node scripts/ingress-simulator.mjs --port 3201 --target 127.0.0.1:8099 [--token abc123] [--log /tmp/ingress.ndjson] [--proto https]
// Home Assistant core and Supervisor behaviour (scripts/ingress-simulator-ha.mjs) is switched on by `--sessions`: ingress paths then need an `ingress_session` cookie
// (401 without), sessions are made by the websocket commands the real frontend uses (POST /__sim/ws here), `/dashboard?cards=[...]` and `/panel?url=...` are fake
// Lovelace and iframe panel pages that load the real doshy-card.js, and `--supervisor-port` runs a fake Supervisor (`--slug`, `--supervisor-token`).
//   --sessions [--ha new|old] [--user admin|user] [--direct 127.0.0.1:3200 [--direct-url http://192.168.1.5:3200]] [--session-ms 900000] [--supervisor-port 3204] [--slug a0b1c2d3_doshy] [--supervisor-token sim] [--cert c.pem --key k.pem]
//   [--supervisor-shape double|plain] [--integration '{"use_ingress": true}' [--integration-url http://doshy.test:3200 --resolve doshy.test=127.0.0.1]]: the real integration code answers doshy/config (docs/home-assistant.md)
//   GET /__sim/control?supervisor=down|up switches the fake Supervisor; dashboard page parameters: ingress=0, refuse=1, legacy=1, cardv=<version>.
// Like the real ones it answers `/api/hassio_ingress/<token>/<path>` by forwarding `/<path>` to the add-on (prefix stripped, `X-Ingress-Path`, `X-Forwarded-*` added,
// `Accept-Encoding` dropped, uploads streamed, WebSocket piped), and unlike a forgiving server it answers 404 to every other path: a URL of the app that forgot the prefix
// shows up as a `leak` line. `/` is a page with the app in an iframe, the way the sidebar shows it. Every request is one JSON line (stdout, and `--log`).
import { appendFileSync, readFileSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { createHaSimulator } from './ingress-simulator-ha.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const flag = (name) => process.argv.includes(`--${name}`);
const port = Number(arg('port', '3201'));
const [targetHost, targetPort] = arg('target', '127.0.0.1:8099').split(':');
const token = arg('token', 'simulatedtoken0123456789abcdefghijklmnopqrstuv');
const tls = arg('cert', '')
  ? { cert: readFileSync(arg('cert', '')), key: readFileSync(arg('key', '')) }
  : null;
const proto = arg('proto', tls ? 'https' : 'http');
const logFile = arg('log', '');
const prefix = `/api/hassio_ingress/${token}`;
const slug = arg('slug', 'a0b1c2d3_doshy');
/**
 * `--integration '{"use_ingress": true}'` starts the real integration code (scripts/ingress-integration.py) against the Doshy server at `--direct`; the fake Home Assistant forwards
 * `doshy/config` and `doshy/diagnostics` to it. Its stderr (what it asked Doshy, its retry timers) is logged as `integration` lines.
 */
function startIntegration() {
  const child = spawn(
    'python3',
    [
      new URL('./ingress-integration.py', import.meta.url).pathname,
      '--url',
      arg('integration-url', `http://${arg('direct', '127.0.0.1:3200')}`),
      '--options',
      arg('integration', '{}'),
      '--resolve',
      arg('resolve', ''),
    ],
    { stdio: ['pipe', 'pipe', 'pipe'] },
  );
  const waiting = new Map();
  let id = 0;
  createInterface({ input: child.stdout }).on('line', (line) => {
    const reply = JSON.parse(line);
    if (reply.event) return log({ kind: 'integration', event: reply.event });
    waiting.get(reply.id)?.(reply);
    waiting.delete(reply.id);
  });
  createInterface({ input: child.stderr }).on('line', (line) =>
    log({ kind: 'integration', note: line }),
  );
  return {
    child,
    ask: (message) =>
      new Promise((resolve) => {
        const n = ++id;
        waiting.set(n, resolve);
        child.stdin.write(`${JSON.stringify({ ...message, id: n })}\n`);
      }),
  };
}
const integration = flag('sessions') && arg('integration', '') ? startIntegration() : null;
process.on('exit', () => integration?.child.kill());
const ha = flag('sessions')
  ? createHaSimulator({
      integration,
      supervisorShape: arg('supervisor-shape', 'double'),
      prefix,
      slug,
      flavor: arg('ha', 'new'),
      admin: arg('user', 'admin') === 'admin',
      direct: arg('direct', '127.0.0.1:3200'),
      directUrl: arg('direct-url', undefined),
      supervisorToken: arg('supervisor-token', 'sim'),
      sessionMs: Number(arg('session-ms', 15 * 60 * 1000)),
      log: (entry) => log(entry),
    })
  : null;

const HOP_BY_HOP = [
  'connection',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'accept-encoding',
  'expect',
];

function log(entry) {
  const line = JSON.stringify({ t: new Date().toISOString(), ...entry });
  console.log(line);
  if (logFile) appendFileSync(logFile, `${line}\n`);
}

const shell = (src) => `<!doctype html><meta charset="utf-8"><title>Simulated Home Assistant</title>
<body style="margin:0;background:#111"><iframe id="panel" src="${prefix}/${src}" style="border:0;width:100vw;height:100vh" allow="fullscreen"></iframe>`;

/** `/x?y` under the prefix -> `/x?y` for the add-on; null when the path is not under it. */
function strip(url) {
  if (url === prefix) return '/';
  if (!url.startsWith(`${prefix}/`) && !url.startsWith(`${prefix}?`)) return null;
  const rest = url.slice(prefix.length);
  return rest.startsWith('?') ? `/${rest}` : rest;
}

const forwarded = (req) => {
  const headers = { ...req.headers };
  for (const name of HOP_BY_HOP) delete headers[name];
  const peer = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  headers['x-ingress-path'] = prefix;
  headers['x-forwarded-prefix'] = prefix;
  headers['x-hass-source'] = 'core.ingress';
  headers['x-forwarded-for'] = headers['x-forwarded-for']
    ? `${headers['x-forwarded-for']}, ${peer}`
    : peer;
  headers['x-forwarded-host'] ??= req.headers.host;
  headers['x-forwarded-proto'] ??= proto;
  return headers;
};

const handler = (req, res) => {
  const started = Date.now();
  const done = (kind, status, extra = {}) =>
    log({ kind, method: req.method, url: req.url, status, ms: Date.now() - started, ...extra });
  req.on('error', () => res.destroy());
  res.on('error', () => undefined);
  const url = req.url ?? '/';
  if (ha?.handle(req, res, done)) return;

  if (url === '/' || url.startsWith('/?')) {
    const body = shell(new URLSearchParams(url.slice(2)).get('src') ?? '');
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body);
    return done('shell', 200);
  }
  if (url === '/favicon.ico') {
    res.writeHead(204).end();
    return done('shell', 204);
  }
  const path = strip(url);
  if (path === null) {
    res
      .writeHead(404, { 'content-type': 'text/plain' })
      .end('Not Found (this is Home Assistant, not the add-on)');
    return done('leak', 404, { referer: req.headers.referer ?? '' });
  }
  if (ha && !ha.authorize(req)) {
    res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' }).end('401: Unauthorized');
    return done('denied', 401, { reason: 'no valid ingress_session cookie' });
  }
  const up = http.request(
    {
      host: targetHost,
      port: Number(targetPort),
      method: req.method,
      path,
      headers: forwarded(req),
      agent: false,
    },
    (ures) => {
      const headers = { ...ures.headers };
      delete headers.connection;
      delete headers['keep-alive'];
      res.writeHead(ures.statusCode ?? 502, headers);
      ures.pipe(res);
      ures.on('end', () =>
        done('ok', ures.statusCode, { bytes: Number(ures.headers['content-length'] ?? -1) }),
      );
      ures.on('error', () => res.destroy());
    },
  );
  up.on('error', (e) => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('502: Bad Gateway'); // aiohttp's text for HTTPBadGateway, which is what Home Assistant's ingress view answers when the add-on is down
    done('error', 502, { error: e.message });
  });
  res.on('close', () => up.destroy());
  req.pipe(up);
};
const server = tls ? https.createServer(tls, handler) : http.createServer(handler);

server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  const path = strip(req.url ?? '/');
  if (path === null) {
    socket.end('HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\n\r\n');
    return log({ kind: 'leak', method: 'UPGRADE', url: req.url, status: 404 });
  }
  if (ha && !ha.authorize(req)) {
    socket.end('HTTP/1.1 401 Unauthorized\r\ncontent-length: 0\r\n\r\n');
    return log({ kind: 'denied', method: 'UPGRADE', url: req.url, status: 401 });
  }
  const headers = { ...forwarded(req), connection: 'Upgrade', upgrade: req.headers.upgrade };
  for (const name of ['sec-websocket-key', 'sec-websocket-version', 'sec-websocket-protocol']) {
    if (req.headers[name]) headers[name] = req.headers[name];
  }
  const up = http.request({
    host: targetHost,
    port: Number(targetPort),
    method: 'GET',
    path,
    headers,
    agent: false,
  });
  up.on('upgrade', (ures, upSocket, upHead) => {
    upSocket.on('error', () => upSocket.destroy());
    const lines = [`HTTP/1.1 ${ures.statusCode} ${ures.statusMessage}`];
    for (let i = 0; i < ures.rawHeaders.length; i += 2)
      lines.push(`${ures.rawHeaders[i]}: ${ures.rawHeaders[i + 1]}`);
    socket.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (upHead.length) socket.write(upHead);
    if (head.length) upSocket.write(head);
    upSocket.pipe(socket);
    socket.pipe(upSocket);
    socket.on('close', () => upSocket.destroy());
    upSocket.on('close', () => socket.destroy());
    log({ kind: 'ok', method: 'UPGRADE', url: req.url, status: ures.statusCode });
  });
  up.on('response', (ures) => {
    socket.end(`HTTP/1.1 ${ures.statusCode} ${ures.statusMessage}\r\ncontent-length: 0\r\n\r\n`);
    log({ kind: 'ok', method: 'UPGRADE', url: req.url, status: ures.statusCode });
  });
  up.on('error', () => socket.end('HTTP/1.1 502 Bad Gateway\r\ncontent-length: 0\r\n\r\n'));
  up.end();
});

server.listen(port, '127.0.0.1', () => {
  console.log(
    `simulated Home Assistant on ${proto}://localhost:${port}/ (ingress path ${prefix}, add-on at ${targetHost}:${targetPort}${ha ? ', sessions required' : ''})`,
  );
});
if (ha && arg('supervisor-port', '')) ha.listenSupervisor(Number(arg('supervisor-port', '')));
