'use client';
import { useEffect } from 'react';
import { CirclesThreePlusIcon } from '@phosphor-icons/react';
import { useQuality } from '@/core/lib/quality.store';
import { startTwinWatch, useTwin } from '@/features/twin-sync/application/twin.store';
import { useTwinUi } from '@/features/twin-sync/application/twin-ui.store';
import './twin.css';

/** Keeps the twin health up to date while the Live view is on screen (no timer in Eco: it compares after plan edits and when the panel asks). */
export function TwinDriver() {
  const eco = useQuality((s) => s.tier === 'eco');
  useEffect(() => startTwinWatch(eco), [eco]);
  return null;
}

/** The twin health score in the HUD. Opens the twin panel. */
export default function TwinHealthChip() {
  const score = useTwin((s) => s.report?.health.score ?? null);
  const status = useTwin((s) => s.status);
  const band = score === null ? 'none' : score >= 90 ? 'good' : score >= 70 ? 'ok' : 'low';
  const label =
    score === null
      ? status === 'error'
        ? 'Twin: not checked'
        : 'Twin: checking'
      : `Twin ${score}`;
  return (
    <button
      className="tw-chip"
      data-band={band}
      onClick={() => useTwinUi.getState().show()}
      aria-label={`Twin health: ${label}. Open`}
    >
      <CirclesThreePlusIcon size={16} aria-hidden />
      <span>{label}</span>
    </button>
  );
}
