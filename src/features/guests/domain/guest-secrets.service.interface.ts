/** The part of a link a session cookie is keyed with. */
export type SessionKey = { id: string; pin_hash: string };

/** Secrets of a guest link: the token in the address, the optional PIN and the cookie that remembers a correct PIN. Nothing here is ever logged. */
export interface IGuestSecretsService {
  newToken(): string;
  /** The owner's handle for a link (list, revoke). Not secret, and not derivable from the token. */
  newLinkId(): string;
  /** What the database keeps of a token: a lookup by this hash finds the link, and a stolen database file does not hold a working address. */
  hashToken(token: string): string;
  /** A salted, slow hash of a PIN, as hex. */
  hashPin(pin: string): Promise<{ hash: string; salt: string }>;
  /** Is `pin` the PIN behind this hash? Compared in constant time. Garbage stored values are simply "no". */
  verifyPin(pin: string, hashHex: string, saltHex: string): Promise<boolean>;
  /** The cookie value for a session that ends at `expires` (ms). */
  signSession(link: SessionKey, expires: number): string;
  /** Is `value` a session of this link that has not ended (and is not longer than a session can be)? */
  verifySession(value: string | null | undefined, link: SessionKey, now: number): boolean;
}
