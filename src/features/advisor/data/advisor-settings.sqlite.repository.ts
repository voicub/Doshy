import { inject, injectable } from 'inversify';
import type { DbScope, IDatabaseService } from '@/core/services/db/database.service.interface';
import { DB_TYPES } from '@/core/services/db/db.types';
import { one, run } from '@/core/services/db/sql.utils';
import { keyFileFor, loadKey, open, seal } from '@/core/services/home-assistant/secret-box.utils';
import { parseSettings } from '@/features/advisor/domain/advisor-settings.utils';
import type { AdvisorSettingsSave } from '@/features/advisor/domain/advisor-settings-save.utils';
import type {
  AdvisorSettingsView,
  IAdvisorSettingsRepository,
} from '@/features/advisor/domain/advisor-settings.repository.interface';

const TOKEN_KEY = 'advisor-entsoe-token';
const SETTINGS_KEY = 'housey-advisor';

/** The row `housey-advisor` of `settings`, and the ENTSO-E token sealed in `meta` (key file beside the database), never in the settings row. */
@injectable()
export class AdvisorSettingsSqliteRepository implements IAdvisorSettingsRepository {
  constructor(@inject(DB_TYPES.DatabaseService) private readonly database: IDatabaseService) {}

  token(scope: DbScope): string | null {
    const db = this.database.open(scope);
    const row = one(db, 'SELECT value FROM meta WHERE key = ?', TOKEN_KEY);
    return row ? open(loadKey(keyFileFor(db)), String(row.value)) : null;
  }

  read(scope: DbScope): AdvisorSettingsView {
    const db = this.database.open(scope);
    const row = one(db, 'SELECT value FROM settings WHERE key = ?', SETTINGS_KEY);
    const stored: unknown = row ? JSON.parse(String(row.value)) : undefined;
    return { settings: parseSettings(stored), tokenSaved: this.token(scope) !== null };
  }

  save(scope: DbScope, input: AdvisorSettingsSave): AdvisorSettingsView {
    const db = this.database.open(scope);
    const encrypted = input.token !== null ? seal(loadKey(keyFileFor(db)), input.token) : null;
    db.exec('BEGIN IMMEDIATE');
    try {
      // The generic settings writer owns its own transaction; write this single validated row alongside the secret instead.
      run(
        db,
        'INSERT INTO settings (key,value,updated_at) VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at',
        SETTINGS_KEY,
        JSON.stringify(input.settings),
        Date.now(),
      );
      if (encrypted)
        run(
          db,
          'INSERT INTO meta (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
          TOKEN_KEY,
          encrypted,
        );
      if (input.clearToken) run(db, 'DELETE FROM meta WHERE key = ?', TOKEN_KEY);
      db.exec('COMMIT');
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK');
      throw error;
    }
    return this.read(scope);
  }
}
