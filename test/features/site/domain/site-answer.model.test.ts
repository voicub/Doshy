import { describe, expect, it, vi } from 'vitest';
import { SiteError } from '@/features/site/domain/site.errors';
import { answerOf, siteFailure } from '@/features/site/domain/site-answer.model';

describe('answerOf', () => {
  it('wraps the value of a job that worked', async () => {
    const log = vi.fn();
    expect(await answerOf(async () => 42, 'fallback', log)).toEqual({ ok: true, value: 42 });
    expect(log).not.toHaveBeenCalled();
  });

  it('keeps the status and sentence of a SiteError without logging it', async () => {
    const log = vi.fn();
    const answer = await answerOf(
      async () => {
        throw new SiteError(429, 'Slow down.');
      },
      'fallback',
      log,
    );
    expect(answer).toEqual(siteFailure(429, 'Slow down.'));
    expect(log).not.toHaveBeenCalled();
  });

  it('logs anything else and answers a 500 with the fallback sentence only', async () => {
    const log = vi.fn();
    const boom = new Error('secret path /etc/passwd');
    const answer = await answerOf(
      async () => {
        throw boom;
      },
      'Something went wrong.',
      log,
    );
    expect(answer).toEqual({ ok: false, status: 500, error: 'Something went wrong.' });
    expect(log).toHaveBeenCalledWith(boom);
  });
});
