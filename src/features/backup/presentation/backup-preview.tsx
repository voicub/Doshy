import { formatBytes } from '@/features/backup/domain/backup-format.utils';
import type {
  BackupPreview,
  ImportMode,
  ResourceGroupPreview,
  ResourcePart,
} from '@/features/backup/domain/backup.model';

const GROUPS: readonly { part: ResourcePart; label: string }[] = [
  { part: 'pieces', label: 'My pieces' },
  { part: 'models', label: '3D model files' },
  { part: 'pictures', label: 'Pictures and textures' },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function groupLine(g: ResourceGroupPreview, mode: ImportMode): string {
  const parts = [
    `${g.added} new (${formatBytes(g.newBytes)})`,
    `${g.present} already here`,
    `${g.differs} different (${mode === 'add' ? 'yours are kept' : 'will be replaced'})`,
  ];
  if (g.skipped) parts.push(`${g.skipped} cannot be used`);
  return parts.join(', ');
}

/** What an imported bundle holds and what Apply would do with it in the chosen mode. */
export default function BackupPreviewView({
  preview,
  mode,
}: {
  preview: BackupPreview;
  mode: ImportMode;
}) {
  const { plans, mobile, preferences } = preview;
  const made = new Date(preview.createdAt);
  return (
    <div className="bk-section">
      <p className="bk-text dim">
        Made by Doshy {preview.appVersion}
        {Number.isNaN(made.getTime()) ? '' : ` on ${made.toLocaleDateString()}`},{' '}
        {formatBytes(preview.bytes)}.
      </p>

      {preview.blockers.length > 0 && (
        <div className="bk-blockers" role="alert">
          <p className="bk-title">Cannot import this</p>
          <ul className="bk-list">
            {preview.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      )}

      {plans.length > 0 && (
        <div className="bk-group">
          <p className="bk-title">Plans ({plans.length})</p>
          <ul className="bk-list">
            {plans.map((p) => (
              <li key={p.name}>
                {p.name}
                {p.home ? ' (home plan)' : ''}, {plural(p.versions, 'saved version')}.
                {p.exists && (
                  <small>
                    {' '}
                    {mode === 'add'
                      ? `A plan with this name is already here: will be added as ${p.addedAs}`
                      : 'Will replace the plan with this name'}
                  </small>
                )}
                {p.missingPieces.length > 0 && (
                  <div className="bk-text warn">
                    Uses pieces nobody has yet: {p.missingPieces.join(', ')}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {GROUPS.map(({ part, label }) => {
        const g = preview.resources[part];
        return g.total > 0 ? (
          <div key={part} className="bk-group">
            <p className="bk-title">
              {label} ({g.total})
            </p>
            <p className="bk-text">{groupLine(g, mode)}</p>
            {g.names.length > 0 && <p className="bk-text dim">New: {g.names.join(', ')}</p>}
          </div>
        ) : null;
      })}

      {mobile.length > 0 && (
        <div className="bk-group">
          <p className="bk-title">Mobile dashboards ({mobile.length})</p>
          <ul className="bk-list">
            {mobile.map((m) => (
              <li key={m.name}>
                {m.name}
                {m.exists && (
                  <small>
                    {' '}
                    {mode === 'add'
                      ? `Already here: will be added as ${m.addedAs}`
                      : 'Will replace the one with this name'}
                  </small>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {preferences.fresh.length + preferences.set.length > 0 && (
        <div className="bk-group">
          <p className="bk-title">Preferences</p>
          <p className="bk-text">
            {plural(preferences.fresh.length, 'preference')} to fill in
            {preferences.set.length > 0 &&
              `, ${preferences.set.length} already set (${mode === 'add' ? 'kept' : 'will be overwritten'})`}
            .
          </p>
        </div>
      )}

      {preview.missingModels.length > 0 && (
        <div className="bk-group">
          <p className="bk-title">Missing 3D models</p>
          <p className="bk-text warn">
            Some pieces use models that are neither in this bundle nor here:{' '}
            {preview.missingModels.join(', ')}
          </p>
        </div>
      )}

      {preview.ignored.length > 0 && (
        <p className="bk-text dim">Not imported: {preview.ignored.join(', ')}.</p>
      )}
    </div>
  );
}
