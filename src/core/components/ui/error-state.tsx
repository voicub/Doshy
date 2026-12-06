import { ArrowClockwiseIcon, WarningCircleIcon } from '@phosphor-icons/react';
import './state.css';

/**
 * Something failed to load: a plain sentence of cause (`text`), what still works (`still`), a Retry button, and the raw runtime message under a closed "Details" disclosure.
 * `text` is written by the caller in plain language; NEVER pass `error.message` as `text` (it goes in `details`).
 */
export default function ErrorState({
  title = 'Could not load this',
  text,
  still,
  onRetry,
  retryLabel = 'Try again',
  details,
  className = '',
}: {
  title?: string;
  text: string;
  still?: string;
  onRetry?: () => void;
  retryLabel?: string;
  details?: string;
  className?: string;
}) {
  return (
    <div className={`state state-error ${className}`.trim()} role="alert">
      <WarningCircleIcon className="state-icon" size={24} aria-hidden />
      <p className="state-title">{title}</p>
      <p className="state-text">{text}</p>
      {still ? <p className="state-text">{still}</p> : null}
      {onRetry ? (
        <div className="state-action">
          <button type="button" className="btn primary state-retry" onClick={onRetry}>
            <ArrowClockwiseIcon size={16} aria-hidden />
            {retryLabel}
          </button>
        </div>
      ) : null}
      {details ? (
        <details className="state-details">
          <summary>Details</summary>
          <pre>{details}</pre>
        </details>
      ) : null}
    </div>
  );
}
