import { formatBytes } from '@/features/models/domain/model-budget.utils';
import { BACKUP_PARTS, type BackupEstimate, type BackupPart } from './backup.model';

export { formatBytes };

/** What the owner calls each part. */
export const PART_LABELS: Record<BackupPart, string> = {
  plans: 'Plans',
  pieces: 'My pieces',
  models: '3D model files',
  pictures: 'Pictures and textures',
  mobile: 'Mobile dashboards',
  preferences: 'Preferences',
};

/** Small documents: the count says it, a size next to it would only be noise. */
const COUNT_ONLY: Partial<Record<BackupPart, true>> = { mobile: true, preferences: true };

/** "3D model files (29, 43.6 MB)", "Mobile dashboards (2)". */
export function partLine(part: BackupPart, estimate: BackupEstimate): string {
  const { count, bytes } = estimate.parts[part];
  return COUNT_ONLY[part]
    ? `${PART_LABELS[part]} (${count})`
    : `${PART_LABELS[part]} (${count}, ${formatBytes(bytes)})`;
}

/** The zip's size for the chosen parts: their files plus the fixed ones. */
export function exportBytes(estimate: BackupEstimate, selected: readonly BackupPart[]): number {
  return BACKUP_PARTS.filter((p) => selected.includes(p)).reduce(
    (sum, p) => sum + estimate.parts[p].bytes,
    estimate.baseBytes,
  );
}
