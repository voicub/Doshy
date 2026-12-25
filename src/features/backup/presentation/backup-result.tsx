import type { BackupResult } from '@/features/backup/domain/backup.model';

const names = (list: readonly string[]) => (list.length ? list.join(', ') : 'none');

/** What an import did: exactly what was added, replaced and kept, then Reload (plans and pieces are read from the server again on start). */
export default function BackupResultView({
  result,
  onReload,
  onClose,
}: {
  result: BackupResult;
  onReload: () => void;
  onClose: () => void;
}) {
  const { plans, resources, mobile, preferences } = result;
  return (
    <div className="bk-section">
      <p className="bk-text ok" role="status">
        Import finished.
      </p>
      <ul className="bk-list">
        <li>Plans added: {names(plans.added)}</li>
        {plans.replaced.length > 0 && <li>Plans replaced: {names(plans.replaced)}</li>}
        <li>
          Files: {resources.added} added, {resources.replaced} replaced, {resources.kept} kept
          {resources.skipped > 0 && `, ${resources.skipped} skipped`}
        </li>
        {(mobile.added.length > 0 || mobile.replaced.length > 0) && (
          <li>
            Mobile dashboards: added {names(mobile.added)}; replaced {names(mobile.replaced)}
          </li>
        )}
        <li>
          Preferences: {preferences.applied} applied, {preferences.kept} kept
        </li>
        {result.homeChanged && <li>The home plan was replaced.</li>}
      </ul>
      <p className="bk-text dim">Reload Doshy to see the imported plans and pieces.</p>
      <div className="bk-actions">
        <button type="button" className="btn primary" onClick={onReload}>
          Reload
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
