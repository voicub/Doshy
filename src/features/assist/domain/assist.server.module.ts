import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { HaWebSocket } from '@/core/services/home-assistant/ha-server.utils';
import { AssistGateway } from '@/features/assist/data/assist.gateway';
import { AssistUseCase } from '@/features/assist/data/assist.usecase';
import type { IAssistGateway } from './assist.gateway.interface';
import { ASSIST_TYPES } from './assist.types';
import type { IAssistUseCase } from './assist.usecase.interface';

export const AssistServerModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind(ASSIST_TYPES.SocketFactory).toConstantValue(HaWebSocket);
  options.bind<() => number>(ASSIST_TYPES.Clock).toConstantValue(() => Date.now());
  options.bind<IAssistGateway>(ASSIST_TYPES.Gateway).to(AssistGateway);
  options.bind<IAssistUseCase>(ASSIST_TYPES.UseCase).to(AssistUseCase);
});
registerModule(AssistServerModule);
