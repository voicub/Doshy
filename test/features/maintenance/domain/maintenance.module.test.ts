import { describe, expect, it } from 'vitest';
import { getInjection } from '@/core/di/container';
import '@/features/maintenance/domain/maintenance.module';
import { MaintenanceReminderLocalRepository } from '@/features/maintenance/data/maintenance-reminder.local.repository';
import { MAINTENANCE_TYPES } from '@/features/maintenance/domain/maintenance.types';

describe('browser container, maintenance', () => {
  it('resolves the reminder repository to the localStorage one, always the same instance', () => {
    const first = getInjection(MAINTENANCE_TYPES.ReminderRepository);
    expect(first).toBeInstanceOf(MaintenanceReminderLocalRepository);
    expect(getInjection(MAINTENANCE_TYPES.ReminderRepository)).toBe(first);
  });
});
