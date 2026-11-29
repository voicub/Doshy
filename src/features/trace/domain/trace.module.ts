import { ContainerModule, type ContainerModuleLoadOptions } from 'inversify';
import { registerModule } from '@/core/di/container';
import { TraceDetectUseCase } from '@/features/trace/data/trace-detect.usecase';
import { TraceImagesHttpRepository } from '@/features/trace/data/trace-images.http.repository';
import { TraceImportService } from '@/features/trace/data/trace-import.service';
import { TracePlanFileUseCase } from '@/features/trace/data/trace-plan-file.usecase';
import type { ITraceDetectUseCase } from './trace-detect.usecase.interface';
import type { ITraceImagesRepository } from './trace-images.repository.interface';
import type { ITraceImportService } from './trace-import.service.interface';
import type { ITracePlanFileUseCase } from './trace-plan-file.usecase.interface';
import { TRACE_TYPES } from './trace.types';

export const TraceModule = new ContainerModule((options: ContainerModuleLoadOptions) => {
  options.bind<ITraceImagesRepository>(TRACE_TYPES.ImagesRepository).to(TraceImagesHttpRepository);
  options.bind<ITraceImportService>(TRACE_TYPES.ImportService).to(TraceImportService);
  options.bind<ITraceDetectUseCase>(TRACE_TYPES.DetectUseCase).to(TraceDetectUseCase);
  options.bind<ITracePlanFileUseCase>(TRACE_TYPES.PlanFileUseCase).to(TracePlanFileUseCase);
});
registerModule(TraceModule);
