#!/usr/bin/env node
// `npm test`: runs every dependency free suite and prints one line per suite; exits 1 when any fails.
//   node scripts/run-checks.mjs            all suites
//   node scripts/run-checks.mjs --no-unit  without Vitest (it has its own scripts: test:unit, test:coverage)
// python3 is optional locally (CI runs the integration helper tests in its own step); a missing python3 is reported, not failed.
import { spawnSync } from 'node:child_process';

const suites = [
  ['style rules (dashes, emojis, extensions)', 'node', ['scripts/arch/check-style.mjs']],
  [
    'CSS ratchet (numeric font-size, radius, z-index, hex literals only go down)',
    'node',
    ['scripts/arch/check-css.mjs'],
  ],
  ['doc paths exist (docs, README, comments)', 'node', ['scripts/arch/check-docs.mjs']],
  [
    'DI imports (lazy container: modules imported where resolved)',
    'node',
    ['scripts/arch/check-di.mjs'],
  ],
  [
    'arch scripts and add-on scripts',
    'node',
    ['--test', 'scripts/*.test.mjs', 'scripts/arch/*.test.mjs', 'scripts/build/*.test.mjs'],
  ],
  [
    'bundle budget (skips itself without a production build newer than the sources)',
    'node',
    ['scripts/arch/check-bundle.mjs'],
  ],
  [
    'native cards bundle is fresh (esbuild of src/features/lovelace)',
    'node',
    ['scripts/build-cards.mjs', '--check'],
  ],
  ['integration helper (python)', 'python3', ['-m', 'unittest', 'discover', '-s', 'tests']],
  ['unit tests (vitest)', 'node', ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers=4']],
];

let failed = 0;
for (const [name, cmd, args] of suites) {
  if (process.argv.includes('--no-unit') && name.includes('vitest')) continue;
  const started = Date.now();
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: false });
  if (r.error?.code === 'ENOENT') {
    console.log(`skip  ${name}: ${cmd} is not installed`);
    continue;
  }
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  if (r.status === 0) console.log(`ok    ${name} (${seconds}s)`);
  else {
    failed++;
    console.log(`FAIL  ${name} (${seconds}s)`);
    console.log(`${r.stdout ?? ''}${r.stderr ?? ''}`.split('\n').slice(-60).join('\n'));
  }
}
process.exit(failed ? 1 : 0);
