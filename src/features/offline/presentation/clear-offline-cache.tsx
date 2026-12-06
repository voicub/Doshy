'use client';
import { useState } from 'react';
import ErrorState from '@/core/components/ui/error-state';
import { errorMessage } from '@/core/utils/guards.utils';
import { useOfflineWorker } from '@/features/offline/application/offline-worker.store';

/** Display > "Offline copy": the way out if the stored copy of the app ever misbehaves. Absent where the browser cannot run a service worker (plain http outside localhost). */
export default function ClearOfflineCache() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const supported = useOfflineWorker((s) => s.supported);
  const { clearCache } = useOfflineWorker((s) => s.actions);
  const clear = () => {
    setBusy(true);
    setFailed(null);
    void clearCache()
      .catch((e: unknown) => setFailed(errorMessage(e)))
      .finally(() => setBusy(false));
  };
  if (!supported) return null;
  return (
    <section className="disp-sec">
      <h3 className="label disp-h">Offline copy</h3>
      <button type="button" className="btn" disabled={busy} onClick={clear}>
        {busy ? 'Clearing...' : 'Clear offline cache'}
      </button>
      {failed !== null && (
        <ErrorState
          title="Could not clear the offline copy"
          text="This browser would not let Doshy remove it."
          still="Your plan and settings are not touched."
          onRetry={busy ? undefined : clear}
          details={failed}
        />
      )}
      <p className="hint">
        Removes the copy of the app this device keeps for when the network is down, then reloads.
        Your plan and settings are not touched.
      </p>
    </section>
  );
}
