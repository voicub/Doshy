'use client';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

/** One fold of the Look studio: a heading you can open or close, a short plain-words line, and (when something differs from the preset) a way back for just this part. */
export default function MobileLookSection({
  title,
  hint,
  open = false,
  changed = 0,
  onReset,
  children,
}: {
  title: string;
  hint: string;
  open?: boolean;
  /** how many settings of this part differ from the preset */
  changed?: number;
  onReset?: () => void;
  children: ReactNode;
}) {
  return (
    <details className="ml-sec" open={open}>
      <summary>
        <span className="ml-sec-t">{title}</span>
        {changed > 0 && <span className="ml-sec-n">{changed} changed</span>}
        <small>{hint}</small>
      </summary>
      <div className="ml-sec-b">
        {children}
        {onReset && changed > 0 && (
          <button type="button" className="btn ml-sec-reset" onClick={onReset}>
            <ArrowCounterClockwiseIcon size={14} aria-hidden />
            Back to the preset for this part
          </button>
        )}
      </div>
    </details>
  );
}
