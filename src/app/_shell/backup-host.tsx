'use client';
import dynamic from 'next/dynamic';
import { useBackupUi } from '@/features/backup/application/backup-ui.store';

// loaded the first time the dialog opens: never part of the first-load bundle
const BackupSheet = dynamic(() => import('@/features/backup/presentation/backup-sheet.sheet'), {
  loading: () => null,
});

/** Shows the Backup and move dialog when the Backup tool (or the command palette) asked for it. */
export default function BackupHost() {
  const open = useBackupUi((s) => s.open);
  return open ? <BackupSheet /> : null;
}
