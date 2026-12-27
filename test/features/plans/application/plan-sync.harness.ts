import { createHash } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  createDashboard,
  listDashboards,
  requireDashboard,
  softDeleteDashboard,
} from '@/features/plans/data/dashboards.datasource';
import { parseCreateBody, parseDashboardId } from '@/features/plans/domain/dashboard-input.utils';
import { HttpError } from '@/core/services/http/http.errors';
import {
  getPlan,
  getPlanRev,
  listVersions,
  putPlan,
  restoreVersion,
  saveVersion,
  saveVersionOf,
} from '@/features/plans/data/plans.datasource';
import {
  parsePlanBody,
  parseVersionBody,
  planText,
} from '@/features/plans/domain/plan-input.utils';
import { PlanSettingsKeyGuard } from '@/features/plans/data/plan-settings-key.guard';
import { settingsHelpers } from '@test/support/settings.harness';
import { isRecord } from '@/core/utils/guards.utils';

const { getSettings, setSettings } = settingsHelpers([new PlanSettingsKeyGuard()]);

/**
 * Test support for src/features/plans/application/plan-sync.service: a stand-in browser (localStorage, window, document, location, timers) and a stand-in server that answers /api/db/* with
 * the REAL data layer (src/core/services/db) on a temp database, so the client engine is tested against the same rules the routes use. Install it BEFORE importing
 * src/features/plans/application/plan-sync.service (the module reads the browser when it starts), and run one scenario per test file: the client keeps its state per process.
 */
export type Harness = {
  /** localStorage */
  ls: Map<string, string>;
  /** sessionStorage (where an embedded page keeps its copy) */
  session: Map<string, string>;
  /** "METHOD /path" of every request the client made, in order */
  requests: string[];
  /** while true every request fails like an unreachable server */
  offline: { value: boolean };
  /** the polling callbacks the client registered (setInterval is replaced so nothing keeps running) */
  polls: (() => void)[];
  puts: (id: number) => number;
};

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
const raw = (text: string, status = 200) =>
  new Response(text, { status, headers: { 'content-type': 'application/json' } });

/** One field of a request body (the harness's stand-in for the routes' body checks). */
const field = (body: unknown, key: string): unknown => (isRecord(body) ? body[key] : undefined);

/** The pieces the stand-in server lists for `GET /api/db/resources?kind=piece&inline=1` (set by `installBrowser`). */
const served: { pieces: unknown[] } = { pieces: [] };

function route(
  db: DatabaseSync,
  method: string,
  path: string,
  query: URLSearchParams,
  body: unknown,
  ifNoneMatch: string | null,
): Response {
  if (path === '/api/db/settings')
    return method === 'PUT'
      ? json({ changed: setSettings(db, field(body, 'settings')) })
      : json({ settings: getSettings(db) });
  if (path === '/api/db/resources')
    return json({
      resources: query.get('inline')
        ? served.pieces.map((p) => ({ id: field(p, 'kind'), json: p }))
        : [],
      totals: { count: 0, bytes: 0, limit: 0 },
    });
  const m = /^\/api\/db\/dashboards(?:\/(\w+)(?:\/(\w+))?)?$/.exec(path);
  if (!m) return json({ error: 'no such route', code: 'not_found' }, 404);
  const [, idText, sub] = m;
  if (idText === undefined) {
    if (method === 'POST')
      return json({ dashboard: createDashboard(db, parseCreateBody(body)) }, 201);
    const text = JSON.stringify(listDashboards(db));
    const etag = `"${createHash('sha1').update(text).digest('base64url')}"`;
    return ifNoneMatch === etag
      ? new Response(null, { status: 304 })
      : new Response(text, { headers: { 'content-type': 'application/json', etag } });
  }
  const id = parseDashboardId(idText);
  if (sub === undefined && method === 'DELETE') {
    softDeleteDashboard(db, id);
    return json({ ok: true });
  }
  if (sub === 'plan') {
    if (method === 'PUT') {
      const r = putPlan(db, id, parsePlanBody(body));
      return r.ok
        ? json({ rev: r.rev, updatedAt: r.updatedAt, changed: r.changed })
        : raw(
            `{"error":"Someone saved a newer version of this plan first.","code":"conflict","server":${r.server ? planText(r.server) : 'null'}}`,
            409,
          );
    }
    requireDashboard(db, id);
    const since = query.get('since');
    const rev = getPlanRev(db, id);
    if (since !== null && rev !== null && Number(since) === rev)
      return json({ rev, unchanged: true });
    const p = getPlan(db, id);
    return p ? raw(planText(p)) : json({ rev: 0, plan: null });
  }
  if (sub === 'versions') {
    if (method === 'GET') return json({ versions: listVersions(db, id) });
    const { label, plan } = parseVersionBody(body);
    return json(
      { version: plan ? saveVersionOf(db, id, plan, label) : saveVersion(db, id, label) },
      201,
    );
  }
  if (sub === 'restore') return raw(planText(restoreVersion(db, id, Number(field(body, 'id')))));
  return json({ error: 'no such route', code: 'not_found' }, 404);
}

