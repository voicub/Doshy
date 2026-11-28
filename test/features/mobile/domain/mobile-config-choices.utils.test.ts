import assert from 'node:assert/strict';
import { test } from 'vitest';
import { MOBILE_KINDS } from '@/features/mobile/domain/mobile-cards.utils';
import { cardGroups } from '@/features/mobile/domain/mobile-config-choices.utils';

test('the gallery lists every card kind exactly once', () => {
  const listed = cardGroups().flatMap((g) => g.kinds);
  assert.deepEqual([...listed].sort(), [...MOBILE_KINDS].sort());
});
