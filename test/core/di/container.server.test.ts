import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container.server';
import '@/features/sky/domain/sky.server.module';
import { DatabaseService } from '@/core/services/db/database.service';
import { DB_TYPES } from '@/core/services/db/db.types';
import { HA_TYPES } from '@/core/services/home-assistant/ha.types';
import { HomeAssistantService } from '@/core/services/home-assistant/home-assistant.service';
import { HttpService } from '@/core/services/http/http.service';
import { HTTP_TYPES } from '@/core/services/http/http.types';
import { LoggerService } from '@/core/services/logger/logger.service';
import { LOGGER_TYPES } from '@/core/services/logger/logger.types';
import { IssGateway } from '@/features/sky/data/iss.gateway';
import { IssUseCase } from '@/features/sky/data/iss.usecase';
import { SKY_TYPES } from '@/features/sky/domain/sky.types';

describe('server container', () => {
  it('resolves every core service to its implementation, one instance each', () => {
    const cases: [symbol, new (...args: never[]) => unknown][] = [
      [DB_TYPES.DatabaseService, DatabaseService],
      [HTTP_TYPES.HttpService, HttpService],
      [HA_TYPES.HomeAssistantService, HomeAssistantService],
      [LOGGER_TYPES.LoggerService, LoggerService],
      [SKY_TYPES.IssGateway, IssGateway],
      [SKY_TYPES.IssUseCase, IssUseCase],
    ];
    for (const [symbol, impl] of cases) {
      const first = getInjection<unknown>(symbol);
      expect(first).toBeInstanceOf(impl);
      expect(getInjection<unknown>(symbol)).toBe(first);
    }
  });
});
