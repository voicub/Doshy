'use client';
import { useId, useState, type ReactNode } from 'react';
import MonoLabel from '@/core/components/ui/mono-label';
import { useMapUi } from '@/features/map/application/map.store';

/** A number box that keeps what is being typed ("48." or "-") until it is a number, so typing never fights the value. */
export function MapNumber({
  label,
  unit,
  value,
  step,
  onChange,
}: {
  label: string;
  unit?: string;
  value: number;
  step?: number | 'any';
  onChange: (n: number) => void;
}) {
  const id = useId();
  const [text, setText] = useState<string | null>(null); // null: not being edited, show the value
  return (
    <div className="field map-num">
      <label htmlFor={id}>
        <MonoLabel>{label}</MonoLabel>
      </label>
      <span className="map-num-box">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={text ?? String(Number(value.toFixed(6)))}
          spellCheck={false}
          autoComplete="off"
          onFocus={(e) => {
            setText(e.currentTarget.value);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setText(e.target.value);
            const n = Number(e.target.value.trim().replace(',', '.'));
            if (e.target.value.trim() !== '' && Number.isFinite(n)) onChange(n);
          }}
          onBlur={() => setText(null)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
            e.preventDefault();
            const next =
              value +
              (e.key === 'ArrowUp' ? 1 : -1) * (step === 'any' || step === undefined ? 1 : step);
            setText(String(Number(next.toFixed(6))));
            onChange(next);
          }}
        />
        {unit && (
          <span className="map-unit" aria-hidden>
            {unit}
          </span>
        )}
      </span>
    </div>
  );
}

export function MapCheck({
  checked,
  onChange,
  children,
  hint,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="map-check">
      <label>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />{' '}
        <span>{children}</span>
      </label>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

/** The answer to the last save or delete, in a sentence (read out by screen readers). */
export function MapNotice() {
  const notice = useMapUi((s) => s.notice);
  if (!notice) return null;
  return (
    <p className={`map-notice ${notice.bad ? 'bad' : 'ok'}`} role={notice.bad ? 'alert' : 'status'}>
      {notice.text}
    </p>
  );
}

/** The question before a delete: nothing is deleted until the second button is pressed. */
export function MapConfirm({
  question,
  yes,
  busy,
  onYes,
  onNo,
}: {
  question: string;
  yes: string;
  busy: boolean;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <div className="map-confirm" role="alertdialog" aria-label={question}>
      <p>{question}</p>
      <div className="map-actions">
        <button type="button" className="btn danger" disabled={busy} onClick={onYes}>
          {yes}
        </button>
        <button type="button" className="btn" autoFocus onClick={onNo}>
          Keep it
        </button>
      </div>
    </div>
  );
}
