import type { GuestLink } from '@/features/guests/domain/guest-link.model';

/** A stored link: no PIN, never expires, not opened yet. */
export const makeGuestLink = (overrides: Partial<GuestLink> = {}): GuestLink => ({
  id: 'link1',
  dashboardId: 1,
  pinHash: null,
  pinSalt: null,
  createdAt: 1_800_000_000_000,
  expiresAt: null,
  lastUsedAt: null,
  label: '',
  live: false,
  location: false,
  ...overrides,
});
