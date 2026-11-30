import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, test, vi } from 'vitest';
import {
  appPathname,
  basePath,
  inIngress,
  withBase,
  withoutBase,
} from '@/core/utils/base-path.utils';

const BASE = '/api/hassio_ingress/Xs3V-abc_123';

afterEach(() => vi.unstubAllGlobals());

test('withBase prefixes path-absolute addresses once and leaves everything else alone', () => {
  for (const [input, want] of [
    ['/m/3', `${BASE}/m/3`],
    ['/', `${BASE}/`],
    ['/?plan=2&embed=1', `${BASE}/?plan=2&embed=1`],
    [`${BASE}/m/3`, `${BASE}/m/3`],
    [`${BASE}?x=1`, `${BASE}?x=1`],
    ['//cdn.example/x', '//cdn.example/x'],
    ['https://example.com/m/3', 'https://example.com/m/3'],
    ['data:image/png;base64,AA', 'data:image/png;base64,AA'],
    ['blob:http://x/1', 'blob:http://x/1'],
    ['?embed=1', '?embed=1'],
    ['#top', '#top'],
    ['./x', './x'],
    ['x', 'x'],
    ['', ''],
  ] as const)
    assert.equal(withBase(input, BASE), want, input);
});

test('without a base nothing changes', () => {
  assert.equal(withBase('/m/3', ''), '/m/3');
  assert.equal(withoutBase('/m/3', ''), '/m/3');
});

test('withoutBase gives the path as Doshy knows it', () => {
  assert.equal(withoutBase(`${BASE}/m/3`, BASE), '/m/3');
  assert.equal(withoutBase(`${BASE}/`, BASE), '/');
  assert.equal(withoutBase(BASE, BASE), '/');
  assert.equal(withoutBase(`${BASE}/view/abc`, BASE), '/view/abc');
  assert.equal(withoutBase('/m/3', BASE), '/m/3');
  assert.equal(withoutBase(`${BASE}suffix/m/3`, BASE), `${BASE}suffix/m/3`);
});

test('the base is whatever the page announced, and empty on the server and in a plain page', () => {
  assert.equal(basePath(), ''); // no window at all
  assert.equal(inIngress(), false);
  vi.stubGlobal('window', {});
  assert.equal(basePath(), '');
  vi.stubGlobal('window', { __DOSHY_BASE__: BASE });
  assert.equal(basePath(), BASE);
  assert.equal(inIngress(), true);
  assert.equal(withBase('/m/3'), `${BASE}/m/3`);
  vi.stubGlobal('location', { pathname: `${BASE}/m/3` });
  assert.equal(appPathname(), '/m/3');
});

// A script can prefix what a page fetches, but not an address CSS resolves by itself: it must go through withBase (src/core/utils/base-path.utils.ts).
test('no stylesheet or style string names an absolute path in url()', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
    );
  const offenders: string[] = [];
  for (const file of walk('src').filter((f) => /\.(css|ts|tsx)$/.test(f))) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/url\(\s*["'`]?\/(?!\/)/.test(line) && !line.includes('withBase'))
        offenders.push(`${file}:${i + 1}`);
    });
  }
  assert.deepEqual(offenders, []);
});
