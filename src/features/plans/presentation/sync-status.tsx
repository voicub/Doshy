'use client';
import { useEffect, useState } from 'react';
import { useSync } from '@/core/services/sync-status.store';
import './sync-status.css';

const SAVED_MS = 1800; // "Saved" stays this long, then the corner goes quiet
const SAVING_AFTER_MS = 700; // a save that quick needs no announcement

const TEXT = { saving: 'Saving', saved: 'Saved' } as const;

/** "Saving" appears only for a save slower than SAVING_AFTER_MS; "Saved" shows for SAVED_MS and then the corner goes quiet. */
function useQuietStatus(phase: string, savedAt: number | null) {
  const [shown, setShown] = useState<'saving' | 'saved' | null>(null);
  useEffect(() => {
    if (phase === 'saving') {
      const t = setTimeout(() => setShown('saving'), SAVING_AFTER_MS);
      return () => clearTimeout(t);
    }
    if (phase === 'saved') {
      setShown('saved');
      const t = setTimeout(() => setShown(null), SAVED_MS);
      return () => clearTimeout(t);
    }
    setShown(null);
    return undefined;
  }, [phase, savedAt]);
  return shown;
}

/**
 * The save status light next to the brand: quiet while all is well, "Saving" for a slow save, "Saved" for a moment. It is a status, not a notice: what needs a person
 * (offline, not saved, two versions of the plan, a plan this device kept) is in the Notices tray (use-sync-notices.tsx).
 */
export default function SyncStatus() {
  const phase = useSync((s) => s.phase);
  const savedAt = useSync((s) => s.savedAt);
  const shown = useQuietStatus(phase, savedAt);
  return (
    <div className={`sync ${shown ?? 'quiet'}`} role="status" aria-live="polite">
      {shown && (
        <>
          <i className="dot" aria-hidden="true" />
          <span>{TEXT[shown]}</span>
        </>
      )}
    </div>
  );
}
