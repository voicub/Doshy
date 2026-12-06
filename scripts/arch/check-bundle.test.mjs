import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compare, measureBuild } from './check-bundle.mjs';

/** A fake production build: two scripts (one in the first load of "/"), one stylesheet. */
function fakeBuild() {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-budget-'));
  const chunks = join(dir, '.next/static/chunks');
  mkdirSync(chunks, { recursive: true });
  mkdirSync(join(dir, '.next/diagnostics'), { recursive: true });
  writeFileSync(join(chunks, 'a.js'), 'x'.repeat(1000));
  writeFileSync(join(chunks, 'b.js'), 'y'.repeat(3000));
  writeFileSync(join(chunks, 'c.css'), 'z'.repeat(500));
  const stats = [
    {
      route: '/',
      firstLoadUncompressedJsBytes: 1000,
      firstLoadChunkPaths: ['.next/static/chunks/a.js'],
    },
  ];
  writeFileSync(join(dir, '.next/diagnostics/route-bundle-stats.json'), JSON.stringify(stats));
  return dir;
}

test('measureBuild reports first load, totals, biggest chunk and css', () => {
  const dir = fakeBuild();
  try {
    const m = measureBuild(dir);
    assert.equal(m.firstLoadJsBytes, 1000);
    assert.equal(m.staticJsBytes, 4000);
    assert.equal(m.largestChunkBytes, 3000);
    assert.equal(m.cssBytes, 500);
    assert.equal(m.chunkCount, 2);
    assert.ok(
      m.firstLoadJsGzipBytes > 0 && m.firstLoadJsGzipBytes < 1000,
      'repetitive text compresses',
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('compare flags only the metrics over their budget', () => {
  const rows = compare(
    { staticJsBytes: 4000, chunkCount: 2 },
    { staticJsBytes: 3999, chunkCount: 2 },
  );
  assert.deepEqual(
    rows.map((r) => [r.metric, r.over]),
    [
      ['staticJsBytes', true],
      ['chunkCount', false],
    ],
  );
});
