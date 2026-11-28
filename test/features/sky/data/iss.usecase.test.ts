import { describe, expect, it } from 'vitest';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { FakeIssGateway } from '@test/features/sky/domain/iss.gateway.fake';
import { makeIssFix } from '@test/features/sky/domain/iss-fix.fixture';
import { IssUseCase } from '@/features/sky/data/iss.usecase';

function setup() {
  const gateway = new FakeIssGateway();
  const logger = new FakeLoggerService();
  return { gateway, logger, useCase: new IssUseCase(gateway, logger) };
}

describe('IssUseCase', () => {
  it('passes on what the gateway knows', async () => {
    const { gateway, useCase } = setup();
    const feed = { fix: makeIssFix(), prevFix: null, fetchedAt: 1 };
    gateway.setFeed(feed);
    await expect(useCase.current()).resolves.toEqual(feed);
  });

  it('passes on the switched off answer untouched', async () => {
    const { gateway, useCase } = setup();
    gateway.setFeed({ disabled: true });
    await expect(useCase.current()).resolves.toEqual({ disabled: true });
  });

  it('answers unavailable, and logs for the operator, when the gateway fails unexpectedly', async () => {
    const { gateway, logger, useCase } = setup();
    gateway.failNext('current', new Error('boom'));
    await expect(useCase.current()).resolves.toEqual({ unavailable: true });
    expect(logger.of('warn')).toHaveLength(1);
  });
});
