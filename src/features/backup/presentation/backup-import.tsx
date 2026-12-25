'use client';
import { FolderOpenIcon } from '@phosphor-icons/react';
import { useRef, useState, type DragEvent } from 'react';
import ErrorState from '@/core/components/ui/error-state';
import { useBackupUi } from '@/features/backup/application/backup-ui.store';
import type { ImportMode } from '@/features/backup/domain/backup.model';
import BackupPreviewView from './backup-preview';
import BackupResultView from './backup-result';

const MODES: readonly { id: ImportMode; title: string; text: string }[] = [
  {
    id: 'add',
    title: 'Add what is missing',
    text: 'Never deletes or overwrites anything. A plan with a name you already have arrives as a new plan with a number.',
  },
  {
    id: 'replace',
    title: 'Replace what is in the bundle',
    text: 'Overwrites the plans, pieces and files that have the same name or id. Still never deletes anything that is not in the bundle.',
  },
];

/** The Import tab: choose a zip, read what it holds, pick how to merge it, apply, then reload. */
export default function BackupImport() {
  const step = useBackupUi((s) => s.step);
  const mode = useBackupUi((s) => s.mode);
  const preview = useBackupUi((s) => s.preview);
  const result = useBackupUi((s) => s.result);
  const error = useBackupUi((s) => s.error);
  const choose = useBackupUi((s) => s.choose);
  const setMode = useBackupUi((s) => s.setMode);
  const apply = useBackupUi((s) => s.apply);
  const reset = useBackupUi((s) => s.reset);
  const close = useBackupUi((s) => s.close);
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const pick = (file: File | undefined) => file && void choose(file);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (step === 'idle') pick(e.dataTransfer.files[0]);
  };
  const retry = () => {
    if (preview) return void apply(); // the upload worked: only Apply failed
    reset();
    input.current?.click();
  };
  const busy = step === 'applying';

  return (
    <div className="bk-section">
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          pick(file);
        }}
      />

      {step === 'idle' && (
        <div
          className={over ? 'bk-drop over' : 'bk-drop'}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
        >
          <p className="bk-text">
            Choose a backup zip made by Doshy. You will see what is in it before anything changes.
          </p>
          <div className="bk-actions">
            <button type="button" className="btn primary" onClick={() => input.current?.click()}>
              <FolderOpenIcon size={16} aria-hidden /> Choose a backup file...
            </button>
          </div>
        </div>
      )}

      {step === 'uploading' && (
        <p className="bk-text" role="status">
          Checking the file...
        </p>
      )}

      {preview && (step === 'preview' || step === 'applying' || step === 'error') && (
        <>
          <BackupPreviewView preview={preview} mode={mode} />
          <div className="bk-section" role="radiogroup" aria-label="How to import">
            {MODES.map((m) => (
              <label key={m.id} className="bk-pick">
                <input
                  type="radio"
                  name="bk-mode"
                  checked={mode === m.id}
                  disabled={busy}
                  onChange={() => setMode(m.id)}
                />
                <span>
                  {m.title}
                  <small>{m.text}</small>
                </span>
              </label>
            ))}
          </div>
          <div className="bk-actions">
            <button
              type="button"
              className="btn primary"
              disabled={busy || preview.blockers.length > 0}
              onClick={() => void apply()}
            >
              {busy ? 'Importing...' : 'Apply'}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={reset}>
              Cancel
            </button>
          </div>
        </>
      )}

      {step === 'done' && result && (
        <BackupResultView result={result} onReload={() => location.reload()} onClose={close} />
      )}

      {step === 'error' && error && (
        <ErrorState
          title={preview ? 'The import did not finish' : 'This file could not be used'}
          text={error}
          onRetry={retry}
        />
      )}
    </div>
  );
}
