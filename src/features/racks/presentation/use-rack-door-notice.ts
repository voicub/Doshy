'use client';
import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import type { TrayNotice } from '@/core/components/ui/notice-tray.model';
import { useStore } from '@/features/plans/application/plans.store';
import { openRackView } from '@/features/racks/application/rack-commands.utils';
import { racksOpenWhileArmed } from '@/features/racks/domain/rack-notice.utils';
import { isReplaying } from '@/features/replay/domain/replay-gate.utils';

/**
 * A rack door open while an alarm panel is armed, as a warning in the Notices tray with a way into the rack. It only shows what the door contact and the panel say, and
 * stays quiet while a past moment is replayed. The selector returns the rack ids as one string, so a states poll that changes nothing here does not re-render the tray.
 */
export function useRackDoorNotice(): TrayNotice | null {
  const ids = useStore((s) =>
    isReplaying()
      ? ''
      : racksOpenWhileArmed(s.plan, s.states)
          .map((r) => r.id)
          .join(','),
  );
  return useMemo<TrayNotice | null>(() => {
    if (!ids) return null;
    const { plan, states } = useStore.getState();
    const racks = racksOpenWhileArmed(plan, states);
    if (racks.length === 0) return null;
    return {
      id: `rack-door:${ids}`,
      severity: 'warning',
      title:
        racks.length > 1
          ? 'Rack doors are open while the alarm is armed'
          : 'A rack door is open while the alarm is armed',
      text: racks.map((r) => r.name).join(', '),
      actions: [
        {
          label: 'Open rack',
          icon: ArrowSquareOutIcon,
          onClick: () => openRackView(racks[0].id),
        },
      ],
    };
  }, [ids]);
}
