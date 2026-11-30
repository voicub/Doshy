import { expect, test } from 'vitest';
import { PEOPLE_SPEC } from '@/features/lovelace/domain/doshy-people.spec';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

test('a good config has no problems', () => {
  expect(
    validateConfig(PEOPLE_SPEC, {
      type: 'custom:doshy-people',
      ...{
        entities: ['person.a'],
        people: [{ entity: 'person.b', hide_battery: true }],
        layout: 'stack',
      },
    }),
  ).toEqual([]);
});

test('a bad value is one plain sentence that names the key', () => {
  const problems = validateConfig(PEOPLE_SPEC, {
    type: 'custom:doshy-people',
    ...{ entities: ['person.a'], layout: 'carousel' },
  });
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('layout');
});

test('an unknown element is refused with the list of known ones', () => {
  const problems = validateConfig(PEOPLE_SPEC, {
    type: 'custom:doshy-people',
    elements: { nope: { color: 'red' } },
  });
  expect(problems.join(' ')).toContain('Unknown element "nope"');
  expect(problems.join(' ')).toContain('card');
});

test('element ids are unique and every element offers some style', () => {
  const ids = PEOPLE_SPEC.elements.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toContain('card');
  for (const e of PEOPLE_SPEC.elements) expect(e.groups.length, e.id).toBeGreaterThan(0);
});

test('the stub config names the card', () => {
  expect(stubConfig(PEOPLE_SPEC, undefined)).toMatchObject({ type: 'custom:doshy-people' });
});
