// The event timeline panel's state: open or not, whose events, how far back, which filter chips. Nothing is persisted.
import { create } from 'zustand';
import type { EventFilterId } from '@/features/time-machine/domain/events.utils';
import type { EventHours, EventScope } from '@/features/time-machine/domain/event-scope.utils';

type State = {
  open: boolean;
  scope: EventScope;
  hours: EventHours;
  filters: EventFilterId[];
  show: (scope?: EventScope) => void;
  close: () => void;
  setScope: (s: EventScope) => void;
  setHours: (h: EventHours) => void;
  toggleFilter: (f: EventFilterId) => void;
};

export const useEventsUi = create<State>()((set) => ({
  open: false,
  scope: { kind: 'house' },
  hours: 24,
  filters: [],
  show: (scope) => set((s) => ({ open: true, scope: scope ?? s.scope })),
  close: () => set({ open: false }),
  setScope: (scope) => set({ scope }),
  setHours: (hours) => set({ hours }),
  toggleFilter: (f) =>
    set((s) => ({
      filters: s.filters.includes(f) ? s.filters.filter((x) => x !== f) : [...s.filters, f],
    })),
}));
