'use client';
import { ArrowCircleUpIcon, BellIcon } from '@phosphor-icons/react';
import { useEffect } from 'react';
import { updatesAvailable } from '@/features/alerts/domain/updates.utils';
import { useStore } from '@/features/plans/application/plans.store';
import { freshCount, useInbox } from '@/features/alerts/application/inbox.store';
import './inbox.css';

const POLL_MS = 30_000;

/** Bell with the number of notifications, and the number of updates waiting. Polls Home Assistant every 30 s while the tab is visible. */
export default function InboxChip() {
  const refresh = useInbox((s) => s.refresh);
  const open = useInbox((s) => s.open);
  const count = useInbox((s) => s.notifications.length);
  const fresh = useInbox(freshCount);
  const updates = useStore(updatesAvailable);

  useEffect(() => {
    const tick = () => {
      if (!document.hidden) void refresh();
    };
    tick();
    const t = setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  const label = `${count} notification${count === 1 ? '' : 's'}${fresh ? ` (${fresh} new)` : ''}, ${updates} update${updates === 1 ? '' : 's'} available. Open inbox`;
  return (
    <button
      className={`t-btn t-inbox ${fresh ? 'new' : ''}`}
      aria-pressed={open}
      aria-label={label}
      title="Notifications and updates (I)"
      onClick={() => useInbox.getState().toggle()}
    >
      <BellIcon size={15} />
      <span className="t-val">{count}</span>
      <ArrowCircleUpIcon size={15} className="t-inbox-up" />
      <span className="t-val">{updates}</span>
      {fresh > 0 && <i className="t-inbox-dot" aria-hidden />}
    </button>
  );
}
