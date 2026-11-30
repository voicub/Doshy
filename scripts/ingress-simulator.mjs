#!/usr/bin/env node
// A stand-in for Home Assistant plus the Supervisor, to try the ingress front server without them (docs/home-assistant.md, "Trying ingress without Home Assistant").
//   node scripts/ingress-simulator.mjs --port 3201 --target 127.0.0.1:8099 [--token abc123] [--log /tmp/ingress.ndjson] [--proto https]
// Like the real ones it answers `/api/hassio_ingress/<token>/<path>` by forwarding `/<path>` to the add-on (prefix stripped, `X-Ingress-Path`, `X-Forwarded-*` added,
// `Accept-Encoding` dropped, uploads streamed, WebSocket piped), and unlike a forgiving server it answers 404 to every other path: a URL of the app that forgot the prefix
// shows up as a `leak` line. `/` is a page with the app in an iframe, the way the sidebar shows it. Every request is one JSON line (stdout, and `--log`).
import { appendFileSync } from 'node:fs';
import http from 'node:http';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const port = Number(arg('port', '3201'));
const [targetHost, targetPort] = arg('target', '127.0.0.1:8099').split(':');
const token = arg('token', 'simulatedtoken0123456789abcdefghijklmnopqrstuv');
const proto = arg('proto', 'http');
const logFile = arg('log', '');
const prefix = `/api/hassio_ingress/${token}`;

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

const server = http.createServer((req, res) => {
  const started = Date.now();
  const done = (kind, status, extra = {}) =>
    log({ kind, method: req.method, url: req.url, status, ms: Date.now() - started, ...extra });
  req.on('error', () => res.destroy());
  res.on('error', () => undefined);
  const url = req.url ?? '/';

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
    res.end(`Bad Gateway: ${e.message}`);
    done('error', 502, { error: e.message });
  });
  res.on('close', () => up.destroy());
  req.pipe(up);
});

server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  const path = strip(req.url ?? '/');
  if (path === null) {
    socket.end('HTTP/1.1 404 Not Found\r\ncontent-length: 0\r\n\r\n');
    return log({ kind: 'leak', method: 'UPGRADE', url: req.url, status: 404 });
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
    `simulated Home Assistant on http://localhost:${port}/ (ingress path ${prefix}, add-on at ${targetHost}:${targetPort})`,
  );
});
