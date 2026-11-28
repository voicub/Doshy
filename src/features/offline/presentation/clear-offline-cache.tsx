'use client';
import { useState } from 'react';
import { useOfflineWorker } from '@/features/offline/application/offline-worker.store';

/** Display > "Offline copy": the way out if the stored copy of the app ever misbehaves. Absent where the browser cannot run a service worker (plain http outside localhost). */
export default function ClearOfflineCache() {
  const [busy, setBusy] = useState(false);
  const supported = useOfflineWorker((s) => s.supported);
  const { clearCache } = useOfflineWorker((s) => s.actions);
  if (!supported) return null;
  return (
    <section className="disp-sec">
      <h3 className="label disp-h">Offline copy</h3>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void clearCache().finally(() => setBusy(false));
        }}
      >
        Clear offline cache
      </button>
      <p className="hint">
        Removes the copy of the app this device keeps for when the network is down, then reloads.
        Your plan and settings are not touched.
      </p>
    </section>
  );
}
