import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { AssistHttpRepository } from '@/features/assist/data/assist.http.repository';
import { VoiceService } from '@/features/assist/data/voice.service';
import type { IAssistClient } from './assist.repository.interface';
import { ASSIST_TYPES } from './assist.types';
import type { IVoiceService } from './voice.service.interface';

export const AssistModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IAssistClient>(ASSIST_TYPES.Client).to(AssistHttpRepository);
  options.bind<IVoiceService>(ASSIST_TYPES.Voice).to(VoiceService);
});
registerModule(AssistModule);
