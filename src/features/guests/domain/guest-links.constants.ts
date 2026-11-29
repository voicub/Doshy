export const MAX_LINKS_PER_PLAN = 10;
export const MAX_LABEL = 40;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** The choices the owner gets for "how long should it work"; anything else is refused. */
export const EXPIRY_CHOICES = { '1h': HOUR, '1d': DAY, '7d': 7 * DAY, never: null } as const;
export type Expiry = keyof typeof EXPIRY_CHOICES;

/** An expired link stays in the owner's list (so it can be seen and removed) for this long, then it is dropped. */
export const KEEP_EXPIRED_MS = 7 * DAY;
/** `last_used_at` is written at most this often per link (a viewer polls; the database is not a log). */
export const TOUCH_EVERY_MS = 60_000;

/** 16 random bytes (128 bits) as base64url = 22 characters. Guessing one is out of the question; the PIN is a second lock for a link that was forwarded. */
export const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;
export const PIN_RE = /^\d{4,8}$/;

export const SESSION_COOKIE = 'doshy_guest';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
