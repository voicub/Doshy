import type { Dashboard } from '@/features/plans/domain/dashboard.model';

/** A plan as the list returns it: no working plan yet (rev 1 is set so a test can tell it moved). `overrides` replace fields as they are. */
export function makeDashboard(overrides: Partial<Dashboard> = {}): Dashboard {
  return {
    id: 1,
    name: 'Home',
    icon: '',
    color: '',
    description: '',
    sort: 1,
    createdAt: 1000,
    updatedAt: 1000,
    thumbRev: 0,
    rev: 1,
    format: 0,
    bytes: 0,
    summary: null,
    haConnection: null,
    ...overrides,
  };
}
