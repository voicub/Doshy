import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { LoggerService } from './logger.service';
import type { ILoggerService } from './logger.service.interface';
import { LOGGER_TYPES } from './logger.types';

export const LoggerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ILoggerService>(LOGGER_TYPES.LoggerService).to(LoggerService);
});
