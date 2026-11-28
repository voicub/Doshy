import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoggerService } from '@/core/services/logger/logger.service';

describe('LoggerService', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('prefixes every message and passes the details on', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const cause = new Error('boom');
    new LoggerService().error('cannot open', cause);
    expect(error).toHaveBeenCalledWith('doshy: cannot open', cause);
  });

  it('keeps debug output out of production', () => {
    const debug = vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'production');
    new LoggerService().debug('noise');
    expect(debug).not.toHaveBeenCalled();
    vi.stubEnv('NODE_ENV', 'development');
    new LoggerService().debug('noise');
    expect(debug).toHaveBeenCalledWith('doshy: noise');
  });
});
