'use client';
import { ArrowClockwiseIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useToggleFeedback } from '@/core/services/toggle-feedback.store';
import { useStore } from '@/features/plans/application/plans.store';

const FAILED_MS = 10_000;

/** A light or switch that did not answer: the control already went back to what Home Assistant reports (the store rolls the optimistic change back), and this says so with Try again. The answer to a tap, so it ranks above warnings. */
export function useToggleNotice(): TrayNotice | null {
  const failure = useToggleFeedback((s) => s.failure);
  return useMemo<TrayNotice | null>(() => {
    if (!failure) return null;
    const clear = () => useToggleFeedback.getState().clear();
    return {
      id: `toggle:${failure.at}`,
      severity: 'warning',
      reply: true,
      title: failure.text,
      actions: [
        {
          label: 'Try again',
          icon: ArrowClockwiseIcon,
          onClick: () => {
            clear();
            void useStore.getState().toggleMany(failure.ids);
          },
        },
      ],
      onDismiss: clear,
      ttl: FAILED_MS,
    };
  }, [failure]);
}
