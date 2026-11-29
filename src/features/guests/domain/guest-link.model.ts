import type { Expiry } from './guest-links.constants';

export type { Expiry };

/** A row as the server uses it. */
export type GuestLink = {
  id: string;
  dashboardId: number;
  pinHash: string | null;
  pinSalt: string | null;
  createdAt: number;
  expiresAt: number | null;
  lastUsedAt: number | null;
  label: string;
  live: boolean;
  location: boolean;
};

/** A link as the owner's list shows it (never a hash, never the token). */
export type GuestLinkInfo = {
  id: string;
  label: string;
  createdAt: number;
  expiresAt: number | null;
  expired: boolean;
  lastUsedAt: number | null;
  pin: boolean;
  live: boolean;
  location: boolean;
};

/** What a create request asks for, checked (`parseNewLink`). */
export type NewLink = {
  dashboardId: number;
  label: string;
  pin: string | null;
  expires: Expiry;
  live: boolean;
  location: boolean;
};

/** What the owner's form sends (the browser side of `NewLink`: the PIN is text, empty for none). */
export type NewLinkInput = {
  dashboardId: number;
  label: string;
  pin: string;
  expires: Expiry;
  live: boolean;
  location: boolean;
};

export const isExpired = (l: Pick<GuestLink, 'expiresAt'>, now: number): boolean =>
  l.expiresAt !== null && l.expiresAt <= now;

export const linkInfo = (l: GuestLink, now: number): GuestLinkInfo => ({
  id: l.id,
  label: l.label,
  createdAt: l.createdAt,
  expiresAt: l.expiresAt,
  expired: isExpired(l, now),
  lastUsedAt: l.lastUsedAt,
  pin: l.pinHash !== null,
  live: l.live,
  location: l.location,
});
