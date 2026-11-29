import {
  parseSettings,
  type AdvisorSettings,
} from '@/features/advisor/domain/advisor-settings.utils';

/** Settings with no price, weather or solar source unless the test asks for one. `overrides` is merged field by field by `parseSettings`. */
export function makeSettings(overrides: Record<string, unknown> = {}): AdvisorSettings {
  return parseSettings({
    price: { source: 'none' },
    weather: { source: 'none' },
    solar: { source: 'none' },
    ...overrides,
  });
}
