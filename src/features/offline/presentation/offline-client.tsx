'use client';
import { useEffect } from 'react';
import { useOfflineWorker } from '@/features/offline/application/offline-worker.store';

/** Registers the offline worker (production builds only, see src/features/offline/data/offline-worker.service.ts). What it has to say (offline, a new version) reaches the screen through the Notices tray: use-connection-notice.ts and use-update-notice.ts. Renders nothing. */
export default function OfflineClient() {
  useEffect(() => {
    void useOfflineWorker.getState().actions.init();
  }, []);
  return null;
}
