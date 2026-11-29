import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/utilities/domain/utilities.module';
import { UtilityShutoffService } from '@/features/utilities/application/utility-shutoff.service';
import { UTILITIES_TYPES } from '@/features/utilities/domain/utilities.types';

describe('browser container, utilities', () => {
  it('resolves the shut-off service to its class, always the same instance', () => {
    const first = getInjection(UTILITIES_TYPES.ShutoffService);
    expect(first).toBeInstanceOf(UtilityShutoffService);
    expect(getInjection(UTILITIES_TYPES.ShutoffService)).toBe(first);
  });
});
