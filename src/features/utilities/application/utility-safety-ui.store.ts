import { create } from 'zustand';
import { useActivePlan } from '@/features/plans/application/active-plan.store';
import { onGuestPage } from '@/core/lib/guest-mode.utils';
import { currentHome } from '@/core/services/home-assistant/ha-home.utils';
import type {
  ShutoffRequest,
  ShutoffTarget,
} from '@/features/utilities/domain/utilities-shutoff.utils';

export const SHUTOFF_EVENT = 'housey:shutoff';
export const useUtilitySafety = create<{
  request: ShutoffRequest | null;
  /** A sensor picked in the Water layer panel: its pipe path is highlighted, nothing is asked or sent. */
  preview: ShutoffTarget | null;
}>(() => ({
  request: null,
  preview: null,
}));
export const previewShutoff = (preview: ShutoffTarget | null) =>
  useUtilitySafety.setState({ preview });
export const closeShutoff = () => useUtilitySafety.setState({ request: null });

export function openShutoff(target: ShutoffTarget) {
  if (onGuestPage() || useActivePlan.getState().status !== 'ready') return;
  useUtilitySafety.setState({
    request: { target, home: currentHome(), planId: useActivePlan.getState().id },
  });
}

/** The anomaly card can request a review; this event never operates a valve. */
export function suggestShutoff(sensorOrRoom: string) {
  document.dispatchEvent(new CustomEvent(SHUTOFF_EVENT, { detail: { sensorOrRoom } }));
}
