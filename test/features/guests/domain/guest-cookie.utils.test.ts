import assert from 'node:assert/strict';
import { test } from 'vitest';
import { cookieValue, sessionCookie } from '@/features/guests/domain/guest-cookie.utils';
import { SESSION_COOKIE } from '@/features/guests/domain/guest-links.constants';

const token = 'AbCdEfGhIjKlMnOpQrStUv';

test("the cookie is httpOnly, SameSite=Strict and limited to this link's API; Secure over https", () => {
  const c = sessionCookie(token, '1.x', 3600.9, true);
  assert.ok(c.startsWith(`${SESSION_COOKIE}=1.x; `));
  for (const part of [
    `Path=/api/guest/${token}`,
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=3600',
    'Secure',
  ])
    assert.ok(c.includes(part), part);
  assert.ok(!sessionCookie(token, '1.x', 5, false).includes('Secure'));
  assert.throws(
    () => sessionCookie('../../x', 'v', 5, false),
    'a token that is not a token never reaches a header (no cookie injection)',
  );
  assert.throws(() => sessionCookie('a'.repeat(21) + ';', 'v', 5, false));
});

test('a cookie never lives for less than nothing', () => {
  assert.match(sessionCookie(token, 'v', -5, false), /Max-Age=0/);
});

test('one cookie is picked out of a Cookie header', () => {
  assert.equal(cookieValue(`a=1; ${SESSION_COOKIE}=xyz; b=2`, SESSION_COOKIE), 'xyz');
  assert.equal(cookieValue(`x${SESSION_COOKIE}=nope`, SESSION_COOKIE), undefined);
  assert.equal(cookieValue(null, SESSION_COOKIE), undefined);
});
