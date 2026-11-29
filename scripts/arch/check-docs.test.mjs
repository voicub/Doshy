// Tests of the doc path check (check-docs.mjs) with an injected file system.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { problemsIn } from './check-docs.mjs';

const present = new Set(['src/core/di/container.ts', 'src/features/a/domain', 'docs/a.md']);
const exists = (p) => present.has(p);
const run = (file, text) => problemsIn(file, text, exists).map(([, msg]) => msg);

test('an existing path in backticks passes, a missing one is reported', () => {
  assert.deepEqual(run('docs/x.md', 'see `src/core/di/container.ts` and `docs/a.md:12`.'), []);
  assert.match(
    run('docs/x.md', 'see `src/core/di/nope.ts`')[0],
    /does not exist: "src\/core\/di\/nope.ts"/,
  );
});

test('an extensionless module path resolves through its extensions', () => {
  const found = (p) => p === 'src/core/di/container.ts';
  assert.deepEqual(problemsIn('src/a.ts', '// see src/core/di/container', found), []);
});

test('globs, placeholders and brace sets are skipped', () => {
  assert.deepEqual(
    run(
      'docs/x.md',
      '`src/features/*/domain` `src/features/<feature>/domain` `src/features/{a,b}/x`',
    ),
    [],
  );
});

test('the deleted folders are always an error, even when written bare', () => {
  assert.match(run('docs/x.md', '`src/lib/db`')[0], /deleted folder/);
  assert.match(run('docs/x.md', '`test/components/x.test.ts`')[0], /deleted folder/);
  assert.match(run('docs/x.md', '`lib/planThumb.ts`')[0], /deleted folder/);
  assert.deepEqual(run('docs/x.md', '`src/core/lib/theme.store.ts` is `src/core/lib`'), [
    'path does not exist: "src/core/lib/theme.store.ts"',
    'path does not exist: "src/core/lib"',
  ]);
});

test('docs read backticks only, code reads comments only', () => {
  assert.deepEqual(run('docs/x.md', 'src/lib/db without backticks'), []);
  assert.deepEqual(run('src/a.ts', "const p = 'src/lib/db';"), []);
  assert.match(run('src/a.ts', 'const p = 1; // moved from src/lib/db')[0], /deleted folder/);
  assert.match(run('src/a.css', '/* the old\n   components/ui/sheet.css */')[0], /deleted folder/);
});

test('a line with check-docs:ignore is exempt', () => {
  assert.deepEqual(run('docs/x.md', '`src/lib/db` <!-- check-docs:ignore -->'), []);
});
