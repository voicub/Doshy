'use client';
import dynamic from 'next/dynamic';
import { useRecordingUi } from '@/features/snapshots/application/recording-ui.store';
import { useShareUi } from '@/features/sharing/application/share-ui.store';
import { SHARE_PAGES } from './share-pages';

// loaded the first time the dialog opens: the wall display never downloads it
const ShareSheet = dynamic(() => import('@/features/sharing/presentation/share-sheet.sheet'), {
  loading: () => null, // `next/dynamic` has no Suspense boundary of its own without `loading`: the whole screen would hide behind the boot splash while the chunk loads
});
// the progress bar of a turntable recording: the dialog is closed by then, so it lives here
const SnapshotProgress = dynamic(
  () => import('@/features/snapshots/presentation/snapshot-progress'),
  { loading: () => null },
);

/** Shows the Share dialog when something asked for it (the Share tool, the command palette, My pieces, a plan's menu), and the progress of a recording. */
export default function ShareHost() {
  const open = useShareUi((s) => s.page !== null);
  const recording = useRecordingUi((s) => s.phase !== 'idle');
  return (
    <>
      {open && <ShareSheet pages={SHARE_PAGES} />}
      {recording && <SnapshotProgress />}
    </>
  );
}
