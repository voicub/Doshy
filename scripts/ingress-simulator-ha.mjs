// The Home Assistant core and Supervisor parts of scripts/ingress-simulator.mjs (docs/home-assistant.md, "Trying ingress without Home Assistant"): the ingress
// session, the fake dashboard and iframe panel pages that load the real doshy-card.js, and a fake Supervisor for `GET /addons/self/info`.
// What it copies, from the sources (home-assistant/core homeassistant/components/hassio/websocket_api.py and ingress.py, supervisor/ingress.py and api/ingress.py):
//   - sessions are made by websocket commands, not by REST (`/api/hassio/ingress/session` does not exist in core): `supervisor/ingress/session` { slug } and
//     `supervisor/ingress/validate_session` { session } (new Home Assistant, any user for an add-on whose panel is not admin only), or the generic
//     `supervisor/api` { endpoint, method, data } (old Home Assistant: any user; new: administrators only). The browser's `hass.callWS` is a POST to /__sim/ws here.
//   - a session lives 15 minutes after its last use (every proxied request and every validate counts); an ingress path without a valid `ingress_session`
//     cookie answers `401: Unauthorized` (aiohttp's text), with a valid one the request goes through.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WWW = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'custom_components',
  'doshy',
  'www',
);
const TYPES = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8' };
const SESSION_MS = 15 * 60 * 1000; // the Supervisor's own (supervisor/ingress.py); `--session-ms` shortens it to watch an expiry

const cookieOf = (req, name) => {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return value.join('=');
  }
  return '';
};

const escapeHtml = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The page every simulated Home Assistant screen starts with: a `home-assistant` element holding `hass`, and the card module loaded like an extra module. */
const page = (
  title,
  body,
  script,
) => `<!doctype html><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<body style="margin:0;background:#1c1c1c;color:#eee;font-family:system-ui,sans-serif">
<home-assistant style="display:block"></home-assistant>
<script>
// ?ingress=0: the integration answers with Doshy's own address (no add-on, or the option is off); ?refuse=1: Home Assistant refuses to make an ingress session
const passed = new URLSearchParams(location.search);
const ingressQuery = '?' + ['ingress', 'refuse', 'legacy'].filter((k) => passed.has(k)).map((k) => k + '=' + passed.get(k)).join('&');
const hass = {
  themes: { darkMode: true },
  callWS: (msg) =>
    fetch('/__sim/ws' + ingressQuery, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg) })
      .then((r) => r.json())
      .then((j) => (j.success ? j.result : Promise.reject(j.error))),
};
customElements.define('ha-card', class extends HTMLElement { constructor() { super(); this.style.display = 'block'; this.style.border = '1px solid #444'; this.style.borderRadius = '12px'; } });
const root = document.querySelector('home-assistant');
root.hass = hass; // what the real frontend element holds, and what the bridge page and the card's session keeper look for
${body}
</script>
<script type="module">
await import('/doshy-card/doshy-card.js?v=' + (passed.get('cardv') ?? '0.4.2')); // the extra module of the integration, with its version on it (the cardv parameter plays a browser that kept an old file)
${script}
</script>`;

/**
 * `options`: `prefix` (`/api/hassio_ingress/<token>`), `slug`, `flavor` (`new` or `old` Home Assistant), `admin` (the simulated user is an administrator),
 * `direct` (`host:port` of the Doshy server whose `/api/index` plays the integration's answer; `directUrl`: the address the integration reports to the browser, `http://<direct>` unless a test needs a non-loopback host name), `supervisorToken`, `log(entry)`.
 * `integration` (`{ ask(message) }`, from scripts/ingress-integration.py): the real integration code answers `doshy/config` and `doshy/diagnostics`; without it the answer is made here in the shape of
 * integration 0.4.1 (no reason, no problem text), and `?legacy=1` asks for that shape even with it. `supervisorShape`: `double` (the real Supervisor's `ingress_url` for `ingress_entry: /`, ends in two
 * slashes) or `plain`. The fake Supervisor can be switched with `GET /__sim/control?supervisor=down|up`.
 */
