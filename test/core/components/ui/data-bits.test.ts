import { describe, expect, it } from 'vitest';
import { size } from '@/core/components/ui/data-bits';

describe('size', () => {
  it('writes bytes, kilobytes (one decimal below 10 KB) and megabytes', () => {
    expect(size(512)).toBe('512 B');
    expect(size(1536)).toBe('1.5 KB');
    expect(size(20 * 1024)).toBe('20 KB');
    expect(size(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
