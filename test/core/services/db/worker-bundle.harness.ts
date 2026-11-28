import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildSync } from 'esbuild';

let bundled: string | undefined;

/**
 * Path of the plan-writer worker (`test-worker.harness.ts`) bundled for plain Node: a worker thread does not go
 * through Vitest's resolver, so the `@/` aliases are resolved here, once per test process.
 */
export function workerBundle(): string {
  if (bundled) return bundled;
  const outfile = join(mkdtempSync(join(tmpdir(), 'doshy-worker-')), 'worker.mjs');
  buildSync({
    entryPoints: [new URL('./test-worker.harness.ts', import.meta.url).pathname],
    outfile,
    bundle: true,
    platform: 'node',
    format: 'esm',
    alias: { '@': new URL('../../../../src', import.meta.url).pathname },
  });
  bundled = outfile;
  return outfile;
}
