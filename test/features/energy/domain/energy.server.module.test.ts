import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/energy/domain/energy.server.module';
import { EnergyPrefsGateway } from '@/features/energy/data/energy-prefs.gateway';
import { EnergyPrefsUseCase } from '@/features/energy/data/energy-prefs.usecase';
import { ENERGY_TYPES } from '@/features/energy/domain/energy.types';

describe('energy server module', () => {
  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [ENERGY_TYPES.PrefsGateway, EnergyPrefsGateway],
      [ENERGY_TYPES.PrefsUseCase, EnergyPrefsUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
