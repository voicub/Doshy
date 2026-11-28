import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { TEST_DB_PREFIX, runDailyTasks } from '@/core/services/db/connection.utils';
import { DatabaseService } from '@/core/services/db/database.service';
import { MIGRATIONS, userVersion } from '@/core/services/db/migrations.registry';
import { HttpError } from '@/core/services/http/http.errors';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';

const request = (headers: Record<string, string> = {}) =>
  new Request('http://doshy.local/api/db/x', { headers });

describe('DatabaseService', () => {
  let dir: string;
  let service: DatabaseService;
  let logger: FakeLoggerService;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'doshy-dbservice-'));
    vi.stubEnv('HOUSEY_DB_PATH', join(dir, 'housey.db'));
    logger = new FakeLoggerService();
    service = new DatabaseService(logger);
  });

  afterEach(() => {
    service.close();
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it('opens the shared database migrated to the newest schema, one connection for everyone', () => {
    const db = service.open();
    expect(userVersion(db)).toBe(MIGRATIONS.length);
    expect(service.open()).toBe(db);
    expect(service.file()).toBe(join(dir, 'housey.db'));
    expect(service.bytes()).toBeGreaterThan(0);
  });

  it('works on the owner database unless the request carries a valid test header', () => {
    expect(service.scopeOf(request())).toEqual({ test: null });
    expect(service.scopeOf(request({ 'x-housey-test': 'abcdefgh1234' }))).toEqual({
      test: 'abcdefgh1234',
    });
  });

  it('refuses a malformed test header with a plain 400', () => {
    for (const bad of ['short', 'UPPERCASE1234', 'has space 123']) {
      expect(() => service.scopeOf(request({ 'x-housey-test': bad }))).toThrow(HttpError);
    }
    try {
      service.scopeOf(request({ 'x-housey-test': 'x' }));
    } catch (e) {
      expect(e).toMatchObject({ status: 400, code: 'bad_request' });
    }
  });

  it('ignores the test header in production, so it can never reach a throwaway database', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(service.scopeOf(request({ 'x-housey-test': 'abcdefgh1234' }))).toEqual({ test: null });
  });

  it('keeps a throwaway database apart from the shared one', () => {
    const shared = service.open();
    const token = `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    onTestFinished(() => {
      for (const suffix of ['', '-wal', '-shm'])
        rmSync(join(tmpdir(), `${TEST_DB_PREFIX}${token}.db${suffix}`), { force: true });
    });
    const throwaway = service.open(service.scopeOf(request({ 'x-housey-test': token })));
    expect(throwaway).not.toBe(shared);
    throwaway.exec("INSERT INTO settings (key, value, updated_at) VALUES ('probe', '1', 0)");
    expect(shared.prepare("SELECT 1 FROM settings WHERE key = 'probe'").get()).toBeUndefined();
  });

  it('runs the daily tasks it was given, in order, and a failing one stops the rest', () => {
    const order: string[] = [];
    const task = (name: string) => ({ name, run: () => void order.push(name) });
    const boom = {
      name: 'boom',
      run: () => {
        throw new Error('purge failed');
      },
    };
    runDailyTasks(new DatabaseService(logger, [task('first'), task('second')]).open());
    expect(order).toEqual(['first', 'second']);

    order.length = 0;
    const db = new DatabaseService(logger, [boom, task('after')]).open();
    expect(() => runDailyTasks(db)).toThrow('purge failed');
    expect(order).toEqual(['first', 'second']);
  });

  it('reopens after close', () => {
    const first = service.open();
    service.close();
    const second = service.open();
    expect(second === first).toBe(false);
    expect(userVersion(second)).toBe(MIGRATIONS.length);
  });
});
