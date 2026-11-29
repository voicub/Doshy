import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { externalCacheDir } from '@/core/utils/external-data.utils';
import { windowLimiter } from '@/core/utils/window-limiter.utils';
import { MdiIconifyGateway } from '@/features/mdi-icons/data/mdi-iconify.gateway';
import { MdiIconsUseCase } from '@/features/mdi-icons/data/mdi-icons.usecase';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import type { ILoggerService } from '@/core/services/logger/logger.service.interface';
import type { IMdiIconsUseCase } from './mdi-icons.usecase.interface';
import type { IMdiIconifyGateway, MdiIconifySettings } from './mdi-iconify.gateway.interface';
import { MDI_TYPES } from './mdi-icons.types';

const ICONIFY_CALLS_PER_MINUTE = 60;
const MINUTE_MS = 60_000;

export const MdiIconsServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<MdiIconifySettings>(MDI_TYPES.IconifySettings).toDynamicValue((context) => {
    const logger = context.get<ILoggerService>(LOGGER_TYPES.LoggerService);
    const upstream = windowLimiter(ICONIFY_CALLS_PER_MINUTE, MINUTE_MS);
    return { dir: externalCacheDir('mdi'), allow: () => upstream(), log: (m) => logger.error(m) };
  });
  options.bind<IMdiIconifyGateway>(MDI_TYPES.Gateway).to(MdiIconifyGateway);
  options.bind<IMdiIconsUseCase>(MDI_TYPES.UseCase).to(MdiIconsUseCase);
});
registerModule(MdiIconsServerModule);
