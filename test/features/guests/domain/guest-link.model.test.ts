import { describe, expect, it } from 'vitest';
import { isExpired, linkInfo } from '@/features/guests/domain/guest-link.model';
import { makeGuestLink } from './guest-link.fixture';

const HOUR = 3_600_000;
const NOW = 1_800_000_000_000;

describe('isExpired', () => {
  it('ends a link at the stroke of its hour (the end is exclusive)', () => {
    expect(isExpired({ expiresAt: NOW + HOUR }, NOW + HOUR - 1)).toBe(false);
    expect(isExpired({ expiresAt: NOW + HOUR }, NOW + HOUR)).toBe(true);
  });

  it('never ends a link that does not expire', () => {
    expect(isExpired({ expiresAt: null }, NOW * 10)).toBe(false);
  });
});

describe('linkInfo', () => {
  it('shows a link to its owner without any secret', () => {
    const info = linkInfo(
      makeGuestLink({
        pinHash: 'ab'.repeat(32),
        pinSalt: 'cd'.repeat(16),
        expiresAt: NOW - 1,
        live: true,
      }),
      NOW,
    );
    expect(info).toEqual({
      id: 'link1',
      label: '',
      createdAt: 1_800_000_000_000,
      expiresAt: NOW - 1,
      expired: true,
      lastUsedAt: null,
      pin: true,
      live: true,
      location: false,
    });
    expect(JSON.stringify(info)).not.toMatch(/abab|cdcd/);
  });
});
