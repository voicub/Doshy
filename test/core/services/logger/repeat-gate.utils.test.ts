import { describe, expect, it } from 'vitest';
import { repeatGate } from '@/core/services/logger/repeat-gate.utils';

const MIN = 60_000;

describe('repeatGate', () => {
  it('lets the first of a key through, holds identical ones back and lets one summary through per window', () => {
    let t = 0;
    const gate = repeatGate(10 * MIN, () => t);
    expect(gate('a')).toBe('');
    for (let i = 0; i < 99; i++) expect(gate('a')).toBeNull();
    t = 10 * MIN;
    expect(gate('a')).toBe(' (x100 in the last 10 minutes)');
    expect(gate('a')).toBeNull();
    expect(gate('b')).toBe('');
  });

  it('forgets the oldest key beyond 64 keys', () => {
    const gate = repeatGate();
    for (let i = 0; i < 65; i++) gate(`k${i}`);
    expect(gate('k0')).toBe(''); // forgotten: it is a first occurrence again
    expect(gate('k64')).toBeNull();
  });
});
