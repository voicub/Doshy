import { describe, expect, it } from 'vitest';
import { plainError } from '@/core/utils/plain-error.utils';

describe('plainError', () => {
  it.each([
    ['fetch failed', 'Doshy cannot reach Home Assistant.'],
    ['Failed to fetch', 'Doshy cannot reach Home Assistant.'],
    ['Could not reach Home Assistant', 'Doshy cannot reach Home Assistant.'],
    ['getaddrinfo ENOTFOUND homeassistant.local', 'Doshy cannot reach Home Assistant.'],
    ['HA_URL / HA_TOKEN not set in .env.local', 'Home Assistant is not connected yet.'],
    ['HTTP 401 Unauthorized', 'Home Assistant refused the access token.'],
    ['the dashboard server did not answer', 'Home Assistant did not answer in time.'],
    ['The operation was aborted due to timeout', 'Home Assistant did not answer in time.'],
    ['HTTP 502', 'Home Assistant had a problem and could not answer.'],
  ])('%s', (raw, sentence) => {
    expect(plainError(raw)).toBe(sentence);
  });

  it('never returns the raw text: an unknown message gets the fallback', () => {
    expect(plainError('TypeError: x is not a function')).toBe('Something went wrong.');
    expect(plainError('weird', 'It did not load.')).toBe('It did not load.');
  });

  it('handles an empty message', () => {
    expect(plainError(null)).toBe('Something went wrong.');
    expect(plainError('')).toBe('Something went wrong.');
    expect(plainError(undefined, 'Nothing.')).toBe('Nothing.');
  });
});
