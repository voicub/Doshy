'use client';
import { useEffect } from 'react';
import { useAdvisor } from '@/features/advisor/application/advisor.store';
import './advisor.css';

const WALL_IDEAS = 4;

/** The wall display slide "Today": the best few ideas of the day (it asks for its own update, whether or not the advisor panel was opened). The Live view says the same in the Notices tray (use-advisor-notice.ts). */
export function AdvisorToday() {
  const loaded = useAdvisor((s) => s.loaded);
  const result = useAdvisor((s) => s.result);
  useEffect(() => {
    if (loaded && !useAdvisor.getState().result) void useAdvisor.getState().refresh();
  }, [loaded]);
  const top = (result?.advice ?? []).slice(0, WALL_IDEAS);
  return (
    <section className="adv-today" aria-label="Today">
      <h2>Today</h2>
      {top.length ? (
        <ul>
          {top.map((a) => (
            <li key={a.id}>
              <strong>{a.title}</strong>
              <small>{a.detail}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p>{result ? 'Nothing worth changing today.' : 'Open the advisor to set it up.'}</p>
      )}
    </section>
  );
}
