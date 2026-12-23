'use client';
import { useState } from 'react';
import type { Finding, FixAction } from '@/features/twin-sync/domain/twin-finding.model';

const SEVERITY_WORD = { problem: 'Problem', warning: 'Check', note: 'Note' } as const;

type Props = {
  finding: Finding;
  /** True for a finding the owner silenced: only "Show again" is offered. */
  quiet?: boolean;
  onFix: (actions: FixAction[], done: string) => void;
  onShow: (finding: Finding) => void;
  onOpenMaintenance: () => void;
  onRestore: (id: string) => void;
  /** Opens the Rack panel on a rack (only the shell can join the two features). */
  onOpenRack?: (rackId: string) => void;
};

/** One finding: what is wrong in plain words, the fixes that are one tap, and the ways to leave it alone (snooze, ignore with a reason). */
export default function TwinFindingCard({
  finding: f,
  quiet,
  onFix,
  onShow,
  onOpenMaintenance,
  onRestore,
  onOpenRack,
}: Props) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const canShow = !!(f.itemId || f.roomId);
  return (
    <li className="tw-card" data-severity={f.severity}>
      <header>
        <span className="tw-sev">{SEVERITY_WORD[f.severity]}</span>
        <strong>{f.title}</strong>
      </header>
      <p>{f.detail}</p>
      {f.roomName && <small className="tw-room">{f.roomName}</small>}
      <div className="tw-actions">
        {quiet ? (
          <button className="btn" onClick={() => onRestore(f.id)}>
            Show again
          </button>
        ) : (
          <>
            {f.fixes.map((fx) => (
              <button
                key={fx.id}
                className="btn tw-fix"
                onClick={() => onFix([fx.action, ...(fx.with ?? [])], 'Fixed')}
              >
                {fx.label}
              </button>
            ))}
            {f.owner === 'maintenance' && (
              <button className="btn" onClick={onOpenMaintenance}>
                Open maintenance
              </button>
            )}
            {f.rackId && onOpenRack && (
              <button className="btn" onClick={() => f.rackId && onOpenRack(f.rackId)}>
                Open rack
              </button>
            )}
            {canShow && (
              <button className="btn" onClick={() => onShow(f)}>
                Show on the model
              </button>
            )}
            <button
              className="btn"
              onClick={() =>
                onFix([{ type: 'snooze', ids: [f.id], days: 7 }], 'Snoozed for 7 days')
              }
            >
              Snooze 7 days
            </button>
            <button className="btn" aria-expanded={asking} onClick={() => setAsking((v) => !v)}>
              Ignore
            </button>
          </>
        )}
      </div>
      {asking && !quiet && (
        <form
          className="tw-ignore"
          onSubmit={(e) => {
            e.preventDefault();
            onFix([{ type: 'ignore', ids: [f.id], reason: reason.trim() }], 'Ignored');
          }}
        >
          <label>
            Why is this fine? (optional)
            <input value={reason} maxLength={80} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button className="btn" type="submit">
            Ignore for good
          </button>
        </form>
      )}
    </li>
  );
}
