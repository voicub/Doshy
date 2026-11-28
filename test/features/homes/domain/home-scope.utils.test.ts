import { describe, expect, it } from 'vitest';
import { homeOfSnapshot } from '@/features/homes/domain/home-scope.utils';

const plan = (id: number, haConnection: string | null) => ({ id, haConnection }) as never;

describe('homeOfSnapshot', () => {
  it('is the home the plan on screen shows', () => {
    expect(homeOfSnapshot({ id: 2, list: [plan(1, null), plan(2, 'cabin')] })).toBe('cabin');
  });

  it('is the main home for a plan on it', () => {
    expect(homeOfSnapshot({ id: 1, list: [plan(1, null)] })).toBeNull();
  });

  it('is the main home while the list has no such plan or no list at all', () => {
    expect(homeOfSnapshot({ id: 9, list: [plan(1, 'cabin')] })).toBeNull();
    expect(homeOfSnapshot({ id: 1, list: null })).toBeNull();
    expect(homeOfSnapshot({ id: null, list: [plan(1, 'cabin')] })).toBeNull();
  });
});
