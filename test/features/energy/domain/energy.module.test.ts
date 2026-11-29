import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/energy/domain/energy.module';
import { EnergyPrefsHttpRepository } from '@/features/energy/data/energy-prefs.http.repository';
import { ENERGY_TYPES } from '@/features/energy/domain/energy.types';

describe('energy module', () => {
  it('resolves the browser repository, one instance', () => {
    const first = getInjection<unknown>(ENERGY_TYPES.PrefsRepository);
    expect(first).toBeInstanceOf(EnergyPrefsHttpRepository);
    expect(getInjection<unknown>(ENERGY_TYPES.PrefsRepository)).toBe(first);
  });
});
