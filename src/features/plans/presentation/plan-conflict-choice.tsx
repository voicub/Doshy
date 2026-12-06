'use client';
import { useEffect, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/plans/domain/plans.module';
import type { IPlanSync } from '@/features/plans/domain/plan-sync.service.interface';
import { PLANS_TYPES } from '@/features/plans/domain/plans.types';
import { useSync } from '@/core/services/sync-status.store';
import { contentsText, whenText } from './sync-words.utils';
import './sync-status.css';

/** The server and this device hold different plans: keep this device's, or (after a confirmation) load the server's. The body of the "Two versions of your plan" notice. */
export default function PlanConflictChoice() {
  const conflict = useSync((s) => s.conflict);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => setConfirming(false), [conflict]);
  if (!conflict) return null;

  const choose = async (choice: 'server' | 'mine') => {
    setBusy(true);
    await getInjection<IPlanSync>(PLANS_TYPES.PlanSync).resolveConflict(choice);
    setBusy(false);
  };
  return (
    <div className="sync-choice">
      <p>{`Server: ${contentsText(conflict.server)}, saved ${whenText(conflict.server.at)}.`}</p>
      <p>{`This device: ${contentsText(conflict.local)}, edited ${whenText(conflict.local.at)}.`}</p>
      {!confirming ? (
        <div className="sync-row">
          <button className="btn primary" disabled={busy} onClick={() => void choose('mine')}>
            Keep this device's version
          </button>
          <button className="btn" disabled={busy} onClick={() => setConfirming(true)}>
            Load the server's version...
          </button>
        </div>
      ) : (
        <div className="sync-confirm" role="alertdialog" aria-label="Load the server's version">
          <p>
            The plan on this device is stored first. You can bring it back from the notice or from
            Data and backups.
          </p>
          <div className="sync-row">
            <button className="btn" disabled={busy} onClick={() => void choose('server')}>
              Yes, load the server's version
            </button>
            <button className="btn primary" disabled={busy} onClick={() => setConfirming(false)}>
              Back
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
