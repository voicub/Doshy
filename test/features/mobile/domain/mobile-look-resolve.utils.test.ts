import { expect, test } from 'vitest';
import { DEFAULT_STYLE } from '@/features/mobile/domain/mobile-dashboard.model';
import { DEFAULT_LOOK_STYLE } from '@/features/mobile/domain/mobile-look-resolve.utils';

test('the look engine default style is the dashboard default style (it is a copy, so it must not drift)', () => {
  expect(DEFAULT_LOOK_STYLE).toEqual({ radius: DEFAULT_STYLE.radius, glass: DEFAULT_STYLE.glass, glow: DEFAULT_STYLE.glow });
});
