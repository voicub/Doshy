import { expect, test } from 'vitest';
import { MEDIA_SPEC } from '@/features/lovelace/domain/doshy-media.spec';
import { stubConfig, validateConfig } from '@/features/lovelace/domain/lovelace-schema.utils';

test('a good config has no problems', () => {
  expect(
    validateConfig(MEDIA_SPEC, {
      type: 'custom:doshy-media',
      ...{
        entity: 'media_player.lounge',
        layout: 'mini',
        elements: { title: { font_size: 20 }, progress: { width: 8 } },
      },
    }),
  ).toEqual([]);
});

test('a bad value is one plain sentence that names the key', () => {
  const problems = validateConfig(MEDIA_SPEC, {
    type: 'custom:doshy-media',
    ...{ entity: 'media_player.lounge', layout: 'huge' },
  });
  expect(problems).toHaveLength(1);
  expect(problems[0]).toContain('layout');
});

test('an unknown element is refused with the list of known ones', () => {
  const problems = validateConfig(MEDIA_SPEC, {
    type: 'custom:doshy-media',
    elements: { nope: { color: 'red' } },
  });
  expect(problems.join(' ')).toContain('Unknown element "nope"');
  expect(problems.join(' ')).toContain('card');
});

test('element ids are unique and every element offers some style', () => {
  const ids = MEDIA_SPEC.elements.map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(ids).toContain('card');
  for (const e of MEDIA_SPEC.elements) expect(e.groups.length, e.id).toBeGreaterThan(0);
});

test('the stub config names the card', () => {
  expect(stubConfig(MEDIA_SPEC, undefined)).toMatchObject({ type: 'custom:doshy-media' });
});
