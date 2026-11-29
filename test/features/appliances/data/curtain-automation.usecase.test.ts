import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { CurtainAutomationUseCase } from '@/features/appliances/data/curtain-automation.usecase';
import { FakeCurtainAutomationRepository } from '@test/features/appliances/domain/curtain-automation.repository.fake';
import { FakeCurtainAutomationService } from '@test/features/appliances/domain/curtain-automation.service.fake';
import { FakeCurtainHomeGateway } from '@test/features/appliances/domain/curtain-home.gateway.fake';

function build() {
  const memory = new FakeCurtainAutomationRepository({
    items: {
      c1: { memory: {}, last: { at: 9, action: 'close', why: 'Closed at dawn' } },
      c2: { memory: {} },
    },
  });
  const loop = new FakeCurtainAutomationService();
  const homes = new FakeCurtainHomeGateway();
  return { memory, loop, homes, useCase: new CurtainAutomationUseCase(memory, loop, homes) };
}

describe('CurtainAutomationUseCase', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('answers the last action of every curtain that has one', () => {
    const { useCase } = build();
    expect(useCase.status(SHARED_SCOPE).items).toEqual({ c1: { at: 9, action: 'close', why: 'Closed at dawn' } });
  });

  it('reads the memory of the scope it is asked about', () => {
    const { useCase, memory } = build();
    const scope = { test: 'abc' };
    useCase.status(scope);
    expect(memory.callsTo('load')[0].args).toEqual([scope]);
  });

  it('says whether the loop runs, whether it is switched off and whether the built-in home is set up', () => {
    const { useCase, loop, homes } = build();
    expect(useCase.status(SHARED_SCOPE)).toMatchObject({ running: false, off: false, haConfigured: true });
    loop.running = true;
    homes.main = false;
    vi.stubEnv('HOUSEY_AUTOMATION', 'off');
    expect(useCase.status(SHARED_SCOPE)).toMatchObject({ running: true, off: true, haConfigured: false });
  });
});
