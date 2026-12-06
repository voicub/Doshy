import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { transformSync } from 'esbuild';

const require = createRequire(import.meta.url);
const drop = require('./phosphor-weights.loader.cjs');
const DEFS = new URL('../../node_modules/@phosphor-icons/react/dist/defs/', import.meta.url);
const keysOf = (code) => [...code.matchAll(/^ {4}"(\w+)",$/gm)].map((m) => m[1]).sort();

test('every icon file keeps exactly the four weights Doshy uses and still parses', () => {
  const files = readdirSync(DEFS).filter((f) => f.endsWith('.es.js'));
  assert.ok(files.length > 1000, 'the Phosphor package ships its icons as dist/defs/*.es.js');
  for (const f of files) {
    const out = drop(readFileSync(new URL(f, DEFS), 'utf8'));
    assert.deepEqual(keysOf(out), ['bold', 'duotone', 'fill', 'regular'], f);
    transformSync(out, { format: 'esm' }); // throws on a syntax error
  }
});

test('a file it does not recognise is returned unchanged', () => {
  const other = 'export const x = 1;\n';
  assert.equal(drop(other), other);
});
