// The Events tab's choices: whose events, how far back, which filter chips. Nothing is persisted. Whether the tab is on screen is the Layers sheet's state (layers-ui.store.ts).
import { create } from 'zustand';
import type { EventFilterId } from '@/features/time-machine/domain/events.utils';
import type { EventHours, EventScope } from '@/features/time-machine/domain/event-scope.utils';
import { useLayersUi } from './layers-ui.store';

type State = {
  scope: EventScope;
  hours: EventHours;
  filters: EventFilterId[];
  /** Open the Layers sheet on its Events tab, for `scope` when given (a room or a device), else for the one it had. */
  show: (scope?: EventScope) => void;
  setScope: (s: EventScope) => void;
  setHours: (h: EventHours) => void;
  toggleFilter: (f: EventFilterId) => void;
};

export const useEventsUi = create<State>()((set) => ({
  scope: { kind: 'house' },
  hours: 24,
  filters: [],
  show: (scope) => {
    if (scope) set({ scope });
    useLayersUi.getState().show('events');
  },
  setScope: (scope) => set({ scope }),
  setHours: (hours) => set({ hours }),
  toggleFilter: (f) =>
    set((s) => ({
      filters: s.filters.includes(f) ? s.filters.filter((x) => x !== f) : [...s.filters, f],
    })),
}));
