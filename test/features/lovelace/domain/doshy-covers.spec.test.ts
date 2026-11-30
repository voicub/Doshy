import { expect, test } from 'vitest';
import { COVERS_SPEC } from '@/features/lovelace/domain/doshy-covers.spec';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

test('a good config has no problems', () => {
  expect(
    validateConfig(COVERS_SPEC, {
      type: 'custom:doshy-covers',
      ...{
        entities: ['cover.a'],
        covers: [{ entity: 'cover.b', kind: 'garage' }],
        layout: 'compact',
      },
    }),
  ).toEqual([]);
});

test('a bad value is one plain sentence that names the key', () => {
  const problems = validateConfig(COVERS_SPEC, {
    type: 'custom:doshy-covers',
    ...{ entities: ['cover.a'], covers: [{ entity: 'cover.b', kind: 'teapot' }] },
  });
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('kind');
});

test('an unknown element is refused with the list of known ones', () => {
  const problems = validateConfig(COVERS_SPEC, {
    type: 'custom:doshy-covers',
    elements: { nope: { color: 'red' } },
  });
  expect(problems.join(' ')).toContain('Unknown element "nope"');
  expect(problems.join(' ')).toContain('card');
});

test('element ids are unique and every element offers some style', () => {
  const ids = COVERS_SPEC.elements.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toContain('card');
  for (const e of COVERS_SPEC.elements) expect(e.groups.length, e.id).toBeGreaterThan(0);
});

test('the stub config names the card', () => {
  expect(stubConfig(COVERS_SPEC, undefined)).toMatchObject({ type: 'custom:doshy-covers' });
});
