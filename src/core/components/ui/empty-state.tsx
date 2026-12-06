import type { ReactNode } from 'react';
import './state.css';

/** Nothing here yet: an icon, one sentence of cause, one primary action. Not an error (see ErrorState). */
export default function EmptyState({
  icon,
  title,
  text,
  action,
  className = '',
}: {
  icon?: ReactNode;
  title: string;
  text?: string;
  /** The one thing to do next, usually a `.btn`. */
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`state state-empty ${className}`.trim()}>
      {icon ? (
        <span className="state-icon" aria-hidden>
          {icon}
        </span>
      ) : null}
      <p className="state-title">{title}</p>
      {text ? <p className="state-text">{text}</p> : null}
      {action ? <div className="state-action">{action}</div> : null}
    </div>
  );
}
