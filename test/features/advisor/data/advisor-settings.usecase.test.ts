import { describe, expect, it } from 'vitest';
import { SHARED_SCOPE } from '@/core/services/db/connection.utils';
import { AdvisorSettingsUseCase } from '@/features/advisor/data/advisor-settings.usecase';
import { FakeAdvisorSettingsRepository } from '@test/features/advisor/domain/advisor-settings.repository.fake';

describe('AdvisorSettingsUseCase', () => {
  it('reads the saved settings and whether a token is saved', () => {
    const repo = new FakeAdvisorSettingsRepository().withToken('abcdefgh');
    expect(new AdvisorSettingsUseCase(repo).get(SHARED_SCOPE).tokenSaved).toBe(true);
  });

  it('saves a checked body: validated settings and a new token', () => {
    const repo = new FakeAdvisorSettingsRepository();
    const saved = new AdvisorSettingsUseCase(repo).save(SHARED_SCOPE, { settings: { climate: { min: -999, max: 999 } }, token: 'abcdefgh-1234' });
    expect(saved.tokenSaved).toBe(true);
    expect(saved.settings.climate.min).toBeGreaterThan(-999);
    expect(repo.token(SHARED_SCOPE)).toBe('abcdefgh-1234');
  });

  it('clears the token on request', () => {
    const repo = new FakeAdvisorSettingsRepository().withToken('abcdefgh');
    expect(new AdvisorSettingsUseCase(repo).save(SHARED_SCOPE, { settings: {}, clearToken: true }).tokenSaved).toBe(false);
  });

  it('refuses a bad body with a 400 and saves nothing', () => {
    const repo = new FakeAdvisorSettingsRepository();
    expect(() => new AdvisorSettingsUseCase(repo).save(SHARED_SCOPE, { settings: {}, token: 'x' })).toThrow(expect.objectContaining({ status: 400, code: 'bad_request' }));
    expect(repo.callsTo('save')).toEqual([]);
  });
});
