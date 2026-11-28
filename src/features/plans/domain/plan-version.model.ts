import type { Summary } from '@/features/plans/domain/plan-doc.utils';

/** A saved version of a plan: the automatic snapshots and the ones a person saved by hand. */
export type Version = {
  id: number;
  label: string;
  manual: boolean;
  rev: number;
  savedAt: number;
  changedAt: number;
  bytes: number;
  summary: Summary | null;
};
