export const DB_TYPES = {
  DatabaseService: Symbol.for('DatabaseService'),
  /** Work run once a day after the backup (purging deleted rows); a feature binds its own with `.bind(DB_TYPES.DailyTask)`. */
  DailyTask: Symbol.for('DatabaseDailyTask'),
};
