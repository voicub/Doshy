'use client';
import UtilityShutoffDialog from '@/features/utilities/presentation/utility-shutoff-dialog';
import AlertDriver from './alert-driver';

/** What keeps the alerts current (the driver: camera, wake, beep) and the dialog the leak step opens. Renders no row: the Notices tray shows the alerts. Mounted once, in the tray. */
export default function AlertEngine() {
  return (
    <>
      <AlertDriver />
      <UtilityShutoffDialog />
    </>
  );
}
