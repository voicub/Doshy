import { afterEach, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeDb } from '@/core/services/db/connection.utils';

/** A throwaway SQLite file for every test of the file, so a route runs on the real container and a real migrated database. Call at the top of a describe. */
export function useRouteDatabase(): void {
  let dir = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'doshy-route-'));
    vi.stubEnv('HOUSEY_DB_PATH', join(dir, 'housey.db'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => {
    closeDb();
    rmSync(dir, { recursive: true, force: true });
  });
}

/** A request to the route as the dashboard itself would send it (no cross-site headers). */
export function routeRequest(path: string, init: RequestInit & { json?: unknown } = {}): Request {
  const { json, headers, ...rest } = init;
  const sent = new Headers(headers);
  if (json !== undefined) sent.set('content-type', 'application/json');
  return new Request(`http://doshy.local${path}`, {
    ...rest,
    headers: sent,
    ...(json === undefined ? {} : { body: JSON.stringify(json), method: rest.method ?? 'POST' }),
  });
}

export const CROSS_SITE = { 'sec-fetch-site': 'cross-site' } as const;
export const TEST_SCOPE = { 'x-housey-test': 'routetest1234' } as const;
