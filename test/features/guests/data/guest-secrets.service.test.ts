import assert from "node:assert/strict";
import { test } from 'vitest';
import { GuestSecretsService } from "@/features/guests/data/guest-secrets.service";
import { PIN_RE, SESSION_TTL_MS, TOKEN_RE } from "@/features/guests/domain/guest-links.constants";

const secrets = new GuestSecretsService();

test("a token is 128 random bits, never repeats, and only its hash is what gets stored", () => {
  const tokens = new Set(Array.from({ length: 200 }, () => secrets.newToken()));
  assert.equal(tokens.size, 200);
  for (const t of tokens) assert.match(t, TOKEN_RE);
  const [a] = tokens;
  assert.match(secrets.hashToken(a), /^[0-9a-f]{64}$/);
  assert.notEqual(secrets.hashToken(a), a);
  assert.equal(secrets.hashToken(a), secrets.hashToken(a));
  assert.notEqual(secrets.newLinkId(), secrets.newLinkId());
});

test("a PIN is checked against its salted hash: the right one passes, anything else (even a near miss or junk) does not", async () => {
  const stored = await secrets.hashPin("4821");
  assert.match(stored.hash, /^[0-9a-f]{64}$/);
  assert.match(stored.salt, /^[0-9a-f]{32}$/);
  assert.equal(await secrets.verifyPin("4821", stored.hash, stored.salt), true);
  for (const bad of ["4822", "482", "48211", "", "abcd", "4821 ", "04821"]) assert.equal(await secrets.verifyPin(bad, stored.hash, stored.salt), false, JSON.stringify(bad));
  assert.equal(await secrets.verifyPin("4821", "not-hex", stored.salt), false, "a damaged row never lets anybody in");
  assert.equal(await secrets.verifyPin("4821", stored.hash, "00"), false);
  const again = await secrets.hashPin("4821");
  assert.notEqual(again.hash, stored.hash, "the salt differs, so equal PINs do not look equal in the database");
});

test("which strings are PINs", () => {
  for (const ok of ["1234", "12345678", "0000"]) assert.match(ok, PIN_RE);
  for (const bad of ["123", "123456789", "12a4", " 1234", ""]) assert.doesNotMatch(bad, PIN_RE);
});

const link = { id: "abc123", pin_hash: "ab".repeat(32) };
const now = 1_700_000_000_000;

test("a session cookie is good for its own link until it ends, and for nothing else", () => {
  const value = secrets.signSession(link, now + 1000);
  assert.equal(secrets.verifySession(value, link, now), true);
  assert.equal(secrets.verifySession(value, link, now + 1000), false, "ended");
  assert.equal(secrets.verifySession(value, { ...link, id: "other" }, now), false, "another link");
  assert.equal(secrets.verifySession(value, { ...link, pin_hash: "cd".repeat(32) }, now), false, "the link was made again with another PIN");
  assert.equal(secrets.verifySession(undefined, link, now), false);
  assert.equal(secrets.verifySession("", link, now), false);
});

test("a tampered or invented cookie is refused", () => {
  const [exp, mac] = secrets.signSession(link, now + 1000).split(".");
  assert.equal(secrets.verifySession(`${Number(exp) + 1}.${mac}`, link, now), false, "a later end with the old signature");
  assert.equal(secrets.verifySession(`${exp}.${mac.slice(0, -1)}A`, link, now), false);
  assert.equal(secrets.verifySession(`${exp}.${"A".repeat(43)}`, link, now), false);
  assert.equal(secrets.verifySession(`${now + 1000}`, link, now), false, "no signature");
  const forever = secrets.signSession(link, now + 10 * SESSION_TTL_MS);
  assert.equal(secrets.verifySession(forever, link, now), false, "longer than a session can be, even though it is signed");
});
