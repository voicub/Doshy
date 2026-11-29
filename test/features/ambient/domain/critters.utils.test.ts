import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CATALOG } from '@/features/catalog/domain/catalog.utils';
import { BEHAVIOUR } from '@/features/ambient/domain/critter-behaviour.constants';
import { critterParams } from '@/features/ambient/domain/critters.utils';

const dog = CATALOG.an_dog_labrador;
const spec = dog.critter!;

test('critter params and the spec default radius', () => {
  assert.equal(BEHAVIOUR.dog.roam, 1.5);
  assert.equal(BEHAVIOUR.fowl.roam, 1.5);
  assert.equal(critterParams({ roam: 1.5 }, spec).roam, 1.5);
});
