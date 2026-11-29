import { useEffect } from 'react';
import { create } from 'zustand';
import { copyText } from '@/core/utils/clipboard.utils';
import { activeDashboard, switchPlan, type PlanProblem } from './active-plan.store';
import { planLink } from '@/features/plans/domain/plan-labels.utils';

/** The sentence for something that went wrong with a plan action, in plain words. */
export function problemText(p: PlanProblem): string {
  if (p.code === 'unsaved')
    return 'Sending your latest changes failed, so Doshy stayed on this plan.';
  return p.message;
}

/** Small things the plan UI says and does outside its own panels: a one-line message, what "Try again" repeats, and how many plan lists are open (they show a failed action themselves, so the screen's message stays quiet). */
export const usePlanUi = create<{
  message: string | null;
  retry: (() => void) | null;
  lists: number;
}>(() => ({ message: null, retry: null, lists: 0 }));

/** Call from a panel that shows the plan store's `error` itself. */
export function useShowsErrors(): void {
  useEffect(() => {
    usePlanUi.setState((s) => ({ lists: s.lists + 1 }));
    return () => usePlanUi.setState((s) => ({ lists: s.lists - 1 }));
  }, []);
}

const MESSAGE_MS = 4000;
let messageTimer: number | undefined;

export function say(message: string): void {
  window.clearTimeout(messageTimer);
  usePlanUi.setState({ message });
  messageTimer = window.setTimeout(() => usePlanUi.setState({ message: null }), MESSAGE_MS);
}

/** Show plan `id`. When it fails the reason is in `useActivePlan().error` (the notices show it) and "Try again" repeats this. Resolves to whether it worked. */
export async function goToPlan(id: number): Promise<boolean> {
  usePlanUi.setState({ retry: () => void goToPlan(id) });
  try {
    await switchPlan(id);
    usePlanUi.setState({ retry: null });
    return true;
  } catch {
    return false; // the reason is already in the plan store's `error`
  }
}

/** "Copy a link that opens this plan": the address of this page pinned to plan `id`. When copying is not possible the link is shown so it can be copied by hand. */
export async function copyPlanLink(id: number): Promise<void> {
  const link = planLink(location.href, id);
  const name = activeDashboard()?.id === id ? activeDashboard()?.name : undefined;
  say(
    (await copyText(link))
      ? `Link copied${name ? ` for ${name}` : ''}. Open it on any device to show this plan.`
      : `Copy this link: ${link}`,
  );
}
