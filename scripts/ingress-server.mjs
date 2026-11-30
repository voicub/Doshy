// The ingress front server of the Home Assistant add-on. The Supervisor forwards a user's requests for `/api/hassio_ingress/<token>/<path>` to this server as `/<path>`
// (prefix removed, header `X-Ingress-Path: /api/hassio_ingress/<token>` added). It passes them on to the Doshy server on this machine and changes only what has to change
// for the app to work under that prefix (scripts/ingress-rewrite.mjs: pages, manifest, redirects, cookie paths; scripts/ingress-shim.mjs: the script that runs in the page).
// Everything else, and every request that does not come through ingress (port 3000), is untouched. Uploads and downloads stream; WebSocket upgrades are piped.
// Started in the same process as the Doshy server by `node --import ./scripts/ingress-start.mjs server.js` (docker-entrypoint.sh, add-on only). docs/home-assistant.md.
import http from 'node:http';
import {
  forwardedHost,
  ingressBase,
  rewriteHtml,
  rewriteLocation,
  rewriteLink,
  rewriteManifest,
  rewriteSetCookie,
} from './ingress-rewrite.mjs';
import { shimSource } from './ingress-shim.mjs';

/** Home Assistant's documentation: "your web server only ever sees requests from the Supervisor, at 172.30.32.2". */
export const SUPERVISOR_IP = '172.30.32.2';

// Per hop: they describe the connection to the Supervisor, not the one to the Doshy server.
const HOP_BY_HOP = [
  'connection',
  'keep-alive',
  'proxy-connection',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'expect',
];
// The Supervisor's HTTP client keeps connections for 15 s; a server that closes idle ones sooner (Node: 5 s) now and then gets a request on a connection it just closed.
const KEEP_ALIVE_MS = 120_000;

const peerOf = (socket) => (socket.remoteAddress ?? '').replace(/^::ffff:/, '');

/**
 * `//` becomes `/`. The Supervisor builds the add-on's address as `/api/hassio_ingress/<token>/` plus the add-on's `ingress_entry`, so an add-on with `ingress_entry: /`
 * is opened at `.../<token>//` and reaches this server as `//` (supervisor/api/ingress.py puts `/` and the rest of the path after the port).
 */
const cleanPath = (url) => url.replace(/^\/{2,}/, '/');

function plain(res, status, text) {
  if (res.headersSent) return void res.destroy();
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'content-length': Buffer.byteLength(text),
    'cache-control': 'no-store',
  });
  res.end(text);
}

/** The status line and headers of an answer, as raw bytes (for the socket of an upgrade). */
const rawHead = (status, message, rawHeaders) => {
  const lines = [`HTTP/1.1 ${status} ${message}`];
  for (let i = 0; i < rawHeaders.length; i += 2)
    lines.push(`${rawHeaders[i]}: ${rawHeaders[i + 1]}`);
  return `${lines.join('\r\n')}\r\n\r\n`;
};

/**
 * The server for ingress. `upstreamPort` is the Doshy (Next.js) server; `allowAny` lifts the Supervisor-only rule (the simulator and the tests connect from 127.0.0.1).
 * It never throws into the process it runs in (that process is also the Doshy server): every stream has an error listener.
 */
