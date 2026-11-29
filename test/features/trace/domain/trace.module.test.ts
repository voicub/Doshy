import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/trace/domain/trace.module';
import { TraceDetectUseCase } from '@/features/trace/data/trace-detect.usecase';
import { TraceImagesHttpRepository } from '@/features/trace/data/trace-images.http.repository';
import { TraceImportService } from '@/features/trace/data/trace-import.service';
import { TracePlanFileUseCase } from '@/features/trace/data/trace-plan-file.usecase';
import { TRACE_TYPES } from '@/features/trace/domain/trace.types';

describe('browser container, trace', () => {
  it.each([
    ['ImagesRepository', TRACE_TYPES.ImagesRepository, TraceImagesHttpRepository],
    ['ImportService', TRACE_TYPES.ImportService, TraceImportService],
    ['DetectUseCase', TRACE_TYPES.DetectUseCase, TraceDetectUseCase],
    ['PlanFileUseCase', TRACE_TYPES.PlanFileUseCase, TracePlanFileUseCase],
  ])('resolves %s to its class, always the same instance', (_name, symbol, Impl) => {
    const first = getInjection(symbol);
    expect(first).toBeInstanceOf(Impl);
    expect(getInjection(symbol)).toBe(first);
  });
});
