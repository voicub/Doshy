import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Bundle guard (docs/performance-load.md): what a route reaches through STATIC imports is downloaded before its first paint. A phone dashboard must not pull three.js, and the root
 * layout (every route) must not pull the plan store, the catalog or three.js: the wall display, the screensaver and the model parser load behind `import()`.
 */
const SRC = resolve(__dirname, '../../../src');
const EXTENSIONS = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'];
// `import type` and `export type` are erased; dynamic `import()` is not matched (it has no `from` and starts with a parenthesis)
const STATIC = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/g;

function fileOf(spec: string, from: string): string | null {
  const base = spec.startsWith('@/') ? join(SRC, spec.slice(2)) : resolve(dirname(from), spec);
  for (const ext of EXTENSIONS) {
    const file = base + ext;
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
  return null;
}

/** Every package and every source file the entry reaches through static imports. */
function reach(entry: string): { files: Set<string>; packages: Set<string> } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const queue = [join(SRC, entry)];
  while (queue.length) {
    const file = queue.pop() as string;
    if (files.has(file)) continue;
    files.add(file);
    for (const m of readFileSync(file, 'utf8').matchAll(STATIC)) {
      const spec = m[1];
      if (!spec.startsWith('.') && !spec.startsWith('@/')) packages.add(spec);
      else {
        const next = fileOf(spec, file);
        if (next) queue.push(next);
      }
    }
  }
  return { files, packages };
}

const THREE = (p: string) =>
  p === 'three' || p.startsWith('three/') || p.startsWith('@react-three/');

describe('what a route loads before its first paint', () => {
  it('the root layout reaches neither three.js nor the plan store nor the catalog', () => {
    const { files, packages } = reach('app/layout.tsx');
    expect([...packages].filter(THREE)).toEqual([]);
    const names = [...files].map((f) => f.slice(SRC.length));
    expect(names.filter((f) => /plans\.store|catalog\.utils/.test(f))).toEqual([]);
  });

  it('the phone dashboard (/m/[id]) reaches no three.js', () => {
    expect([...reach('app/_shell/mobile-viewer.tsx').packages].filter(THREE)).toEqual([]);
  });

  it('the guest shell reaches no three.js before the link is opened', () => {
    expect([...reach('app/_shell/guest-page.tsx').packages].filter(THREE)).toEqual([]);
  });
});
