'use client';
import { useEffect } from 'react';
import PanelState from '@/core/components/ui/panel-state';
import { plainError } from '@/core/utils/plain-error.utils';
import { useAdvisor } from '@/features/advisor/application/advisor.store';
import './advisor.css';

const WALL_IDEAS = 4;

/** The wall display slide "Today": the best few ideas of the day (it asks for its own update, whether or not the advisor panel was opened). The Live view says the same in the Notices tray (use-advisor-notice.ts). */
export function AdvisorToday() {
  const loaded = useAdvisor((s) => s.loaded);
  const result = useAdvisor((s) => s.result);
  const busy = useAdvisor((s) => s.busy);
  const error = useAdvisor((s) => s.error);
  useEffect(() => {
    if (loaded && !useAdvisor.getState().result) void useAdvisor.getState().refresh();
  }, [loaded]);
  const top = (result?.advice ?? []).slice(0, WALL_IDEAS);
  return (
    <section className="adv-today" aria-label="Today">
      <h2>Today</h2>
      <PanelState
        loading={busy && !result}
        label="Working out today's ideas"
        lines={3}
        error={error && !result ? error : null}
        errorTitle="Could not work out today's ideas"
        errorText={plainError(error, 'The advisor could not work out its ideas.')}
        onRetry={() => void useAdvisor.getState().refresh()}
        empty={top.length === 0}
        emptyTitle={result ? 'Nothing to change today' : 'Not set up yet'}
        emptyText={result ? undefined : 'Open the advisor to set it up.'}
      >
        <ul>
          {top.map((a) => (
            <li key={a.id}>
              <strong>{a.title}</strong>
              <small>{a.detail}</small>
            </li>
          ))}
        </ul>
      </PanelState>
    </section>
  );
}
