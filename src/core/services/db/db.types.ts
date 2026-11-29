export const DB_TYPES = {
  DatabaseService: Symbol.for('DatabaseService'),
  /** Work run once a day after the backup (purging deleted rows); a feature binds its own with `.bind(DB_TYPES.DailyTask)`. */
  DailyTask: Symbol.for('DatabaseDailyTask'),
  /** Browser: files waiting to be sent to the server (IPendingUploads), bound by the feature that owns them. */
  PendingUploads: Symbol.for('DatabasePendingUploads'),
  SettingsService: Symbol.for('DatabaseSettingsService'),
  /** A feature's rule for which setting keys may be written (ISettingKeyGuard), bound with `.bind(DB_TYPES.SettingKeyGuard)`. */
  SettingKeyGuard: Symbol.for('DatabaseSettingKeyGuard'),
  /** Settings, info and backup for the /api/db routes (IDatabaseAdminUseCase). */
  AdminUseCase: Symbol.for('DatabaseAdminUseCase'),
  InfoService: Symbol.for('DatabaseInfoService'),
  /** A feature's part of the Data panel numbers (IDbInfoContributor). */
  InfoContributor: Symbol.for('DatabaseInfoContributor'),
};
