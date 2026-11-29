import { describe, expect, it } from 'vitest';
import { HttpError } from '@/core/services/http/http.errors';
import { FakeHomeAssistantService, MAIN_HA_HOME } from '@test/core/services/home-assistant/home-assistant.service.fake';
import { FakeLoggerService } from '@test/core/services/logger/logger.service.fake';
import { EnergyPrefsUseCase } from '@/features/energy/data/energy-prefs.usecase';
import { FakeEnergyPrefsGateway } from '@test/features/energy/domain/energy-prefs.gateway.fake';
import { makeEnergyGuess } from '@test/features/energy/domain/energy-sources.fixture';

const request = () => new Request('http://doshy.local/api/ha/energy-prefs');

function setup() {
  const gateway = new FakeEnergyPrefsGateway();
  const ha = new FakeHomeAssistantService();
  const log = new FakeLoggerService();
  return { gateway, ha, log, useCase: new EnergyPrefsUseCase(gateway, ha, log) };
}

describe('EnergyPrefsUseCase', () => {
  it('returns the Energy setup of the home of the request', async () => {
    const { gateway, useCase } = setup();
    const guess = makeEnergyGuess();
    gateway.setSetup(MAIN_HA_HOME.id, guess);
    await expect(useCase.guess(request())).resolves.toEqual(guess);
    expect(gateway.callsTo('read')[0].args).toEqual([MAIN_HA_HOME]);
  });

  it('answers null and logs when Home Assistant cannot be asked', async () => {
    const { gateway, log, useCase } = setup();
    gateway.failNext('read', new Error('Could not reach Home Assistant'));
    await expect(useCase.guess(request())).resolves.toBeNull();
    expect(log.entries).toEqual([{ level: 'error', message: 'energy-prefs:', details: ['Could not reach Home Assistant'] }]);
  });

  it('answers null when the built-in home is not set up (a plain error, not a refusal)', async () => {
    const { ha, log, useCase } = setup();
    ha.resolveError = new Error('HA_URL / HA_TOKEN not set in .env.local');
    await expect(useCase.guess(request())).resolves.toBeNull();
    expect(log.entries).toHaveLength(1);
  });

  it('lets an unknown home throw with its status instead of falling back to name guesses', async () => {
    const { ha, gateway, log, useCase } = setup();
    ha.resolveError = new HttpError(404, 'unknown_home', 'That home is not set up (any more).');
    await expect(useCase.guess(request())).rejects.toMatchObject({ status: 404, code: 'unknown_home' });
    expect(gateway.callsTo('read')).toHaveLength(0);
    expect(log.entries).toHaveLength(0);
  });
});
