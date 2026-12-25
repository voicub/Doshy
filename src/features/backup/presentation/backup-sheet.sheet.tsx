'use client';
import { useEffect, useRef } from 'react';
import HudPanel from '@/core/components/ui/hud-panel';
import Segmented from '@/core/components/ui/segmented';
import useRestoreFocus from '@/core/hooks/use-restore-focus';
import { useBackupUi, type BackupTab } from '@/features/backup/application/backup-ui.store';
import BackupExport from './backup-export';
import BackupImport from './backup-import';
import './backup-sheet.css';

const TABS: readonly BackupTab[] = ['export', 'import'];
const TAB_LABEL: Record<BackupTab, string> = {
  export: 'Export everything',
  import: 'Import everything',
};

/** The Backup and move dialog: export the library as a zip, or import one made by another Doshy (a dev server to the Home Assistant add-on, or back). */
export default function BackupSheet() {
  const tab = useBackupUi((s) => s.tab);
  const setTab = useBackupUi((s) => s.setTab);
  const close = useBackupUi((s) => s.close);
  const root = useRef<HTMLDivElement>(null);

  useRestoreFocus();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) =>
      e.key === 'Escape' && !e.defaultPrevented && useBackupUi.getState().close();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  // move focus into the dialog when it opens
  useEffect(() => {
    root.current?.querySelector<HTMLElement>('.bk-body input, .bk-body button')?.focus();
  }, []);

  return (
    <div
      className="bk-scrim"
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Backup and move"
      onPointerDown={(e) => e.target === e.currentTarget && close()}
    >
      <HudPanel title="Backup and move" onClose={close} className="bk">
        <Segmented
          label="Export or import"
          value={tab}
          options={TABS}
          format={(t) => TAB_LABEL[t]}
          onChange={setTab}
        />
        <div className="bk-body">{tab === 'export' ? <BackupExport /> : <BackupImport />}</div>
      </HudPanel>
    </div>
  );
}
