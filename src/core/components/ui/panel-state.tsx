import type { ReactNode } from 'react';
import EmptyState from './empty-state';
import ErrorState from './error-state';
import Skeleton from './skeleton';
import { plainError } from '@/core/utils/plain-error.utils';

/**
 * The body of a panel in one of its four states, in this order: `loading` (a Skeleton with a name), `error` (an ErrorState with Retry), `empty` (an EmptyState) or `children`.
 * `error` is the raw runtime message (or `true` when there is none); it is never shown as text: the sentence is `errorText`, else `plainError(error)`, and the raw message goes
 * under the closed "Details" disclosure. Every panel that fetches or lists something wraps its body in this, so loading, empty and error look the same everywhere.
 */
export default function PanelState({
  loading = false,
  error,
  errorTitle,
  errorText,
  still = 'Everything else keeps working.',
  onRetry,
  empty = false,
  emptyTitle = 'Nothing here yet',
  emptyText,
  emptyIcon,
  emptyAction,
  label = 'Loading',
  lines = 4,
  children,
}: {
  loading?: boolean;
  error?: string | boolean | null;
  errorTitle?: string;
  errorText?: string;
  /** What still works while this part is down. */
  still?: string;
  onRetry?: () => void;
  empty?: boolean;
  emptyTitle?: string;
  emptyText?: string;
  emptyIcon?: ReactNode;
  emptyAction?: ReactNode;
  /** Names the skeleton ("Loading scenes"), so a screen reader hears what is coming. */
  label?: string;
  lines?: number;
  children?: ReactNode;
}) {
  if (loading) return <Skeleton label={label} lines={lines} className="panel-state-skel" />;
  if (error) {
    const raw = typeof error === 'string' ? error : undefined;
    return (
      <ErrorState
        title={errorTitle}
        text={errorText ?? plainError(raw)}
        still={still}
        onRetry={onRetry}
        details={raw}
      />
    );
  }
  if (empty)
    return <EmptyState icon={emptyIcon} title={emptyTitle} text={emptyText} action={emptyAction} />;
  return <>{children}</>;
}
