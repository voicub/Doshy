'use client';
import PanelState from '@/core/components/ui/panel-state';
import { BackupSection, FilesSection, KeptSection, VersionsSection } from './data-sections';
import { SyncLine, When, size } from '@/core/components/ui/data-bits';
import EverythingSection from '@/features/devices/presentation/everything-section';
import MonoLabel from '@/core/components/ui/mono-label';
import useDataPanel from './use-data-panel';

/** The Data and backups section of Settings: saved versions of the plan, uploaded files, and a backup to download or import. */
export default function DataSettings({
  onHomes,
}: {
  /** open the Homes manager (the plan manager's homes view) */ onHomes?: () => void;
}) {
  const d = useDataPanel();
  const { data, problem, note, busy, ask, setAsk } = d;
  const off = busy !== null;

  return (
    <div className="dp-body">
      <PanelState
        loading={!data && !problem}
        error={!data && !!problem}
        errorTitle="Could not load your data"
        errorText={problem ?? undefined}
        onRetry={() => void d.load()}
        label="Loading your data"
      >
        {data && (
          <>
            {problem && (
              <p className="field-note warn" role="status">
                {problem}
              </p>
            )}
            <EverythingSection />
            <dl className="dp-sum">
              <dt>
                <MonoLabel>Stored on the server</MonoLabel>
              </dt>
              <dd>{size(data.info.bytes)}</dd>
              <dt>
                <MonoLabel>Last saved</MonoLabel>
              </dt>
              <dd>
                <When ms={data.info.lastSavedAt} />
              </dd>
              <dt>
                <MonoLabel>Last automatic backup</MonoLabel>
              </dt>
              <dd>
                <When ms={data.info.lastBackupAt} />
              </dd>
              <dt>
                <MonoLabel>Sync status</MonoLabel>
              </dt>
              <dd>
                <SyncLine />
              </dd>
            </dl>

            <VersionsSection
              data={data}
              off={off}
              ask={ask}
              setAsk={setAsk}
              name={d.name}
              setName={d.setName}
              onSave={d.save}
              onRestore={(id) => void d.restore(id)}
            />
            <KeptSection kept={d.kept} off={off} onRestore={d.restoreKept} />
            <FilesSection
              files={data.files}
              off={off}
              ask={ask}
              setAsk={setAsk}
              onDelete={(r) => void d.remove(r)}
            />
            <BackupSection
              off={off}
              importing={busy === 'import'}
              file={d.file}
              setFile={d.setFile}
              onImport={(f) => void d.doImport(f)}
            />
            {onHomes && (
              <section className="dp-homes" aria-label="Other homes">
                <MonoLabel>Other homes</MonoLabel>
                <p className="hint">
                  Each plan can show its own Home Assistant. A backup keeps the homes' names and
                  addresses, but the tokens in it are scrambled and the key stays in a file next to
                  the database on this server: restored on another machine, a home asks for its
                  token again.
                </p>
                <button type="button" className="btn" onClick={onHomes}>
                  Manage homes
                </button>
              </section>
            )}
          </>
        )}
      </PanelState>
      <p className={`field-note ${note?.ok ? 'ok' : 'warn'}`} role="status" aria-live="polite">
        {note?.text}
      </p>
    </div>
  );
}
