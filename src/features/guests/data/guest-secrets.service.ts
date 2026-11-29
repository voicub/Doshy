// Secrets of a guest link: the token in the address, the optional PIN and the cookie that remembers a correct PIN. Only node:crypto, no I/O.
// Nothing here is ever logged. See docs/sharing.md for the threat model.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { injectable } from 'inversify';
import { PIN_RE, SESSION_TTL_MS } from '@/features/guests/domain/guest-links.constants';
import type {
  IGuestSecretsService,
  SessionKey,
} from '@/features/guests/domain/guest-secrets.service.interface';

// scrypt (memory-hard, so a stolen hash is slow to attack): N = 2^14 uses 16 MB for about 50 ms on a desktop. Async, so it runs on the thread pool, not on the event loop.
const SCRYPT_COST = { N: 1 << 14, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_BYTES = 32;

function derive(pin: string, salt: Buffer): Promise<Buffer> {
  const { promise, resolve, reject } = Promise.withResolvers<Buffer>();
  scrypt(pin, salt, KEY_BYTES, SCRYPT_COST, (e, key) => (e ? reject(e) : resolve(key)));
  return promise;
}

// The session cookie is "<expiry ms>.<mac>". The key is the link's own PIN hash (secret, high entropy, only in the database), so there is no extra server secret to store,
// nothing to rotate, and a revoked link (its row is gone) or a link with another PIN (a new link) can never accept an old cookie. A link without a PIN needs no cookie at all.
const mac = (link: SessionKey, expires: number) =>
  createHmac('sha256', Buffer.from(link.pin_hash, 'hex'))
    .update(`doshy-guest-v1|${link.id}|${expires}`)
    .digest('base64url');

@injectable()
export class GuestSecretsService implements IGuestSecretsService {
  newToken(): string {
    return randomBytes(16).toString('base64url');
  }

  newLinkId(): string {
    return randomBytes(9).toString('base64url');
  }

  hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async hashPin(pin: string): Promise<{ hash: string; salt: string }> {
    const salt = randomBytes(16);
    return { hash: (await derive(pin, salt)).toString('hex'), salt: salt.toString('hex') };
  }

  async verifyPin(pin: string, hashHex: string, saltHex: string): Promise<boolean> {
    if (!PIN_RE.test(pin) || !/^[0-9a-f]{64}$/.test(hashHex) || !/^[0-9a-f]{32}$/.test(saltHex))
      return false;
    const got = await derive(pin, Buffer.from(saltHex, 'hex'));
    return timingSafeEqual(got, Buffer.from(hashHex, 'hex'));
  }

  signSession(link: SessionKey, expires: number): string {
    return `${expires}.${mac(link, expires)}`;
  }

  verifySession(value: string | null | undefined, link: SessionKey, now: number): boolean {
    const m = /^(\d{10,16})\.([A-Za-z0-9_-]{43})$/.exec(value ?? '');
    if (!m) return false;
    const expires = Number(m[1]);
    if (expires <= now || expires > now + SESSION_TTL_MS) return false;
    const want = Buffer.from(mac(link, expires));
    const have = Buffer.from(m[2]);
    return want.length === have.length && timingSafeEqual(want, have);
  }
}
