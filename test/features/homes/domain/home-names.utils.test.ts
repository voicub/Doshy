import { describe, expect, it } from 'vitest';
import { homeIdForName } from '@/features/homes/domain/home-names.utils';

const HOMES = [
  { id: 'aaa111', name: 'Holiday house' },
  { id: 'bbb222', name: ' Garage ' },
];

describe('homeIdForName', () => {
  it('matches a name ignoring case and surrounding spaces', () => {
    expect(homeIdForName(HOMES, '  holiday HOUSE ')).toBe('aaa111');
    expect(homeIdForName(HOMES, 'garage')).toBe('bbb222');
  });

  it('points at no home for a file from another Doshy', () => {
    expect(homeIdForName(HOMES, 'Cabin')).toBeNull();
  });

  it.each([undefined, '', '   '])('is null without a usable name (%j)', (name) => {
    expect(homeIdForName(HOMES, name)).toBeNull();
  });

  it('is null when there are no extra homes', () => {
    expect(homeIdForName([], 'Holiday house')).toBeNull();
  });
});
