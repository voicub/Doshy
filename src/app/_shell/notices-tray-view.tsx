'use client';
import { forwardRef } from 'react';
import Notice from '@/core/components/ui/notice';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';

/** One tray row: a Notice (a critical one as the full-width banner), its text and actions; `dismiss` is the close button or nothing. Only the shown row is a live region: the rows of the opened list were announced when they arrived. */
function Row({ n, dismiss, live }: { n: TrayNotice; dismiss?: () => void; live?: boolean }) {
  return (
    <Notice
      severity={n.severity}
      layout={n.severity === 'critical' ? 'banner' : 'row'}
      title={n.title}
      actions={n.actions}
      onDismiss={dismiss}
      dismissLabel={n.dismissLabel}
      live={live}
    >
      {n.text}
    </Notice>
  );
}

export type TrayViewProps = {
  top: TrayNotice | null;
  rest: readonly TrayNotice[];
  listOpen: boolean;
  onToggleList: () => void;
  /** The close button of a notice: its own, or (for a quiet one) hiding it for this session. */
  dismissOf: (n: TrayNotice) => (() => void) | undefined;
};

/** The tray drawn from a pick (see notice-queue.utils.ts): the shown row and the count chip, the row's body, and the list behind the chip. Pure of state: notices-tray.tsx owns that. */
const NoticesTrayView = forwardRef<HTMLDivElement, TrayViewProps>(function NoticesTrayView(
  { top, rest, listOpen, onToggleList, dismissOf },
  ref,
) {
  const label = `${rest.length} ${top ? 'more ' : ''}notice${rest.length === 1 ? '' : 's'}`;
  return (
    <div className="ntr-stack" ref={ref} data-chip-only={top ? undefined : ''}>
      <div className="ntr-main">
        {top && <Row key={top.id} n={top} dismiss={dismissOf(top)} />}
        {rest.length > 0 && (
          <button
            type="button"
            className="ntr-chip"
            aria-expanded={listOpen}
            aria-controls="ntr-list"
            aria-label={`${label}, ${listOpen ? 'hide' : 'show'}`}
            onClick={onToggleList}
          >
            {top ? `+${rest.length}` : label}
          </button>
        )}
      </div>
      {top?.body ? <div className="ntr-body">{top.body}</div> : null}
      {listOpen && rest.length > 0 && (
        <ul id="ntr-list" className="ntr-list" aria-label="More notices">
          {rest.map((n) => (
            <li key={n.id}>
              <Row n={n} dismiss={dismissOf(n)} live={false} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

export default NoticesTrayView;
