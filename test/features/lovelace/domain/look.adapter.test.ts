import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { lightColor } from '@/features/lovelace/domain/look.adapter';

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? sources(join(dir, d.name)) : d.name.endsWith('.ts') ? [join(dir, d.name)] : []));
}

test('only look.adapter.ts reaches into the mobile feature, so mobile can be deleted by re-pointing one file', () => {
  const root = join(process.cwd(), 'src/features/lovelace');
  const offenders = sources(root).filter((f) => !f.endsWith('look.adapter.ts') && /features\/mobile\//.test(readFileSync(f, 'utf8')));
  expect(offenders).toEqual([]);
});

test('no lovelace file imports another feature except through the domain contract of devices (types) and core', () => {
  const root = join(process.cwd(), 'src/features/lovelace');
  const bad = sources(root).flatMap((f) => (readFileSync(f, 'utf8').match(/from '@\/features\/(?!lovelace\/)([a-z-]+)\//g) ?? []).map((m) => `${f}: ${m}`)).filter((m) => !/(look|health)\.adapter\.ts/.test(m));
  expect(bad).toEqual([]);
});

test('only health.adapter.ts reaches into the health feature, and only into its pure domain files', () => {
  const root = join(process.cwd(), 'src/features/lovelace');
  const imports = sources(root).flatMap((f) => (readFileSync(f, 'utf8').match(/from '@\/features\/health\/[^']+'/g) ?? []).map((m) => `${f}: ${m}`));
  expect(imports.filter((m) => !m.split(':')[0].endsWith('health.adapter.ts'))).toEqual([]);
  expect(imports.filter((m) => !/features\/health\/domain\//.test(m))).toEqual([]);
});

test('a light shines its real colour, falling back to warm white', () => {
  expect(lightColor({ state: 'on', attributes: { rgb_color: [10, 20, 30] } })).toEqual([10, 20, 30]);
  expect(lightColor({ state: 'on', attributes: {} })).toEqual([255, 196, 120]);
  expect(lightColor(undefined)).toEqual([255, 196, 120]);
});
