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

describe('LoggerService repeats', () => {
  afterEach(() => vi.useRealTimers());

  it('writes a repeated error once, then one summary per ten minutes', () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = new LoggerService();
    for (let i = 0; i < 500; i++) log.error('site tile:', new Error('offline'));
    expect(error).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10 * 60_000);
    log.error('site tile:', new Error('offline'));
    expect(error).toHaveBeenCalledTimes(2);
    expect(error.mock.calls[1][0]).toBe('doshy: site tile: (x500 in the last 10 minutes)');
  });

  it('keeps different messages, different details and warnings apart', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const log = new LoggerService();
    log.error('a', new Error('x'));
    log.error('a', new Error('y'));
    log.error('b', new Error('x'));
    log.warn('a', new Error('x'));
    log.warn('a', new Error('x'));
    expect(error).toHaveBeenCalledTimes(3);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not take two different object or value details for one repeat', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = new LoggerService();
    log.error('failed', { status: 500 });
    log.error('failed', { status: 404 });
    log.error('failed', { status: 404 });
    log.error('failed', 7);
    log.error('failed', 8);
    expect(error).toHaveBeenCalledTimes(4);
  });

  it('never holds an info line back', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const log = new LoggerService();
    log.info('closed');
    log.info('closed');
    expect(info).toHaveBeenCalledTimes(2);
  });
});
