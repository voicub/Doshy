import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { HttpService } from './http.service';
import type { IHttpService } from './http.service.interface';
import { HTTP_TYPES } from './http.types';

export const HttpModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<IHttpService>(HTTP_TYPES.HttpService).to(HttpService);
});
registerModule(HttpModule);
