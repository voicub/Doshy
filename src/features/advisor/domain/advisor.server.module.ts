import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AdvisorAwattarGateway } from '@/features/advisor/data/advisor-awattar.gateway';
import { AdvisorDataUseCase } from '@/features/advisor/data/advisor-data.usecase';
import { AdvisorEntsoeGateway } from '@/features/advisor/data/advisor-entsoe.gateway';
import { AdvisorExternalFetch } from '@/features/advisor/data/advisor-external-fetch.service';
import { AdvisorHomeGateway } from '@/features/advisor/data/advisor-home.gateway';
import { AdvisorOpenMeteoGateway } from '@/features/advisor/data/advisor-open-meteo.gateway';
import { AdvisorSettingsSqliteRepository } from '@/features/advisor/data/advisor-settings.sqlite.repository';
import { AdvisorSettingsUseCase } from '@/features/advisor/data/advisor-settings.usecase';
import type { IAdvisorAwattarGateway } from './advisor-awattar.gateway.interface';
import type { IAdvisorDataUseCase } from './advisor-data.usecase.interface';
import type { IAdvisorEntsoeGateway } from './advisor-entsoe.gateway.interface';
import type { IAdvisorExternalFetch } from './advisor-external-fetch.service.interface';
import type { IAdvisorHomeGateway } from './advisor-home.gateway.interface';
import type { IAdvisorOpenMeteoGateway } from './advisor-open-meteo.gateway.interface';
import type { IAdvisorSettingsRepository } from './advisor-settings.repository.interface';
import type { IAdvisorSettingsUseCase } from './advisor-settings.usecase.interface';
import { ADVISOR_TYPES } from './advisor.types';

export const AdvisorServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options
    .bind<IAdvisorSettingsRepository>(ADVISOR_TYPES.SettingsRepository)
    .to(AdvisorSettingsSqliteRepository);
  options.bind<IAdvisorExternalFetch>(ADVISOR_TYPES.ExternalFetch).to(AdvisorExternalFetch);
  options.bind<IAdvisorAwattarGateway>(ADVISOR_TYPES.AwattarGateway).to(AdvisorAwattarGateway);
  options.bind<IAdvisorEntsoeGateway>(ADVISOR_TYPES.EntsoeGateway).to(AdvisorEntsoeGateway);
  options
    .bind<IAdvisorOpenMeteoGateway>(ADVISOR_TYPES.OpenMeteoGateway)
    .to(AdvisorOpenMeteoGateway);
  options.bind<IAdvisorHomeGateway>(ADVISOR_TYPES.HomeGateway).to(AdvisorHomeGateway);
  options.bind<IAdvisorSettingsUseCase>(ADVISOR_TYPES.SettingsUseCase).to(AdvisorSettingsUseCase);
  options.bind<IAdvisorDataUseCase>(ADVISOR_TYPES.DataUseCase).to(AdvisorDataUseCase);
});
registerModule(AdvisorServerModule);
