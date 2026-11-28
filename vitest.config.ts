import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { COVERAGE_EXCLUSIONS } from './test/coverage-exclusions';

// Unit tests live in `test/`, mirroring `src/` (`src/features/x/domain/y.utils.ts` is tested by
// `test/features/x/domain/y.utils.test.ts`). Fakes and fixtures sit beside the tests at the mirror path of what they
// stand in for. Coverage is reported (`npm run test:coverage`), not enforced yet: the gate is ratcheted per feature
// once it is migrated (see docs/architecture.md).
export default defineConfig({
  resolve: {
    alias: {
      '@test': fileURLToPath(new URL('./test', import.meta.url)),
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    // the plant, vegetation and hashing tests do real work: 5 s is too tight when the whole suite runs in parallel
    testTimeout: 60_000,
    include: ['test/**/*.test.ts'],
    passWithNoTests: true,
    setupFiles: ['./test/setup.ts'],
    restoreMocks: true,
    unstubGlobals: true,
    unstubEnvs: true,
    coverage: {
      provider: 'v8',
      all: true,
      include: ['src/**/*.ts'],
      exclude: ['**/*.d.ts', ...COVERAGE_EXCLUSIONS.map(([glob]) => glob)],
      reporter: ['text-summary', 'json-summary', 'lcov'],
    },
  },
});
