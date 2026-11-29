import { describe, expect, it } from 'vitest';
import { getInjection as getBrowser } from '@/core/di/container';
import '@/features/advisor/domain/advisor.module';
import '@/features/advisor/domain/advisor.server.module';
import { getInjection as getServer } from '@/core/di/container.server';
import { AdvisorAwattarGateway } from '@/features/advisor/data/advisor-awattar.gateway';
import { AdvisorDataUseCase } from '@/features/advisor/data/advisor-data.usecase';
import { AdvisorEntsoeGateway } from '@/features/advisor/data/advisor-entsoe.gateway';
import { AdvisorExternalFetch } from '@/features/advisor/data/advisor-external-fetch.service';
import { AdvisorHomeGateway } from '@/features/advisor/data/advisor-home.gateway';
import { AdvisorHttpRepository } from '@/features/advisor/data/advisor.http.repository';
import { AdvisorOpenMeteoGateway } from '@/features/advisor/data/advisor-open-meteo.gateway';
import { AdvisorSettingsSqliteRepository } from '@/features/advisor/data/advisor-settings.sqlite.repository';
import { AdvisorSettingsUseCase } from '@/features/advisor/data/advisor-settings.usecase';
import { ADVISOR_TYPES } from '@/features/advisor/domain/advisor.types';

describe('advisor modules', () => {
  it('resolves the browser repository, one instance', () => {
    const first = getBrowser<unknown>(ADVISOR_TYPES.Repository);
    expect(first).toBeInstanceOf(AdvisorHttpRepository);
    expect(getBrowser<unknown>(ADVISOR_TYPES.Repository)).toBe(first);
  });

  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [ADVISOR_TYPES.SettingsRepository, AdvisorSettingsSqliteRepository],
      [ADVISOR_TYPES.ExternalFetch, AdvisorExternalFetch],
      [ADVISOR_TYPES.AwattarGateway, AdvisorAwattarGateway],
      [ADVISOR_TYPES.EntsoeGateway, AdvisorEntsoeGateway],
      [ADVISOR_TYPES.OpenMeteoGateway, AdvisorOpenMeteoGateway],
      [ADVISOR_TYPES.HomeGateway, AdvisorHomeGateway],
      [ADVISOR_TYPES.SettingsUseCase, AdvisorSettingsUseCase],
      [ADVISOR_TYPES.DataUseCase, AdvisorDataUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getServer<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getServer<unknown>(symbol)).toBe(first);
    }
  });
});