export function createHaSimulator({
  prefix,
  slug,
  flavor,
  admin,
  direct,
  directUrl = `http://${direct}`,
  supervisorToken,
  log,
  sessionMs = SESSION_MS,
  now = Date.now,
  integration = null,
  supervisorShape = 'double',
}) {
  const sessions = new Map(); // session -> expiry (ms)
  const control = { supervisor: 'up' };

  const alive = (session) => (sessions.get(session) ?? 0) > now();
  const touch = (session) => sessions.set(session, now() + sessionMs);

  /** Sliding window: a request with a valid cookie extends the session, as in the Supervisor. Null when the cookie is missing, unknown or expired. */
  function authorize(req) {
    const session = cookieOf(req, 'ingress_session');
    if (!alive(session)) return false;
    touch(session);
    return true;
  }

  async function command(msg, useIngress, refuse, legacy) {
    const fail = (code, message = code) => ({ success: false, error: { code, message } });
    const ok = (result = null) => ({ success: true, result });
    const dedicated = flavor === 'new';
    switch (msg.type) {
      case 'supervisor/ingress/session':
        if (!dedicated) return fail('unknown_command', 'Unknown command.');
        if (msg.slug !== slug) return fail('unknown_error', `no add-on ${msg.slug}`);
        return create();
      case 'supervisor/ingress/validate_session':
        if (!dedicated) return fail('unknown_command', 'Unknown command.');
        return alive(msg.session)
          ? (touch(msg.session), ok())
          : fail('unknown_error', 'Ingress session is not valid');
      case 'supervisor/api':
        if (dedicated && !admin) return fail('unauthorized', 'Unauthorized');
        if (msg.endpoint === '/ingress/session') return create();
        if (msg.endpoint === '/ingress/validate_session')
          return alive(msg.data?.session)
            ? (touch(msg.data.session), ok())
            : fail('unknown_error', 'Ingress session is not valid');
        return fail('unknown_error', 'unsupported in the simulator');
      case 'doshy/config':
      case 'doshy/diagnostics': {
        if (integration && !legacy) {
          const reply = await integration.ask(msg);
          return reply.error ? { success: false, error: reply.error } : ok(reply.result);
        }
        return msg.type === 'doshy/config'
          ? ok(await doshyConfig(useIngress))
          : fail('unknown_command', 'Unknown command.');
      }
      default:
        return fail('unknown_command', 'Unknown command.');
    }
    function create() {
      if (refuse) return fail('unauthorized', 'Unauthorized');
      const session = randomBytes(64).toString('hex');
      touch(session);
      return ok({ session });
    }
  }

  /** What the integration answers (custom_components/doshy/dashboards.py `config_answer`), from the Doshy server's real `/api/index`. */
  async function doshyConfig(useIngress) {
    const index = await new Promise((resolve) => {
      http
        .get(
          {
            host: direct.split(':')[0],
            port: Number(direct.split(':')[1]),
            path: '/api/index',
            headers: { 'x-housey-test': 'ingresssim01' },
          },
          (res) => {
            let body = '';
            res.on('data', (chunk) => (body += chunk));
            res.on('end', () => resolve(JSON.parse(body || '{}')));
          },
        )
        .on('error', () => resolve({}));
    });
    const path =
      useIngress && /^\/api\/hassio_ingress\/[A-Za-z0-9_-]+$/.test(index.ingress ?? '')
        ? index.ingress
        : null;
    return {
      url: path ?? directUrl,
      ingress: path !== null,
      direct: directUrl,
      slug: path ? (index.addonSlug ?? null) : null,
    };
  }

  const iframeBody = (url) => `const frame = document.createElement('iframe');
frame.id = 'panel';
frame.setAttribute('sandbox', 'allow-forms allow-popups allow-pointer-lock allow-same-origin allow-scripts allow-modals allow-downloads');
frame.style.cssText = 'border:0;width:100vw;height:100vh;display:block';
frame.src = ${JSON.stringify(url)};
root.append(frame);`;

  const cardsBody = (cards) => `window.cards = ${JSON.stringify(cards)};
const row = document.createElement('div');
row.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(420px,1fr));gap:12px;padding:12px';
root.append(row);`;
  const cardsScript = `for (const config of window.cards) {
  const card = document.createElement('doshy-card');
  card.setConfig(config);
  card.hass = hass;
  row.append(card);
}`;

  /** Answers the simulator's own paths; false for everything else. */
  function handle(req, res, done) {
    const url = new URL(req.url ?? '/', 'http://sim');
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
      res.end(body);
      done('sim', status);
    };
    if (url.pathname === '/__sim/ws' && req.method === 'POST') {
      let raw = '';
      req.on('data', (chunk) => (raw += chunk));
      req.on('end', async () => {
        let msg = {};
        let reply;
        try {
          msg = JSON.parse(raw);
          reply = await command(
            msg,
            url.searchParams.get('ingress') !== '0',
            url.searchParams.get('refuse') === '1',
            url.searchParams.get('legacy') === '1',
          );
        } catch {
          reply = { success: false, error: { code: 'invalid_format', message: 'bad message' } };
        }
        log({
          kind: 'ws',
          method: 'WS',
          url: msg.type,
          status: reply.success ? 200 : 400,
          error: reply.error?.code,
        });
        send(200, 'application/json', JSON.stringify(reply));
      });
      return true;
    }
    if (url.pathname === '/dashboard') {
      const cards = JSON.parse(url.searchParams.get('cards') ?? '[{}]');
      send(
        200,
        'text/html; charset=utf-8',
        page('Simulated dashboard', cardsBody(cards), cardsScript),
      );
      return true;
    }
    if (url.pathname === '/panel') {
      send(
        200,
        'text/html; charset=utf-8',
        page('Simulated panel', iframeBody(url.searchParams.get('url') ?? '/'), ''),
      );
      return true;
    }
    if (url.pathname === '/__sim/control') {
      const mode = url.searchParams.get('supervisor');
      if (mode === 'up' || mode === 'down') control.supervisor = mode;
      send(200, 'application/json', JSON.stringify(control));
      return true;
    }
    if (url.pathname === '/__sim/sessions') {
      send(
        200,
        'application/json',
        JSON.stringify({ live: [...sessions.keys()].filter(alive).length, total: sessions.size }),
      );
      return true;
    }
    if (url.pathname.startsWith('/doshy-card/')) {
      const name = url.pathname.slice('/doshy-card/'.length);
      if (!/^[a-z0-9-]+\.(js|html)$/.test(name))
        return (send(404, 'text/plain', 'Not Found'), true);
      send(200, TYPES[name.slice(name.lastIndexOf('.'))], readFileSync(join(WWW, name)));
      return true;
    }
    return false;
  }

  /** A fake Supervisor on its own port: `GET /addons/self/info` for the add-on's own token. */
  function listenSupervisor(port) {
    const server = http.createServer((req, res) => {
      if (control.supervisor === 'down') return req.socket.destroy(); // a Supervisor that does not answer
      const known = req.headers.authorization === `Bearer ${supervisorToken}`;
      const ok = known && req.url === '/addons/self/info';
      res.writeHead(ok ? 200 : known ? 404 : 401, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify(
          ok
            ? {
                result: 'ok',
                data: {
                  name: 'Doshy',
                  slug,
                  state: 'started',
                  version: 'sim',
                  // supervisor/apps/app.py: ingress_entry is the path without a slash; ingress_url is the path, a slash, and the add-on's own ingress_entry setting ("/" in the 0.4.1 config)
                  ingress_entry: prefix,
                  ingress_url: supervisorShape === 'plain' ? `${prefix}/` : `${prefix}//`,
                },
              }
            : { result: 'error', message: known ? 'not found' : 'unauthorized' },
        ),
      );
      log({
        kind: 'supervisor',
        method: req.method,
        url: req.url,
        status: ok ? 200 : known ? 404 : 401,
      });
    });
    server.listen(port, '127.0.0.1');
    return server;
  }

  return { authorize, handle, listenSupervisor };
}
