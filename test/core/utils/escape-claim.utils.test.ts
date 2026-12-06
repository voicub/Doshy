import { afterEach, describe, expect, it } from 'vitest';
import { escapeTaken, registerEscapeClaim } from '@/core/utils/escape-claim.utils';

const key = (k: string, defaultPrevented = false) =>
  ({ key: k, defaultPrevented }) as KeyboardEvent;

describe('escape claim', () => {
  let release: (() => void) | undefined;
  afterEach(() => release?.());

  it('is not taken when nothing is open', () => {
    expect(escapeTaken(key('Escape'))).toBe(false);
  });

  it('is taken while the panel stack says a panel or dialog will use it', () => {
    release = registerEscapeClaim(() => true);
    expect(escapeTaken(key('Escape'))).toBe(true);
  });

  it('is taken when a menu or field already used the key', () => {
    expect(escapeTaken(key('Escape', true))).toBe(true);
  });

  it('never claims another key', () => {
    release = registerEscapeClaim(() => true);
    expect(escapeTaken(key('Enter'))).toBe(false);
    expect(escapeTaken(key('r', true))).toBe(false);
  });

  it('forgets the claim when the stack unregisters', () => {
    registerEscapeClaim(() => true)();
    expect(escapeTaken(key('Escape'))).toBe(false);
  });

  it('keeps a newer claim when an older one unregisters late', () => {
    const old = registerEscapeClaim(() => false);
    release = registerEscapeClaim(() => true);
    old();
    expect(escapeTaken(key('Escape'))).toBe(true);
  });
});
