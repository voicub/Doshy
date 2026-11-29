import type { DatabaseSync } from 'node:sqlite';
import { GuestAccessUseCase } from '@/features/guests/data/guest-access.usecase';
import { GuestHttpService } from '@/features/guests/data/guest-http.service';
import { GuestLinksSqliteRepository } from '@/features/guests/data/guest-links.sqlite.repository';
import { GuestLinksUseCase } from '@/features/guests/data/guest-links.usecase';
import { GuestSecretsService } from '@/features/guests/data/guest-secrets.service';
import { GuestSharedPlanSqliteRepository } from '@/features/guests/data/guest-shared-plan.sqlite.repository';
import type { GuestLinkInfo, NewLink } from '@/features/guests/domain/guest-link.model';
import type { GuestLimits } from '@/features/guests/domain/guest-limits.utils';
import { DashboardsSqliteRepository } from '@/features/plans/data/dashboards.sqlite.repository';
import { PlansSqliteRepository } from '@/features/plans/data/plans.sqlite.repository';
import { ResourcesSqliteRepository } from '@/features/models/data/resources.sqlite.repository';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { FakeDatabaseService } from '@test/core/services/db/database.service.fake';
import { FakeGuestLimitsService } from '@test/features/guests/domain/guest-limits.service.fake';
import {
  FakeGuestStatesGateway,
  type StatesSource,
} from '@test/features/guests/domain/guest-states.gateway.fake';

/** What a test varies per call: the clock, the counters, and where Home Assistant's states come from. */
export type GuestEnv = { now?: number; limits?: GuestLimits; loadStates?: StatesSource };

/** The whole server side of the guest feature on a real (temporary) database, with the real repositories, use cases and reply shaping. */
export function guestStack(db: DatabaseSync, env: GuestEnv = {}) {
  const database = new FakeDatabaseService(db);
  const secrets = new GuestSecretsService();
  const dashboards = new DashboardsSqliteRepository(database);
  const links = new GuestLinksSqliteRepository(database, dashboards);
  return {
    secrets,
    links,
    http: new GuestHttpService(database),
    linksUseCase: new GuestLinksUseCase(links, secrets),
    access: new GuestAccessUseCase(
      links,
      new GuestSharedPlanSqliteRepository(database),
      secrets,
      new FakeGuestLimitsService(env.limits),
      new FakeGuestStatesGateway(env.loadStates),
      new PlansSqliteRepository(database),
      dashboards,
      new ResourcesSqliteRepository(database),
    ),
  };
}

/** A create request body for a link (`NewLink` as the owner's form sends it). */
const bodyOf = (l: NewLink) => ({ ...l, pin: l.pin ?? undefined });

/** Makes a link the way the owner's route does. */
export const makeLink = (
  db: DatabaseSync,
  link: NewLink,
  now: number,
): Promise<{ link: GuestLinkInfo; token: string }> =>
  guestStack(db).linksUseCase.create(SHARED_SCOPE, bodyOf(link), now);

export const revokeLink = (db: DatabaseSync, id: string): void =>
  guestStack(db).linksUseCase.revoke(SHARED_SCOPE, id);

export const listLinks = (db: DatabaseSync, dashboard: number, now: number) =>
  guestStack(db).linksUseCase.list(SHARED_SCOPE, String(dashboard), now);

/**
 * The guest routes of src/app/api/guest/[token]/**, as they call the use case and shape the reply (the route files only resolve the services from the container;
 * keep these in step with them).
 */
export function guestRoutes(db: DatabaseSync) {
  return {
    plan: (req: Request, token: string, env: GuestEnv = {}) => {
      const { http, access } = guestStack(db, env);
      return http.handle(req, async ({ scope, caller }) =>
        http.jsonText(await access.plan(scope, token, caller, env.now)),
      );
    },
    session: (req: Request, token: string, env: GuestEnv = {}) => {
      const { http, access } = guestStack(db, env);
      return http.handle(req, ({ scope, caller }) =>
        http.json(access.sessionStatus(scope, token, caller, env.now)),
      );
    },
    enterPin: (req: Request, token: string, env: GuestEnv = {}) => {
      const { http, access } = guestStack(db, env);
      return http.handle(req, async ({ scope, caller }) => {
        http.checkSameOrigin(req);
        const entered = await access.enterPin(scope, token, caller, () => http.readJson(req, 256), env.now);
        return entered.pin
          ? http.json({ ok: true, pin: true }, 200, { 'set-cookie': entered.cookie })
          : http.json({ ok: true, pin: false });
      });
    },
    states: (req: Request, token: string, env: GuestEnv = {}) => {
      const { http, access } = guestStack(db, env);
      return http.handle(req, async ({ scope, caller }) =>
        http.json({ states: await access.states(scope, token, caller, env.now) }),
      );
    },
    resource: (req: Request, token: string, id: string, env: GuestEnv = {}) => {
      const { http, access } = guestStack(db, env);
      return http.handle(req, async ({ scope, caller }) =>
        http.file(await access.resource(scope, token, id, caller, env.now)),
      );
    },
  };
}
