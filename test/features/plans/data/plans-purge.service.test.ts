import 'reflect-metadata';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { Container } from 'inversify';
import { runDailyTasks } from '@/core/services/db/connection.utils';
import { DBModule } from '@/core/services/db/db.module';
import { LoggerModule } from '@/core/services/logger/logger.module';
import { PlansPurgeTask } from '@/features/plans/data/plans-purge.service';
import { UNDO_WINDOW_MS } from '@/features/plans/domain/plans.constants';
import { PlansDbModule } from '@/features/plans/domain/plans-db.module';
import { PlansServerModule } from '@/features/plans/domain/plans.server.module';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import type { IPlansUseCase } from '@/features/plans/domain/plans.usecase.interface';
import { tempDb } from '@test/core/services/db/test-db.harness';

const names = (db: DatabaseSync) =>
  db.prepare('SELECT name FROM dashboards ORDER BY id').all().map((r) => r.name);

describe('PlansPurgeTask', () => {
  const dbs: { cleanup: () => void }[] = [];
  afterEach(() => dbs.splice(0).forEach((t) => t.cleanup()));

  const seed = (t: { db: DatabaseSync }) => {
    const insert = t.db.prepare(
      "INSERT INTO dashboards (name, sort, created_at, updated_at, deleted_at) VALUES (?, ?, 1, 1, ?)",
    );
    const now = Date.now();
    insert.run('recent', 2, now - 1000);
    insert.run('expired', 3, now - UNDO_WINDOW_MS - 60_000);
  };

  it('is named for the table and removes only what was deleted more than a week ago', () => {
    const t = tempDb();
    dbs.push(t);
    seed(t);
    const task = new PlansPurgeTask();
    task.run(t.db);
    expect(task.name).toBe('dashboards');
    expect(names(t.db)).toEqual(['Home', 'recent']);
  });

  it('is picked up by the database service, so the daily tick purges through the container', () => {
    const container = new Container({ defaultScope: 'Singleton' });
    container.load(LoggerModule);
    container.load(DBModule);
    container.load(PlansDbModule); // the daily task, which the database service picks up
    container.load(PlansServerModule);
    expect(container.get<IPlansUseCase>(PLANS_TYPES.PlansUseCase)).toBeDefined();
    const t = tempDb();
    dbs.push(t);
    seed(t);
    runDailyTasks(t.db);
    expect(names(t.db)).toEqual(['Home', 'recent']);
  });
});
