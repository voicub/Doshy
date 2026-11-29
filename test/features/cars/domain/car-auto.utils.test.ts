import { describe, expect, it } from 'vitest';
import {
  MAX_NEW_CARS,
  carIdsOf,
  carKindsToUpgrade,
  freshCarKinds,
} from '@/features/cars/domain/car-auto.utils';
import { CARS } from '@/features/catalog/domain/catalog-cars.utils';

const [carA, carB, carC] = Object.keys(CARS);
const piece = (id: string, kind: string) => ({ id, kind });
const sofa = piece('s1', 'sofa');

describe('carIdsOf', () => {
  it('keeps the ids of the cars and nothing else', () => {
    expect(carIdsOf([piece('1', carA), sofa, piece('2', carB)])).toEqual(new Set(['1', '2']));
  });
});

describe('carKindsToUpgrade', () => {
  it('lists each car kind once, skipping the ones that have a real model and everything that is not a car', () => {
    const items = [piece('1', carA), piece('2', carA), piece('3', carB), piece('4', carC), sofa];
    expect(carKindsToUpgrade(items, { [carB]: { resource: 'x' } })).toEqual([carA, carC]);
  });

  it('is empty for a plan without cars', () => {
    expect(carKindsToUpgrade([sofa], {})).toEqual([]);
  });
});

describe('freshCarKinds', () => {
  const before = new Set(['1']);

  it('names the kinds of cars that were not there before', () => {
    const items = [piece('1', carA), piece('2', carB)];
    expect(freshCarKinds(items, before, {})).toEqual([carB]);
  });

  it('ignores a new car that already has a real model', () => {
    const items = [piece('1', carA), piece('2', carB)];
    expect(freshCarKinds(items, before, { [carB]: {} })).toEqual([]);
  });

  it('ignores new things that are not cars', () => {
    expect(freshCarKinds([piece('1', carA), sofa], before, {})).toEqual([]);
  });

  it('treats a burst of new cars as a loaded plan, not as cars the owner placed', () => {
    const burst = Array.from({ length: MAX_NEW_CARS + 1 }, (_, i) => piece(`n${i}`, carB));
    expect(freshCarKinds(burst, new Set(), {})).toEqual([]);
    expect(freshCarKinds(burst.slice(0, MAX_NEW_CARS), new Set(), {})).toEqual([carB]);
  });
});
