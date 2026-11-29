import { useEffect, useMemo, useRef, useState } from 'react';
import { getInjection } from '@/core/di/container';
import '@/features/maintenance/domain/maintenance.module';
import { useInbox } from '@/features/alerts/application/inbox.store';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { useStore } from '@/features/plans/application/plans.store';
import { useAreas } from '@/features/devices/application/ha-areas.store';
import { MAINTENANCE_TYPES } from '@/features/maintenance/domain/maintenance.types';
import { buildBoard, type Reminded } from '@/features/maintenance/domain/maintenance-board.utils';
import { dayOf } from '@/features/maintenance/domain/maintenance-dates.utils';
import type { IMaintenanceReminderRepository } from '@/features/maintenance/domain/maintenance-reminder.repository.interface';
import { remindDue, watchClock, type ReminderInbox } from './maintenance-reminder.service';
import { useMaintenanceUi } from './maintenance-ui.store';

const inboxToast: ReminderInbox = {
  hasToast: () => useInbox.getState().toast !== null,
  post: (toast) => useInbox.setState({ toast }),
};

/** One slow clock for the board, chip, model dots and reminders; never writes to Home Assistant. */
export function useMaintenanceBoard(): void {
  const plan = useStore((s) => s.plan);
  const states = useStore((s) => s.states);
  const entityArea = useAreas((s) => s.entityArea);
  const planId = useActivePlan((s) => s.id);
  const ready = useActivePlan((s) => s.status === 'ready');
  const [now, setNow] = useState(() => Date.now());
  const memories = useRef(new Map<number, Reminded>());
  useEffect(() => watchClock(() => setNow(Date.now())), []);
  const today = dayOf(now);
  const board = useMemo(
    () => buildBoard({ plan, states, entityArea, now, today }),
    [plan, states, entityArea, now, today],
  );
  useEffect(() => {
    useMaintenanceUi.setState({ board });
  }, [board]);
  useEffect(() => {
    if (!ready || planId === null || document.hidden) return;
    const repository = getInjection<IMaintenanceReminderRepository>(
      MAINTENANCE_TYPES.ReminderRepository,
    );
    remindDue(repository, memories.current, inboxToast, { planId, board, today, now });
  }, [board, today, now, planId, ready]);
}