export function installBrowser(
  db: DatabaseSync,
  opts: { search?: string; local?: Record<string, string>; pieces?: unknown[] } = {},
): Harness {
  served.pieces = opts.pieces ?? [];
  const ls = new Map(Object.entries(opts.local ?? {}));
  const session = new Map<string, string>();
  const requests: string[] = [];
  const offline = { value: false };
  const polls: (() => void)[] = [];
  const visibility: (() => void)[] = []; // the poll (startPolling) runs when the page is shown: showing it by hand is polling by hand
  polls.push(() => {
    const page = (globalThis as { document: { hidden: boolean } }).document;
    page.hidden = false;
    visibility.forEach((fn) => fn());
    page.hidden = true;
  });
  const localStorage = {
    getItem: (k: string) => ls.get(k) ?? null,
    setItem: (k: string, v: string) => void ls.set(k, v),
    removeItem: (k: string) => void ls.delete(k),
  };
  const noop = () => undefined;
  const sessionStorage = {
    getItem: (k: string) => session.get(k) ?? null,
    setItem: (k: string, v: string) => void session.set(k, v),
    removeItem: (k: string) => void session.delete(k),
  };
  Object.assign(globalThis, {
    window: { localStorage, sessionStorage, addEventListener: noop },
    document: {
      visibilityState: 'visible',
      hidden: true, // the poll's own timer never runs: it is run by hand (polls)
      addEventListener: (_: string, fn: () => void) => visibility.push(fn),
      removeEventListener: noop,
    },
    location: { search: opts.search ?? '', pathname: '/', hash: '', reload: noop },
    fetch: async (input: string, init: RequestInit = {}) => {
      const method = init.method ?? 'GET';
      const url = new URL(input, 'http://localhost');
      requests.push(`${method} ${url.pathname}`);
      if (offline.value) throw new TypeError('fetch failed');
      const headers = new Headers(init.headers);
      try {
        return route(
          db,
          method,
          url.pathname,
          url.searchParams,
          typeof init.body === 'string' ? JSON.parse(init.body) : undefined,
          headers.get('if-none-match'),
        );
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status);
        throw e;
      }
    },
  });
  return {
    ls,
    session,
    requests,
    offline,
    polls,
    puts: (id) => requests.filter((r) => r === `PUT /api/db/dashboards/${id}/plan`).length,
  };
}

/** A persisted plan-store value as zustand writes it: `{ state: { plan, ...rest }, version }`, the plan first. */
export const persistedPlan = (
  marker: string,
  rest: Record<string, unknown> = { time: 'dusk' },
  version = 15,
) =>
  JSON.stringify({
    state: { plan: { walls: [], openings: [], rooms: [], items: [], marker }, ...rest },
    version,
  });

export const markerOf = (text: string | null | undefined): unknown => {
  const state = field(JSON.parse(text ?? 'null'), 'state');
  return field(field(state, 'plan'), 'marker');
};

export const wait = (ms: number) => sleep(ms);
