import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/appliances/domain/appliances.server.module';
import { CurtainAutomationService } from '@/features/appliances/data/curtain-automation.service';
import { CurtainAutomationSqliteRepository } from '@/features/appliances/data/curtain-automation.sqlite.repository';
import { CurtainAutomationUseCase } from '@/features/appliances/data/curtain-automation.usecase';
import { CurtainHomeGateway } from '@/features/appliances/data/curtain-home.gateway';
import { APPLIANCES_TYPES } from '@/features/appliances/domain/appliances.types';

describe('appliances server module', () => {
  it('resolves every server symbol to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [APPLIANCES_TYPES.CurtainAutomationRepository, CurtainAutomationSqliteRepository],
      [APPLIANCES_TYPES.CurtainHomeGateway, CurtainHomeGateway],
      [APPLIANCES_TYPES.CurtainAutomationService, CurtainAutomationService],
      [APPLIANCES_TYPES.CurtainAutomationUseCase, CurtainAutomationUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
