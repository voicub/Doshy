import { SESSION_COOKIE, TOKEN_RE } from './guest-links.constants';

/** One cookie's value out of a `Cookie` header, or undefined. */
export function cookieValue(header: string | null, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return undefined;
}

/**
 * The Set-Cookie header: httpOnly (scripts cannot read it), SameSite=Strict (never sent from another site), and Path limited to this one link's API (it is never sent
 * to the owner's routes or to any other link). `secure` when the page is served over https.
 */
export function sessionCookie(
  token: string,
  value: string,
  maxAgeSeconds: number,
  secure: boolean,
): string {
  if (!TOKEN_RE.test(token)) throw new Error('not a token');
  return `${SESSION_COOKIE}=${value}; Path=/api/guest/${token}; HttpOnly; SameSite=Strict; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}${secure ? '; Secure' : ''}`;
}