export function createIngressServer({
  upstreamPort,
  upstreamHost = '127.0.0.1',
  allowAny = false,
  log = console,
}) {
  const shims = new Map();
  const shimFor = (base) => {
    if (!shims.has(base)) shims.set(base, shimSource(base));
    return shims.get(base);
  };
  const allowed = (req) => allowAny || peerOf(req.socket) === SUPERVISOR_IP;

  /** Answer from the Doshy server -> answer to the browser. */
  function relay(req, res, ures, base) {
    const headers = { ...ures.headers };
    for (const name of ['connection', 'keep-alive', 'transfer-encoding']) delete headers[name];
    const type = String(headers['content-type'] ?? '');
    const kind =
      !base || req.method === 'HEAD' || headers['content-encoding']
        ? null
        : /^text\/html/i.test(type)
          ? 'html'
          : /manifest\+json/i.test(type)
            ? 'manifest'
            : null;
    if (base) {
      const hosts = [req.headers.host, req.headers['x-forwarded-host']]
        .filter(Boolean)
        .map((h) => String(h).toLowerCase());
      if (headers.location) headers.location = rewriteLocation(headers.location, base, hosts);
      if (headers.link) headers.link = rewriteLink(headers.link, base);
      if (headers['set-cookie'])
        headers['set-cookie'] = headers['set-cookie'].map((c) => rewriteSetCookie(c, base));
    }
    if (!kind) {
      res.writeHead(ures.statusCode, ures.statusMessage, headers);
      ures.pipe(res);
      return;
    }
    // A page or a manifest: small, and has to be changed as a whole. The validators describe the unchanged text, so they go.
    const chunks = [];
    ures.on('data', (chunk) => chunks.push(chunk));
    ures.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      const body = Buffer.from(
        kind === 'html' ? rewriteHtml(text, base, shimFor(base)) : rewriteManifest(text, base),
      );
      delete headers.etag;
      delete headers['last-modified'];
      headers['content-length'] = body.length;
      res.writeHead(ures.statusCode, ures.statusMessage, headers);
      res.end(body);
    });
  }

  function onRequest(req, res) {
    res.on('error', () => undefined);
    req.on('error', () => res.destroy());
    if (!allowed(req))
      return plain(res, 403, 'This port answers only to the Home Assistant Supervisor.');
    const base = ingressBase(req.headers['x-ingress-path']);
    if (base === null) return plain(res, 400, 'Not an ingress path.');
    const headers = { ...req.headers, 'accept-encoding': 'identity' };
    for (const name of HOP_BY_HOP) delete headers[name];
    const host = base ? forwardedHost(req.headers) : undefined;
    if (host !== undefined) headers['x-forwarded-host'] = host;
    // `agent: false`: one connection per request, so no keep-alive race with the Doshy server's own idle timeout.
    const up = http.request(
      {
        host: upstreamHost,
        port: upstreamPort,
        method: req.method,
        path: cleanPath(req.url),
        headers,
        agent: false,
      },
      (ures) => {
        ures.on('error', () => res.destroy());
        relay(req, res, ures, base);
      },
    );
    up.on('error', (e) => {
      log.error(`ingress: Doshy server not answering: ${e.message}`);
      plain(res, 502, 'Doshy is not answering yet. Try again in a moment.');
    });
    res.on('close', () => up.destroy()); // the browser went away: stop the upload or the download
    req.pipe(up);
  }

  function onUpgrade(req, socket, head) {
    socket.on('error', () => socket.destroy());
    const refuse = (status, message) => {
      socket.end(`HTTP/1.1 ${status} ${message}\r\nconnection: close\r\ncontent-length: 0\r\n\r\n`);
    };
    if (!allowed(req)) return refuse(403, 'Forbidden');
    const up = http.request({
      host: upstreamHost,
      port: upstreamPort,
      method: req.method,
      path: cleanPath(req.url),
      headers: req.headers,
      agent: false,
    });
    up.on('upgrade', (ures, upSocket, upHead) => {
      upSocket.on('error', () => upSocket.destroy());
      socket.write(rawHead(ures.statusCode, ures.statusMessage, ures.rawHeaders));
      if (upHead.length) socket.write(upHead);
      if (head.length) upSocket.write(head);
      upSocket.pipe(socket);
      socket.pipe(upSocket);
      socket.on('close', () => upSocket.destroy());
      upSocket.on('close', () => socket.destroy());
    });
    up.on('response', (ures) => {
      // The Doshy server did not upgrade (a plain answer): tell the browser as it is.
      socket.write(rawHead(ures.statusCode, ures.statusMessage, ures.rawHeaders));
      ures.on('error', () => socket.destroy());
      ures.pipe(socket);
    });
    up.on('error', () => refuse(502, 'Bad Gateway'));
    up.end();
  }

  const server = http.createServer(onRequest);
  server.keepAliveTimeout = KEEP_ALIVE_MS;
  server.headersTimeout = KEEP_ALIVE_MS + 5000;
  server.on('upgrade', onUpgrade);
  server.on('clientError', (_err, socket) => socket.destroy());
  return server;
}

/** Listen on `DOSHY_INGRESS_PORT` (8099, the Supervisor's default `ingress_port`) for the Doshy server on `PORT`. A failure is logged, never fatal: port 3000 keeps working. */
export function startIngress(env = process.env, log = console) {
  const port = Number(env.DOSHY_INGRESS_PORT) || 8099;
  const server = createIngressServer({
    upstreamPort: Number(env.PORT) || 3000,
    allowAny: env.DOSHY_INGRESS_ALLOW_ANY === '1',
    log,
  });
  server.on('error', (e) => log.error(`ingress: cannot listen on port ${port}: ${e.message}`));
  server.listen(port, '0.0.0.0', () =>
    log.log(`ingress: listening on port ${port} for the Supervisor`),
  );
  return server;
}
