import { describe, expect, it } from 'vitest';
import { MDI_CATEGORIES } from '@/features/mdi-icons/domain/mdi-categories.constants';
import { isMdiName } from '@/features/mdi-icons/domain/mdi.utils';

describe('MDI_CATEGORIES', () => {
  it('has unique ids and a label each', () => {
    const ids = MDI_CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(MDI_CATEGORIES.every((c) => c.label.length > 0)).toBe(true);
  });

  it('holds only valid icon names, with no repeat inside a group', () => {
    for (const c of MDI_CATEGORIES) {
      expect(c.names.every(isMdiName), c.id).toBe(true);
      expect(new Set(c.names).size, c.id).toBe(c.names.length);
    }
  });
});
