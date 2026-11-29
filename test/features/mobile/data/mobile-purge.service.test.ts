import 'reflect-metadata';
import { afterEach, describe, expect, it } from 'vitest';
import { Container } from 'inversify';
import { runDailyTasks } from '@/core/services/db/connection.utils';
import { DBModule } from '@/core/services/db/db.module';
import { LoggerModule } from '@/core/services/logger/logger.module';
import { MobilePurgeTask } from '@/features/mobile/data/mobile-purge.service';
import { MOBILE_UNDO_WINDOW_MS } from '@/features/mobile/domain/mobile-dashboards.constants';
import { PlansServerModule } from '@/features/plans/domain/plans.server.module';
import { MobileDbModule } from '@/features/mobile/domain/mobile-db.module';
import { MobileServerModule } from '@/features/mobile/domain/mobile.server.module';
import { MOBILE_TYPES } from '@/features/mobile/domain/mobile.types';
import type { IMobileDashboardsUseCase } from '@/features/mobile/domain/mobile-dashboards.usecase.interface';
import { tempDb } from '@test/core/services/db/test-db.harness';

const rows = (db: { prepare: (sql: string) => { get: () => unknown } }) =>
  db.prepare('SELECT COUNT(*) AS n FROM mobile_dashboards').get();

describe('MobilePurgeTask', () => {
  const dbs: { cleanup: () => void }[] = [];
  afterEach(() => dbs.splice(0).forEach((t) => t.cleanup()));

  it('is named for its feature and removes only what was deleted more than a week ago', () => {
    const t = tempDb();
    dbs.push(t);
    const insert = t.db.prepare(
      "INSERT INTO mobile_dashboards (name, icon, columns, config, rev, sort, created_at, updated_at, deleted_at) VALUES (?, 'house', 2, '{}', 1, ?, 1, 1, ?)",
    );
    const now = Date.now();
    insert.run('kept', 1, null);
    insert.run('recent', 2, now - 1000);
    insert.run('expired', 3, now - MOBILE_UNDO_WINDOW_MS - 60_000);

    const task = new MobilePurgeTask();
    task.run(t.db);

    expect(task.name).toBe('mobile');
    expect(
      t.db.prepare('SELECT name FROM mobile_dashboards ORDER BY id').all().map((r) => r.name),
    ).toEqual(['kept', 'recent']);
  });

  it('is picked up by the database service, so the daily tick purges through the container', () => {
    const container = new Container({ defaultScope: 'Singleton' });
    container.load(LoggerModule);
    container.load(DBModule);
    container.load(PlansServerModule); // the mobile repository reads plans through their contract
    container.load(MobileDbModule); // the daily task, which the database service picks up
    container.load(MobileServerModule);
    expect(container.get<IMobileDashboardsUseCase>(MOBILE_TYPES.DashboardsUseCase)).toBeDefined();

    const t = tempDb();
    dbs.push(t);
    t.db
      .prepare(
        "INSERT INTO mobile_dashboards (name, icon, columns, config, rev, sort, created_at, updated_at, deleted_at) VALUES ('old', 'house', 2, '{}', 1, 1, 1, 1, 1)",
      )
      .run();
    runDailyTasks(t.db);
    expect(rows(t.db)).toEqual({ n: 0 });
  });
});
