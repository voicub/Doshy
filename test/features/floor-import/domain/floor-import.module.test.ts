import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/floor-import/domain/floor-import.module';
import { FloorImportService } from '@/features/floor-import/data/floor-import.service';
import { FLOOR_IMPORT_TYPES } from '@/features/floor-import/domain/floor-import.types';

describe('browser container, floor import', () => {
  it('resolves the service to its class, always the same instance', () => {
    const first = getInjection(FLOOR_IMPORT_TYPES.Service);
    expect(first).toBeInstanceOf(FloorImportService);
    expect(getInjection(FLOOR_IMPORT_TYPES.Service)).toBe(first);
  });
});
