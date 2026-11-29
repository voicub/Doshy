import type { DatabaseSync } from 'node:sqlite';
import { SettingsService } from '@/core/services/db/settings.service';
import type { ISettingKeyGuard } from '@/core/services/db/settings.service.interface';

/** `setSettings` and `getSettings` over a SettingsService built with the given key guards (none: only the generic rules). */
export function settingsHelpers(guards: ISettingKeyGuard[] = []) {
  const service = new SettingsService(guards);
  return {
    service,
    setSettings: (db: DatabaseSync, entries: unknown, now?: number) =>
      service.set(db, entries, now),
    getSettings: (db: DatabaseSync) => service.get(db),
  };
}
