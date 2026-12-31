'use client';
import { startPolling } from '@/core/utils/poll.utils';
import { useEffect } from 'react';
import { destroyAdvisor, useAdvisor } from '@/features/advisor/application/advisor.store';
import { dueReminders } from '@/features/advisor/domain/advisor-reminders.utils';
import { currentHome } from '@/core/services/home-assistant/ha-home.utils';
import { useQuality } from '@/core/lib/quality.store';
import { useAdvisorReminders } from '@/features/advisor/application/advisor-reminder.store';
import { useInbox } from '@/features/alerts/application/inbox.store';

// Settings read once; source refresh is only on panel open, an enabled Today card, or an explicit click. Eco never starts it in the background.
export default function AdvisorDriver() {
  const loaded = useAdvisor((s) => s.loaded);
  const todayCard = useAdvisor((s) => s.settings.todayCard);
  const eco = useQuality((s) => s.tier === 'eco');
  const reminders = useAdvisorReminders((s) => s.reminders);
  useEffect(() => {
    void useAdvisor.getState().loadSettings();
    return destroyAdvisor; // leaving the Live view cancels a refresh in flight and drops its advice
  }, []);
  useEffect(() => {
    if (!loaded || !todayCard || eco) return;
    return startPolling(() => useAdvisor.getState().refresh(), 30 * 60_000);
  }, [loaded, todayCard, eco]);
  useEffect(() => {
    const home = currentHome();
    const mine = reminders.filter((r) => r.home === home);
    const deliver = () => {
      const due = dueReminders(mine, Date.now());
      for (const r of due)
        useInbox.getState().addLocal({
          id: `advisor:${r.id}`,
          title: r.title,
          message: `${r.message}. Advisory only: nothing has been run.`,
          created_at: new Date(r.at).toISOString(),
        });
      if (due.length) useAdvisorReminders.getState().delivered(due.map((r) => r.id));
    };
    deliver();
    const next = mine
      .filter((r) => !r.delivered && r.at > Date.now())
      .reduce((at, r) => Math.min(at, r.at), Infinity);
    if (!Number.isFinite(next)) return;
    const id = setTimeout(deliver, Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    return () => clearTimeout(id);
  }, [reminders, loaded]);
  return null;
}
