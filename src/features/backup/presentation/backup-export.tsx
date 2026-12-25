'use client';
import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import ErrorState from '@/core/components/ui/error-state';
import { useBackupUi } from '@/features/backup/application/backup-ui.store';
import { exportBytes, formatBytes, partLine } from '@/features/backup/domain/backup-format.utils';
import { BACKUP_PARTS } from '@/features/backup/domain/backup.model';

/** The Export tab: what goes into the zip, its size against the limit, and a plain download link (the file is never held in memory). */
export default function BackupExport() {
  const parts = useBackupUi((s) => s.parts);
  const estimate = useBackupUi((s) => s.estimate);
  const estimating = useBackupUi((s) => s.estimating);
  const failed = useBackupUi((s) => s.estimateError);
  const togglePart = useBackupUi((s) => s.togglePart);
  const loadEstimate = useBackupUi((s) => s.loadEstimate);
  const exportHref = useBackupUi((s) => s.exportHref);

  useEffect(() => {
    void loadEstimate();
  }, [loadEstimate]);

  if (failed)
    return (
      <ErrorState
        title="Could not count your library"
        text={failed}
        onRetry={() => void loadEstimate()}
      />
    );
  if (!estimate)
    return (
      <p className="bk-text dim" role="status">
        {estimating ? 'Counting what you have...' : ''}
      </p>
    );

  const total = exportBytes(estimate, parts);
  const over = total > estimate.limit;
  const blocked = over || parts.length === 0;

  return (
    <div className="bk-section">
      <p className="bk-text">
        Everything you made, in one zip file you can import on another Doshy, for example the Home
        Assistant add-on.
      </p>
      {BACKUP_PARTS.map((part) => (
        <label key={part} className="bk-pick">
          <input type="checkbox" checked={parts.includes(part)} onChange={() => togglePart(part)} />
          <span>{partLine(part, estimate)}</span>
        </label>
      ))}
      <div className={over ? 'bk-total over' : 'bk-total'}>
        <span>Size of the zip</span>
        <b>
          {formatBytes(total)} of {formatBytes(estimate.limit)}
        </b>
      </div>
      {over && (
        <p className="bk-text warn" role="alert">
          This is more than a backup file can hold. Uncheck something big, for example the 3D model
          files, and export it in two rounds.
        </p>
      )}
      <div className="bk-actions">
        {blocked ? (
          <button type="button" className="btn primary" disabled>
            <DownloadSimpleIcon size={16} aria-hidden /> Download the backup
          </button>
        ) : (
          <a className="btn primary" href={exportHref(parts)} download>
            <DownloadSimpleIcon size={16} aria-hidden /> Download the backup
          </a>
        )}
      </div>
      <p className="bk-text dim">
        Never included: your Home Assistant connections, guest links, tokens and secrets.
      </p>
    </div>
  );
}
