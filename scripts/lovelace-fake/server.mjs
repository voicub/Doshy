// A tiny static server for the fake Lovelace page (scripts/lovelace-fake): the page files, the built card bundle as /bundle.js and the scenario list. Never proxies anything.
// The dashboard preview adds /dashboard.json (the generated dashboard YAML, from DOSHY_DASHBOARD or docs/lovelace-dashboard/home.yaml, parsed on every request) and /dashboard/*.mjs.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../dashboard/yaml-parse.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const BUNDLE =
  process.env.DOSHY_BUNDLE ?? join(root, 'custom_components/doshy/www/cards/doshy-cards.js'); // DOSHY_BUNDLE: a private bundle from build-cards --out
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
};
const DASHBOARD_DIR = resolve(root, 'scripts/dashboard');
const dashboardYaml = () =>
  process.env.DOSHY_DASHBOARD ?? join(root, 'docs/lovelace-dashboard/home.yaml');

export function startServer(port = 0, bundlePath = BUNDLE) {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    let file;
    if (url.pathname === '/') file = join(here, 'index.html');
    else if (url.pathname === '/bundle.js') file = bundlePath;
    else if (url.pathname === '/scenarios.json') {
      const names = readdirSync(join(here, 'scenarios'))
        .filter((f) => f.endsWith('.js'))
        .sort();
      res.writeHead(200, { 'content-type': TYPES['.json'] });
      return res.end(JSON.stringify(names));
    } else if (url.pathname === '/dashboard.json') {
      try {
        res.writeHead(200, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' });
        return res.end(JSON.stringify(parse(readFileSync(dashboardYaml(), 'utf8'))));
      } catch (e) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        return res.end(`no dashboard at ${dashboardYaml()}: ${e.message}`);
      }
    } else if (url.pathname.startsWith('/dashboard/')) {
      const p = resolve(DASHBOARD_DIR, url.pathname.slice('/dashboard/'.length));
      if (p.startsWith(`${DASHBOARD_DIR}/`) && p.endsWith('.mjs') && existsSync(p)) file = p;
    } else {
      const p = resolve(here, `.${url.pathname}`);
      if (p.startsWith(here) && existsSync(p)) file = p;
    }
    if (!file || !existsSync(file)) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'text/plain',
      'cache-control': 'no-store',
    });
    res.end(readFileSync(file));
  });
  return new Promise((ok) =>
    server.listen(port, '127.0.0.1', () => ok({ server, port: server.address().port })),
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { port } = await startServer(Number(process.argv[2] || 3201));
  console.log(`fake Lovelace page on http://127.0.0.1:${port}/?s=button`);
}
