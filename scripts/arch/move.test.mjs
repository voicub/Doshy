// Tests of the move codemod on a throwaway git repository.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const MOVE = fileURLToPath(new URL('./move.mjs', import.meta.url));
let dir;

const write = (rel, text) => {
  mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  writeFileSync(path.join(dir, rel), text);
};
const read = (rel) => readFileSync(path.join(dir, rel), 'utf8');
const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
const move = (map, ...flags) => {
  write('map.json', JSON.stringify(map));
  return spawnSync('node', [MOVE, 'map.json', ...flags], { cwd: dir, encoding: 'utf8' });
};

before(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'arch-move-'));
  git('init', '-q');
  write(
    'src/lib/a.ts',
    "import { b } from './b';\nimport { c } from '../lib/c.ts';\nimport data from './d.json' with { type: 'json' };\nexport const a = b + c + data.n;\n", // check-style:ignore sample source with legacy imports
  );
  write('src/lib/b.ts', 'export const b = 1;\n');
  write('src/lib/c.ts', 'export const c = 2;\n');
  write('src/lib/d.json', '{ "n": 3 }\n');
  write(
    'src/components/Panel.tsx',
    "import './Panel.css';\nimport { a } from '@/lib/a';\nexport const lazy = () => import('../lib/a.ts');\nexport type T = import('@/lib/a').X;\nexport const P = () => a;\n", // check-style:ignore sample source with legacy imports
  );
  write('src/components/Panel.css', '.p { color: red }\n@import "./Other.css";\n');
  write('src/components/Other.css', '.o { color: blue }\n');
  write(
    'test/lib/a.test.ts',
    "import { vi } from 'vitest';\nimport { a } from '@/lib/a';\nvi.mock('@/lib/b');\nconst u = new URL('../../src/lib/d.json', import.meta.url);\nexport { a, u, vi };\n",
  );
  write('test/lib/a.fake.ts', 'export const fake = 1;\n');
  write('docs/note.md', 'See `src/lib/a.ts` and `src/lib/a.tsx` and src/lib/ab.ts.\n');
  git('add', '-A');
  git(
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--no-verify',
    '-qm',
    'init',
  );
});
after(() => rmSync(dir, { recursive: true, force: true }));

test('--dry prints the plan and touches nothing', () => {
  const r = move({ 'src/lib/a.ts': 'src/features/f/domain/a.utils.ts' }, '--dry');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /src\/lib\/a\.ts -> src\/features\/f\/domain\/a\.utils\.ts/);
  assert.ok(existsSync(path.join(dir, 'src/lib/a.ts')));
});

test('moves a file, its mirrored test and fake, and rewrites every kind of reference', () => {
  const r = move({ 'src/lib/a.ts': 'src/features/f/domain/a.utils.ts' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(path.join(dir, 'src/features/f/domain/a.utils.ts')));
  assert.ok(!existsSync(path.join(dir, 'src/lib/a.ts')));
  // the moved file's own relative imports now point back with the alias
  assert.equal(
    read('src/features/f/domain/a.utils.ts').split('\n').slice(0, 3).join('\n'),
    "import { b } from '@/lib/b';\nimport { c } from '@/lib/c';\nimport data from '@/lib/d.json' with { type: 'json' };",
  );
  // importers: alias, relative with extension, dynamic import, import type
  assert.match(read('src/components/Panel.tsx'), /from '@\/features\/f\/domain\/a\.utils'/);
  assert.match(read('src/components/Panel.tsx'), /import\('@\/features\/f\/domain\/a\.utils'\)/);
  assert.match(read('src/components/Panel.tsx'), /import\('@\/features\/f\/domain\/a\.utils'\)\.X/);
  assert.match(read('src/components/Panel.tsx'), /import '\.\/Panel\.css'/);
  // the mirrored test moved to the mirror path, with vi.mock and new URL kept valid
  const test = read('test/features/f/domain/a.utils.test.ts');
  assert.match(test, /from '@\/features\/f\/domain\/a\.utils'/);
  assert.match(test, /vi\.mock\('@\/lib\/b'\)/);
  assert.match(test, /new URL\('\.\.\/\.\.\/\.\.\/\.\.\/src\/lib\/d\.json', import\.meta\.url\)/);
  assert.ok(existsSync(path.join(dir, 'test/features/f/domain/a.utils.fake.ts')));
  // docs: the exact path only
  assert.equal(
    read('docs/note.md'),
    'See `src/features/f/domain/a.utils.ts` and `src/lib/a.tsx` and src/lib/ab.ts.\n',
  );
});

test('moving a component takes its colocated css and fixes css and relative imports', () => {
  const r = move({ 'src/components/Panel.tsx': 'src/features/f/presentation/panel.tsx' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(path.join(dir, 'src/features/f/presentation/panel.css')));
  assert.match(read('src/features/f/presentation/panel.tsx'), /import '\.\/panel\.css'/);
  assert.match(
    read('src/features/f/presentation/panel.css'),
    /@import "\.\.\/\.\.\/\.\.\/components\/Other\.css"/,
  );
});

test('is idempotent: running the same map again changes nothing', () => {
  const before = git('status', '--porcelain');
  const r = move({ 'src/lib/a.ts': 'src/features/f/domain/a.utils.ts' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /0 file\(s\) to move, 1 already moved/);
  assert.equal(git('status', '--porcelain'), before);
});

test('refuses a target that exists, a collision, a missing source and a cycle', () => {
  assert.match(move({ 'src/lib/b.ts': 'src/lib/c.ts' }).stderr, /target exists/);
  assert.match(
    move({ 'src/lib/b.ts': 'src/lib/z.ts', 'src/lib/c.ts': 'src/lib/z.ts' }).stderr,
    /collision/,
  );
  assert.match(move({ 'src/lib/nope.ts': 'src/lib/y.ts' }).stderr, /does not exist/);
  assert.match(
    move({ 'src/lib/b.ts': 'src/lib/c.ts', 'src/lib/c.ts': 'src/lib/b.ts' }).stderr,
    /cycle/,
  );
});

test('a chain of renames is ordered so nothing is overwritten', () => {
  const r = move({ 'src/lib/b.ts': 'src/lib/c2.ts', 'src/lib/c.ts': 'src/lib/c3.ts' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(read('src/lib/c2.ts'), 'export const b = 1;\n');
  assert.equal(read('src/lib/c3.ts'), 'export const c = 2;\n');
});

test('releases the lock, also after a refusal', () => {
  move({ 'src/lib/nope.ts': 'src/lib/y.ts' });
  assert.ok(!existsSync(path.join(dir, '.arch-lock')));
});
