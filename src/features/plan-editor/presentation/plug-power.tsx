'use client';
import { XIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { runLabel, type Family, type RunStatus } from '@/features/devices/domain/running.utils';
import { useStore } from '@/features/plans/application/plans.store';
import MonoLabel from '@/core/components/ui/mono-label';
import './plug-link.css';
import { toPos, useRunAboveSlider } from './use-run-above-slider';

export const fmt = (w: number | null) =>
  w == null ? 'no reading' : `${w >= 100 ? Math.round(w) : Math.round(w * 10) / 10} W`;

/** Rows of a chosen entity, with a remove button. */
export function Chosen({ id, label, onClear }: { id: string; label: string; onClear: () => void }) {
  const st = useStore((s) => s.states[id]);
  return (
    <div className="entity-current">
      <span>
        <b>{st?.attributes.friendly_name ?? id}</b>
        <small>
          {id}
          {st
            ? ` / ${st.state}${st.attributes.unit_of_measurement ? ` ${st.attributes.unit_of_measurement}` : ''}`
            : ' / not found'}
        </small>
      </span>
      <button type="button" className="icon-btn" aria-label={`Remove ${label}`} onClick={onClear}>
        <XIcon size={12} />
      </button>
    </div>
  );
}

type PowerProps = {
  powerId: string;
  family: Family;
  watts: number | null;
  status: RunStatus;
  suggested: number;
  saved: number;
  onSave: (w: number) => void;
  onClear: () => void;
};

/** The power sensor: what it reads now, the "running above" slider, and a read-only test. */
export function PowerSection({
  powerId,
  family,
  watts,
  status,
  suggested,
  saved,
  onSave,
  onClear,
}: PowerProps) {
  const refresh = useStore((s) => s.refreshStates);
  const [readAt, setReadAt] = useState<number | null>(null);
  const { shown, drag } = useRunAboveSlider(saved, onSave);
  return (
    <>
      <Chosen id={powerId} label="power sensor" onClear={onClear} />
      <div className="pl-read" aria-live="polite">
        <b>{fmt(watts)}</b>
        <span>{runLabel(family, status, watts).title}</span>
      </div>
      <label className="pl-slider">
        <MonoLabel>Running above {shown} W</MonoLabel>
        <span className="pl-track">
          <input
            type="range"
            className="rng"
            min={0}
            max={100}
            step={0.5}
            value={toPos(shown)}
            aria-valuetext={`${shown} watts`}
            onChange={(e) => drag(Number(e.target.value))}
          />
          {watts != null && watts > 0 && (
            <i
              className={`pl-live ${status.state === 'running' ? 'on' : ''}`}
              style={{ left: `${Math.min(100, toPos(watts))}%` }}
              aria-hidden
            />
          )}
        </span>
      </label>
      <div className="pl-actions">
        <button
          type="button"
          className="btn"
          disabled={shown === suggested}
          onClick={() => onSave(suggested)}
        >
          Use {suggested} W
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => void refresh().then(() => setReadAt(Date.now()))}
        >
          Test (read only)
        </button>
      </div>
      {readAt && (
        <small className="field-note ok">
          Read {fmt(watts)} at {new Date(readAt).toLocaleTimeString()}: {status.state}. Nothing was
          switched.
        </small>
      )}
    </>
  );
}
