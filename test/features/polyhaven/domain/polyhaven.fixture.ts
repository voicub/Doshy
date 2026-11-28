import type { PhItem } from '@/features/polyhaven/domain/polyhaven.utils';

export function makePhItem(overrides: Partial<PhItem> = {}): PhItem {
  return {
    id: 'ArmChair_01',
    type: 'models',
    name: 'Arm Chair',
    cats: ['seating'],
    tags: ['chair'],
    authors: ['Jane'],
    downloads: 10,
    ...overrides,
  };
}
