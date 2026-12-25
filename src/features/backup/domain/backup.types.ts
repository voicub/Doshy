export const BACKUP_TYPES = {
  Repository: Symbol.for('BackupRepository'), // server
  Stage: Symbol.for('BackupStage'), // server
  ExportUseCase: Symbol.for('BackupExportUseCase'), // server
  ImportUseCase: Symbol.for('BackupImportUseCase'), // server
  Client: Symbol.for('BackupClient'), // browser
};
