import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_BUNDLE_BYTES } from '@/features/backup/domain/backup.constants';
import { MAX_TOTAL_BYTES } from '@/features/models/domain/resources.constants';

const MIB = 1024 * 1024;
const UNITS: Record<string, number> = { b: 1, kb: 1024, mb: MIB, gb: 1024 * MIB };

/** The `proxyClientMaxBodySize` written in next.config.ts, in bytes (0 when absent, which means Next's 10 MB default applies). */
function proxyBodyLimit(): number {
  const text = readFileSync(join(process.cwd(), 'next.config.ts'), 'utf8');
  const m = /proxyClientMaxBodySize:\s*'(\d+)(b|kb|mb|gb)'/i.exec(text);
  return m ? Number(m[1]) * UNITS[m[2]!.toLowerCase()]! : 0;
}

describe('next config', () => {
  // Next cuts a request body at this size without an error when src/proxy.ts exists: a bigger backup then arrives damaged.
  it('lets the biggest upload through the proxy (everything stored plus the database)', () => {
    expect(proxyBodyLimit()).toBeGreaterThanOrEqual(MAX_TOTAL_BYTES + 256 * MIB);
  });

  it('lets the biggest backup bundle through too (Export everything / Import everything)', () => {
    expect(proxyBodyLimit()).toBeGreaterThanOrEqual(MAX_BUNDLE_BYTES);
  });
});
