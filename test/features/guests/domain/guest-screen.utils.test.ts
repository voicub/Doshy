import { describe, expect, it } from 'vitest';
import {
  screenAfter,
  screenAfterSessionFail,
  type GuestFail,
} from '@/features/guests/domain/guest-screen.utils';

const fail = (status: number, code: string): GuestFail => ({
  ok: false,
  status,
  code,
  message: 'words',
  retryAfter: null,
});

describe('screenAfter', () => {
  it('says the link is gone for a 404 and asks for the PIN when the server does', () => {
    expect(screenAfter(fail(404, 'not_found'))).toEqual({ kind: 'gone' });
    expect(screenAfter(fail(401, 'pin_required'))).toEqual({ kind: 'pin' });
  });

  it('keeps every other failure as a problem in words', () => {
    expect(screenAfter(fail(429, 'slow_down'))).toEqual({ kind: 'problem', message: 'words' });
    expect(screenAfter(fail(0, 'offline'))).toEqual({ kind: 'problem', message: 'words' });
    expect(screenAfter(fail(401, 'other'))).toEqual({ kind: 'problem', message: 'words' });
  });
});

describe('screenAfterSessionFail', () => {
  it('treats a network or server hiccup as a problem to try again', () => {
    for (const status of [0, 500, 503, 429])
      expect(screenAfterSessionFail(fail(status, 'x'))).toEqual({
        kind: 'problem',
        message: 'words',
      });
  });

  it('treats anything else as a link that does not work', () => {
    for (const status of [400, 401, 403, 404])
      expect(screenAfterSessionFail(fail(status, 'x'))).toEqual({ kind: 'gone' });
  });
});
