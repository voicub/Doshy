import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/guests/domain/guests.module';
import '@/features/guests/domain/guests.server.module';
import { GuestAccessUseCase } from '@/features/guests/data/guest-access.usecase';
import { GuestApiHttpRepository } from '@/features/guests/data/guest-api.http.repository';
import { GuestHttpService } from '@/features/guests/data/guest-http.service';
import { GuestLimitsService } from '@/features/guests/data/guest-limits.service';
import { GuestLinksHttpRepository } from '@/features/guests/data/guest-links.http.repository';
import { GuestLinksSqliteRepository } from '@/features/guests/data/guest-links.sqlite.repository';
import { GuestLinksUseCase } from '@/features/guests/data/guest-links.usecase';
import { GuestSecretsService } from '@/features/guests/data/guest-secrets.service';
import { GuestSharedPlanSqliteRepository } from '@/features/guests/data/guest-shared-plan.sqlite.repository';
import { GuestStatesGateway } from '@/features/guests/data/guest-states.gateway';
import { GUESTS_TYPES } from '@/features/guests/domain/guests.types';

describe('guests modules', () => {
  it('resolve every binding to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [GUESTS_TYPES.LinksRepository, GuestLinksSqliteRepository],
      [GUESTS_TYPES.SharedPlanRepository, GuestSharedPlanSqliteRepository],
      [GUESTS_TYPES.SecretsService, GuestSecretsService],
      [GUESTS_TYPES.LimitsService, GuestLimitsService],
      [GUESTS_TYPES.StatesGateway, GuestStatesGateway],
      [GUESTS_TYPES.HttpService, GuestHttpService],
      [GUESTS_TYPES.LinksUseCase, GuestLinksUseCase],
      [GUESTS_TYPES.AccessUseCase, GuestAccessUseCase],
      [GUESTS_TYPES.ApiClient, GuestApiHttpRepository],
      [GUESTS_TYPES.LinksClient, GuestLinksHttpRepository],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });

  it('shares the request counters of the process between every use of the limits service', () => {
    expect(new GuestLimitsService().limits()).toBe(new GuestLimitsService().limits());
  });
});
