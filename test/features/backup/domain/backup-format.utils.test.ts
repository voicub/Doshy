import { describe, expect, it } from 'vitest';
import type { BackupEstimate } from '@/features/backup/domain/backup.model';
import { exportBytes, partLine } from '@/features/backup/domain/backup-format.utils';

const estimate: BackupEstimate = {
  parts: {
    plans: { count: 1, bytes: 1000 },
    pieces: { count: 23, bytes: 2000 },
    models: { count: 29, bytes: 40_000_000 },
    pictures: { count: 0, bytes: 0 },
    mobile: { count: 2, bytes: 300 },
    preferences: { count: 15, bytes: 50 },
  },
  baseBytes: 4000,
  limit: 1_000_000_000,
};

describe('export dialog numbers', () => {
  it('sums the fixed files and only the chosen parts', () => {
    expect(exportBytes(estimate, [])).toBe(4000);
    expect(exportBytes(estimate, ['plans', 'mobile'])).toBe(4000 + 1000 + 300);
    expect(
      exportBytes(estimate, ['plans', 'pieces', 'models', 'pictures', 'mobile', 'preferences']),
    ).toBe(4000 + 1000 + 2000 + 40_000_000 + 300 + 50);
  });

  it('writes a size for files and only a count for the small documents', () => {
    expect(partLine('models', estimate)).toMatch(/^3D model files \(29, .*MB\)$/);
    expect(partLine('mobile', estimate)).toBe('Mobile dashboards (2)');
    expect(partLine('preferences', estimate)).toBe('Preferences (15)');
  });
});
