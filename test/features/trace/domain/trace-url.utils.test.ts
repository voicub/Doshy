import { describe, expect, it } from 'vitest';
import { traceUrl } from '@/features/trace/domain/trace-url.utils';

describe('traceUrl', () => {
  it('addresses the stored picture under the resources route', () => {
    expect(traceUrl('trace-0123456789abcdef01234567')).toBe(
      '/api/db/resources/trace-0123456789abcdef01234567',
    );
  });

  it('escapes anything that could leave the path', () => {
    expect(traceUrl('a/b?c')).toBe('/api/db/resources/a%2Fb%3Fc');
  });
});
