'use client';
import { GearSixIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { useGraphicsNotice } from '@/core/lib/graphics-notice.store';
import { TIER_LABEL } from '@/core/lib/quality.store';
import type { TrayNotice } from './notice-tray.model';

const NOTICE_MS = 14_000;
const NOTICE_OFF = { godrays: 'God rays turned off', volumetric: 'Volumetric light turned off' };

/** After the automatic governor lowered the graphics: says what happened and where to change it. `onOpen` opens the Graphics panel. Calm: it takes itself down after 14 s. */
export function useGraphicsTrayNotice(onOpen: () => void): TrayNotice | null {
  const lowered = useGraphicsNotice((s) => s.lowered);
  return useMemo<TrayNotice | null>(() => {
    if (!lowered) return null;
    const clear = () => useGraphicsNotice.getState().clear();
    return {
      id: `graphics:${lowered}`,
      severity: 'info',
      title: `${lowered === 'godrays' || lowered === 'volumetric' ? NOTICE_OFF[lowered] : `Graphics set to ${TIER_LABEL[lowered]}`} to keep things smooth.`,
      actions: [
        {
          label: 'Graphics',
          icon: GearSixIcon,
          onClick: () => {
            clear();
            onOpen();
          },
        },
      ],
      onDismiss: clear,
      dismissLabel: 'Hide this message',
      ttl: NOTICE_MS,
    };
  }, [lowered, onOpen]);
}
